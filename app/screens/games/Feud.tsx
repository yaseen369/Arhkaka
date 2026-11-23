import { useState, type FormEvent } from "react";
import { LIMITS, type FeudView, type TeamId } from "../../../shared/types";
import { nameOf } from "../../components";
import { GameHeader, PlayerStrip, RoundFooter, TeamScores, TeamTag, WatchingBanner, playersIn, useAct, type GameProps } from "../../gameUi";
import { sfx, useChange } from "../../fx";
import { useT } from "../../i18n";

export function FeudScreen({ state, send, clockOffset }: GameProps) {
  const { t } = useT();
  const g = state.game as FeudView;
  const act = useAct(send);
  const [text, setText] = useState("");
  const myTeam = state.teams[state.you] as TeamId;
  const myTurn = g.playing && g.phase === "guess" && myTeam === g.turn;
  const results = g.results;

  useChange(g.lastGuess ? `${g.lastGuess.playerId}:${g.lastGuess.text}:${g.guessesLeft.join()}:${g.board?.filter((x) => x.text).length}` : "", (k) => {
    if (!k || !g.lastGuess?.text) return;
    if (g.lastGuess.hit) sfx.ding();
    else sfx.buzz();
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    act({ type: g.phase === "answer" ? "feudanswer" : "feudguess", text });
    setText("");
  };

  const input = (
    <form className="clue-form" onSubmit={submit}>
      <div className="join-row">
        <label className="visually-hidden" htmlFor="feud">
          {t(g.phase === "answer" ? "feudAnswerPlaceholder" : "feudGuessPlaceholder")}
        </label>
        <input
          id="feud"
          value={text}
          dir="auto"
          maxLength={LIMITS.answerLength}
          autoComplete="off"
          placeholder={t(g.phase === "answer" ? "feudAnswerPlaceholder" : "feudGuessPlaceholder")}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className="btn btn-primary" disabled={!text.trim()}>
          {t(g.phase === "answer" ? "sendLie" : "guessBtn")}
        </button>
      </div>
    </form>
  );

  return (
    <main className={`screen game feud phase-${g.phase}`}>
      <GameHeader
        state={state}
        send={send}
        round={g.round}
        label={g.phase === "guess" ? <TeamTag team={g.turn} small /> : t("feudLabel")}
        deadline={g.deadline}
        clockOffset={clockOffset}
      />
      <WatchingBanner playing={g.playing} finished={!!results} />

      <h2 className="feud-question" dir="auto">
        {g.question}
      </h2>

      {g.phase === "answer" && (
        <>
          <p className="hint-line">{t("feudAnswerHint")}</p>
          {g.yourAnswer && (
            <div className="sent-box">
              <span className="sent-text">{g.yourAnswer}</span>
            </div>
          )}
          <footer className="action-bar">
            <PlayerStrip players={playersIn(state, g.order)} highlight={g.answeredIds} />
            <p className="action-note">{t("answeredCount", { n: g.answeredIds.length, m: g.order.length })}</p>
            {g.playing && input}
          </footer>
        </>
      )}

      {g.board && (
        <ol className="feud-board">
          {g.board.map((tile, i) => (
            <li key={i} className={`feud-tile${tile.text ? " is-open" : ""}${tile.team !== null ? ` team-${tile.team}` : ""}`}>
              <span className="feud-rank">{i + 1}</span>
              <span className="feud-text">{tile.text ?? ""}</span>
              {tile.count !== null && <span className="feud-count">{tile.count}</span>}
            </li>
          ))}
        </ol>
      )}

      {g.phase === "guess" && (
        <>
          {g.lastGuess && g.lastGuess.text && (
            <p key={`${g.lastGuess.playerId}${g.lastGuess.text}`} className={`feud-last${g.lastGuess.hit ? " is-hit" : ""}`}>
              <span>{nameOf(state.players, g.lastGuess.playerId)}:</span>{" "}
              <span dir="auto">{g.lastGuess.text}</span> {g.lastGuess.hit ? t("feudHit") : t("feudMiss")}
            </p>
          )}
          <div className="feud-guesses">
            {([0, 1] as TeamId[]).map((team) => (
              <span key={team} className={`spy-count team-${team}`}>
                {t("feudGuessesLeft", { team: t(team === 0 ? "team0" : "team1"), n: g.guessesLeft[team] })}
              </span>
            ))}
          </div>
          <footer className="action-bar">
            {myTurn ? (
              <>
                <p className="action-note is-strong">{t("feudYourGuess")}</p>
                {input}
              </>
            ) : (
              <p className="action-note">{t("feudTeamGuessing", { team: t(g.turn === 0 ? "team0" : "team1") })}</p>
            )}
          </footer>
        </>
      )}

      {results && (
        <>
          <TeamScores state={state} points={results.points} />
          <RoundFooter state={state} send={send} />
        </>
      )}
    </main>
  );
}
