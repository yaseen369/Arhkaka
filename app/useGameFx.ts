/**
 * Effects that every game gets for free, worked out from the room state:
 *   - a whoosh when a game starts or moves to its next step
 *   - a chime and a buzz on the phone when it becomes your turn
 *   - fanfare and confetti on the results (more if you scored)
 * Games add their own special effects in their screens (dice, bombs...).
 */
import { useEffect, useRef } from "react";
import type { GameView, RoomView, TeamId } from "../shared/types";
import { confetti, sfx } from "./fx";

function isMyTurn(g: GameView, you: string, teams: Record<string, TeamId>): boolean {
  const myTeam = teams[you];
  switch (g.id) {
    case "imposter":
      return g.phase === "clues" && g.turn === you;
    case "bomb":
      return g.phase === "play" && g.turn === you;
    case "estates":
      return g.phase === "roll" && g.turn === you;
    case "spies":
      if (g.turn !== myTeam) return false;
      return g.phase === "clue" ? g.spymasters[myTeam] === you : g.phase === "guess" && g.spymasters[myTeam] !== you;
    case "wave":
      return g.phase === "clue" && g.psychicId === you;
    case "taboo":
    case "charades":
    case "draw":
      return g.phase === "ready" && g.playerId === you;
    case "feud":
      return g.phase === "guess" && g.turn === myTeam;
    default:
      return false;
  }
}

/** Did you (or your team) gain points in this round's results? */
function iScored(g: GameView, you: string, teams: Record<string, TeamId>): boolean {
  const results = (g as { results?: { points?: unknown } | null }).results;
  const points = results?.points;
  if (!points) return false;
  if (Array.isArray(points)) return (points[teams[you]] ?? 0) > 0;
  return ((points as Record<string, number>)[you] ?? 0) > 0;
}

export function useGameFx(state: RoomView | null) {
  const last = useRef<{ key: string; turn: boolean; results: boolean } | null>(null);

  useEffect(() => {
    const g = state?.game;
    if (!state || !g) {
      last.current = null;
      return;
    }
    const playing = (g as { playing?: boolean }).playing !== false;
    const key = `${g.id}:${g.round}:${g.phase}`;
    const results = !!(g as { results?: unknown }).results;
    const turn = playing && isMyTurn(g, state.you, state.teams);
    const prev = last.current;

    if (results && !prev?.results) {
      const scored = iScored(g, state.you, state.teams);
      sfx.fanfare();
      confetti(scored ? 1.5 : 0.6);
    } else if (turn && !prev?.turn) {
      sfx.yourTurn();
    } else if (prev && key !== prev.key && g.id !== "estates") {
      // Sudan Estates changes step every few seconds; it has its own sounds.
      sfx.whoosh();
    } else if (!prev) {
      sfx.whoosh();
    }
    last.current = { key, turn, results };
  }, [state]);
}
