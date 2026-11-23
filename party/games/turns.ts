/**
 * Timed team turns: Forbidden words (الكلمة الممنوعة), Act it out (مثّلها)
 * and Draw relay (ارسم وخمّن). Runs only on the server.
 *
 * A round is several turns; teams take turns and the player who describes,
 * acts or draws moves around each team. Each turn:
 *   ready   -> the player taps Start when their team is ready
 *   play    -> a timer runs; the player works through cards
 *   summary -> a few seconds showing the cards from that turn
 * After the last turn, results.
 *
 * Forbidden words: describe the word without saying the banned words.
 *   The describer taps Got it or Skip. The other team sees the card too
 *   and can Buzz if a banned word is said.
 * Act it out: act the word without speaking. Got it / Skip.
 * Draw relay: draw the word; teammates type guesses, which the server checks.
 *
 * Scoring per card: Got it +1, Buzz −1, Skip 0 (for the playing team).
 */
import {
  LIMITS,
  TIMERS,
  type CardResult,
  type CharadesView,
  type DrawView,
  type GameAction,
  type Lang,
  type Stroke,
  type TabooView,
  type TeamId,
  type TeamPoints,
  type TurnPhase,
} from "../../shared/types";
import { CHARADES, DRAW_WORDS, TABOO_CARDS, type TurnCard } from "../../content/team-cards";
import { sameAnswer } from "../../shared/normalize";
import { CHANGED, NO_CHANGE, awardTeam, cleanText, shuffle, teamMembers, type ActionResult, type Game, type GameContext, type RoundSetup } from "./game";

export type TurnKind = "taboo" | "charades" | "draw";

/** Turns each team gets per round. */
const TURNS_PER_TEAM = 2;
/** How many recent guesses Draw relay shows. */
const GUESS_FEED = 8;
const COLORS = 8;
const WIDTHS = 3;

export interface TurnsMemory {
  round: number;
  used: Record<Lang, Set<number>>;
  nextTeam: TeamId;
  playerTurn: TeamPoints;
}

export const newTurnsMemory = (): TurnsMemory => ({
  round: 0,
  used: { en: new Set(), ar: new Set() },
  nextTeam: Math.random() < 0.5 ? 0 : 1,
  playerTurn: [0, 0],
});

const DECKS: Record<TurnKind, Record<Lang, TurnCard[]>> = {
  taboo: TABOO_CARDS,
  charades: CHARADES,
  draw: DRAW_WORDS,
};

export function startTurns(kind: TurnKind, { ctx, players, teams, settings, memory }: RoundSetup<TurnsMemory>): TurnsGame {
  const first = memory.nextTeam;
  memory.nextTeam = first === 0 ? 1 : 0;
  const turns: { team: TeamId; playerId: string }[] = [];
  for (let i = 0; i < TURNS_PER_TEAM * 2; i++) {
    const team = (i % 2 === 0 ? first : first === 0 ? 1 : 0) as TeamId;
    const members = teamMembers(players, teams, team);
    turns.push({ team, playerId: members[memory.playerTurn[team]++ % members.length] });
  }
  memory.round++;
  return new TurnsGame(kind, ctx, memory.round, players, teams, turns, DECKS[kind][settings.lang], memory.used[settings.lang]);
}

export class TurnsGame implements Game {
  phase: TurnPhase = "ready";
  deadline: number | null;
  turnIndex = 0;
  card: TurnCard | null = null;
  done: { word: string; result: CardResult }[] = [];
  turnPoints = 0;
  history: { team: TeamId; playerId: string; points: number }[] = [];
  points: TeamPoints = [0, 0];
  // Draw relay
  strokes: Stroke[] = [];
  drawingId = 0;
  guesses: { playerId: string; text: string; right: boolean }[] = [];

  constructor(
    readonly id: TurnKind,
    private ctx: GameContext,
    readonly round: number,
    readonly order: string[],
    private teams: Record<string, TeamId>,
    readonly turns: { team: TeamId; playerId: string }[],
    private deck: TurnCard[],
    private used: Set<number>,
  ) {
    this.deadline = ctx.now() + TIMERS.turnReady * 1000;
  }

  get finished() {
    return this.phase === "results";
  }

  private get turn() {
    return this.turns[this.turnIndex];
  }

  /** Next unused card; starts the deck over when everything has been played. */
  private drawCard(): TurnCard {
    if (this.used.size >= this.deck.length) this.used.clear();
    const free = this.deck.map((_, i) => i).filter((i) => !this.used.has(i));
    const index = shuffle(free)[0];
    this.used.add(index);
    return this.deck[index];
  }

  private startPlay() {
    this.phase = "play";
    this.card = this.drawCard();
    this.deadline = this.ctx.now() + (this.id === "draw" ? TIMERS.drawPlay : TIMERS.turnPlay) * 1000;
    this.newDrawing();
  }

  private newDrawing() {
    this.strokes = [];
    this.drawingId++;
  }

  private finishCard(result: CardResult) {
    if (!this.card) return;
    this.done.push({ word: this.card.word, result });
    const delta = result === "got" ? 1 : result === "buzz" ? -1 : 0;
    this.turnPoints += delta;
    awardTeam(this.ctx, this.points, this.turn.team, delta);
    this.card = this.drawCard();
    if (this.id === "draw") this.newDrawing();
  }

  private endTurn() {
    this.history.push({ team: this.turn.team, playerId: this.turn.playerId, points: this.turnPoints });
    this.card = null;
    this.phase = "summary";
    this.deadline = this.ctx.now() + TIMERS.turnSummary * 1000;
  }

