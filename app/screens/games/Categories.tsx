import { useEffect, useRef, useState } from "react";
import { sfx, useChange } from "../../fx";
import { LIMITS, type AnswerStatus, type CategoriesView } from "../../../shared/types";
import { Avatar, nameOf } from "../../components";
import { GameHeader, PlayerStrip, RoundFooter, Scoreboard, WatchingBanner, playersIn, useAct, type GameProps } from "../../gameUi";
import { useT, type StringKey } from "../../i18n";

export function CategoriesScreen(props: GameProps) {
  const { state, send, clockOffset } = props;
  const { t } = useT();
  const g = state.game as CategoriesView;

  return (
    <main className={`screen game categories phase-${g.phase}`}>
      <GameHeader
        state={state}
        send={send}
        round={g.round}
        label={`${t("letter")}: ${g.letter}`}
        deadline={g.deadline}
        clockOffset={clockOffset}
      />
      <WatchingBanner playing={g.playing} finished={g.phase === "results"} />
      {g.phase === "write" && <Write {...props} />}
      {g.phase === "review" && <Review {...props} />}
      {g.phase === "results" && <Results {...props} />}
    </main>
  );
}

function Write({ state, send }: GameProps) {
  const { t } = useT();
  const g = state.game as CategoriesView;
  const act = useAct(send);
  const [answers, setAnswers] = useState<string[]>(g.yourAnswers);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(answers);
  latest.current = answers;

  // New round: take the (empty) answers from the server.
  useEffect(() => setAnswers(g.yourAnswers), [g.round]); // eslint-disable-line react-hooks/exhaustive-deps

  // Save answers shortly after typing stops, and right away when leaving.
  const flush = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    act({ type: "answers", answers: latest.current });
  };
  useEffect(() => () => flush(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const change = (i: number, value: string) => {
    const next = answers.map((a, j) => (j === i ? value : a));
    setAnswers(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 350);
  };

  const allFilled = answers.every((a) => a.trim());
  const stopper = g.stoppedBy ? nameOf(state.players, g.stoppedBy) : null;
  useChange(g.stoppedBy, (id) => id && sfx.siren());

  return (
    <>
      <section className="letter-hero">
        <span className="letter-tile">{g.letter}</span>
        <p className="hint-line">{t("catWriteHint", { letter: g.letter })}</p>
      </section>

      {stopper && (
        <p className="banner banner-stop" role="alert">
          {t("stoppedBy", { name: stopper })}
        </p>
      )}

      <section className="cat-fields">
        {g.categories.map((cat, i) => (
          <div className="cat-field" key={`${g.round}-${i}`}>
            <label htmlFor={`cat-${i}`}>{cat}</label>
            <input
              id={`cat-${i}`}
              value={answers[i] ?? ""}
              maxLength={LIMITS.answerLength}
              autoComplete="off"
              dir="auto"
              disabled={!g.playing}
              onChange={(e) => change(i, e.target.value)}
              onBlur={flush}
            />
          </div>
        ))}
      </section>

      <footer className="action-bar">
        {g.playing && !g.stoppedBy && (
          <>
            {!allFilled && <p className="action-note">{t("stopNeedsAll")}</p>}
            <button
              type="button"
              className="btn btn-stop btn-big"
              disabled={!allFilled}
              onClick={() => {
                flush();
                act({ type: "stop" });
              }}
            >
              {t("stopBtn")}
            </button>
          </>
        )}
      </footer>
    </>
  );
}

function Review({ state, send }: GameProps) {
  const { t } = useT();
  const g = state.game as CategoriesView;
  const act = useAct(send);
  const rows = g.rows ?? [];
  const iAmDone = g.doneIds.includes(state.you);
  const inRound = playersIn(state, g.order);

  return (
    <>
      <section className="block centered">
        <h2 className="vote-title">{t("reviewTitle")}</h2>
        <p className="hint-line">{t("reviewHint")}</p>
      </section>

      {g.categories.map((cat, i) => (
        <section className="block cat-review" key={i}>
          <h3 className="cat-title">{cat}</h3>
          <ul className="answer-list">
            {rows.map((row) => {
              const answer = row.answers[i];
              const mine = row.playerId === state.you;
              const rejecters = g.rejects[`${row.playerId}:${i}`] ?? [];
              const iRejected = rejecters.includes(state.you);
              return (
                <li key={row.playerId} className={iRejected ? "is-rejected" : ""}>
                  <Avatar player={{ id: row.playerId, name: nameOf(state.players, row.playerId) }} size={28} />
                  <span className="answer-text">
                    {answer || <span className="answer-empty">{t("st_empty")}</span>}
                  </span>
                  {answer && row.wrongLetter[i] ? (
                    <span className="tag tag-out">{t("st_wrong_letter")}</span>
                  ) : answer && !mine && g.playing && !iAmDone ? (
                    <button
                      type="button"
                      className={`reject-btn${iRejected ? " is-on" : ""}`}
                      aria-pressed={iRejected}
                      onClick={() => act({ type: "reject", target: row.playerId, category: i, on: !iRejected })}
                    >
                      {iRejected ? t("undoReject") : t("reject")}
                      {rejecters.length > 0 && <span className="reject-count">{rejecters.length}</span>}
                    </button>
                  ) : rejecters.length > 0 ? (
                    <span className="reject-count">{rejecters.length}</span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <footer className="action-bar">
        <PlayerStrip players={inRound} highlight={g.doneIds} />
        <p className="action-note">{t("doneCount", { n: g.doneIds.length, m: g.order.length })}</p>
        {g.playing && (
          <button
            type="button"
            className="btn btn-primary btn-big"
            disabled={iAmDone}
            onClick={() => act({ type: "done" })}
          >
            {t("doneReviewing")}
          </button>
        )}
      </footer>
    </>
  );
}

const STATUS_CLASS: Record<AnswerStatus, string> = {
  unique: "st-good",
  shared: "st-ok",
  rejected: "st-out",
  wrong_letter: "st-out",
  empty: "st-none",
};

function Results({ state, send }: GameProps) {
  const { t } = useT();
  const g = state.game as CategoriesView;
  const results = g.results!;
  const rows = g.rows ?? [];

  return (
    <>
      <p className="hint-line">{t("catScoringHint")}</p>
      {g.categories.map((cat, i) => (
        <section className="block cat-review" key={i}>
          <h3 className="cat-title">{cat}</h3>
          <ul className="answer-list">
            {rows.map((row) => {
              const status = results.status[row.playerId]?.[i] ?? "empty";
              return (
                <li key={row.playerId} className={STATUS_CLASS[status]}>
                  <Avatar player={{ id: row.playerId, name: nameOf(state.players, row.playerId) }} size={28} />
                  <span className="answer-text">
                    {row.answers[i] || <span className="answer-empty">—</span>}
                  </span>
                  <span
                    className={`status ${STATUS_CLASS[status]}`}
                    dir={status === "unique" || status === "shared" ? "ltr" : undefined}
                  >
                    {t(`st_${status}` as StringKey)}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <Scoreboard state={state} points={results.points} />
      <RoundFooter state={state} send={send} />
    </>
  );
}
