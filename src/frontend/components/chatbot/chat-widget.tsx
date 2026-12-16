"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageCircle, Send, X } from "lucide-react";

type Source = { title: string; href: string };
type Message = { role: "user" | "assistant"; content: string; sources?: Source[] };

const FALLBACK = "Sorry, I couldn't answer just now. Please try again, or email info@sass-socio.org.";
const WELCOME: Message = {
  role: "assistant",
  content: "Hello! I'm the SASS assistant. Ask me about membership, fees, the journal, conferences or your account.",
};
const SUGGESTIONS = [
  "How do I become a member?",
  "What are the membership fees?",
  "Tell me about the Mauritius 2027 conference",
  "How do I submit a paper?",
  "I forgot my password",
];

async function askServer(message: string, history: Message[]): Promise<Message> {
  const response = await fetch("/api/chat", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ message, history: history.map(({ role, content }) => ({ role, content })) }),
  });
  const json = await response.json();
  return json.success
    ? { role: "assistant", content: json.data.answer, sources: json.data.sources }
    : { role: "assistant", content: json.error ?? FALLBACK };
}

function Bubble({ message, onNavigate }: { message: Message; onNavigate: () => void }) {
  const mine = message.role === "user";
  return (
    <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-line ${
          mine ? "bg-brand-teal text-white rounded-br-md" : "bg-white text-ink border border-cream-dark rounded-bl-md"
        }`}
      >
        {message.content}
        {message.sources && message.sources.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {message.sources.map((source) => (
              <Link
                key={`${source.href}-${source.title}`}
                href={source.href}
                onClick={onNavigate}
                className="rounded-full bg-brand-cream px-2.5 py-0.5 text-xs font-medium text-brand-dark-teal underline-offset-2 hover:underline"
              >
                {source.title}
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function ChatWidget() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([WELCOME]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages, busy, open]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (pathname?.startsWith("/admin")) return null;

  const ask = async (text: string) => {
    const question = text.trim();
    if (!question || busy) return;
    const history = messages.slice(1).slice(-8);
    setMessages((current) => [...current, { role: "user", content: question }]);
    setInput("");
    setBusy(true);
    try {
      const answer = await askServer(question.slice(0, 500), history);
      setMessages((current) => [...current, answer]);
    } catch {
      setMessages((current) => [...current, { role: "assistant", content: FALLBACK }]);
    } finally {
      setBusy(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void ask(input);
  };

  return (
    <>
      {open && (
        <div
          role="dialog"
          aria-label="SASS assistant"
          className="fixed bottom-24 right-4 z-[60] flex h-[min(560px,calc(100dvh-8rem))] w-[min(380px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-cream-dark bg-off-white shadow-2xl"
        >
          <div className="flex items-start justify-between gap-3 bg-brand-dark-teal px-4 py-3 text-white">
            <div>
              <p className="font-heading text-base font-semibold">SASS Assistant</p>
              <p className="text-xs text-white/70">Answers from this website. AI can make mistakes.</p>
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close chat" className="rounded-full p-1 hover:bg-white/10">
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto px-3 py-4" aria-live="polite">
            {messages.map((message, index) => (
              <Bubble key={index} message={message} onNavigate={() => setOpen(false)} />
            ))}
            {messages.length === 1 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => void ask(suggestion)}
                    className="rounded-full border border-brand-teal/30 bg-white px-3 py-1.5 text-xs text-brand-dark-teal hover:border-brand-teal hover:bg-brand-cream"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            )}
            {busy && (
              <div className="flex gap-1 px-2 py-1" aria-label="Assistant is typing">
                {[0, 1, 2].map((dot) => (
                  <span key={dot} className="h-2 w-2 animate-pulse rounded-full bg-brand-teal/60" style={{ animationDelay: `${dot * 150}ms` }} />
                ))}
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form onSubmit={submit} className="flex items-center gap-2 border-t border-cream-dark bg-white p-3">
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              maxLength={500}
              placeholder="Type your question…"
              aria-label="Your question"
              className="flex-1 rounded-full border border-cream-dark bg-off-white px-4 py-2 text-sm text-ink outline-none focus:border-brand-teal"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              aria-label="Send"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-gold text-brand-dark-teal transition hover:bg-brand-gold-dark disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-label={open ? "Close chat" : "Ask the SASS assistant"}
        aria-expanded={open}
        className="fixed bottom-5 right-4 z-[60] flex h-14 w-14 items-center justify-center rounded-full bg-brand-dark-teal text-brand-gold shadow-xl ring-2 ring-brand-gold/60 transition hover:scale-105"
      >
        {open ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
      </button>
    </>
  );
}
