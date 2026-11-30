/**
 * Spymasters, laid out like the Codenames board: the two teams' panels (cards
 * left, operatives, spymaster) on either side of the game log, a clear line
 * saying who does what now, the 5 × 5 cards, and the clue bar at the bottom.
 */
import { useState, type FormEvent } from "react";
import { sfx, useChange } from "../../fx";
import type { PublicPlayer, RoomView, SpiesView, TeamId } from "../../../shared/types";
import { Avatar } from "../../components";
import { GameHeader, RoundFooter, TeamScores, TeamTag, WatchingBanner, useAct, type GameProps } from "../../gameUi";
import { useT } from "../../i18n";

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
        ? t("spyNowYouGuess", { n: g.guessesLeft })
        : g.phase === "clue"
          ? t("spyNowMasterThinking", { team: teamName(g.turn), name: master })
          : t("spyNowTeamGuessing", { team: teamName(g.turn), n: g.guessesLeft });

  return (
    <main className={`screen game spies phase-${g.phase}${isMaster ? " is-master" : ""}`}>
      <GameHeader state={state} send={send} round={g.round} label={<TeamTag team={g.turn} small />} deadline={g.deadline} clockOffset={clockOffset} />
      <WatchingBanner playing={g.playing} finished={!!results} />

      <div className="spy-top">
        <TeamPanel state={state} g={g} team={0} />
        <section className="spy-log" aria-label={t("spyLogTitle")}>
          <p className="spy-log-title">{t("spyLogTitle")}</p>
          {g.log.length === 0 ? (
            <p className="spy-log-empty">{t("spyLogEmpty")}</p>
          ) : (
            <ol className="spy-log-list">
              {[...g.log].reverse().map((e, k) => (
                <li key={g.log.length - k}>
                  <span className={`spy-log-clue team-${e.team}`}>
                    <span dir="auto">{e.word}</span>
                    <b>{e.count}</b>
                  </span>
                  {e.picks.length > 0 && (
                    <span className="spy-log-picks">
                      {e.picks.map((p) => (
                        <span key={p.card} className={`spy-log-pick c-${p.color}`} dir="auto">
                          {g.cards[p.card]?.word}
                        </span>
                      ))}
                    </span>
                  )}
                </li>
              ))}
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
          <span className="spy-clue-count">{g.clue.count}</span>
        </p>
      )}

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
              <div className="spy-stepper" aria-label={t("spyCount")}>
                <button type="button" onClick={() => setCount((n) => Math.max(1, n - 1))} aria-label="−">
                  −
                </button>
                <span>{count}</span>
                <button type="button" onClick={() => setCount((n) => Math.min(9, n + 1))} aria-label="+">
                  +
                </button>
              </div>
              <button type="submit" className="btn btn-primary spy-send" disabled={!word.trim()} aria-label={t("sendClue")}>
                ➜
              </button>
            </form>
          ) : guessing ? (
            <div className="btn-row">
              <p className="action-note">{t("spyTapHint", { n: g.guessesLeft })}</p>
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
