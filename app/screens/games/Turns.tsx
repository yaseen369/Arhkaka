/**
 * Screens for the timed team turns: Forbidden words, Act it out and Draw relay.
 */
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { LIMITS, type CharadesView, type DrawView, type ServerMsg, type Stroke, type TabooView } from "../../../shared/types";
import { Avatar, nameOf } from "../../components";
import { GameHeader, RoundFooter, TeamRoster, TeamScores, TeamTag, WatchingBanner, useAct, type GameProps } from "../../gameUi";
import { sfx, useChange } from "../../fx";
import { useT, type StringKey } from "../../i18n";
import { DrawCanvas, PALETTE, WIDTHS } from "./DrawCanvas";

type TurnView = TabooView | CharadesView | DrawView;

export function TurnsScreen(props: GameProps) {
  const { state, send, clockOffset } = props;
  const { t } = useT();
  const g = state.game as TurnView;
  const act = useAct(send);
  const myTeam = state.teams[state.you];
  const isPlayer = g.playerId === state.you;
  const player = nameOf(state.players, g.playerId);
  const teamName = t(g.team === 0 ? "team0" : "team1");
  const results = g.results;

  // Got it: ding. Buzzed: buzz. Skipped: whoosh.
  useChange(g.done.length, (n, before) => {
    if (n <= before) return;
    const r = g.done[n - 1]?.result;
    if (r === "got") sfx.ding();
    else if (r === "buzz") sfx.buzz();
    else sfx.whoosh();
  });

  return (
    <main className={`screen game turns game-${g.id} phase-${g.phase}`}>
      <GameHeader
        state={state}
        send={send}
        round={g.round}
        label={<TeamTag team={g.team} small />}
        deadline={g.deadline}
        clockOffset={clockOffset}
        extra={!results && <p className="turn-count">{t("turnOf", { n: g.turnIndex + 1, m: g.turnsTotal })}</p>}
      />
      <WatchingBanner playing={g.playing} finished={!!results} />

      {g.phase === "ready" && (
        <>
          <section className="verdict">
            <Avatar player={{ id: g.playerId, name: player }} size={72} />
            <h2 className="verdict-title">
              {isPlayer ? t(`${g.id}YourTurn` as StringKey) : t(`${g.id}Next` as StringKey, { name: player, team: teamName })}
            </h2>
            <p className="verdict-line">
              {isPlayer
                ? t(`${g.id}HowTo` as StringKey)
                : myTeam === g.team
                  ? t(`${g.id}YouGuess` as StringKey)
                  : t(`${g.id}YouWatch` as StringKey)}
            </p>
          </section>
          {isPlayer && (
            <footer className="action-bar">
              <button type="button" className="btn btn-primary btn-big" onClick={() => act({ type: "begin" })}>
                {t("turnStart")}
              </button>
            </footer>
          )}
        </>
      )}

      {g.phase === "play" && (g.id === "draw" ? <DrawPlay {...props} /> : <CardPlay {...props} />)}

      {g.phase === "summary" && (
        <>
          <section className="verdict">
            <h2 className="verdict-title">{t("turnOver")}</h2>
            <p className="verdict-line">{t("turnScored", { team: teamName, n: g.turnPoints })}</p>
          </section>
          <DoneList g={g} />
        </>
      )}

      {results && (
        <>
          <section className="block">
            <h2 className="block-title">{t("turnsSummary")}</h2>
            <ul className="turn-history">
              {results.turns.map((turn, i) => (
                <li key={i} className={`team-${turn.team}`}>
                  <Avatar player={{ id: turn.playerId, name: nameOf(state.players, turn.playerId) }} size={28} />
                  <span className="turn-history-name">{nameOf(state.players, turn.playerId)}</span>
                  <span className="turn-history-points" dir="ltr">
                    {turn.points > 0 ? `+${turn.points}` : turn.points}
                  </span>
                </li>
              ))}
            </ul>
          </section>
          <TeamScores state={state} points={results.points} />
          <RoundFooter state={state} send={send} />
        </>
      )}

      {!results && g.phase !== "play" && <TeamRoster state={state} order={g.order} highlight={[g.playerId]} />}
    </main>
  );
}

