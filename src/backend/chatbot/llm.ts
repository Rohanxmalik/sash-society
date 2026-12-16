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
const TIMEOUT_MS = 12_000;
const MAX_OUTPUT_TOKENS = 600;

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

const replySchema = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string().min(1) }) })).min(1),
});

export async function askLlm(
  config: LlmConfig,
  question: string,
  history: Turn[],
  results: SearchResult[],
  fetchImpl: typeof fetch
): Promise<string> {
  const openRouter = new URL(config.apiUrl).hostname.endsWith("openrouter.ai");
  const [model, ...fallbacks] = config.models;
  const response = await fetchImpl(config.apiUrl, {
    method: "POST",
    headers: {
      authorization: `Bearer ${config.apiKey}`,
      "content-type": "application/json",
      // OpenRouter's optional app attribution headers.
      ...(openRouter ? { "http-referer": SITE_URL, "x-title": "SASS Assistant" } : {}),
    },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    body: JSON.stringify({
      model,
      ...(openRouter && fallbacks.length > 0 ? { models: config.models } : {}),
      temperature: 0.2,
      max_tokens: MAX_OUTPUT_TOKENS,
      messages: [
        { role: "system", content: `${SYSTEM_PROMPT}\n\nCONTEXT:\n${contextBlock(results)}` },
        ...history,
        { role: "user", content: question },
      ],
    }),
  });
  if (!response.ok) throw new Error(`Chat provider answered ${response.status}`);
  const reply = replySchema.parse(await response.json());
  return toPlainText(reply.choices[0].message.content).trim();
}
