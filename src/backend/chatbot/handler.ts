import "server-only";
import { z } from "zod";
import { clientAddress } from "@/backend/client-ip";
import { createRateLimiter } from "@/backend/rate-limit";
import { safeLogValue } from "@/backend/safe-log";
import { GREETING_ANSWER, isGreeting, localAnswer, sourcesFor, type Source } from "./answer";
import { buildKnowledge } from "./knowledge";
import { askLlm, llmConfig } from "./llm";
import { searchKnowledge } from "./search";

const MAX_MESSAGE = 500;
const MAX_HISTORY = 8;
const MAX_BODY_BYTES = 32_000;

const requestSchema = z.object({
  message: z.string().trim().min(1).max(MAX_MESSAGE),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        // Long earlier answers are cut, not refused, so the next question still works.
        content: z.string().max(6000).transform((text) => text.slice(0, 1500)),
      })
    )
    .max(20)
    .default([]),
});

export type ChatAnswer = { answer: string; sources: Source[]; mode: "ai" | "local" };

export type ChatHandlerOptions = {
  env: Record<string, string | undefined>;
  now: () => Date;
  fetchImpl: typeof fetch;
  perMinute?: number;
  perDay?: number;
};

const reply = (status: number, data: ChatAnswer | null, error: string | null) =>
  Response.json({ success: error === null, data, error }, { status });

const dayOf = (date: Date) => date.toISOString().slice(0, 10);

export function createChatHandler({ env, now, fetchImpl, perMinute = 8, perDay = 60 }: ChatHandlerOptions) {
  const minuteLimit = createRateLimiter({ limit: perMinute, windowMs: 60_000 });
  const dayLimit = createRateLimiter({ limit: perDay, windowMs: 24 * 60 * 60_000 });
  // AI calls made today, so the provider's free quota is never exceeded.
  let usage = { day: "", count: 0 };

  const takeAiCall = (limit: number) => {
    const today = dayOf(now());
    const count = usage.day === today ? usage.count : 0;
    if (count >= limit) return false;
    usage = { day: today, count: count + 1 };
    return true;
  };

  return async function handle(request: Request): Promise<Response> {
    const address = clientAddress(request.headers);
    const time = now().getTime();
    if (!minuteLimit(address, time) || !dayLimit(address, time)) {
      return reply(429, null, "Too many messages. Please wait a minute and try again.");
    }

    if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) {
      return reply(400, null, `Please send a question of 1 to ${MAX_MESSAGE} characters.`);
    }
    const body = await request.json().catch(() => undefined);
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return reply(400, null, `Please send a question of 1 to ${MAX_MESSAGE} characters.`);
    }

    const { message, history } = parsed.data;
    if (isGreeting(message)) return reply(200, { answer: GREETING_ANSWER, sources: [], mode: "local" }, null);

    const results = searchKnowledge(message, buildKnowledge(now()));
    const sources = sourcesFor(results);
    const config = llmConfig(env);

    if (config && results.length > 0 && takeAiCall(config.dailyLimit)) {
      try {
        const answer = await askLlm(config, message, history.slice(-MAX_HISTORY), results, fetchImpl);
        return reply(200, { answer, sources, mode: "ai" }, null);
      } catch (error) {
        console.error("Chat provider failed, answering from site content", safeLogValue(error));
      }
    }

    return reply(200, { answer: localAnswer(results), sources, mode: "local" }, null);
  };
}

export const chatResponse = createChatHandler({
  env: process.env,
  now: () => new Date(),
  fetchImpl: (...args) => fetch(...args),
});
