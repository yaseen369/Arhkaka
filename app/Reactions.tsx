/**
 * Quick reactions: anyone in the room taps an emoji and it floats up on every
 * screen with their name, like a cheer across the table.
 */
import { useEffect, useRef, useState } from "react";
import { REACTIONS, type ClientMsg, type RoomView, type ServerMsg } from "../shared/types";
import { useT } from "./i18n";

interface Floater {
  key: number;
  emoji: string;
  name: string;
  left: number;
}

export function ReactionButton({ send }: { send: (m: ClientMsg) => void }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [open]);

  return (
    <span className="react-wrap" ref={ref}>
      <button
        type="button"
        className="react-open"
        aria-expanded={open}
        aria-label={t("reactOpen")}
        title={t("reactOpen")}
        onClick={() => setOpen(!open)}
      >
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="9" cy="10" r="1.3" fill="currentColor" />
          <circle cx="15" cy="10" r="1.3" fill="currentColor" />
          <path d="M8 14.5c1 1.5 2.4 2.2 4 2.2s3-.7 4-2.2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </button>
      {open && (
        <span className="react-tray" role="group" aria-label={t("reactOpen")}>
          {REACTIONS.map((e) => (
            <button
              key={e}
              type="button"
              className="react-pick"
              onClick={() => {
                send({ type: "react", emoji: e });
                setOpen(false);
              }}
            >
              {e}
            </button>
          ))}
        </span>
      )}
    </span>
  );
}

/** The emojis floating up, from everyone in the room (you included). */
export function ReactionLayer({ state, listen }: { state: RoomView; listen: (fn: (m: ServerMsg) => void) => () => void }) {
  const [floaters, setFloaters] = useState<Floater[]>([]);
  const players = useRef(state.players);
  players.current = state.players;
  const next = useRef(0);

  useEffect(
    () =>
      listen((m) => {
        if (m.type !== "react") return;
        const key = next.current++;
        const name = players.current.find((p) => p.id === m.from)?.name ?? "";
        const left = 12 + Math.random() * 70;
        setFloaters((f) => [...f.slice(-11), { key, emoji: m.emoji, name, left }]);
        setTimeout(() => setFloaters((f) => f.filter((x) => x.key !== key)), 2600);
      }),
    [listen],
  );

  return (
    <div className="react-layer" aria-live="polite">
      {floaters.map((f) => (
        <span key={f.key} className="react-float" style={{ insetInlineStart: `${f.left}%` }}>
          <span className="react-emoji">{f.emoji}</span>
          <span className="react-name">{f.name}</span>
        </span>
      ))}
    </div>
  );
}
