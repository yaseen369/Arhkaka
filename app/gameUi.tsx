/**
 * Pieces every game screen uses: the header with round and timer, the row of
 * players, the scoreboard and the host's "next round" bar.
 */
import { useEffect, useState, type ReactNode } from "react";
import type { ClientMsg, GameAction, Points, PublicPlayer, RoomView, ServerMsg, TeamId, TeamPoints } from "../shared/types";
import { Avatar, Countdown } from "./components";
import { GameMark } from "./gameMarks";
import { HowToSheet } from "./HowToPlay";
import { Scene } from "./scenes";
import { useT, type StringKey } from "./i18n";

export interface GameProps {
  state: RoomView;
  send: (m: ClientMsg) => void;
  clockOffset: number;
  /** Subscribe to messages outside the normal state updates (Draw relay strokes). */
  listen: (fn: (msg: ServerMsg) => void) => () => void;
}

/** Games this phone has already played (for the first-time how-to line). */
const SEEN_KEY = "sahra.seenGames";
function seenGames(): string[] {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY) ?? "[]") as string[];
  } catch {
    return [];
  }
}
function rememberSeen(id: string) {
  try {
    const seen = seenGames();
    if (!seen.includes(id)) localStorage.setItem(SEEN_KEY, JSON.stringify([...seen, id]));
  } catch {
    /* storage blocked: the line shows again next time, no harm */
  }
}

/** Send a move for the current game. */
export function useAct(send: (m: ClientMsg) => void) {
  return (action: GameAction) => send({ type: "game", action });
}

/** Players in a round, in the round's order, skipping anyone who was removed. */
export function playersIn(state: RoomView, order: string[]): PublicPlayer[] {
  return order.map((id) => state.players.find((p) => p.id === id)).filter((p): p is PublicPlayer => !!p);
}

export function playerOf(state: RoomView, id: string | null | undefined): Pick<PublicPlayer, "id" | "name"> {
  return state.players.find((p) => p.id === id) ?? { id: id ?? "?", name: "?" };
}

export function GameHeader({
  state,
  send,
  round,
  label,
  deadline,
  clockOffset,
  extra,
}: {
  state: RoomView;
  send: (m: ClientMsg) => void;
  round: number;
  label: ReactNode;
  deadline: number | null;
  clockOffset: number;
  extra?: ReactNode;
}) {
  const { t } = useT();
  const isHost = state.you === state.hostId;
  const playing = state.game && !("results" in state.game && state.game.results);
  const id = state.game?.id ?? "imposter";
  const [how, setHow] = useState(false);
  const [firstTime, setFirstTime] = useState(() => !seenGames().includes(id));
  const markSeen = () => {
    setFirstTime(false);
    rememberSeen(id);
  };
  // Once a round of this game has been played to the end, it isn't new any more.
  const finished = !!state.game && "results" in state.game && !!state.game.results;
  useEffect(() => {
    if (finished) rememberSeen(id);
  }, [finished, id]);
  // Each game has its own world: colours, type and materials in themes.css,
  // and a background scene (scenes.tsx). The phase lets a game change with it
  // (Werewolf's night and day).
  const phase = (state.game as { phase?: string } | null)?.phase;
  useEffect(() => {
    if (phase) document.documentElement.dataset.phase = phase;
    return () => {
      delete document.documentElement.dataset.phase;
    };
  }, [phase]);
  useEffect(() => {
    document.documentElement.dataset.game = id;
    return () => {
      delete document.documentElement.dataset.game;
    };
  }, [id]);
  return (
    <header className="game-head">
      <Scene id={id} phase={phase} />
      <div className="game-head-row">
        <GameMark id={id} />
        <span className="game-round">
          <span className="game-name">{t(`game_${id}` as StringKey)}</span>
          {t("roundN", { n: round })}
          {isHost && playing && (
            <button type="button" className="btn-link end-game" onClick={() => send({ type: "lobby" })}>
              {t("endGame")}
            </button>
          )}
        </span>
        <span className="game-head-end">
          <span className="game-category">{label}</span>
          <button type="button" className="how-button" onClick={() => setHow(true)} aria-label={t("howButton")}>
            ?<span className="how-button-text">{t("howButton")}</span>
          </button>
        </span>
      </div>
      {firstTime && !finished && (
        <div className="first-time" role="note">
          <p>{t("firstTimeLine", { game: t(`game_${id}` as StringKey) })}</p>
          <button
            type="button"
            className="btn btn-primary btn-small"
            onClick={() => {
              setHow(true);
              markSeen();
            }}
          >
            {t("firstTimeShow")}
          </button>
          <button type="button" className="btn-link first-time-close" aria-label={t("contactClose")} onClick={markSeen}>
            ✕
          </button>
        </div>
      )}
      {how && <HowToSheet id={id} onClose={() => setHow(false)} />}
      {extra}
      <Countdown deadline={deadline} offset={clockOffset} />
    </header>
  );
}

