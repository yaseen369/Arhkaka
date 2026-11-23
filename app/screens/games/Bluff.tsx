import { useEffect, useState, type FormEvent } from "react";
import { LIMITS, type BluffView } from "../../../shared/types";
import { Avatar, nameOf } from "../../components";
import { GameHeader, PlayerStrip, RoundFooter, Scoreboard, WatchingBanner, playersIn, useAct, type GameProps } from "../../gameUi";
import { useT } from "../../i18n";

/** The fact, with the blank drawn as a gap (or filled with the real answer). */
function Fact({ text, fill }: { text: string; fill?: string }) {
  const [before, after] = text.split("___");
  return (
    <p className="fact" dir="auto">
      {before}
      <span className={`fact-blank${fill ? " is-filled" : ""}`}>{fill ?? "   "}</span>
      {after}
    </p>
  );
}

export function BluffScreen({ state, send, clockOffset }: GameProps) {
  const { t, lang } = useT();
  const g = state.game as BluffView;
  const act = useAct(send);
  const inRound = playersIn(state, g.order);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(g.yourLie === null);

  // A new round: start with an empty box.
  useEffect(() => {
    setDraft("");
    setEditing(true);
  }, [g.round]);
  // Once the server has our fake answer, show it instead of the box.
  useEffect(() => {
    if (g.yourLie !== null) setEditing(false);
  }, [g.yourLie]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (draft.trim()) act({ type: "lie", text: draft });
  };

  const results = g.results;

  return (
    <main className={`screen game bluff phase-${g.phase}`}>
      <GameHeader state={state} send={send} round={g.round} label={t("bluffLabel")} deadline={g.deadline} clockOffset={clockOffset} />
      <WatchingBanner playing={g.playing} finished={!!results} />

      <Fact text={g.fact} fill={results?.truth} />

      {g.phase === "write" && (
        <>
          <section className="block centered">
            <h2 className="vote-title">{t("bluffWriteTitle")}</h2>
            <p className="hint-line">{t("bluffWriteHint")}</p>
          </section>
          <footer className="action-bar">
            <PlayerStrip players={inRound} highlight={g.wroteIds} />
            <p className="action-note">{t("wroteCount", { n: g.wroteIds.length, m: g.order.length })}</p>
            {g.playing &&
              (editing ? (
                <form className="clue-form" onSubmit={submit}>
                  <div className="join-row">
                    <label className="visually-hidden" htmlFor="lie">
                      {t("liePlaceholder")}
                    </label>
                    <input
                      id="lie"
                      value={draft}
                      maxLength={LIMITS.lieLength}
                      autoComplete="off"
                      dir="auto"
                      placeholder={t("liePlaceholder")}
                      onChange={(e) => setDraft(e.target.value)}
                    />
                    <button type="submit" className="btn btn-primary" disabled={!draft.trim()}>
                      {t("sendLie")}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="sent-box">
                  <span className="sent-text">
                    {g.yourLie}
                  </span>
                  <button
                    type="button"
                    className="btn-link"
                    onClick={() => {
                      setDraft(g.yourLie ?? "");
                      setEditing(true);
                    }}
                  >
                    {t("changeLie")}
                  </button>
                </div>
              ))}
            {g.playing && !editing && <p className="action-note">{t("lieSent")}</p>}
          </footer>
        </>
      )}

      {g.phase === "pick" && (
        <>
          <section className="block centered">
            <h2 className="vote-title">{t("bluffPickTitle")}</h2>
            <p className="hint-line">{t("bluffPickHint")}</p>
          </section>
          <ul className="options">
            {(g.choices ?? []).map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  className={`option${g.yourPick === c.id ? " is-chosen" : ""}`}
                  aria-pressed={g.yourPick === c.id}
                  disabled={!g.playing}
                  onClick={() => act({ type: "choose", choice: c.id })}
                >
                  <span className="option-text">{c.text}</span>
                </button>
              </li>
            ))}
          </ul>
          <footer className="action-bar">
            <PlayerStrip players={inRound} highlight={g.pickedIds} />
            <p className="action-note">{t("pickedCount", { n: g.pickedIds.length, m: g.order.length })}</p>
          </footer>
        </>
      )}

      {results && (
        <>
          <ul className="options bluff-results">
            {results.choices.map((c) => (
              <li key={c.id} className={`bluff-result${c.isTruth ? " is-truth" : ""}`}>
                <div className="bluff-result-head">
                  <span className="option-text">{c.text}</span>
                  {c.isTruth ? (
                    <span className="tag tag-truth">{t("bluffTruth")}</span>
                  ) : c.authors.length > 0 ? (
                    <span className="bluff-by">
                      {t("bluffFakeBy", { names: c.authors.map((id) => nameOf(state.players, id)).join(lang === "ar" ? "، " : ", ") })}
                    </span>
                  ) : null}
                </div>
                <div className="bluff-result-pickers">
                  {c.pickedBy.length ? (
                    c.pickedBy.map((id) => (
                      <span key={id} className="picker">
                        <Avatar player={{ id, name: nameOf(state.players, id) }} size={24} />
                        <span className="picker-name">{nameOf(state.players, id)}</span>
                      </span>
                    ))
                  ) : (
                    <span className="bluff-nobody">{t("bluffNobodyPicked")}</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <Scoreboard state={state} points={results.points} />
          <RoundFooter state={state} send={send} />
        </>
      )}
    </main>
  );
}
