/**
 * Spymasters, laid out like the Codenames board: the two teams' panels (cards
 * left, operatives, spymaster) on either side of the game log, a clear line
 * saying who does what now, the 5 × 5 cards, and the clue bar at the bottom.
 */
import { useEffect, useRef, useState, type FormEvent } from "react";
import { sfx, useChange } from "../../fx";
import { SPY_UNLIMITED, type PublicPlayer, type RoomView, type SpiesView, type SpyLogEntry, type TeamId } from "../../../shared/types";
import { Avatar } from "../../components";
import { GameHeader, RoundFooter, TeamScores, TeamTag, WatchingBanner, useAct, type GameProps } from "../../gameUi";
import { useT } from "../../i18n";

/** The numbers a spymaster can pick: 0, 1–9 and ∞. */
const COUNTS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, SPY_UNLIMITED];
const countLabel = (n: number) => (n === SPY_UNLIMITED ? "∞" : String(n));
const guessesLabel = (n: number) => (n > 9 ? "∞" : String(n));

/** Words of a finished clue that the team never found (only for 1–9 clues). */
function missedOf(e: SpyLogEntry): number {
  if (e.count < 1 || e.count > 9) return 0;
  return Math.max(0, e.count - e.picks.filter((p) => p.color === `team${e.team}`).length);
}

/** The time left on the turn, as m:ss, for the game log. */
function LogClock({ deadline, offset }: { deadline: number | null; offset: number }) {
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    if (!deadline) return;
    const id = setInterval(() => setNow(Date.now() + offset), 500);
    return () => clearInterval(id);
  }, [deadline, offset]);
  if (!deadline) return null;
  const s = Math.max(0, Math.ceil((deadline - now) / 1000));
  return (
    <span className={`spy-log-clock${s <= 15 ? " is-urgent" : ""}`} role="timer">
      {Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}
    </span>
  );
}

function TeamPanel({ state, g, team }: { state: RoomView; g: SpiesView; team: TeamId }) {
  const { t } = useT();
  const master = g.spymasters[team];
  const members = g.order.filter((id) => state.teams[id] === team);
  const operatives = members.filter((id) => id !== master);
  const person = (id: string): PublicPlayer | { id: string; name: string } => state.players.find((p) => p.id === id) ?? { id, name: "?" };
  const active = !g.results && g.turn === team;
  return (
    <section className={`spy-team team-${team}${active ? " is-active" : ""}`} aria-label={t(team === 0 ? "team0" : "team1")}>
      <div className="spy-team-count" aria-label={t("spyLeft", { n: g.left[team] })}>
        <span className="spy-team-num">{g.left[team]}</span>
        <span className="spy-team-left">{t("spyLeftLabel")}</span>
      </div>
      <p className="spy-team-label">{t("spyOperatives")}</p>
      <ul className="spy-team-people">
        {operatives.map((id) => (
          <li key={id} className={id === state.you ? "is-me" : ""}>
            <Avatar player={person(id)} size={24} />
            <span>{person(id).name}</span>
          </li>
        ))}
      </ul>
      <p className="spy-team-label">{t("spyMasterLabel")}</p>
      <ul className="spy-team-people is-master">
        <li className={master === state.you ? "is-me" : ""}>
          <Avatar player={person(master)} size={24} />
          <span>{person(master).name}</span>
        </li>
      </ul>
    </section>
  );
}

