/**
 * Group feud (ماذا قالت المجموعة؟). A team game. Runs only on the server.
 *
 *   answer  -> everyone, on both teams, privately answers a question
 *              ("Something you take to the beach")
 *   guess   -> the answers become a hidden board, most common first. Teams
 *              take turns guessing what the group said; each team has 3 guesses.
 *   results -> the whole board
 *
 * Scoring: a team that finds an answer gets one point per player who gave it.
 */
import { LIMITS, TIMERS, type FeudPhase, type FeudTile, type FeudView, type GameAction, type Lang, type TeamId, type TeamPoints } from "../../shared/types";
import { FEUD_QUESTIONS } from "../../content/feud-questions";
import { sameAnswer } from "../../shared/normalize";
import { CHANGED, NO_CHANGE, awardTeam, cleanText, pickUnused, type ActionResult, type Game, type GameContext, type RoundSetup } from "./game";

const BOARD_MAX = 8;
const GUESSES_PER_TEAM = 3;

export interface FeudMemory {
  round: number;
  used: Record<Lang, Set<number>>;
  nextTeam: TeamId;
}

export const newFeudMemory = (): FeudMemory => ({
  round: 0,
  used: { en: new Set(), ar: new Set() },
  nextTeam: Math.random() < 0.5 ? 0 : 1,
});

interface Group {
  text: string; // the first spelling given
  answers: string[]; // every spelling given
  count: number;
  team: TeamId | null;
}

export function startFeud({ ctx, players, teams, settings, memory }: RoundSetup<FeudMemory>): FeudGame {
  const list = FEUD_QUESTIONS[settings.lang];
  const question = list[pickUnused(list.length, memory.used[settings.lang])];
  const first = memory.nextTeam;
  memory.nextTeam = first === 0 ? 1 : 0;
  memory.round++;
  return new FeudGame(ctx, memory.round, players, teams, question, first);
}

export class FeudGame implements Game {
  readonly id = "feud";
  phase: FeudPhase = "answer";
  deadline: number | null;
  answers = new Map<string, string>();
  board: Group[] = [];
  guessesLeft: TeamPoints = [GUESSES_PER_TEAM, GUESSES_PER_TEAM];
  lastGuess: FeudView["lastGuess"] = null;
  points: TeamPoints = [0, 0];

  constructor(
    private ctx: GameContext,
    readonly round: number,
    readonly order: string[],
    private teams: Record<string, TeamId>,
    readonly question: string,
    public turn: TeamId,
  ) {
    this.deadline = ctx.now() + TIMERS.feudAnswer * 1000;
  }

  get finished() {
    return this.phase === "results";
  }

  private active(): string[] {
    return this.order.filter((id) => this.ctx.isConnected(id));
  }

  handle(playerId: string, action: GameAction): ActionResult {
    if (!this.order.includes(playerId)) return NO_CHANGE;

    if (action.type === "feudanswer" && this.phase === "answer") {
      const text = cleanText(action.text, LIMITS.answerLength);
      if (!text) return NO_CHANGE;
      this.answers.set(playerId, text);
      if (this.active().every((id) => this.answers.has(id))) this.startGuessing();
      return CHANGED;
    }

    if (action.type === "feudguess" && this.phase === "guess") {
      if (this.teams[playerId] !== this.turn) return NO_CHANGE;
      const text = cleanText(action.text, LIMITS.answerLength);
      if (!text) return NO_CHANGE;
      const tile = this.board.find((g) => g.team === null && g.answers.some((a) => sameAnswer(a, text)));
      if (tile) {
        tile.team = this.turn;
        awardTeam(this.ctx, this.points, this.turn, tile.count);
      }
      this.lastGuess = { team: this.turn, playerId, text, hit: !!tile };
      this.afterGuess();
      return CHANGED;
    }

    return NO_CHANGE;
  }

  private startGuessing() {
    for (const id of this.order) {
      const answer = this.answers.get(id);
      if (!answer) continue;
      const group = this.board.find((g) => g.answers.some((a) => sameAnswer(a, answer)));
      if (group) {
        group.answers.push(answer);
        group.count++;
      } else {
        this.board.push({ text: answer, answers: [answer], count: 1, team: null });
      }
    }
    this.board.sort((a, b) => b.count - a.count);
    this.board = this.board.slice(0, BOARD_MAX);
    if (!this.board.length) return this.finish();
    this.phase = "guess";
    this.deadline = this.ctx.now() + TIMERS.feudGuess * 1000;
  }

  private afterGuess() {
    this.guessesLeft[this.turn]--;
    const other: TeamId = this.turn === 0 ? 1 : 0;
    const allFound = this.board.every((g) => g.team !== null);
    if (allFound || (this.guessesLeft[0] <= 0 && this.guessesLeft[1] <= 0)) return this.finish();
    if (this.guessesLeft[other] > 0) this.turn = other;
    this.deadline = this.ctx.now() + TIMERS.feudGuess * 1000;
  }

  private finish() {
    this.phase = "results";
    this.deadline = null;
  }

  onTimeout(): boolean {
    if (this.deadline === null || this.ctx.now() < this.deadline - 250) return false;
    if (this.phase === "answer") this.startGuessing();
    else if (this.phase === "guess") {
      this.lastGuess = { team: this.turn, playerId: "", text: "", hit: false }; // ran out of time
      this.afterGuess();
    } else return false;
    return true;
  }

  onPresenceChange(): boolean {
    if (this.phase === "answer") {
      const active = this.active();
      if (active.length > 0 && active.every((id) => this.answers.has(id))) {
        this.startGuessing();
        return true;
      }
    }
    return false;
  }

  view(playerId: string): FeudView {
    const results = this.phase === "results";
    const board: FeudTile[] | null =
      this.phase === "answer"
        ? null
        : this.board.map((g) => {
            const show = results || g.team !== null;
            return { text: show ? g.text : null, count: show ? g.count : null, team: g.team };
          });
    return {
      id: "feud",
      round: this.round,
      phase: this.phase,
      playing: this.order.includes(playerId),
      order: this.order,
      deadline: this.deadline,
      question: this.question,
      answeredIds: [...this.answers.keys()],
      yourAnswer: this.answers.get(playerId) ?? null,
      board,
      turn: this.turn,
      guessesLeft: this.guessesLeft,
      lastGuess: this.lastGuess,
      results: results ? { points: this.points } : null,
    };
  }
}