/** The cards finished so far this turn. */
function DoneList({ g }: { g: TurnView }) {
  const { t } = useT();
  if (!g.done.length) return null;
  return (
    <section className="block">
      <h2 className="block-title">
        {t("turnCards")}
        <span className="block-aside" dir="ltr">
          {g.turnPoints > 0 ? `+${g.turnPoints}` : g.turnPoints}
        </span>
      </h2>
      <ul className="done-list">
        {g.done.map((d, i) => (
          <li key={i} className={`done-${d.result}`}>
            <span className="done-word">{d.word}</span>
            <span className="done-result">{t(`res_${d.result}` as StringKey)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Forbidden words and Act it out while the clock runs. */
function CardPlay({ state, send }: GameProps) {
  const { t } = useT();
  const g = state.game as TabooView | CharadesView;
  const act = useAct(send);
  const isPlayer = g.playerId === state.you;
  const myTeam = state.teams[state.you];
  const player = nameOf(state.players, g.playerId);

  return (
    <>
      {g.card ? (
        <section key={g.card.word} className={`turn-card${isPlayer ? " is-mine" : ""}`}>
          {"hint" in g.card && g.card.hint && <span className="card-label">{g.card.hint}</span>}
          <span className="turn-word">{g.card.word}</span>
          {"banned" in g.card && (
            <ul className="banned">
              {g.card.banned.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          )}
        </section>
      ) : (
        <section className="verdict">
          <h2 className="verdict-title">{t(`${g.id}GuessNow` as StringKey, { name: player })}</h2>
          <p className="verdict-line">{t("turnShout")}</p>
        </section>
      )}

      <DoneList g={g} />

      <footer className="action-bar">
        {isPlayer ? (
          <div className="btn-row">
            <button type="button" className="btn btn-quiet btn-big" onClick={() => act({ type: "skip" })}>
              {t("turnSkip")}
            </button>
            <button type="button" className="btn btn-got btn-big" onClick={() => act({ type: "got" })}>
              {t("turnGot")}
            </button>
          </div>
        ) : g.id === "taboo" && g.playing && myTeam !== g.team ? (
          <>
            <p className="action-note">{t("tabooBuzzHint")}</p>
            <button type="button" className="btn btn-stop btn-big" onClick={() => act({ type: "buzz" })}>
              {t("tabooBuzz")}
            </button>
          </>
        ) : (
          <p className="action-note">{t("turnPointsSoFar", { n: g.turnPoints })}</p>
        )}
      </footer>
    </>
  );
}

/** Draw relay while the clock runs: the canvas, tools for the drawer, guesses for the team. */
function DrawPlay({ state, send, listen }: GameProps) {
  const { t } = useT();
  const g = state.game as DrawView;
  const act = useAct(send);
  const isDrawer = g.playerId === state.you;
  const guessing = g.playing && !isDrawer && state.teams[state.you] === g.team;
  const drawer = nameOf(state.players, g.playerId);
  const [color, setColor] = useState(0);
  const [width, setWidth] = useState(1);
  const [guess, setGuess] = useState("");
  const [drawing, setDrawing] = useState<{ id: number; strokes: Stroke[] }>({ id: g.drawingId, strokes: [] });
  const drawingRef = useRef(drawing);
  drawingRef.current = drawing;
  const lastSync = useRef(0);

  // A new word or a cleared canvas starts a new drawing.
  useEffect(() => {
    if (g.drawingId !== drawingRef.current.id) setDrawing({ id: g.drawingId, strokes: [] });
  }, [g.drawingId]);

  const sync = useCallback(
    (from: number) => {
      if (Date.now() - lastSync.current < 800) return;
      lastSync.current = Date.now();
      act({ type: "strokesync", from });
    },
    [act],
  );

  // Strokes from the drawer arrive here.
  useEffect(
    () =>
      listen((msg: ServerMsg) => {
        if (msg.type !== "strokes") return;
        setDrawing((d) => {
          const base = msg.drawingId === d.id ? d.strokes : [];
          if (msg.from > base.length) {
            sync(base.length); // missed some: ask for the rest
            return { id: msg.drawingId, strokes: base };
          }
          return { id: msg.drawingId, strokes: [...base.slice(0, msg.from), ...msg.strokes] };
        });
      }),
    [listen, sync],
  );

  // Joined late or reconnected: catch up with the strokes already drawn.
  useEffect(() => {
    if (g.drawingId === drawing.id && g.strokeCount > drawing.strokes.length) sync(drawing.strokes.length);
  }, [g.strokeCount, g.drawingId, drawing, sync]);

  const onStroke = (s: Stroke) => {
    setDrawing((d) => ({ ...d, strokes: [...d.strokes, s] }));
    act({ type: "stroke", stroke: s });
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!guess.trim()) return;
    act({ type: "drawguess", text: guess });
    setGuess("");
  };

  return (
    <>
      {g.card ? (
        <p className="draw-word">
          <span className="card-label">{isDrawer ? t("drawYourWord") : t("drawTheWord")}</span>
          <span className="turn-word">{g.card.word}</span>
        </p>
      ) : (
        <p className="hint-line">{t("drawGuessNow", { name: drawer })}</p>
      )}

      <DrawCanvas strokes={drawing.strokes} canDraw={isDrawer} color={color} width={width} onStroke={onStroke} />

      {isDrawer && (
        <div className="draw-tools">
          <div className="swatches" role="radiogroup" aria-label={t("drawColour")}>
            {PALETTE.map((c, i) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={color === i}
                aria-label={c}
                className={`swatch${color === i ? " is-on" : ""}`}
                style={{ background: c }}
                onClick={() => setColor(i)}
              />
            ))}
          </div>
          <div className="widths" role="radiogroup" aria-label={t("drawSize")}>
            {WIDTHS.map((w, i) => (
              <button
                key={w}
                type="button"
                role="radio"
                aria-checked={width === i}
                className={`width-btn${width === i ? " is-on" : ""}`}
                onClick={() => setWidth(i)}
              >
                <span style={{ width: 4 + i * 6, height: 4 + i * 6 }} />
              </button>
            ))}
            <button type="button" className="btn-link" onClick={() => act({ type: "clear" })}>
              {t("drawClear")}
            </button>
          </div>
        </div>
      )}

      <DoneList g={g} />

      {g.guesses.length > 0 && (
        <ul className="guess-feed">
          {g.guesses.map((x, i) => (
            <li key={i} className={x.right ? "is-right" : ""}>
              <Avatar player={{ id: x.playerId, name: nameOf(state.players, x.playerId) }} size={22} />
              <span className="guess-text">{x.text}</span>
            </li>
          ))}
        </ul>
      )}

      <footer className="action-bar">
        {isDrawer ? (
          <button type="button" className="btn btn-quiet" onClick={() => act({ type: "skip" })}>
            {t("turnSkip")}
          </button>
        ) : guessing ? (
          <form className="clue-form" onSubmit={submit}>
            <div className="join-row">
              <label className="visually-hidden" htmlFor="drawguess">
                {t("guessPlaceholder")}
              </label>
              <input
                id="drawguess"
                value={guess}
                dir="auto"
                maxLength={LIMITS.guessLength}
                autoComplete="off"
                placeholder={t("guessPlaceholder")}
                onChange={(e) => setGuess(e.target.value)}
              />
              <button type="submit" className="btn btn-primary" disabled={!guess.trim()}>
                {t("guessBtn")}
              </button>
            </div>
          </form>
        ) : (
          <p className="action-note">{t("turnPointsSoFar", { n: g.turnPoints })}</p>
        )}
      </footer>
    </>
  );
}
