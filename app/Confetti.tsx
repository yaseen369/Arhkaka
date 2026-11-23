import { useEffect, useRef } from "react";

const COLORS = ["#ffc94a", "#ff6b8b", "#5fe3b5", "#7cc4ff", "#c59bff", "#ff9f5a", "#fff4d9"];

interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  w: number;
  h: number;
  color: string;
  life: number;
}

/**
 * A full-screen layer that throws confetti when `confetti()` in fx.ts is
 * called. It draws nothing (and costs nothing) the rest of the time.
 */
export function Confetti() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let pieces: Piece[] = [];
    let frame = 0;

    const draw = () => {
      const c = canvas.current;
      const g = c?.getContext("2d");
      if (!c || !g) return;
      g.clearRect(0, 0, c.width, c.height);
      const dpr = window.devicePixelRatio || 1;
      pieces = pieces.filter((p) => p.life > 0 && p.y < c.height / dpr + 40);
      for (const p of pieces) {
        p.vy += 0.18;
        p.vx *= 0.99;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vr;
        p.life -= 1;
        g.save();
        g.scale(dpr, dpr);
        g.translate(p.x, p.y);
        g.rotate(p.rot);
        g.globalAlpha = Math.min(1, p.life / 40);
        g.fillStyle = p.color;
        g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.rot * 1.7)) + 1);
        g.restore();
      }
      frame = pieces.length ? requestAnimationFrame(draw) : 0;
    };

    const burst = (e: Event) => {
      const c = canvas.current;
      if (!c) return;
      const dpr = window.devicePixelRatio || 1;
      c.width = window.innerWidth * dpr;
      c.height = window.innerHeight * dpr;
      const power = (e as CustomEvent<{ power: number }>).detail?.power ?? 1;
      const n = Math.round(90 * power);
      const w = window.innerWidth;
      const h = window.innerHeight;
      for (let i = 0; i < n; i++) {
        // Two cannons from the bottom corners, aiming up and inwards.
        const left = i % 2 === 0;
        pieces.push({
          x: left ? -10 : w + 10,
          y: h * 0.75,
          vx: (left ? 1 : -1) * (4 + Math.random() * 7),
          vy: -(9 + Math.random() * 9),
          rot: Math.random() * Math.PI,
          vr: (Math.random() - 0.5) * 0.3,
          w: 6 + Math.random() * 6,
          h: 8 + Math.random() * 8,
          color: COLORS[i % COLORS.length],
          life: 150 + Math.random() * 60,
        });
      }
      if (!frame) frame = requestAnimationFrame(draw);
    };

    window.addEventListener("sahra:confetti", burst);
    return () => {
      window.removeEventListener("sahra:confetti", burst);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return <canvas ref={canvas} className="confetti" aria-hidden="true" />;
}