/** A row of avatars; highlighted ones are "done" (ready, voted...). */
export function PlayerStrip({
  players,
  highlight = [],
  current,
  badge,
}: {
  players: PublicPlayer[];
  highlight?: string[];
  current?: string | null;
  badge?: (p: PublicPlayer) => ReactNode;
}) {
  return (
    <ul className="strip">
      {players.map((p) => (
        <li
          key={p.id}
          className={[
            highlight.includes(p.id) ? "is-done" : "",
            current === p.id ? "is-current" : "",
            p.connected ? "" : "is-offline",
          ].join(" ")}
          title={p.name}
        >
          <Avatar player={p} size={30} />
          <span className="strip-name">{p.name}</span>
          {badge?.(p)}
        </li>
      ))}
    </ul>
  );
}

export function Scoreboard({ state, points }: { state: RoomView; points: Points }) {
  const { t } = useT();
  const rows = [...state.players].sort((a, b) => b.score - a.score);
  return (
    <section className="block">
      <h2 className="block-title">{t("scores")}</h2>
      <ol className="scoreboard">
        {rows.map((p) => (
          <li key={p.id}>
            <Avatar player={p} size={32} />
            <span className="score-name">{p.name}</span>
            {points[p.id] ? (
              <span className="score-gain" dir="ltr">
                +{points[p.id]}
              </span>
            ) : null}
            <span className="score-total">{p.score}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Bottom bar on a results screen: the host starts the next round or goes back to the lobby. */
export function RoundFooter({ state, send }: { state: RoomView; send: (m: ClientMsg) => void }) {
  const { t } = useT();
  const isHost = state.you === state.hostId;
  return (
    <footer className="action-bar">
      {isHost ? (
        <div className="btn-row">
          <button type="button" className="btn btn-quiet" onClick={() => send({ type: "lobby" })}>
            {t("backToLobby")}
          </button>
          <button type="button" className="btn btn-primary btn-big" onClick={() => send({ type: "next" })}>
            {t("nextRound")}
          </button>
        </div>
      ) : (
        <p className="action-note">{t("waitingNext")}</p>
      )}
    </footer>
  );
}

export function WatchingBanner({ playing, finished }: { playing: boolean; finished: boolean }) {
  const { t } = useT();
  if (playing || finished) return null;
  return <p className="banner">{t("watching")}</p>;
}

// ---------------------------------------------------------------------------
// Teams
// ---------------------------------------------------------------------------

export function TeamTag({ team, small = false }: { team: TeamId; small?: boolean }) {
  const { t } = useT();
  return <span className={`team-tag team-${team}${small ? " is-small" : ""}`}>{t(team === 0 ? "team0" : "team1")}</span>;
}

/** Players on one team, in the round's order. */
export function teamPlayers(state: RoomView, order: string[], team: TeamId): PublicPlayer[] {
  return playersIn(state, order).filter((p) => state.teams[p.id] === team);
}

/** The two team totals for the room, with what each gained this round. */
export function TeamScores({ state, points }: { state: RoomView; points?: TeamPoints }) {
  const { t } = useT();
  return (
    <section className="block">
      <h2 className="block-title">{t("teamScores")}</h2>
      <div className="team-scores">
        {([0, 1] as TeamId[]).map((team) => (
          <div key={team} className={`team-score team-${team}`}>
            <span className="team-score-name">{t(team === 0 ? "team0" : "team1")}</span>
            <span className="team-score-total">{state.teamScores[team]}</span>
            {points && points[team] !== 0 ? (
              <span className="team-score-gain" dir="ltr">
                {points[team] > 0 ? `+${points[team]}` : points[team]}
              </span>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  );
}

/** Who's on which team, shown during a team game. */
export function TeamRoster({ state, order, highlight = [] }: { state: RoomView; order: string[]; highlight?: string[] }) {
  return (
    <div className="team-roster">
      {([0, 1] as TeamId[]).map((team) => (
        <div key={team} className={`roster team-${team}`}>
          <TeamTag team={team} small />
          <PlayerStrip players={teamPlayers(state, order, team)} highlight={highlight} />
        </div>
      ))}
    </div>
  );
}
