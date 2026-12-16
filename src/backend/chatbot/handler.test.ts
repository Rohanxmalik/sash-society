import { describe, expect, it, vi } from "vitest";
import { createChatHandler, type ChatHandlerOptions } from "./handler";

const NOW = () => new Date("2026-12-16T10:00:00+05:30");

const post = (body: unknown, ip = "203.0.113.7") =>
  new Request("http://localhost/api/chat", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": ip },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

const aiReply = (content: string) =>
  new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });

// What a reasoning model sends when it spends its whole budget thinking.
const emptyReply = (model: string) =>
  new Response(JSON.stringify({ model, choices: [{ finish_reason: "length", message: { content: null } }] }), {
    status: 200,
  });

const handler = (options: Partial<ChatHandlerOptions> = {}) =>
  createChatHandler({ env: {}, now: NOW, fetchImpl: vi.fn(), ...options });

const read = async (response: Response) => ({ status: response.status, body: await response.json() });

describe("chat handler: input", () => {
  it.each([
    ["broken JSON", "{not json"],
    ["an empty message", { message: "   " }],
    ["a message that is too long", { message: "a".repeat(501) }],
    ["a malformed history", { message: "hi", history: [{ role: "system", content: "x" }] }],
  ])("refuses %s", async (_, body) => {
    const { status, body: json } = await read(await handler()(post(body)));
    expect(status).toBe(400);
    expect(json).toMatchObject({ success: false, data: null });
  });
});

describe("chat handler: history", () => {
  it("accepts a long earlier answer by cutting it short", async () => {
    const history = [{ role: "assistant", content: "x".repeat(3000) }];
    const { status } = await read(await handler()(post({ message: "student fee?", history })));
    expect(status).toBe(200);
  });
});

describe("chat handler: answers without an AI key", () => {
  it("answers from the site's own content, with a source link", async () => {
    const { status, body } = await read(await handler()(post({ message: "student membership fee?" })));
    expect(status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data.mode).toBe("local");
    expect(body.data.answer).toContain("₹500");
    expect(body.data.sources[0].href).toBe("/membership");
  });

  it("points to the society's email when it cannot answer", async () => {
    const { body } = await read(await handler()(post({ message: "best pizza in rome" })));
    expect(body.data.answer).toContain("info@sass-socio.org");
    expect(body.data.sources).toEqual([]);
  });
});

