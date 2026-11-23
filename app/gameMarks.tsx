/** Small badge for each game in the lobby. Plain shapes, no emoji, so they look the same on every phone. */
import type { GameId } from "../shared/types";
import { useT } from "./i18n";

export function GameMark({ id }: { id: GameId }) {
  const { lang } = useT();
  return (
    <span className={`game-mark mark-${id}`} aria-hidden="true">
      {id === "imposter" && <span className="mark-glyph">?</span>}
      {id === "friends" && (
        <svg viewBox="0 0 32 32" width="30" height="30">
          <circle cx="12" cy="16" r="8" fill="none" stroke="currentColor" strokeWidth="3" />
          <circle cx="20" cy="16" r="8" fill="none" stroke="currentColor" strokeWidth="3" />
        </svg>
      )}
      {id === "bluff" && <span className="mark-glyph">!?</span>}
      {id === "categories" && <span className="mark-glyph">{lang === "ar" ? "أ" : "A"}</span>}
      {id === "bomb" && (
        <svg viewBox="0 0 32 32" width="30" height="30">
          <circle cx="14" cy="19" r="9" fill="currentColor" />
          <path d="M19 11 l4 -4" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          <circle cx="25" cy="5" r="2.5" fill="#FFF4D9" />
        </svg>
      )}
      {id === "werewolf" && (
        <svg viewBox="0 0 32 32" width="30" height="30">
          <path d="M20 5a11 11 0 1 0 7 19A12 12 0 0 1 20 5z" fill="currentColor" />
          <path d="M9 21l3-6 2 4 2-4 3 6z" fill="#1f1a3d" />
        </svg>
      )}
      {id === "spies" && (
        <svg viewBox="0 0 32 32" width="30" height="30">
          {[0, 1, 2].map((r) =>
            [0, 1, 2].map((c) => (
              <rect key={`${r}${c}`} x={4 + c * 9} y={4 + r * 9} width="7" height="7" rx="1.5" fill="currentColor" opacity={(r + c) % 2 ? 0.45 : 1} />
            )),
          )}
        </svg>
      )}
      {id === "wave" && (
        <svg viewBox="0 0 32 32" width="30" height="30">
          <path d="M4 24a12 12 0 0 1 24 0" fill="none" stroke="currentColor" strokeWidth="3" />
          <path d="M16 24l6-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
      )}
      {id === "taboo" && (
        <svg viewBox="0 0 32 32" width="30" height="30">
          <circle cx="16" cy="16" r="11" fill="none" stroke="currentColor" strokeWidth="3" />
          <path d="M8 8l16 16" stroke="currentColor" strokeWidth="3" />
        </svg>
      )}
      {id === "charades" && (
        <svg viewBox="0 0 32 32" width="30" height="30">
          <circle cx="16" cy="7" r="4" fill="currentColor" />
          <path d="M16 12v9M16 21l-5 7M16 21l5 7M8 12l8 3 8-6" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
      )}
      {id === "draw" && (
        <svg viewBox="0 0 32 32" width="30" height="30">
          <path d="M6 26l3-9 14-14 6 6-14 14z" fill="currentColor" />
          <path d="M6 26l3-9 6 6z" fill="#FFF4D9" />
        </svg>
      )}
      {id === "estates" && (
        <svg viewBox="0 0 32 32" width="30" height="30">
          <path d="M4 15L16 5l12 10v12H4z" fill="currentColor" />
          <rect x="13" y="18" width="6" height="9" rx="1" fill="#FFF4D9" />
        </svg>
      )}
      {id === "feud" && (
        <svg viewBox="0 0 32 32" width="30" height="30">
          {[0, 1, 2].map((i) => (
            <rect key={i} x="5" y={5 + i * 8} width="22" height="6" rx="2" fill="currentColor" opacity={1 - i * 0.25} />
          ))}
        </svg>
      )}
    </span>
  );
}
