/**
 * The background world of each game: drawn once behind the screen, fixed
 * while the page scrolls. Pure decoration (hidden from screen readers), kept
 * to a few flat shapes so it stays light on old phones.
 *
 * Each game also has its own colours, type and materials in themes.css; the
 * scene is the part that can't be done with colours alone (a moon, curtains,
 * hazard stripes...).
 */
import type { ReactElement } from "react";
import { createPortal } from "react-dom";
import type { GameId } from "../shared/types";

function Stars({ n = 40, seed = 7, h = 60 }: { n?: number; seed?: number; h?: number }) {
  // Same stars every time (a tiny pseudo-random sequence), so they don't jump between screens.
  let s = seed;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  return (
    <g className="sc-stars">
      {Array.from({ length: n }, (_, i) => (
        <circle key={i} cx={rnd() * 400} cy={rnd() * h * 8} r={rnd() < 0.15 ? 1.6 : 0.9} opacity={0.35 + rnd() * 0.6} />
      ))}
    </g>
  );
}

/** Imposter: a theatre stage. Velvet curtains, gold trim, one spotlight. */
function Masquerade() {
  const folds = (x0: number, dir: 1 | -1) =>
    Array.from({ length: 5 }, (_, i) => {
      const x = x0 + dir * i * 16;
      return <path key={i} d={`M${x} 0 C ${x + dir * 6} 300, ${x - dir * 10} 520, ${x + dir * (4 + i * 3)} 860`} className="sc-fold" />;
    });
  return (
    <svg className="scene-art" viewBox="0 0 400 860" preserveAspectRatio="xMidYMin slice">
      <defs>
        <radialGradient id="sc-spot" cx="50%" cy="0%" r="75%">
          <stop offset="0" stopColor="#ffe7b0" stopOpacity="0.32" />
          <stop offset="0.55" stopColor="#ffd27a" stopOpacity="0.07" />
          <stop offset="1" stopColor="#ffd27a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="sc-velvet-l" x1="0" x2="1">
          <stop offset="0" stopColor="#5a0d1f" />
          <stop offset="0.5" stopColor="#8a1730" />
          <stop offset="1" stopColor="#3b0614" />
        </linearGradient>
        <linearGradient id="sc-velvet-r" x1="1" x2="0">
          <stop offset="0" stopColor="#5a0d1f" />
          <stop offset="0.5" stopColor="#8a1730" />
          <stop offset="1" stopColor="#3b0614" />
        </linearGradient>
      </defs>
      <path d="M200 0 L60 860 L340 860 Z" fill="url(#sc-spot)" />
      <path d="M0 0 H70 C 60 200, 40 420, 24 860 H0 Z" fill="url(#sc-velvet-l)" />
      <path d="M400 0 H330 C 340 200, 360 420, 376 860 H400 Z" fill="url(#sc-velvet-r)" />
      <g className="sc-folds">
        {folds(6, 1)}
        {folds(394, -1)}
      </g>
      <path d="M0 0 H400 V34 Q 350 54 300 34 Q 250 54 200 34 Q 150 54 100 34 Q 50 54 0 34 Z" fill="#6d1126" />
      <path d="M0 34 Q 50 54 100 34 Q 150 54 200 34 Q 250 54 300 34 Q 350 54 400 34" fill="none" stroke="#d9a441" strokeWidth="3" />
      {[50, 150, 250, 350].map((x) => (
        <g key={x} transform={`translate(${x} 47)`}>
          <path d="M0 0 v10" stroke="#d9a441" strokeWidth="2" />
          <circle cy="14" r="4" fill="#d9a441" />
        </g>
      ))}
    </svg>
  );
}

