/**
 * The Draw relay canvas. The drawer draws with a finger; every ~60 ms the new
 * part of the line is sent as a small stroke. Everyone else receives strokes
 * as separate messages (not in the normal state), so drawing stays smooth.
 * Coordinates are 0–1000 on both axes, whatever the screen size.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { Stroke } from "../../../shared/types";

export const PALETTE = ["#2b2140", "#ff6b8b", "#ffc94a", "#5fe3b5", "#7cc4ff", "#ff9f5a", "#9b6bff", "#fff4d9"];
export const WIDTHS = [6, 14, 34];
const PAPER = "#fff4d9";

function paint(ctx: CanvasRenderingContext2D, stroke: Stroke, scale: number) {
  const p = stroke.p;
  ctx.strokeStyle = PALETTE[stroke.c] ?? PALETTE[0];
  ctx.lineWidth = (WIDTHS[stroke.w] ?? WIDTHS[1]) * scale;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(p[0] * scale, p[1] * scale);
  if (p.length === 2) ctx.lineTo(p[0] * scale + 0.1, p[1] * scale);
  for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i] * scale, p[i + 1] * scale);
  ctx.stroke();
}

export function DrawCanvas({
  strokes,
  canDraw,
  color,
  width,
  onStroke,
}: {
  strokes: Stroke[];
  canDraw: boolean;
  color: number;
  width: number;
  onStroke: (s: Stroke) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState(0);
  const painted = useRef(0); // how many strokes are on the canvas
  const pending = useRef<number[]>([]);
  const last = useRef<[number, number] | null>(null);
  const sentAny = useRef(false); // has this line sent anything yet (a single tap draws a dot)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  // Match the canvas to its on-screen size (sharp on high-density screens).
  useEffect(() => {
    const canvas = canvasRef.current!;
    const resize = () => setSize(canvas.clientWidth);
    resize();
    const obs = new ResizeObserver(resize);
    obs.observe(canvas);
    return () => obs.disconnect();
  }, []);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !size) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const scale = (size * dpr) / 1000;
    for (const s of strokes) paint(ctx, s, scale);
    painted.current = strokes.length;
  }, [size, strokes]);

  // New strokes are painted on top; a shorter list (cleared canvas) repaints everything.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !size) return;
    if (strokes.length < painted.current || canvas.width !== Math.round(size * (window.devicePixelRatio || 1))) {
      redraw();
      return;
    }
    const ctx = canvas.getContext("2d")!;
    const scale = canvas.width / 1000;
    for (let i = painted.current; i < strokes.length; i++) paint(ctx, strokes[i], scale);
    painted.current = strokes.length;
  }, [strokes, size, redraw]);

  const point = (e: React.PointerEvent): [number, number] => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return [
      Math.round(Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)) * 1000),
      Math.round(Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)) * 1000),
    ];
  };

  const flush = () => {
    if (pending.current.length < 2) return;
    const p = pending.current;
    onStroke({ c: color, w: width, p });
    sentAny.current = true;
    // The next piece starts where this one ended, so the line looks continuous.
    pending.current = p.slice(-2);
  };

  const stop = () => {
    if (pending.current.length >= 4 || (pending.current.length === 2 && !sentAny.current)) flush();
    pending.current = [];
    last.current = null;
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  };

  return (
    <canvas
      ref={canvasRef}
      className={`draw-canvas${canDraw ? " can-draw" : ""}`}
      onPointerDown={(e) => {
        if (!canDraw) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        const [x, y] = point(e);
        pending.current = [x, y];
        last.current = [x, y];
        sentAny.current = false;
        timer.current = setInterval(() => {
          if (pending.current.length >= 4) flush();
        }, 60);
      }}
      onPointerMove={(e) => {
        if (!canDraw || !last.current) return;
        const [x, y] = point(e);
        if (Math.abs(x - last.current[0]) + Math.abs(y - last.current[1]) < 4) return;
        pending.current.push(x, y);
        last.current = [x, y];
        if (pending.current.length >= 600) flush();
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
    />
  );
}