export function SpiesScreen({ state, send, clockOffset }: GameProps) {
  const { t } = useT();
  const g = state.game as SpiesView;
  const act = useAct(send);
  const myTeam = state.teams[state.you] as TeamId;
  const isMaster = g.spymasters.includes(state.you);
  const myTurn = g.playing && myTeam === g.turn;
  const giving = myTurn && g.phase === "clue" && g.spymasters[g.turn] === state.you;
  const guessing = myTurn && g.phase === "guess" && !isMaster;
  const teamName = (team: TeamId) => t(team === 0 ? "team0" : "team1");
  const nameOf = (id: string) => state.players.find((p) => p.id === id)?.name ?? "?";
  const master = nameOf(g.spymasters[g.turn]);
  const [word, setWord] = useState("");
  const [count, setCount] = useState(1);
  const results = g.results;
  const person = (id: string): PublicPlayer | { id: string; name: string } => state.players.find((p) => p.id === id) ?? { id, name: "?" };

  // Words from this team's earlier clues that are still not found.
  const owed = (team: TeamId) =>
    g.log.reduce((sum, e, k) => {
      const current = k === g.log.length - 1 && g.phase === "guess";
      return e.team === team && !current ? sum + missedOf(e) : sum;
    }, 0);
  const owedNow = owed(g.turn);

  // Keep the newest clue in view.
  const logRef = useRef<HTMLOListElement>(null);
  const picks = g.log.reduce((n, e) => n + e.picks.length + 1, 0);
  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [picks]);
  const step = (d: number) => setCount((n) => COUNTS[Math.min(COUNTS.length - 1, Math.max(0, COUNTS.indexOf(n) + d))]);

  // A card opens: good news for your team (ding), bad news (buzz), or the assassin (boom).
  useChange(g.cards.map((c) => (c.revealed ? "1" : "0")).join(""), (now, before) => {
    const i = [...now].findIndex((x, k) => x === "1" && before[k] === "0");
    const color = g.cards[i]?.color;
    if (!color) return;
    if (color === "assassin") sfx.boom();
    else if (color === `team${myTeam}`) sfx.ding();
    else sfx.buzz();
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (word.trim()) {
      act({ type: "spyclue", word, count });
      setWord("");
      setCount(1);
    }
  };

  // One clear line: who is doing what right now.
  const status = results
    ? null
    : giving
      ? t("spyNowYouClue")
      : guessing
        ? t("spyNowYouGuess", { n: guessesLabel(g.guessesLeft) })
        : g.phase === "clue"
          ? t("spyNowMasterThinking", { team: teamName(g.turn), name: master })
          : t("spyNowTeamGuessing", { team: teamName(g.turn), n: guessesLabel(g.guessesLeft) });

  return (
    <main className={`screen game spies phase-${g.phase}${isMaster ? " is-master" : ""}`}>
      <GameHeader state={state} send={send} round={g.round} label={<TeamTag team={g.turn} small />} deadline={g.deadline} clockOffset={clockOffset} />
      <WatchingBanner playing={g.playing} finished={!!results} />

      <div className="spy-top">
        <TeamPanel state={state} g={g} team={0} />
        <section className="spy-log" aria-label={t("spyLogTitle")}>
          <p className="spy-log-title">{t("spyLogTitle")}</p>
          <LogClock deadline={g.deadline} offset={clockOffset} />
          {g.log.length === 0 ? (
            <p className="spy-log-empty">{t("spyLogEmpty")}</p>
          ) : (
            <ol className="spy-log-list" ref={logRef}>
              {g.log.map((e, k) => {
                const current = k === g.log.length - 1 && g.phase === "guess";
                const missed = current ? 0 : missedOf(e);
                return (
                  <li key={k} className={`spy-log-entry team-${e.team}`}>
                    <span className="spy-log-clue">
                      {e.by && <Avatar player={person(e.by)} size={22} />}
                      <span className="spy-log-word" dir="auto">
                        {e.word}
                      </span>
                      <b aria-label={t("spyCount")}>{countLabel(e.count)}</b>
                    </span>
                    {(e.picks.length > 0 || missed > 0) && (
                      <span className="spy-log-picks">
                        {e.picks.map((p) => {
                          const right = p.color === `team${e.team}`;
                          return (
                            <span key={p.card} className={`spy-log-pick c-${p.color}`} title={person(p.by).name}>
                              <Avatar player={person(p.by)} size={16} />
                              <span dir="auto">{g.cards[p.card]?.word}</span>
                              <i aria-label={right ? t("spyRight") : t("spyWrong")}>{right ? "✓" : "✗"}</i>
                            </span>
                          );
                        })}
                        {missed > 0 && <span className="spy-log-missed">{t("spyMissed", { n: missed })}</span>}
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </section>
        <TeamPanel state={state} g={g} team={1} />
      </div>

      {g.playing && !results && (
        <p className={`spy-role team-${myTeam}`}>
          {isMaster ? t("spyYouMaster", { team: teamName(myTeam) }) : t("spyYouAgent", { team: teamName(myTeam) })}
          {isMaster && <span className="spy-role-hint">{t("spyMasterSees")}</span>}
        </p>
      )}

      {status && (
        <p key={`${g.phase}-${g.turn}`} className={`spy-now team-${g.turn}${giving || guessing ? " is-me" : ""}`}>
          {status}
        </p>
      )}

      {g.clue && g.phase === "guess" && (
        <p className={`spy-clue team-${g.turn}`}>
          <span className="spy-clue-word" dir="auto">
            {g.clue.word}
          </span>
          <span className="spy-clue-count">{countLabel(g.clue.count)}</span>
          {owedNow > 0 && <span className="spy-clue-owed">{t("spyOwed", { n: owedNow })}</span>}
        </p>
      )}
      {giving && owedNow > 0 && <p className={`spy-owed-note team-${g.turn}`}>{t("spyOwedMaster", { n: owedNow })}</p>}

      {/* The grid follows the language of the words, so every phone shows the same layout. */}
      <ul className="spy-grid" dir={state.settings.lang === "ar" ? "rtl" : "ltr"}>
        {g.cards.map((c, i) => {
          const marks = g.marks[i] ?? [];
          return (
            <li key={i}>
              <button
                type="button"
                className={[
                  "spy-card",
                  c.color ? `c-${c.color}` : "",
                  c.revealed ? "is-revealed" : "",
                  marks.length ? "is-marked" : "",
                ].join(" ")}
                disabled={!guessing || c.revealed}
                onClick={() => act({ type: "tap", card: i })}
                aria-label={c.word}
              >
                <span className="spy-word">{c.word}</span>
                {marks.length > 0 && (
                  <span className="spy-marks">
                    {marks.map((id) => (
                      <Avatar key={id} player={state.players.find((p) => p.id === id) ?? { id, name: "?" }} size={18} />
                    ))}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>

      {results ? (
        <>
          <section className="verdict">
            <h2 className={`verdict-title team-text-${results.winner}`}>{t("teamWins", { team: teamName(results.winner) })}</h2>
            <p className="verdict-line">{results.reason === "assassin" ? t("spyAssassin") : t("spyFoundAll")}</p>
          </section>
          <TeamScores state={state} points={results.points} />
          <RoundFooter state={state} send={send} />
        </>
      ) : (
        <footer className="action-bar">
          {giving ? (
            <form className="spy-clue-bar" onSubmit={submit}>
              <label className="visually-hidden" htmlFor="spyclue">
                {t("spyCluePlaceholder")}
              </label>
              <input
                id="spyclue"
                value={word}
                dir="auto"
                maxLength={30}
                autoComplete="off"
                placeholder={t("spyYourClue")}
                onChange={(e) => setWord(e.target.value)}
              />
              <div className="spy-stepper" role="group" aria-label={t("spyCount")}>
                <button type="button" onClick={() => step(-1)} disabled={count === 0} aria-label="−">
                  −
                </button>
                <span aria-live="polite">{countLabel(count)}</span>
                <button type="button" onClick={() => step(1)} disabled={count === SPY_UNLIMITED} aria-label="+">
                  +
                </button>
              </div>
              <button type="submit" className="btn btn-primary spy-send" disabled={!word.trim()} aria-label={t("sendClue")}>
                ➜
              </button>
            </form>
          ) : guessing ? (
            <div className="btn-row">
              <p className="action-note">{t("spyTapHint", { n: guessesLabel(g.guessesLeft) })}</p>
              <button type="button" className="btn btn-quiet" onClick={() => act({ type: "endturn" })}>
                {t("spyEndTurn")}
              </button>
            </div>
          ) : (
            <p className="action-note">{g.phase === "clue" ? t("spyWaitingClue", { name: master }) : t("spyTeamGuessing", { team: teamName(g.turn) })}</p>
          )}
        </footer>
      )}
    </main>
  );
}
