/**
 * What every game looks like to the room server. To add a game, write a class
 * that implements `Game` and register it in `party/games/index.ts`.
 */
import type { ErrorCode, GameAction, GameId, GameView, RoomSettings, ServerMsg, TeamId, TeamPoints } from "../../shared/types";

/** What a game can ask of the room it runs in. */
export interface GameContext {
  isConnected(playerId: string): boolean;
  addPoints(playerId: string, points: number): void;
  addTeamPoints(team: TeamId, points: number): void;
  nameOf(playerId: string): string;
  now(): number;
  /** Send an extra message outside the normal state updates (to one player, or everyone if null). */
  send(to: string | null, msg: ServerMsg, except?: string): void;
}

/** Everything a game needs to start a round. */
export interface RoundSetup<Memory> {
  ctx: GameContext;
  players: string[]; // online players at the start, in join order
  /** Team of every player (team games only use this). */
  teams: Record<string, TeamId>;
  settings: RoomSettings;
  /** Kept by the room between rounds of the same game, e.g. which words were used. */
  memory: Memory;
}

export interface ActionResult {
  changed: boolean;
  error?: ErrorCode;
}

export interface Game {
  readonly id: GameId;
  /** Server time (ms) when the current step ends, or null if nothing is timed. */
  readonly deadline: number | null;
  /** True once the round's results are showing. */
  readonly finished: boolean;
  /** A player made a move. */
  handle(playerId: string, action: GameAction): ActionResult;
  /** The deadline passed. Return true if anything changed. */
  onTimeout(): boolean;
  /** Someone connected or disconnected. Return true if anything changed. */
  onPresenceChange(): boolean;
  /** What one player is allowed to see. */
  view(playerId: string): GameView;
}

export const NO_CHANGE: ActionResult = { changed: false };
export const CHANGED: ActionResult = { changed: true };

export function shuffle<T>(items: readonly T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function randomInt(min: number, max: number): number {
  return min + Math.floor(Math.random() * (max - min + 1));
}

/** Pick an index from a list that hasn't been used recently; starts over when all are used. */
export function pickUnused(length: number, used: Set<number>): number {
  if (used.size >= length) used.clear();
  const free: number[] = [];
  for (let i = 0; i < length; i++) if (!used.has(i)) free.push(i);
  const index = free[Math.floor(Math.random() * free.length)];
  used.add(index);
  return index;
}

/** Collapse whitespace, trim and cut to a maximum length. */
export function cleanText(raw: unknown, max: number): string {
  return String(raw ?? "")
    .replace(/[\u0000-\u001f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

/** Add team points to a tally and to the room's team scores. Negative points are allowed. */
export function awardTeam(ctx: GameContext, points: TeamPoints, team: TeamId, n: number) {
  if (!n) return;
  points[team] += n;
  ctx.addTeamPoints(team, n);
}

/** Players of one team, in the round's order. */
export function teamMembers(order: string[], teams: Record<string, TeamId>, team: TeamId): string[] {
  return order.filter((id) => teams[id] === team);
}

/** Add points to a tally and to the room's scores. */
export function award(ctx: GameContext, points: Record<string, number>, playerId: string, n: number) {
  if (n <= 0) return;
  points[playerId] = (points[playerId] ?? 0) + n;
  ctx.addPoints(playerId, n);
}
