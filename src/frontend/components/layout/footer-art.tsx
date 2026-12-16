"use client";

// Drawings for the footer: the torn edge of the teal sheet and the paper's
// grain, both in SVG, so no image files are needed. The pushpin is in
// footer-pin.tsx; pulling it re-tears the edge.

import { useEffect, useRef, useState } from "react";

const WIDTH = 1440;
const HEIGHT = 300;
// How far the tear sits below the top of the drawing at its middle and its sides.
const PEAK = 34;
const DROP = 210;

// The same "random" tear on every render, so the server and browser agree.
function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const archAt = (x: number) => PEAK + DROP * Math.abs((x - WIDTH / 2) / (WIDTH / 2)) ** 1.5;

function tearPoints(seed: number): [number, number][] {
  const random = seeded(seed);
  const points: [number, number][] = [];
  for (let x = 0; x < WIDTH; x += 9 + random() * 24) {
    // Now and then a deeper bite, like a fibre pulled away.
    const bite = random() < 0.12 ? random() * 16 : 0;
    points.push([x, archAt(x) + (random() - 0.5) * 12 + bite]);
  }
  points.push([WIDTH, archAt(WIDTH)]);
  return points;
}

export const FIRST_TEAR = 23;

type Flap = { x: number; y: number; wide: number; deep: number; lean: number };

const edgeD = (points: [number, number][]) =>
  points.map(([x, y], index) => `${index ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
const paperD = (edge: string) => `${edge} L${WIDTH} ${HEIGHT} L0 ${HEIGHT} Z`;

// Corners of the sheet that curled over as it tore, showing its pale back.
// The first tear keeps its original flaps; later tears vary them a little.
function flapsFor(seed: number): Flap[] {
  const random = seeded(seed * 7 + 1);
  const vary = (amount: number) => (seed === FIRST_TEAR ? 0 : (random() - 0.5) * amount);
  return [0.04, 0.21, 0.38, 0.66, 0.83, 0.97].map((share, index) => {
    const x = share * WIDTH + vary(50);
    return {
      x,
      y: archAt(x),
      wide: 38 + (index % 3) * 16 + vary(20),
      deep: 26 + (index % 2) * 22 + vary(24),
      lean: (index % 2 ? 14 : -10) + vary(16),
    };
  });
}

// A flap drawn `open` of the way out: 0 is folded flat, 1 fully curled.
function flapD({ x, y, wide, deep, lean }: Flap, open: number) {
  const half = (wide / 2) * Math.min(1, 0.4 + open * 0.6);
  return `M${(x - half).toFixed(1)} ${(y - 2).toFixed(1)} L${(x + half).toFixed(1)} ${(y + 3).toFixed(1)} L${(x + lean * open).toFixed(1)} ${(y + deep * open).toFixed(1)} Z`;
}

// A re-tear blends the old edge into the new one on a fine common grid, so
// every point has a partner, then settles on the new edge's exact shape.
const GRID = Array.from({ length: WIDTH / 6 + 1 }, (_, index) => index * 6);

function onGrid(points: [number, number][]): number[] {
  let at = 0;
  return GRID.map((x) => {
    while (at < points.length - 2 && points[at + 1][0] < x) at += 1;
    const [x0, y0] = points[at];
    const [x1, y1] = points[at + 1];
    return x1 === x0 ? y0 : y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  });
}

// Rips from the pin outwards: points near the middle move first.
const LAG = GRID.map((x) => 0.04 + 0.4 * Math.abs((x - WIDTH / 2) / (WIDTH / 2)));

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const easeInOut = (value: number) => {
  const t = clamp01(value);
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
};
// Overshoots a hair and settles, like paper springing back.
const easeTear = (value: number) => {
  const t = clamp01(value);
  if (t === 0 || t === 1) return t;
  return 1 + 1.9 * (t - 1) ** 3 + 0.9 * (t - 1) ** 2;
};

const RETEAR_MS = 1150;

export function TornEdge({ seed = FIRST_TEAR, className }: { seed?: number; className?: string }) {
  const paperRef = useRef<SVGPathElement>(null);
  const clipRef = useRef<SVGPathElement>(null);
  const shadowRef = useRef<SVGPathElement>(null);
  const rimRef = useRef<SVGPathElement>(null);
  const flapRefs = useRef<(SVGPathElement | null)[]>([]);
  const shown = useRef({ seed, ys: onGrid(tearPoints(seed)), flaps: flapsFor(seed) });

  const first = tearPoints(seed);
  const [firstEdge] = useState(() => edgeD(first));
  const [firstFlaps] = useState(() => flapsFor(seed).map((flap) => flapD(flap, 1)));

  useEffect(() => {
    if (seed === shown.current.seed) return;
    const from = shown.current;
    const points = tearPoints(seed);
    const to = { seed, ys: onGrid(points), flaps: flapsFor(seed) };
    shown.current = to;

    const draw = (edge: string, flaps: Flap[], open: number) => {
      paperRef.current?.setAttribute("d", paperD(edge));
      clipRef.current?.setAttribute("d", paperD(edge));
      shadowRef.current?.setAttribute("d", edge);
      rimRef.current?.setAttribute("d", edge);
      flaps.forEach((flap, index) => flapRefs.current[index]?.setAttribute("d", flapD(flap, open)));
    };
    const settle = () => draw(edgeD(points), to.flaps, 1);

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      settle();
      return;
    }

    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = (now - start) / RETEAR_MS;
      if (t >= 1) {
        settle();
        return;
      }
      const ys = GRID.map((_, index) => {
        const a = from.ys[index];
        return a + (to.ys[index] - a) * easeInOut((t - LAG[index] * 0.6) / 0.6);
      });
      const edge = edgeD(GRID.map((x, index) => [x, ys[index]]));
      // The old flaps fold away, then the new ones curl out.
      if (t < 0.45) draw(edge, from.flaps, 1 - easeInOut(t / 0.35));
      else draw(edge, to.flaps, easeTear((t - 0.5) / 0.5));
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [seed]);

  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id="footer-flap" x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#c9d3d6" />
        </linearGradient>
        <filter id="footer-tear-shadow" x="-5%" y="-50%" width="110%" height="200%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
        <clipPath id="footer-paper-clip">
          <path ref={clipRef} d={paperD(firstEdge)} />
        </clipPath>
      </defs>

      <path ref={paperRef} d={paperD(firstEdge)} fill="var(--color-cream)" />
      {/* The sheet's shadow falling on the paper just below the tear. */}
      <g clipPath="url(#footer-paper-clip)">
        <path
          ref={shadowRef}
          d={firstEdge}
          transform="translate(0 5)"
          fill="none"
          stroke="var(--color-ink)"
          strokeOpacity="0.22"
          strokeWidth="9"
          filter="url(#footer-tear-shadow)"
        />
      </g>
      {/* The torn fibres: the white core of the sheet along its edge. */}
      <path
        ref={rimRef}
        d={firstEdge}
        fill="none"
        stroke="#ffffff"
        strokeWidth="3.5"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      {/* On a phone the drawing is squeezed, and the flaps look like icicles. */}
      <g className="max-md:hidden">
        {firstFlaps.map((flap, index) => (
          <path
            key={index}
            ref={(element) => {
              flapRefs.current[index] = element;
            }}
            d={flap}
            fill="url(#footer-flap)"
            stroke="#ffffff"
            strokeWidth="1"
          />
        ))}
      </g>
    </svg>
  );
}

// Fine paper grain over a surface, drawn with SVG noise.
const NOISE =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

export function Grain({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 ${className ?? ""}`}
      style={{ backgroundImage: NOISE }}
    />
  );
}
