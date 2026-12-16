"use client";

import { useEffect, useState } from "react";

const LAST_COUNTED_KEY = "sass-last-counted-day";

const readLastCounted = () => {
  try {
    return window.localStorage.getItem(LAST_COUNTED_KEY);
  } catch {
    return null;
  }
};

const rememberCounted = (day: string) => {
  try {
    window.localStorage.setItem(LAST_COUNTED_KEY, day);
  } catch {
    // Private windows may refuse storage. That browser is counted again tomorrow.
  }
};

// "paper" is for the cream part of the footer, "sheet" for the teal part.
const TONES = {
  sheet: { text: "text-white/55", number: "text-brand-gold", loaded: "" },
  paper: {
    text: "text-ink-muted",
    number: "text-brand-dark-teal",
    loaded: "rounded-full bg-ink/5 px-3 py-1",
  },
};

export function VisitorCounter({ tone = "sheet" }: { tone?: keyof typeof TONES }) {
  const [total, setTotal] = useState<number | null>(null);

  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10);
    const countedToday = readLastCounted() === today;
    // Remembered before the request, so a second tab or a quick reload cannot
    // count the same browser twice.
    rememberCounted(today);

    fetch("/api/visits", { method: countedToday ? "GET" : "POST" })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { total: number | null } | null) => {
        if (typeof body?.total === "number") setTotal(body.total);
      })
      // The number is decoration. If it cannot load, the footer simply omits it.
      .catch(() => setTotal(null));
  }, []);

  return (
    <p className={`min-h-4 text-xs ${TONES[tone].text} ${total === null ? "" : TONES[tone].loaded}`}>
      {total !== null && (
        <>
          Total Visitors:{" "}
          <span className={`font-semibold ${TONES[tone].number}`}>
            {total.toLocaleString("en-IN")}
          </span>
        </>
      )}
    </p>
  );
}
