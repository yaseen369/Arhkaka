import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import qrcode from "qrcode-generator";
import type { PublicPlayer } from "../shared/types";
import { sfx, useChange } from "./fx";

const AVATAR_COLORS = ["#FFC94A", "#FF6B8B", "#5FE3B5", "#7CC4FF", "#C59BFF", "#FF9F5A", "#F7E36B", "#6FE0E8"];

function colorFor(id: string): string {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

export function Avatar({ player, size = 36 }: { player: Pick<PublicPlayer, "id" | "name" | "avatar">; size?: number }) {
  const initial = Array.from(player.name.trim())[0] ?? "?";
  const [broken, setBroken] = useState(false);
  if (player.avatar && !broken) {
    return (
      <img
        className="avatar avatar-img"
        src={player.avatar}
        alt=""
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setBroken(true)}
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className="avatar"
      style={{ background: colorFor(player.id), width: size, height: size, fontSize: size * 0.46 }}
      aria-hidden="true"
    >
      {initial}
    </span>
  );
}

/** Countdown bar driven by the server's deadline, corrected for clock differences. */
export function Countdown({ deadline, offset }: { deadline: number | null; offset: number }) {
  const [now, setNow] = useState(() => Date.now() + offset);
  const total = useRef<number | null>(null);

  useEffect(() => {
    total.current = deadline ? Math.max(1, deadline - (Date.now() + offset)) : null;
  }, [deadline]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!deadline) return;
    const id = setInterval(() => setNow(Date.now() + offset), 200);
    return () => clearInterval(id);
  }, [deadline, offset]);

  const left = deadline ? Math.max(0, deadline - now) : 0;
  const seconds = Math.ceil(left / 1000);
  useChange(seconds, (s) => {
    if (deadline && s > 0 && s <= 3) sfx.tick();
  });
  if (!deadline) return null;
  const fraction = total.current ? Math.min(1, left / total.current) : 1;
  return (
    <div className={`countdown${seconds <= 5 ? " urgent" : ""}`} role="timer" aria-live="off">
      <div className="countdown-track">
        <div className="countdown-fill" style={{ transform: `scaleX(${fraction})` }} />
      </div>
      <span key={seconds <= 5 ? seconds : "n"} className="countdown-num">
        {seconds}
      </span>
    </div>
  );
}

/**
 * The secret card. Press and hold to see what's on it; let go to hide it again,
 * so people sitting next to you can't read your screen.
 */
export function SecretCard({
  front,
  hint,
  small = false,
  tone = "word",
}: {
  front: ReactNode;
  hint: string;
  small?: boolean;
  tone?: "word" | "imposter";
}) {
  const [shown, setShown] = useState(false);
  const show = () => setShown(true);
  const hide = () => setShown(false);
  return (
    <button
      type="button"
      className={`secret-card${shown ? " is-shown" : ""}${small ? " is-small" : ""} tone-${tone}`}
      onPointerDown={show}
      onPointerUp={hide}
      onPointerLeave={hide}
      onPointerCancel={hide}
      onKeyDown={(e) => (e.key === " " || e.key === "Enter") && show()}
      onKeyUp={hide}
      onBlur={hide}
      onContextMenu={(e) => e.preventDefault()}
      aria-label={hint}
    >
      <span className="secret-inner">
        <span className="secret-back">
          <span className="secret-back-pattern" aria-hidden="true" />
          <span className="secret-hint">{hint}</span>
        </span>
        <span className="secret-front" aria-live="polite">
          {shown ? front : null}
        </span>
      </span>
    </button>
  );
}

export function Toast({ message, onDone }: { message: string | null; onDone: () => void }) {
  useEffect(() => {
    if (!message) return;
    const id = setTimeout(onDone, 3500);
    return () => clearTimeout(id);
  }, [message, onDone]);
  if (!message) return null;
  return (
    <div className="toast" role="status">
      {message}
    </div>
  );
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  disabled,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          className={o.value === value ? "is-on" : ""}
          disabled={disabled}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function nameOf(players: PublicPlayer[], id: string | null | undefined): string {
  return players.find((p) => p.id === id)?.name ?? "?";
}

/** A QR code as a crisp SVG (dark squares on white, with the quiet border scanners need). */
export function QrCode({ text, label }: { text: string; label: string }) {
  const path = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    let d = "";
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + 4} ${r + 4}h1v1h-1z`;
    return { d, size: n + 8 };
  }, [text]);
  return (
    <svg className="qr" viewBox={`0 0 ${path.size} ${path.size}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect width={path.size} height={path.size} fill="#fff" />
      <path d={path.d} fill="#111" />
    </svg>
  );
}
