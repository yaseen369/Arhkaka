import { useEffect, useRef, useState, type FormEvent } from "react";
import { LIMITS, type BombView, type PublicPlayer } from "../../../shared/types";
import { Avatar, nameOf } from "../../components";
import { GameHeader, PlayerStrip, RoundFooter, Scoreboard, WatchingBanner, playersIn, useAct, type GameProps } from "../../gameUi";
import { sfx, useChange } from "../../fx";
import { useT, type StringKey } from "../../i18n";

/** How long the explosion and "word refused" messages stay on screen. */
const FLASH_MS = 1800;

/** Re-render while something time-based is showing, so it disappears on time. */
function useNow(offset: number, until: number | null) {
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    if (!until) return;
    const wait = until - (Date.now() + offset);
    if (wait <= 0) return;
    const id = setTimeout(() => setNow(Date.now() + offset), wait + 30);
    return () => clearTimeout(id);
  }, [until, offset]);
  return Math.max(now, Date.now() + offset);
}

function Lives({ n, max }: { n: number; max: number }) {
  return (
    <span className="lives" aria-label={`${n}/${max}`}>
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={`life${i < n ? " is-full" : ""}`} />
      ))}
    </span>
  );
}

export function BombScreen({ state, send, clockOffset }: GameProps) {
  const { t } = useT();
  const g = state.game as BombView;
  const act = useAct(send);
  const inRound = playersIn(state, g.order);
  const myTurn = g.turn === state.you && g.phase === "play";
  const holder = nameOf(state.players, g.turn);
  const [text, setText] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const flashUntil = Math.max(g.explosion?.at ?? 0, g.lastReject?.at ?? 0) + FLASH_MS;
  const now = useNow(clockOffset, flashUntil);
  const booming = !!g.explosion && now - g.explosion.at < FLASH_MS;
  const rejected = g.lastReject && now - g.lastReject.at < FLASH_MS ? g.lastReject : null;

  useChange(g.explosion?.at ?? 0, (at) => at && sfx.boom());
  useChange(g.lastReject?.at ?? 0, (at) => at && sfx.buzz());
  useChange(g.wordsPlayed, (n, before) => n > before && sfx.pop());

  // When the bomb reaches us: clear the box, focus it and buzz the phone.
  useEffect(() => {
    setText("");
    if (myTurn) {
      inputRef.current?.focus();
      try {
        navigator.vibrate?.([80, 60, 80]);
      } catch {
        /* not supported */
      }
    }
  }, [myTurn, g.prompt]);

  // A refused word: clear the box so the next try is quick.
  useEffect(() => {
    if (g.lastReject?.playerId === state.you) setText("");
  }, [g.lastReject?.at]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim()) act({ type: "word", text });
  };

  const results = g.results;

  return (
    <main className={`screen game bomb phase-${g.phase}${booming ? " is-booming" : ""}`}>
      <GameHeader state={state} send={send} round={g.round} label={t("bombLivesLabel")} deadline={null} clockOffset={clockOffset} />
      <WatchingBanner playing={g.playing} finished={!!results} />

      <PlayerStrip
        players={inRound}
        current={g.turn}
        highlight={g.order.filter((id) => (g.lives[id] ?? 0) > 0)}
        badge={(p: PublicPlayer) =>
          (g.lives[p.id] ?? 0) > 0 ? <Lives n={g.lives[p.id]} max={g.maxLives} /> : <span className="out-tag">{t("outOfLives")}</span>
        }
      />

      {results ? (
        <>
          <section className="verdict">
            {results.winnerId && <Avatar player={{ id: results.winnerId, name: nameOf(state.players, results.winnerId) }} size={72} />}
            <h2 className="verdict-title">
              {results.winnerId ? t("bombWinner", { name: nameOf(state.players, results.winnerId) }) : t("bombNoWinner")}
            </h2>
            <p className="verdict-line">{t("wordsPlayed", { n: g.wordsPlayed })}</p>
          </section>
          <Scoreboard state={state} points={results.points} />
          <RoundFooter state={state} send={send} />
        </>
      ) : (
        <>
          <section className={`bomb-stage${myTurn ? " is-mine" : ""}`} aria-live="polite">
            <div className="bomb-art" aria-hidden="true">
              <svg viewBox="0 0 120 120" width="150" height="150">
                <path className="bomb-fuse" d="M78 30 C 88 16, 100 20, 104 10" fill="none" strokeWidth="5" strokeLinecap="round" />
                <circle className="bomb-spark" cx="104" cy="10" r="6" />
                <rect className="bomb-cap" x="66" y="28" width="20" height="14" rx="4" transform="rotate(40 76 35)" />
                <circle className="bomb-body" cx="56" cy="70" r="40" />
                <circle className="bomb-shine" cx="40" cy="54" r="9" />
              </svg>
            </div>
            <p className="bomb-prompt" dir="auto">
              {g.prompt}
            </p>
            {booming ? (
              <p className="bomb-boom">{t("boom", { name: nameOf(state.players, g.explosion!.playerId) })}</p>
            ) : (
              <p className="bomb-who">{myTurn ? t("bombYourTurn") : t("bombHolding", { name: holder })}</p>
            )}
            {!myTurn && (
              <p className="bomb-typing" dir="auto">
                {g.typing || " "}
              </p>
            )}
            {rejected && (
              <p className="bomb-reject" role="alert">
                {t(`rej_${rejected.reason}` as StringKey, { word: rejected.word, prompt: g.prompt })}
              </p>
            )}
            {g.lastWord && !rejected && (
              <p className="bomb-last">
                <Avatar player={{ id: g.lastWord.playerId, name: nameOf(state.players, g.lastWord.playerId) }} size={22} />
                <span dir="auto">{g.lastWord.word}</span>
              </p>
            )}
          </section>

          <footer className="action-bar">
            {myTurn ? (
              <form className="clue-form" onSubmit={submit}>
                <div className="join-row">
                  <label className="visually-hidden" htmlFor="word">
                    {t("wordPlaceholder")}
                  </label>
                  <input
                    id="word"
                    ref={inputRef}
                    value={text}
                    maxLength={LIMITS.wordLength}
                    autoComplete="off"
                    dir="auto"
                    autoCapitalize="off"
                    autoCorrect="off"
                    spellCheck={false}
                    enterKeyHint="send"
                    placeholder={t("wordPlaceholder")}
                    onChange={(e) => {
                      setText(e.target.value);
                      act({ type: "typing", text: e.target.value });
                    }}
                  />
                  <button type="submit" className="btn btn-primary" disabled={!text.trim()}>
                    {t("sendWord")}
                  </button>
                </div>
              </form>
            ) : (
              <p className="action-note">{t("bombHint")}</p>
            )}
          </footer>
        </>
      )}
    </main>
  );
}
