import { useEffect, useRef, useState, type FormEvent, type RefObject } from "react";
import { LIMITS, type ImposterView, type PublicPlayer, type RoomView } from "../../../shared/types";
import { Avatar, SecretCard, nameOf } from "../../components";
import { GameHeader, PlayerStrip, RoundFooter, Scoreboard, WatchingBanner, playersIn, useAct, type GameProps } from "../../gameUi";
import { useT } from "../../i18n";

type Act = ReturnType<typeof useAct>;

export function ImposterScreen({ state, send, clockOffset }: GameProps) {
  const { t } = useT();
  const g = state.game as ImposterView;
  const act = useAct(send);

  return (
    <main className={`screen game phase-${g.phase}`}>
      <GameHeader
        state={state}
        send={send}
        round={g.round}
        label={
          <>
            <span className="visually-hidden">{t("category")}: </span>
            {g.category}
          </>
        }
        deadline={g.deadline}
        clockOffset={clockOffset}
      />
      <WatchingBanner playing={g.playing} finished={g.phase === "results"} />

      {g.phase === "reveal" && <Reveal g={g} state={state} act={act} />}
      {g.phase === "clues" && <Clues g={g} state={state} act={act} />}
      {g.phase === "vote" && <Vote g={g} state={state} act={act} />}
      {g.phase === "guess" && <Guess g={g} state={state} act={act} />}
      {g.phase === "results" && (
        <>
          <Results g={g} state={state} />
          <Scoreboard state={state} points={g.results?.points ?? {}} />
          <RoundFooter state={state} send={send} />
        </>
      )}
    </main>
  );
}

interface PhaseProps {
  g: ImposterView;
  state: RoomView;
  act: Act;
}

function CardFront({ g }: { g: ImposterView }) {
  const { t } = useT();
  if (g.youKnowYouAreImposter) {
    return (
      <>
        <span className="card-label">{g.category}</span>
        <span className="card-word">{t("youAreImposter")}</span>
        <span className="card-note">{t("imposterHint")}</span>
      </>
    );
  }
  return (
    <>
      <span className="card-label">{t("yourWord")}</span>
      <span className="card-word">{g.yourWord}</span>
    </>
  );
}

function PeekCard({ g }: { g: ImposterView }) {
  const { t } = useT();
  if (!g.playing) return null;
  return (
    <SecretCard
      small
      front={<CardFront g={g} />}
      hint={t("holdToPeek")}
      tone={g.youKnowYouAreImposter ? "imposter" : "word"}
    />
  );
}

function Reveal({ g, state, act }: PhaseProps) {
  const { t } = useT();
  const iAmReady = g.readyIds.includes(state.you);
  const inRound = playersIn(state, g.order);

  if (!g.playing) return <PlayerStrip players={inRound} highlight={g.readyIds} />;

  return (
    <>
      <SecretCard
        front={<CardFront g={g} />}
        hint={t("holdToSee")}
        tone={g.youKnowYouAreImposter ? "imposter" : "word"}
      />
      {g.mode === "undercover" && <p className="hint-line">{t("undercoverHint")}</p>}
      <footer className="action-bar">
        <PlayerStrip players={inRound} highlight={g.readyIds} />
        <p className="action-note">{t("readyCount", { n: g.readyIds.length, m: g.order.length })}</p>
        <button
          type="button"
          className="btn btn-primary btn-big"
          disabled={iAmReady}
          onClick={() => act({ type: "ready" })}
        >
          {t("readyBtn")}
        </button>
      </footer>
    </>
  );
}

function Clues({ g, state, act }: PhaseProps) {
  const { t } = useT();
  const [text, setText] = useState("");
  const myTurn = g.turn === state.you;
  const listRef = useRef<HTMLOListElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (myTurn) {
      inputRef.current?.focus();
      try {
        navigator.vibrate?.(120);
      } catch {
        /* not supported */
      }
    }
  }, [myTurn]);

  useEffect(() => {
    listRef.current?.lastElementChild?.scrollIntoView({ block: "nearest" });
  }, [g.clues.length]);

  // Clear the box once our clue has been accepted (the turn moved on).
  useEffect(() => {
    if (!myTurn) setText("");
  }, [myTurn]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim()) act({ type: "clue", text });
  };

  return (
    <>
      <PeekCard g={g} />
      <section className="block">
        <h2 className="block-title">
          {t("clues")}
          <span className="block-aside">{t("clueRound", { n: g.clueRound, m: g.clueRounds })}</span>
        </h2>
        <PlayerStrip players={playersIn(state, g.order)} current={g.turn} />
        <ClueList g={g} players={state.players} listRef={listRef} />
      </section>

      <footer className="action-bar">
        {myTurn ? (
          <form className="clue-form" onSubmit={submit}>
            <label htmlFor="clue" className="action-note is-strong">
              {g.youKnowYouAreImposter ? t("yourTurnImposter") : t("yourTurn")}
            </label>
            <div className="join-row">
              <input
                id="clue"
                ref={inputRef}
                value={text}
                maxLength={LIMITS.clueLength}
                autoComplete="off"
                placeholder={t("cluePlaceholder")}
                onChange={(e) => setText(e.target.value)}
              />
              <button type="submit" className="btn btn-primary" disabled={!text.trim()}>
                {t("sendClue")}
              </button>
            </div>
          </form>
        ) : (
          <p className="action-note">{t("thinking", { name: nameOf(state.players, g.turn) })}</p>
        )}
      </footer>
    </>
  );
}