  private nextTurn() {
    this.turnIndex++;
    this.done = [];
    this.turnPoints = 0;
    this.guesses = [];
    this.newDrawing();
    if (this.turnIndex >= this.turns.length) {
      this.turnIndex = this.turns.length - 1;
      this.phase = "results";
      this.deadline = null;
      return;
    }
    this.phase = "ready";
    this.deadline = this.ctx.now() + TIMERS.turnReady * 1000;
    // The next player isn't here: skip their turn.
    if (!this.ctx.isConnected(this.turn.playerId)) {
      this.history.push({ team: this.turn.team, playerId: this.turn.playerId, points: 0 });
      this.nextTurn();
    }
  }

  handle(playerId: string, action: GameAction): ActionResult {
    if (!this.order.includes(playerId) || this.phase === "results") return NO_CHANGE;
    const isPlayer = playerId === this.turn.playerId;
    const onOtherTeam = this.teams[playerId] !== this.turn.team;

    switch (action.type) {
      case "begin":
        if (this.phase !== "ready" || !isPlayer) return NO_CHANGE;
        this.startPlay();
        return CHANGED;

      case "got":
        if (this.phase !== "play" || !isPlayer || this.id === "draw") return NO_CHANGE;
        this.finishCard("got");
        return CHANGED;

      case "skip":
        if (this.phase !== "play" || !isPlayer) return NO_CHANGE;
        this.finishCard("skip");
        return CHANGED;

      case "buzz":
        if (this.phase !== "play" || this.id !== "taboo" || !onOtherTeam) return NO_CHANGE;
        this.finishCard("buzz");
        return CHANGED;

      case "stroke": {
        if (this.phase !== "play" || this.id !== "draw" || !isPlayer) return NO_CHANGE;
        const stroke = cleanStroke(action.stroke);
        if (!stroke) return NO_CHANGE;
        this.strokes.push(stroke);
        // Strokes go out on their own, without a full state update, so drawing stays smooth.
        this.ctx.send(null, { type: "strokes", drawingId: this.drawingId, from: this.strokes.length - 1, strokes: [stroke] }, playerId);
        return NO_CHANGE;
      }

      case "clear":
        if (this.phase !== "play" || this.id !== "draw" || !isPlayer) return NO_CHANGE;
        this.newDrawing();
        return CHANGED;

      case "strokesync": {
        if (this.id !== "draw") return NO_CHANGE;
        const from = Math.max(0, Math.floor(Number(action.from) || 0));
        this.ctx.send(playerId, { type: "strokes", drawingId: this.drawingId, from, strokes: this.strokes.slice(from) });
        return NO_CHANGE;
      }

      case "drawguess": {
        if (this.phase !== "play" || this.id !== "draw" || isPlayer || onOtherTeam || !this.card) return NO_CHANGE;
        const text = cleanText(action.text, LIMITS.guessLength);
        if (!text) return NO_CHANGE;
        const right = sameAnswer(text, this.card.word) || (this.card.accept ?? []).some((a) => sameAnswer(text, a));
        this.guesses = [...this.guesses, { playerId, text, right }].slice(-GUESS_FEED);
        if (right) this.finishCard("got");
        return CHANGED;
      }
    }
    return NO_CHANGE;
  }

  onTimeout(): boolean {
    if (this.deadline === null || this.ctx.now() < this.deadline - 250) return false;
    if (this.phase === "ready") this.startPlay();
    else if (this.phase === "play") this.endTurn();
    else if (this.phase === "summary") this.nextTurn();
    else return false;
    return true;
  }

  onPresenceChange(): boolean {
    if (this.ctx.isConnected(this.turn.playerId)) return false;
    if (this.phase === "ready") {
      this.history.push({ team: this.turn.team, playerId: this.turn.playerId, points: 0 });
      this.nextTurn();
      return true;
    }
    if (this.phase === "play") {
      this.endTurn();
      return true;
    }
    return false;
  }

  /** Who can see the card: the player whose turn it is and the other team. */
  private seesCard(playerId: string): boolean {
    return playerId === this.turn.playerId || (this.order.includes(playerId) && this.teams[playerId] !== this.turn.team);
  }

  view(playerId: string): TabooView | CharadesView | DrawView {
    const base = {
      round: this.round,
      phase: this.phase,
      playing: this.order.includes(playerId),
      order: this.order,
      deadline: this.deadline,
      turnIndex: this.turnIndex,
      turnsTotal: this.turns.length,
      team: this.turn.team,
      playerId: this.turn.playerId,
      done: this.done,
      turnPoints: this.turnPoints,
      results: this.phase === "results" ? { turns: this.history, points: this.points } : null,
    };
    const card = this.card && this.seesCard(playerId) ? this.card : null;
    if (this.id === "taboo") return { ...base, id: "taboo", card: card ? { word: card.word, banned: card.banned ?? [] } : null };
    if (this.id === "charades") return { ...base, id: "charades", card: card ? { word: card.word, hint: card.hint ?? "" } : null };
    return {
      ...base,
      id: "draw",
      card: card ? { word: card.word } : null,
      drawingId: this.drawingId,
      strokeCount: this.strokes.length,
      guesses: this.guesses,
    };
  }
}

/** Check a stroke from the browser: known colour and width, sane coordinates. */
function cleanStroke(raw: unknown): Stroke | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Stroke;
  const c = Number(s.c);
  const w = Number(s.w);
  if (!Number.isInteger(c) || c < 0 || c >= COLORS || !Number.isInteger(w) || w < 0 || w >= WIDTHS) return null;
  if (!Array.isArray(s.p) || s.p.length < 2 || s.p.length % 2 !== 0 || s.p.length > LIMITS.maxStrokePoints * 2) return null;
  const p = s.p.map((n) => Math.min(1000, Math.max(0, Math.round(Number(n)))));
  if (p.some((n) => !Number.isFinite(n))) return null;
  return { c, w, p };
}