describe("chat handler: free AI provider", () => {
  const env = { CHATBOT_API_KEY: "test-key" };

  it("words the answer with the AI provider, grounded in the site's content", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(aiReply("Student membership is ₹500 a year."));
    const { body } = await read(await handler({ env, fetchImpl })(post({ message: "student fee?" })));

    expect(body.data).toMatchObject({ mode: "ai", answer: "Student membership is ₹500 a year." });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("https://openrouter.ai/api/v1/chat/completions");
    expect(init.headers.authorization).toBe("Bearer test-key");
    expect(init.body).toContain("Student Membership");
    const sent = JSON.parse(init.body);
    expect(sent.model).toBe("google/gemma-4-31b-it:free");
    expect(sent.models).toEqual(["google/gemma-4-31b-it:free", "z-ai/glm-5.3:free", "openrouter/free"]);
  });

  it("uses another provider and model when configured", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(aiReply("ok"));
    const custom = { ...env, CHATBOT_API_URL: "https://api.groq.com/openai/v1/chat/completions", CHATBOT_MODEL: "llama-x" };
    await handler({ env: custom, fetchImpl })(post({ message: "student fee?" }));
    const [url, init] = fetchImpl.mock.calls[0];
    const sent = JSON.parse(init.body);
    expect(url).toBe("https://api.groq.com/openai/v1/chat/completions");
    expect(sent.model).toBe("llama-x");
    expect(sent.models).toBeUndefined();
    expect(init.headers["x-title"]).toBeUndefined();
  });

  it("asks OpenRouter models to keep their hidden reasoning short", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(aiReply("ok"));
    await handler({ env, fetchImpl })(post({ message: "student fee?" }));
    const sent = JSON.parse(fetchImpl.mock.calls[0][1].body);
    expect(sent.reasoning).toEqual({ effort: "low", exclude: true });
    expect(sent.max_tokens).toBeGreaterThanOrEqual(1500);
  });

  it("tries the next free model when one replies with no text", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(emptyReply("google/gemma-4-31b-it:free"))
      .mockResolvedValueOnce(aiReply("Student membership is ₹500 a year."));
    const { body } = await read(await handler({ env, fetchImpl })(post({ message: "student fee?" })));

    expect(body.data).toMatchObject({ mode: "ai", answer: "Student membership is ₹500 a year." });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    const retry = JSON.parse(fetchImpl.mock.calls[1][1].body);
    expect(retry.model).toBe("z-ai/glm-5.3:free");
    expect(retry.models).toEqual(["z-ai/glm-5.3:free", "openrouter/free"]);
  });

  it("answers from site content when every model replies with no text", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(emptyReply("z-ai/glm-5.3"));
    const { body } = await read(await handler({ env, fetchImpl })(post({ message: "student fee?" })));
    expect(body.data.mode).toBe("local");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("skips the retry when too little of the time budget is left", async () => {
    let clock = 1_000_000;
    const now = vi.spyOn(Date, "now").mockImplementation(() => clock);
    const fetchImpl = vi.fn().mockImplementation(async () => {
      clock += 16_000; // a slow first model
      return emptyReply("google/gemma-4-31b-it:free");
    });
    try {
      const { body } = await read(await handler({ env, fetchImpl })(post({ message: "student fee?" })));
      expect(body.data.mode).toBe("local");
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    } finally {
      now.mockRestore();
    }
  });

  it("does not retry a single configured model that replies with no text", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(emptyReply("llama-x"));
    const custom = { ...env, CHATBOT_API_URL: "https://api.groq.com/openai/v1/chat/completions", CHATBOT_MODEL: "llama-x" };
    const { body } = await read(await handler({ env: custom, fetchImpl })(post({ message: "student fee?" })));
    expect(body.data.mode).toBe("local");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetchImpl.mock.calls[0][1].body).reasoning).toBeUndefined();
  });

  it("falls back to its own answer when the provider fails", async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error("down"));
    const { body } = await read(await handler({ env, fetchImpl })(post({ message: "student fee?" })));
    expect(body.data.mode).toBe("local");
    expect(body.data.answer).toContain("₹500");
  });

  it("falls back when the provider says the free quota is used up", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response("{}", { status: 429 }));
    const { body } = await read(await handler({ env, fetchImpl })(post({ message: "student fee?" })));
    expect(body.data.mode).toBe("local");
  });

  it("stops calling the provider after the daily limit and keeps answering", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(aiReply("ok"));
    const chat = handler({ env: { ...env, CHATBOT_DAILY_LIMIT: "1" }, fetchImpl });
    await chat(post({ message: "student fee?" }));
    const { body } = await read(await chat(post({ message: "student fee?" })));
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(body.data.mode).toBe("local");
  });
});

describe("chat handler: abuse limits", () => {
  it("slows down one visitor sending too many messages", async () => {
    const chat = handler({ perMinute: 2 });
    await chat(post({ message: "hi" }));
    await chat(post({ message: "hi" }));
    const { status, body } = await read(await chat(post({ message: "hi" })));
    expect(status).toBe(429);
    expect(body.success).toBe(false);
  });

  it("counts each visitor separately", async () => {
    const chat = handler({ perMinute: 1 });
    await chat(post({ message: "hi" }, "198.51.100.1"));
    const { status } = await read(await chat(post({ message: "hi" }, "198.51.100.2")));
    expect(status).toBe(200);
  });
});