function ClueList({
  g,
  players,
  listRef,
}: {
  g: ImposterView;
  players: PublicPlayer[];
  listRef?: RefObject<HTMLOListElement | null>;
}) {
  const { t } = useT();
  if (g.clues.length === 0) return <p className="empty">{t("noCluesYet")}</p>;
  return (
    <ol className="clue-list" ref={listRef}>
      {g.clues.map((c, i) => {
        const p = players.find((x) => x.id === c.playerId) ?? { id: c.playerId, name: "?" };
        return (
          <li key={i}>
            <Avatar player={p} size={28} />
            <span className="clue-who">{p.name}</span>
            {c.text ? <span className="clue-text">{c.text}</span> : <span className="clue-skip">{t("ranOut")}</span>}
          </li>
        );
      })}
    </ol>
  );
}

function Vote({ g, state, act }: PhaseProps) {
  const { t, lang } = useT();
  const candidates = playersIn(state, g.order).filter((p) => p.id !== state.you);

  return (
    <>
      <PeekCard g={g} />
      <section className="block">
        <h2 className="vote-title">{t("voteTitle")}</h2>
        <p className="hint-line">{t("voteHint")}</p>
        <ul className="vote-list">
          {candidates.map((p) => {
            const theirClues = g.clues.filter((c) => c.playerId === p.id && c.text).map((c) => c.text);
            const chosen = g.yourVote === p.id;
            return (
              <li key={p.id}>
                <button
                  type="button"
                  className={`vote-option${chosen ? " is-chosen" : ""}`}
                  aria-pressed={chosen}
                  disabled={!g.playing}
                  onClick={() => act({ type: "vote", target: p.id })}
                >
                  <Avatar player={p} size={40} />
                  <span className="vote-who">
                    <span className="vote-name">{p.name}</span>
                    <span className="vote-clues">{theirClues.join(lang === "ar" ? "، " : ", ") || "—"}</span>
                  </span>
                  {g.votedIds.includes(p.id) && <span className="voted-dot" aria-hidden="true" />}
                </button>
              </li>
            );
          })}
        </ul>
      </section>
      <footer className="action-bar">
        <p className="action-note">{t("votedCount", { n: g.votedIds.length, m: g.order.length })}</p>
      </footer>
    </>
  );
}

function Guess({ g, state, act }: PhaseProps) {
  const { t } = useT();
  const [text, setText] = useState("");
  const me = g.guesserId === state.you;
  const guesser = nameOf(state.players, g.guesserId);

  return (
    <section className="block guess">
      <h2 className="vote-title">{t("caughtTitle", { name: guesser })}</h2>
      {me ? (
        <form
          className="clue-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) act({ type: "guess", text });
          }}
        >
          <label htmlFor="guess" className="action-note is-strong">
            {t("guessYou")}
          </label>
          <div className="join-row">
            <input
              id="guess"
              autoFocus
              value={text}
              maxLength={LIMITS.guessLength}
              autoComplete="off"
              placeholder={t("guessPlaceholder")}
              onChange={(e) => setText(e.target.value)}
            />
            <button type="submit" className="btn btn-primary" disabled={!text.trim()}>
              {t("guessBtn")}
            </button>
          </div>
        </form>
      ) : (
        <p className="hint-line">{t("guessWait", { name: guesser })}</p>
      )}
      <ClueList g={g} players={state.players} />
    </section>
  );
}

function Results({ g, state }: { g: ImposterView; state: RoomView }) {
  const { t } = useT();
  const r = g.results!;
  const imposter = state.players.find((p) => p.id === r.imposterId) ?? { id: r.imposterId, name: "?" };

  const received = new Map<string, string[]>();
  for (const [voter, target] of Object.entries(r.votes)) {
    received.set(target, [...(received.get(target) ?? []), voter]);
  }
  const voteRows = g.order
    .map((id) => ({ id, voters: received.get(id) ?? [] }))
    .filter((row) => row.voters.length > 0)
    .sort((a, b) => b.voters.length - a.voters.length);

  return (
    <>
      <section className={`verdict ${r.caught ? "is-caught" : "is-escaped"}`}>
        <Avatar player={imposter} size={72} />
        <h2 className="verdict-title">{t("imposterWas", { name: imposter.name })}</h2>
        <p className="verdict-line">{r.caught ? t("caught") : t("escaped", { name: imposter.name })}</p>
        {r.guess !== null ? (
          <p className="verdict-line">
            {r.guessCorrect ? t("guessedRight", { g: r.guess }) : t("guessedWrong", { g: r.guess })}
          </p>
        ) : (
          r.caught && g.mode === "noword" && <p className="verdict-line">{t("noGuess")}</p>
        )}
      </section>

      <section className="word-pair">
        <div className="word-tile">
          <span className="card-label">{t("theWord")}</span>
          <span className="word-tile-word">{r.word}</span>
        </div>
        <div className="word-tile is-imposter">
          <span className="card-label">{t("imposterWord")}</span>
          <span className="word-tile-word">{r.imposterWord ?? t("noWord")}</span>
        </div>
      </section>

      {voteRows.length > 0 && (
        <section className="block">
          <h2 className="block-title">{t("votes")}</h2>
          <ul className="tally">
            {voteRows.map((row) => {
              const p = state.players.find((x) => x.id === row.id) ?? { id: row.id, name: "?" };
              return (
                <li key={row.id} className={row.id === r.imposterId ? "is-imposter" : ""}>
                  <Avatar player={p} size={32} />
                  <span className="tally-name">{p.name}</span>
                  <span className="tally-voters">
                    {row.voters.map((v) => (
                      <Avatar key={v} player={{ id: v, name: nameOf(state.players, v) }} size={22} />
                    ))}
                  </span>
                  <span className="tally-count">{row.voters.length}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}
