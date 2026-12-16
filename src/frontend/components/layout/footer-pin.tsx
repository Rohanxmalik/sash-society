"use client";

import { useEffect, useId, useRef, useState } from "react";

// The footer's 3D pushpin: a glossy domed cap, waisted neck, flange and steel
// needle, shaded from the society's gold. It drops in and stabs the paper when
// the footer scrolls into view, leans towards the cursor, lifts a little on
// hover, and when clicked is pulled out and stabbed back into a fresh tear. Adapted from "Pushpin Tear Footer" by Kedhareswer Naidu on 21st.dev
// (MIT licence).

const GOLD = "#ffcd05";

function mix(a: string, b: string, amount: number) {
  const channels = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  const [from, to] = [channels(a), channels(b)];
  return `#${from
    .map((value, index) => Math.round(value + (to[index] - value) * amount).toString(16).padStart(2, "0"))
    .join("")}`;
}

function PinDrawing({ id }: { id: string }) {
  const hi = mix(GOLD, "#ffffff", 0.62);
  const lo = mix(GOLD, "#000000", 0.42);
  const deep = mix(GOLD, "#000000", 0.66);
  const side = `${id}side`;
  const top = `${id}top`;
  const needle = `${id}needle`;
  const blur = `${id}blur`;

  return (
    <svg viewBox="0 0 100 200" aria-hidden="true">
      <defs>
        <linearGradient id={side} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor={lo} />
          <stop offset=".24" stopColor={GOLD} />
          <stop offset=".4" stopColor={hi} />
          <stop offset=".58" stopColor={GOLD} />
          <stop offset="1" stopColor={deep} />
        </linearGradient>
        <radialGradient id={top} cx=".38" cy=".3" r=".8">
          <stop offset="0" stopColor={hi} />
          <stop offset=".55" stopColor={GOLD} />
          <stop offset="1" stopColor={lo} />
        </radialGradient>
        <linearGradient id={needle} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#5b616b" />
          <stop offset=".4" stopColor="#f4f5f7" />
          <stop offset=".7" stopColor="#a3a9b2" />
          <stop offset="1" stopColor="#4a4f57" />
        </linearGradient>
        <filter id={blur} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="1.4" />
        </filter>
      </defs>
      <path d="M48.3 112h3.4l-.7 76-1 4-1-4z" fill={`url(#${needle})`} />
      <ellipse cx="50" cy="191.5" rx="3.2" ry="1.1" fill="#0b1a33" opacity=".35" />
      <path d="M28 103v6.5a22 7 0 0 0 44 0V103z" fill={`url(#${side})`} />
      <ellipse cx="50" cy="103" rx="22" ry="7" fill={`url(#${top})`} />
      <path
        d="M41.5 38c1.6 16 4.6 26 3 36-1.8 10-13 19-14.6 29h40.2c-1.6-10-12.8-19-14.6-29-1.6-10 1.4-20 3-36z"
        fill={`url(#${side})`}
      />
      <path d="M16 22v14a34 13 0 0 0 68 0V22z" fill={`url(#${side})`} />
      <ellipse cx="50" cy="22" rx="34" ry="13" fill={`url(#${top})`} />
      <ellipse cx="50" cy="22" rx="33" ry="12.3" fill="none" stroke="#fff" strokeOpacity=".28" strokeWidth=".8" />
      <ellipse cx="37" cy="17.5" rx="12" ry="4" fill="#fff" opacity=".7" filter={`url(#${blur})`} />
      <path
        d="M22 38c4 4.5 9.5 6.4 15 7"
        stroke="#fff"
        strokeOpacity=".35"
        strokeWidth="2"
        fill="none"
        strokeLinecap="round"
        filter={`url(#${blur})`}
      />
      <path d="M45 50c.8 8 1.6 14 .8 22" stroke="#fff" strokeOpacity=".45" strokeWidth="1.6" fill="none" strokeLinecap="round" />
    </svg>
  );
}

type PinMove = "idle" | "lift" | "stab";

// Pulling the pin: it lifts, the paper re-tears (onPull), and it stabs back in.
const LIFT_MS = 300;
const STAB_MS = 1280;
const DONE_MS = 1720;

export function FooterPin({ className, onPull }: { className?: string; onPull?: () => void }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const pinRef = useRef<HTMLButtonElement>(null);
  const [dropped, setDropped] = useState(false);
  const [move, setMove] = useState<PinMove>("idle");
  const busy = useRef(false);
  const timers = useRef<number[]>([]);

  useEffect(() => () => timers.current.forEach((timer) => window.clearTimeout(timer)), []);

  const pull = () => {
    if (busy.current || !dropped) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      onPull?.();
      return;
    }
    busy.current = true;
    setMove("lift");
    const later = (run: () => void, ms: number) => timers.current.push(window.setTimeout(run, ms));
    later(() => onPull?.(), LIFT_MS);
    later(() => setMove("stab"), STAB_MS);
    later(() => {
      setMove("idle");
      busy.current = false;
    }, DONE_MS);
  };

  // Drops in once the footer is on screen.
  useEffect(() => {
    const pin = pinRef.current;
    if (!pin || typeof IntersectionObserver === "undefined") {
      setDropped(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setDropped(true);
          observer.disconnect();
        }
      },
      { threshold: 0.3 }
    );
    observer.observe(pin);
    return () => observer.disconnect();
  }, []);

  // Leans towards the cursor anywhere over the footer.
  useEffect(() => {
    const pin = pinRef.current;
    const footer = pin?.closest("footer");
    if (!pin || !footer) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const lean = (event: PointerEvent) => {
      const box = footer.getBoundingClientRect();
      const tilt = Math.max(-9, Math.min(9, ((event.clientX - box.left) / box.width - 0.5) * 18));
      pin.style.setProperty("--tilt", `${tilt.toFixed(2)}deg`);
    };
    const settle = () => pin.style.setProperty("--tilt", "0deg");

    footer.addEventListener("pointermove", lean);
    footer.addEventListener("pointerleave", settle);
    return () => {
      footer.removeEventListener("pointermove", lean);
      footer.removeEventListener("pointerleave", settle);
    };
  }, []);

  return (
    <button
      ref={pinRef}
      type="button"
      onClick={pull}
      data-pin={move}
      aria-label="Pull the pin to tear a new edge"
      title="Pull the pin"
      className={`footer-pin ${dropped ? "is-dropped" : ""} ${className ?? ""}`}
    >
      <span className="footer-pin-shadow" aria-hidden="true" />
      <span className="footer-pin-tilt">
        <span className="footer-pin-drop">
          <span className="footer-pin-body">
            <PinDrawing id={id} />
          </span>
        </span>
      </span>
    </button>
  );
}