/** Know your friends: a cork board with tape and pins. */
function Corkboard() {
  return (
    <svg className="scene-art" viewBox="0 0 400 860" preserveAspectRatio="xMidYMin slice">
      <rect x="-20" y="64" width="70" height="20" rx="2" transform="rotate(-24 15 74)" fill="#f2c94c" opacity="0.75" />
      <rect x="352" y="40" width="80" height="20" rx="2" transform="rotate(28 392 50)" fill="#7fd1c7" opacity="0.7" />
      <rect x="-30" y="760" width="90" height="22" rx="2" transform="rotate(18 15 771)" fill="#f59ab5" opacity="0.65" />
      <circle cx="372" cy="700" r="7" fill="#e2483d" />
      <circle cx="370" cy="698" r="2.4" fill="#fff" opacity="0.6" />
      <circle cx="30" cy="420" r="6" fill="#3d7be2" />
      <circle cx="28" cy="418" r="2" fill="#fff" opacity="0.6" />
    </svg>
  );
}

/** Bluff trivia: an old newsroom desk. Coffee ring, a pen, scraps of print. */
function Newsroom() {
  return (
    <svg className="scene-art" viewBox="0 0 400 860" preserveAspectRatio="xMidYMax slice">
      <circle cx="340" cy="790" r="44" fill="none" stroke="#6b4423" strokeWidth="7" opacity="0.35" />
      <circle cx="340" cy="790" r="36" fill="none" stroke="#6b4423" strokeWidth="2" opacity="0.2" />
      <g transform="rotate(-32 60 760)" opacity="0.8">
        <rect x="20" y="752" width="110" height="14" rx="7" fill="#1b1a1f" />
        <rect x="104" y="752" width="20" height="14" fill="#c9a24a" />
        <path d="M130 752 l18 7 l-18 7 z" fill="#c9a24a" />
      </g>
    </svg>
  );
}

/** Categories race: a school chalkboard. */
function Chalkboard() {
  return (
    <svg className="scene-art" viewBox="0 0 400 860" preserveAspectRatio="xMidYMax slice">
      <g className="sc-chalk" fill="none" strokeWidth="2.5" strokeLinecap="round">
        <path d="M24 700 q 20 -30 40 0 t 40 0" />
        <path d="M300 760 l 20 -26 l 20 26 M 308 750 h 24" />
        <path d="M340 680 c 10 -14 30 -14 30 4 c 0 14 -22 16 -26 30" />
        <circle cx="70" cy="790" r="16" />
      </g>
      <rect x="0" y="842" width="400" height="18" fill="#7a5233" />
      <rect x="40" y="832" width="46" height="10" rx="3" fill="#f2efe6" />
      <rect x="110" y="834" width="30" height="8" rx="3" fill="#f6d55c" />
      <rect x="290" y="828" width="60" height="14" rx="3" fill="#4a3a2a" />
      <rect x="290" y="828" width="60" height="5" rx="2" fill="#9c8f7a" />
    </svg>
  );
}

/** Word bomb: a defusing kit. Hazard stripes top and bottom (in themes.css), rivets. */
function Hazard() {
  const rivet = (x: string, y: string, k: string) => (
    <svg key={k} className="sc-rivet" style={{ insetInlineStart: x, top: y }} width="12" height="12" viewBox="0 0 12 12">
      <circle cx="6" cy="6" r="5" fill="#3a3f46" />
      <circle cx="5" cy="5" r="2" fill="#7d858f" />
    </svg>
  );
  return <>{[rivet("10px", "26px", "a"), rivet("calc(100% - 22px)", "26px", "b"), rivet("10px", "calc(100% - 38px)", "c"), rivet("calc(100% - 22px)", "calc(100% - 38px)", "d")]}</>;
}

