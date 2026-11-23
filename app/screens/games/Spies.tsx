import { useState, type FormEvent } from "react";
import { sfx, useChange } from "../../fx";
import type { SpiesView, TeamId } from "../../../shared/types";
import { Avatar, Segmented, nameOf } from "../../components";
import { GameHeader, RoundFooter, TeamScores, TeamTag, WatchingBanner, useAct, type GameProps } from "../../gameUi";
import { useT } from "../../i18n";

export function SpiesScreen({ state, send, clockOffset }: GameProps) {
  const { t } = useT();
  const g = state.game as SpiesView;
  const act = useAct(send);
  const myTeam = state.teams[state.you] as TeamId;
  const isMaster = g.spymasters.includes(state.you);
  const myTurn = g.playing && myTeam === g.turn;
  const giving = myTurn && g.phase === "clue" && g.spymasters[g.turn] === state.you;
  const guessing = myTurn && g.phase === "guess" && !isMaster;
  const turnName = t(g.turn === 0 ? "team0" : "team1");
  const master = nameOf(state.players, g.spymasters[g.turn]);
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
    if (word.trim()) act({ type: "spyclue", word, count });
  };

  return (
    <main className={`screen game spies phase-${g.phase}${isMaster ? " is-master" : ""}`}>
      <GameHeader state={state} send={send} round={g.round} label={<TeamTag team={g.turn} small />} deadline={g.deadline} clockOffset={clockOffset} />
      <WatchingBanner playing={g.playing} finished={!!results} />

      <div className="spy-status">
        {g.playing && (
          <p className={`spy-role team-${myTeam}`}>
            {isMaster ? t("spyYouMaster", { team: t(myTeam === 0 ? "team0" : "team1") }) : t("spyYouAgent", { team: t(myTeam === 0 ? "team0" : "team1") })}
          </p>
        )}
        <div className="spy-left">
          {([0, 1] as TeamId[]).map((team) => (
            <span key={team} className={`spy-count team-${team}`}>
              {t("spyLeft", { n: g.left[team] })}
            </span>
          ))}
        </div>
      </div>

      {g.clue && g.phase === "guess" && (
        <p className="spy-clue">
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
              >
                <span className="spy-word">{c.word}</span>
                {marks.length > 0 && (
                  <span className="spy-marks">
                    {marks.map((id) => (
                      <Avatar key={id} player={{ id, name: nameOf(state.players, id) }} size={18} />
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
            <h2 className={`verdict-title team-text-${results.winner}`}>
              {t("teamWins", { team: t(results.winner === 0 ? "team0" : "team1") })}
            </h2>
            <p className="verdict-line">{results.reason === "assassin" ? t("spyAssassin") : t("spyFoundAll")}</p>
          </section>
          <TeamScores state={state} points={results.points} />
          <RoundFooter state={state} send={send} />
        </>
      ) : (
        <footer className="action-bar">
          {giving ? (
            <form className="clue-form" onSubmit={submit}>
              <p className="action-note is-strong">{t("spyGiveClue")}</p>
              <div className="join-row">
                <label className="visually-hidden" htmlFor="spyclue">
                  {t("spyCluePlaceholder")}
                </label>
                <input
                  id="spyclue"
                  value={word}
                  dir="auto"
                  maxLength={30}
                  autoComplete="off"
                  placeholder={t("spyCluePlaceholder")}
                  onChange={(e) => setWord(e.target.value)}
                />
                <button type="submit" className="btn btn-primary" disabled={!word.trim()}>
                  {t("sendClue")}
                </button>
              </div>
              <Segmented
                label={t("spyCount")}
                value={count}
                onChange={setCount}
                options={[1, 2, 3, 4, 5].map((n) => ({ value: n, label: String(n) }))}
              />
            </form>
          ) : guessing ? (
            <>
              <p className="action-note">{t("spyTapHint", { n: g.guessesLeft })}</p>
              <button type="button" className="btn btn-quiet" onClick={() => act({ type: "endturn" })}>
                {t("spyEndTurn")}
              </button>
            </>
          ) : (
            <p className="action-note">
              {g.phase === "clue" ? t("spyWaitingClue", { name: master }) : t("spyTeamGuessing", { team: turnName })}
            </p>
          )}
        </footer>
      )}
    </main>
  );
}
