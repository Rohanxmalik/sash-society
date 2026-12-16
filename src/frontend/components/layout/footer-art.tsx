// Drawings for the footer: the torn edge of the teal sheet, the paper's grain
// and the pushpin. Everything is drawn in SVG, so no image files are needed.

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

const POINTS = tearPoints(23);
const EDGE = POINTS.map(([x, y], index) => `${index ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
const PAPER = `${EDGE} L${WIDTH} ${HEIGHT} L0 ${HEIGHT} Z`;

// Corners of the sheet that curled over as it tore, showing its pale back.
const FLAPS = [0.04, 0.21, 0.38, 0.66, 0.83, 0.97].map((share, index) => {
  const x = share * WIDTH;
  const y = archAt(x);
  const wide = 38 + (index % 3) * 16;
  const deep = 26 + (index % 2) * 22;
  const lean = index % 2 ? 14 : -10;
  return `M${(x - wide / 2).toFixed(1)} ${(y - 2).toFixed(1)} L${(x + wide / 2).toFixed(1)} ${(y + 3).toFixed(1)} L${(x + lean).toFixed(1)} ${(y + deep).toFixed(1)} Z`;
});

export function TornEdge({ className }: { className?: string }) {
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
          <path d={PAPER} />
        </clipPath>
      </defs>

      <path d={PAPER} fill="var(--color-cream)" />
      {/* The sheet's shadow falling on the paper just below the tear. */}
      <g clipPath="url(#footer-paper-clip)">
        <path
          d={EDGE}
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
        d={EDGE}
        fill="none"
        stroke="#ffffff"
        strokeWidth="3.5"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      {/* On a phone the drawing is squeezed, and the flaps look like icicles. */}
      <g className="max-md:hidden">
        {FLAPS.map((flap) => (
          <path key={flap} d={flap} fill="url(#footer-flap)" stroke="#ffffff" strokeWidth="1" />
        ))}
      </g>
    </svg>
  );
}

export function Pushpin({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 140" aria-hidden="true" className={className}>
      <defs>
        <radialGradient id="pin-head" cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" stopColor="var(--color-brand-gold-light)" />
          <stop offset="0.45" stopColor="var(--color-brand-gold)" />
          <stop offset="1" stopColor="var(--color-brand-gold-dark)" />
        </radialGradient>
        <linearGradient id="pin-body" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="var(--color-brand-gold-dark)" />
          <stop offset="0.4" stopColor="var(--color-brand-gold)" />
          <stop offset="1" stopColor="#b89000" />
        </linearGradient>
        <filter id="pin-shadow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
      </defs>
      {/* Shadow cast down and to the left on the paper. */}
      <path
        d="M58 128 L14 112 Q8 108 16 106 L60 118 Z"
        fill="var(--color-ink)"
        opacity="0.28"
        filter="url(#pin-shadow)"
      />
      {/* Needle */}
      <path d="M59 92 L61 92 L60.4 130 L59.6 130 Z" fill="#9aa5ab" />
      {/* Body: a waist between the head and the collar. */}
      <path
        d="M44 30 Q52 52 50 64 Q44 76 40 84 L80 84 Q76 76 70 64 Q68 52 76 30 Z"
        fill="url(#pin-body)"
      />
      <ellipse cx="60" cy="86" rx="20" ry="6" fill="var(--color-brand-gold-dark)" />
      <ellipse cx="60" cy="84" rx="20" ry="6" fill="url(#pin-head)" />
      {/* Head */}
      <ellipse cx="60" cy="30" rx="24" ry="9" fill="var(--color-brand-gold-dark)" />
      <ellipse cx="60" cy="26" rx="24" ry="9" fill="url(#pin-head)" />
      <ellipse cx="52" cy="23.5" rx="8" ry="2.6" fill="#ffffff" opacity="0.7" />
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