/** Werewolf: a village under the moon (night) or at a red dawn (day). */
function Village({ phase }: { phase?: string }) {
  const day = phase === "day" || phase === "results";
  const trees = (y: number, scale: number, n: number, off: number) =>
    Array.from({ length: n }, (_, i) => {
      const x = off + i * (400 / (n - 1));
      const h = (70 + ((i * 37) % 40)) * scale;
      return <path key={i} d={`M${x} ${y - h} l ${h * 0.32} ${h * 0.7} h ${-h * 0.12} l ${h * 0.2} ${h * 0.3} h ${-h * 0.8} l ${h * 0.2} ${-h * 0.3} h ${-h * 0.12} z`} />;
    });
  return (
    <svg className="scene-art" viewBox="0 0 400 860" preserveAspectRatio="xMidYMax slice">
      <defs>
        <radialGradient id="sc-moon" cx="50%" cy="50%" r="50%">
          <stop offset="0.55" stopColor={day ? "#ffb36b" : "#f4f1e1"} />
          <stop offset="0.62" stopColor={day ? "#ff8a4c" : "#e9e5cf"} stopOpacity="0.5" />
          <stop offset="1" stopColor={day ? "#ff7a3c" : "#cfd7ff"} stopOpacity="0" />
        </radialGradient>
      </defs>
      {!day && <Stars n={46} seed={11} h={50} />}
      <circle cx={day ? 120 : 352} cy={day ? 560 : 58} r={day ? 120 : 84} fill="url(#sc-moon)" opacity={day ? 1 : 0.85} />
      {!day && (
        <g fill="#d8d3bc" opacity="0.3">
          <circle cx="340" cy="50" r="6" />
          <circle cx="364" cy="68" r="4" />
          <circle cx="350" cy="72" r="3" />
        </g>
      )}
      <g className="sc-far" fill={day ? "#3a1420" : "#101a33"}>
        {trees(760, 0.9, 9, -10)}
      </g>
      <g fill={day ? "#4b1b25" : "#141f3d"}>
        <path d="M150 760 v-46 l 30 -24 l 30 24 v 46 z" />
        <rect x="170" y="730" width="12" height="16" fill={day ? "#ffb36b" : "#ffd27a"} opacity="0.85" />
        <path d="M232 760 v-34 l 22 -18 l 22 18 v 34 z" />
        <rect x="248" y="738" width="9" height="12" fill={day ? "#ffb36b" : "#ffd27a"} opacity="0.7" />
      </g>
      <g className="sc-near" fill={day ? "#1c0a10" : "#070b18"}>
        {trees(860, 1.35, 7, -30)}
        <rect x="0" y="830" width="400" height="30" />
      </g>
      <rect className="sc-mist" x="0" y="700" width="400" height="120" />
    </svg>
  );
}

/** Spymasters: a field agent's desk at night. A map grid, a lamp's pool of light. */
function AgentDesk() {
  return (
    <svg className="scene-art" viewBox="0 0 400 860" preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id="sc-lamp" cx="85%" cy="0%" r="80%">
          <stop offset="0" stopColor="#ffd998" stopOpacity="0.22" />
          <stop offset="1" stopColor="#ffd998" stopOpacity="0" />
        </radialGradient>
        <pattern id="sc-grid" width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M40 0 H0 V40" fill="none" stroke="#8fb3c9" strokeWidth="0.6" opacity="0.22" />
        </pattern>
      </defs>
      <rect width="400" height="860" fill="url(#sc-grid)" />
      <g fill="none" stroke="#8fb3c9" strokeWidth="1" opacity="0.18">
        <path d="M30 600 c 40 -30 80 -10 110 -40 s 60 -30 90 0 s 70 20 140 -20" />
        <path d="M10 680 c 50 10 90 -20 140 0 s 80 30 140 0" />
        <circle cx="236" cy="560" r="16" />
        <path d="M236 540 v40 M216 560 h40" />
      </g>
      <rect width="400" height="860" fill="url(#sc-lamp)" />
    </svg>
  );
}

/** Same wavelength: an old radio. Walnut wood and a speaker grille. */
function Radio() {
  return (
    <svg className="scene-art" viewBox="0 0 400 860" preserveAspectRatio="xMidYMax slice">
      <defs>
        <pattern id="sc-grille" width="12" height="12" patternUnits="userSpaceOnUse">
          <circle cx="6" cy="6" r="2.2" fill="#0d0805" opacity="0.55" />
        </pattern>
      </defs>
      <rect x="18" y="740" width="364" height="100" rx="18" fill="#3b2414" />
      <rect x="26" y="748" width="348" height="84" rx="14" fill="url(#sc-grille)" />
      <rect x="18" y="740" width="364" height="100" rx="18" fill="none" stroke="#c99a4b" strokeWidth="2" opacity="0.6" />
    </svg>
  );
}

