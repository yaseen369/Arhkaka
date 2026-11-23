import { useEffect, useRef, useState, type FormEvent } from "react";
import { LIMITS, type WaveView } from "../../../shared/types";
import { nameOf } from "../../components";
import { GameHeader, RoundFooter, TeamRoster, TeamScores, TeamTag, WatchingBanner, useAct, type GameProps } from "../../gameUi";
import { useT } from "../../i18n";

/** Point on the half circle for a value from 0 (left) to 100 (right). */
function polar(value: number, r: number): [number, number] {
  const a = Math.PI * (1 - value / 100);
  return [150 + r * Math.cos(a), 150 - r * Math.sin(a)];
}

/** A slice of the half circle between two values. */
function slice(from: number, to: number, r: number): string {
  const a = Math.max(0, from);
  const b = Math.min(100, to);
  const [x1, y1] = polar(a, r);
  const [x2, y2] = polar(b, r);
  return `M150 150 L${x1} ${y1} A${r} ${r} 0 0 1 ${x2} ${y2} Z`;
}

/** The dial: a half circle with the scored zones around the target (when known) and the needle. */
function Dial({ dial, target }: { dial: number; target: number | null }) {
  // Drawn pointing right, then turned: lets the browser animate the swing.
  const angle = -180 * (1 - dial / 100);
  return (
    <svg className="wave-dial" viewBox="0 0 300 160" role="img" aria-label={`${dial}`}>
      <path d={slice(0, 100, 140)} className="wave-face" />
      {target !== null && (
        <g className="wave-zones">
          <path d={slice(target - 15, target + 15, 140)} className="zone-2" />
          <path d={slice(target - 9, target + 9, 140)} className="zone-3" />
          <path d={slice(target - 3, target + 3, 140)} className="zone-4" />
        </g>
      )}
      <line x1="150" y1="150" x2="276" y2="150" className="wave-needle" style={{ transform: `rotate(${angle}deg)` }} />
      <circle cx="150" cy="150" r="10" className="wave-hub" />
    </svg>
  );
}

export function WaveScreen({ state, send, clockOffset }: GameProps) {
  const { t } = useT();
  const g = state.game as WaveView;
  const act = useAct(send);
  const myTeam = state.teams[state.you];
  const isPsychic = g.psychicId === state.you;
  const guessing = g.playing && myTeam === g.team && !isPsychic;
  const betting = g.playing && myTeam !== g.team;
  const psychic = nameOf(state.players, g.psychicId);
  const [clue, setClue] = useState("");
  const [local, setLocal] = useState(g.dial);
  const dragging = useRef(false);
  const results = g.results;

  // Follow the shared dial unless we're the one moving it.
  useEffect(() => {
    if (!dragging.current) setLocal(g.dial);
  }, [g.dial]);

  const submitClue = (e: FormEvent) => {
    e.preventDefault();
    if (clue.trim()) act({ type: "waveclue", text: clue });
  };

  const shown = guessing && g.phase === "dial" ? local : g.dial;

  return (
    <main className={`screen game wave phase-${g.phase}`}>
      <GameHeader
        state={state}
        send={send}
        round={g.round}
        label={<TeamTag team={g.team} small />}
        deadline={g.deadline}
        clockOffset={clockOffset}
      />
      <WatchingBanner playing={g.playing} finished={!!results} />

      <section className="wave-stage">
        <Dial dial={shown} target={results ? results.target : g.target} />
        <div className="wave-ends">
          <span className="wave-end">{g.left}</span>
          <span className="wave-end">{g.right}</span>
        </div>
        {g.clue && (
          <p className="wave-clue">
            <span className="card-label">{t("waveClueBy", { name: psychic })}</span>
            <span className="wave-clue-text">{g.clue}</span>
          </p>
        )}
      </section>

      {g.phase === "clue" && (
        <>
          <p className="hint-line">
            {isPsychic ? t("waveYouArePsychic") : t("waveWaitingClue", { name: psychic })}
          </p>
          {isPsychic && (
            <footer className="action-bar">
              <form className="clue-form" onSubmit={submitClue}>
                <div className="join-row">
                  <label className="visually-hidden" htmlFor="waveclue">
                    {t("waveCluePlaceholder")}
                  </label>
                  <input
                    id="waveclue"
                    value={clue}
                    dir="auto"
                    maxLength={LIMITS.waveClueLength}
                    autoComplete="off"
                    placeholder={t("waveCluePlaceholder")}
                    onChange={(e) => setClue(e.target.value)}
                  />
                  <button type="submit" className="btn btn-primary" disabled={!clue.trim()}>
                    {t("sendClue")}
                  </button>
                </div>
              </form>
            </footer>
          )}
        </>
      )}

      {g.phase === "dial" && (
        <>
          <p className="hint-line">
            {guessing ? t("waveMoveDial") : t("waveTeamDialing", { team: t(g.team === 0 ? "team0" : "team1") })}
          </p>
          {guessing && (
            <footer className="action-bar">
              <label className="visually-hidden" htmlFor="dial">
                {t("waveMoveDial")}
              </label>
              <input
                id="dial"
                className="dial-slider"
                type="range"
                min={0}
                max={100}
                value={local}
                dir="ltr"
                onPointerDown={() => (dragging.current = true)}
                onPointerUp={() => (dragging.current = false)}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setLocal(v);
                  act({ type: "dial", value: v });
                }}
              />
              <button type="button" className="btn btn-primary btn-big" onClick={() => act({ type: "lock" })}>
                {t("waveLock")}
              </button>
            </footer>
          )}
        </>
      )}

      {g.phase === "bet" && (
        <>
          <p className="hint-line">
            {betting ? t("waveBetHint") : t("waveOtherBetting", { team: t(g.team === 0 ? "team1" : "team0") })}
          </p>
          {betting && (
            <footer className="action-bar">
              <div className="btn-row">
                <button type="button" className="btn btn-quiet btn-bet" onClick={() => act({ type: "bet", side: "left" })}>
                  {t("waveMoreLeft", { end: g.left })}
                </button>
                <button type="button" className="btn btn-quiet btn-bet" onClick={() => act({ type: "bet", side: "right" })}>
                  {t("waveMoreRight", { end: g.right })}
                </button>
              </div>
            </footer>
          )}
        </>
      )}

      {results && (
        <>
          <section className="verdict">
            <h2 className="verdict-title">
              {g.clue === null ? t("waveNoClue") : results.zone ? t("wavePoints", { n: results.zone }) : t("waveMissed")}
            </h2>
            {results.betRight !== null && (
              <p className="verdict-line">{results.betRight ? t("waveBetRight") : t("waveBetWrong")}</p>
            )}
          </section>
          <TeamScores state={state} points={results.points} />
          <RoundFooter state={state} send={send} />
        </>
      )}

      {!results && <TeamRoster state={state} order={g.order} highlight={[g.psychicId]} />}
    </main>
  );
}
