import { z } from "zod";
import { contextBlock, SYSTEM_PROMPT, toPlainText, type Turn } from "./answer";
import type { SearchResult } from "./search";

// Any provider with an OpenAI-style chat completions endpoint works. The default
// is OpenRouter's free models ($0 a message). OpenRouter tries the models in
// order within one request when one is busy, so a fallback costs no extra quota.
// Free accounts get 50 requests a day, hence the default limit of 45.
export const DEFAULT_API_URL = "https://openrouter.ai/api/v1/chat/completions";
export const DEFAULT_MODELS = ["google/gemma-4-31b-it:free", "z-ai/glm-5.3:free", "openrouter/free"];
export const DEFAULT_DAILY_LIMIT = 45;
const SITE_URL = "https://sass-socio.org";
// One budget per question: free models can be slow, but visitors should not wait long.
const TOTAL_TIMEOUT_MS = 20_000;
const MIN_RETRY_MS = 5_000;
const MAX_OUTPUT_TOKENS = 1500;

export type LlmConfig = { apiKey: string; apiUrl: string; models: string[]; dailyLimit: number };

const blank = (value: string | undefined) => (value?.trim() ? value.trim() : undefined);

export function llmConfig(env: Record<string, string | undefined>): LlmConfig | null {
  const apiKey = blank(env.CHATBOT_API_KEY);
  if (!apiKey) return null;
  const dailyLimit = Number.parseInt(env.CHATBOT_DAILY_LIMIT ?? "", 10);
  return {
    apiKey,
    apiUrl: blank(env.CHATBOT_API_URL) ?? DEFAULT_API_URL,
    // A comma-separated list: the first model, then fallbacks.
    models: (blank(env.CHATBOT_MODEL)?.split(",") ?? DEFAULT_MODELS).map((model) => model.trim()).filter(Boolean),
    dailyLimit: Number.isFinite(dailyLimit) && dailyLimit >= 0 ? dailyLimit : DEFAULT_DAILY_LIMIT,
  };
}

// Content is null when a reasoning model spends its whole budget thinking.
const replySchema = z.object({
  model: z.string().optional(),
  choices: z
    .array(z.object({ finish_reason: z.string().nullish(), message: z.object({ content: z.string().nullish() }) }))
    .min(1),
});

type Message = { role: "system" | "user" | "assistant"; content: string };
type Attempt = { text: string; model?: string; finish?: string | null };

async function requestOnce(
  config: LlmConfig,
  models: string[],
  messages: Message[],
  fetchImpl: typeof fetch,
  timeoutMs: number
): Promise<Attempt> {
  const openRouter = new URL(config.apiUrl).hostname.endsWith("openrouter.ai");
  const [model, ...fallbacks] = models;
  const response = await fetchImpl(config.apiUrl, {
    method: "POST",
    headers: {
      authorization: `Bearer ${config.apiKey}`,
      "content-type": "application/json",
      // OpenRouter's optional app attribution headers.
      ...(openRouter ? { "http-referer": SITE_URL, "x-title": "SASS Assistant" } : {}),
    },
    signal: AbortSignal.timeout(timeoutMs),
    body: JSON.stringify({
      model,
      ...(openRouter && fallbacks.length > 0 ? { models } : {}),
      // Keep hidden reasoning short so the answer fits; models without it ignore this.
      ...(openRouter ? { reasoning: { effort: "low", exclude: true } } : {}),
      temperature: 0.2,
      max_tokens: MAX_OUTPUT_TOKENS,
      messages,
    }),
  });
  if (!response.ok) throw new Error(`Chat provider answered ${response.status}`);
  const reply = replySchema.parse(await response.json());
  const [choice] = reply.choices;
  return { text: toPlainText(choice.message.content ?? "").trim(), model: reply.model, finish: choice.finish_reason };
}

// The models after the one that just sent no text (OpenRouter may drop ":free").
function modelsAfter(models: string[], used: string | undefined): string[] {
  const index = used ? models.findIndex((model) => model === used || model.replace(/:free$/, "") === used) : -1;
  return models.slice(index >= 0 ? index + 1 : 1);
}

export async function askLlm(
  config: LlmConfig,
  question: string,
  history: Turn[],
  results: SearchResult[],
  fetchImpl: typeof fetch
): Promise<string> {
  const messages: Message[] = [
    { role: "system", content: `${SYSTEM_PROMPT}\n\nCONTEXT:\n${contextBlock(results)}` },
    ...history,
    { role: "user", content: question },
  ];
  const deadline = Date.now() + TOTAL_TIMEOUT_MS;
  const first = await requestOnce(config, config.models, messages, fetchImpl, TOTAL_TIMEOUT_MS);
  if (first.text) return first.text;
  const rest = modelsAfter(config.models, first.model);
  const left = deadline - Date.now();
  if (rest.length > 0 && left >= MIN_RETRY_MS) {
    const second = await requestOnce(config, rest, messages, fetchImpl, left);
    if (second.text) return second.text;
  }
  throw new Error(`Chat provider sent no text (model ${first.model ?? "unknown"}, finish ${first.finish ?? "unknown"})`);
}