/** Forbidden words: a quiz show stage with marquee bulbs. */
function QuizStage() {
  return (
    <svg className="scene-art" viewBox="0 0 400 860" preserveAspectRatio="xMidYMin slice">
      <defs>
        <linearGradient id="sc-beam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ff4d6d" stopOpacity="0.3" />
          <stop offset="1" stopColor="#ff4d6d" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d="M40 0 L -60 700 L 140 700 Z" fill="url(#sc-beam)" className="sc-beam" />
      <path d="M360 0 L 260 700 L 460 700 Z" fill="url(#sc-beam)" className="sc-beam sc-beam-2" />
      {Array.from({ length: 17 }, (_, i) => (
        <circle key={i} className="sc-bulb" cx={12 + i * 23.5} cy="12" r="5" style={{ animationDelay: `${(i % 4) * 0.25}s` }} />
      ))}
    </svg>
  );
}

/** Act it out: a silent film. Sprocket holes down both sides. */
function FilmReel() {
  const holes = (x: number) =>
    Array.from({ length: 30 }, (_, i) => <rect key={i} x={x} y={8 + i * 29} width="12" height="16" rx="3" />);
  return (
    <svg className="scene-art" viewBox="0 0 400 860" preserveAspectRatio="xMidYMid slice">
      <rect x="0" y="0" width="26" height="860" fill="#0a0a0a" />
      <rect x="374" y="0" width="26" height="860" fill="#0a0a0a" />
      <g fill="#e9e2cf" opacity="0.8">
        {holes(7)}
        {holes(381)}
      </g>
    </svg>
  );
}

/** Draw relay: a sketchbook. Crayon scribbles in the corners. */
function Sketchbook() {
  return (
    <svg className="scene-art" viewBox="0 0 400 860" preserveAspectRatio="xMidYMid slice">
      <g fill="none" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" opacity="0.3">
        <path d="M-30 470 c 20 -30 34 6 48 -14" stroke="#ff7a59" />
        <path d="M384 420 l 10 22 l 24 3 l -18 16 l 5 24 l -21 -12 l -21 12 l 5 -24 l -18 -16 l 24 -3 z" stroke="#ffcf3f" />
        <path d="M20 780 q 30 -40 60 0 t 60 0" stroke="#4cc3ff" />
        <circle cx="352" cy="780" r="26" stroke="#7bd88f" />
        <path d="M340 776 h 0.1 M 364 776 h 0.1 M 340 790 q 12 10 24 0" stroke="#7bd88f" />
      </g>
    </svg>
  );
}

/** Group feud: a TV game show. Light rays from behind the board. */
function GameShow() {
  return (
    <svg className="scene-art" viewBox="0 0 400 860" preserveAspectRatio="xMidYMin slice">
      <defs>
        <radialGradient id="sc-glow" cx="50%" cy="0%" r="70%">
          <stop offset="0" stopColor="#4fb3ff" stopOpacity="0.45" />
          <stop offset="1" stopColor="#4fb3ff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="400" height="860" fill="url(#sc-glow)" />
      <g className="sc-rays" fill="#ffffff" opacity="0.05">
        {Array.from({ length: 12 }, (_, i) => (
          <path key={i} d="M200 -40 L 170 900 L 230 900 Z" transform={`rotate(${-66 + i * 12} 200 -40)`} />
        ))}
      </g>
      {Array.from({ length: 17 }, (_, i) => (
        <circle key={i} className="sc-bulb" cx={12 + i * 23.5} cy="10" r="4.5" style={{ animationDelay: `${(i % 3) * 0.3}s` }} />
      ))}
    </svg>
  );
}

/** Every game's scene art (exported for the preview images in scripts/). */
export const SCENES: Partial<Record<GameId, (p: { phase?: string }) => ReactElement>> = {
  imposter: Masquerade,
  friends: Corkboard,
  bluff: Newsroom,
  categories: Chalkboard,
  bomb: Hazard,
  werewolf: Village,
  spies: AgentDesk,
  wave: Radio,
  taboo: QuizStage,
  charades: FilmReel,
  draw: Sketchbook,
  feud: GameShow,
};

export function Scene({ id, phase }: { id: GameId; phase?: string }) {
  const Art = SCENES[id];
  if (!Art || typeof document === "undefined") return null;
  // Straight into <body>: a moving parent (screen animations) would drag a fixed layer with it.
  return createPortal(
    <div className={`scene scene-${id}`} aria-hidden="true">
      <Art phase={phase} />
    </div>,
    document.body,
  );
}

/** The home screen and lobby: a Sudanese courtyard at night. */
export function NightCourtyard() {
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="scene scene-home" aria-hidden="true">
      {/* One courtyard on a phone; on a wide screen the street goes on both ways. */}
      <div className="sc-row">
        {[-3, -2, -1, 0, 1, 2, 3].map((i) => (
          <CourtyardArt key={i} className={i === 0 ? "sc-mid" : i % 2 ? "sc-flip" : ""} />
        ))}
      </div>
      <CourtyardMoon />
    </div>,
    document.body,
  );
}

/* The moon hangs from the top of the screen, so a wide or short screen never crops it. */
function CourtyardMoon() {
  return (
    <svg className="sc-moon-top" viewBox="0 0 120 120" width="120" height="120">
      <defs>
        <radialGradient id="sc-hmoon" cx="50%" cy="50%" r="50%">
          <stop offset="0.45" stopColor="#ffe9b0" stopOpacity="0.32" />
          <stop offset="1" stopColor="#ffe9b0" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="60" cy="60" r="54" fill="url(#sc-hmoon)" />
      <path d="M60 36 a 24 24 0 1 0 18 40 a 20 20 0 1 1 -18 -40 z" fill="#ffe9b0" />
    </svg>
  );
}

export function CourtyardArt({ className = "" }: { className?: string }) {
  return (
      <svg className={`scene-art ${className}`} viewBox="0 0 400 860" preserveAspectRatio="xMidYMax meet">
        <Stars n={60} seed={3} h={60} />
        {/* courtyard lights strung between the houses */}
        <path className="sc-wire" d="M70 664 Q 200 712 330 676" fill="none" strokeWidth="1.5" />
        {[96, 136, 176, 216, 256, 296].map((x, i) => {
          const tt = (x - 70) / 260;
          const y = (1 - tt) * (1 - tt) * 664 + 2 * (1 - tt) * tt * 712 + tt * tt * 676 + 2;
          return (
            <g key={x} className="sc-lantern" style={{ animationDelay: `${i * 0.4}s` }}>
              <path className="sc-wire" d={`M${x} ${y - 4} v 4`} strokeWidth="1.5" />
              <rect x={x - 5} y={y} width="10" height="13" rx="4" fill={i % 2 ? "#ffc94a" : "#ff8f6b"} />
            </g>
          );
        })}
        {/* houses, dome, palms */}
        <g className="sc-houses">
          <path d="M0 860 V 720 h 90 v -30 h 70 v 40 h 40 v 160 z" />
          <path d="M190 860 V 700 h 50 v -16 a 34 34 0 0 1 68 0 v 16 h 30 v 160 z" />
          <rect x="268" y="640" width="12" height="20" />
          <path d="M330 860 V 740 h 80 v 120 z" />
          <path d="M60 860 c 6 -80 4 -150 -4 -210 l 6 0 c 10 60 12 130 6 210 z" />
          <path d="M59 652 c -30 -10 -50 4 -62 20 c 24 -16 44 -14 62 -12 c -18 -18 -40 -26 -64 -20 c 30 -6 50 2 66 14 c -4 -24 -18 -40 -38 -48 c 26 4 40 22 44 44 c 10 -22 28 -34 52 -34 c -22 8 -36 24 -46 44 c 22 -12 46 -12 64 0 c -24 -6 -44 0 -62 10 z" />
        </g>
        <g className="sc-windows">
          <rect x="110" y="740" width="10" height="14" rx="2" />
          <rect x="230" y="730" width="10" height="14" rx="2" />
          <rect x="356" y="770" width="10" height="14" rx="2" />
        </g>
      </svg>
  );
}
