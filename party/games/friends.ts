/**
 * Know your friends (كم تعرف أصحابك؟). Runs only on the server.
 *
 * Each round one player is in the spotlight. Everyone sees a question about
 * them with four options. The spotlight player secretly picks their real
 * answer while everyone else guesses it, all at the same time.
 *
 * Scoring:
 *   +1 for each player who guesses the spotlight player's answer
 *   +1 for the spotlight player for every friend who guessed right
 *      (so answering honestly pays)
 *
 * The spotlight moves to the next player every round.
 */
import { TIMERS, type FriendsPhase, type FriendsView, type GameAction, type Lang } from "../../shared/types";
import { FRIENDS_QUESTIONS, type FriendsQuestion } from "../../content/friends-questions";
import { CHANGED, NO_CHANGE, award, pickUnused, type ActionResult, type Game, type GameContext, type RoundSetup } from "./game";

export interface FriendsMemory {
  round: number;
  used: Record<Lang, Set<number>>;
  lastSpotlight: string | null;
}

export const newFriendsMemory = (): FriendsMemory => ({
  round: 0,
  used: { en: new Set(), ar: new Set() },
  lastSpotlight: null,
});

/** Next player after the last spotlight, in join order. */
function nextSpotlight(players: string[], last: string | null): string {
  if (!last) return players[0];
  const i = players.indexOf(last);
  return players[(i + 1) % players.length] ?? players[0];
}

export function startFriends({ ctx, players, settings, memory }: RoundSetup<FriendsMemory>): FriendsGame {
  const list = FRIENDS_QUESTIONS[settings.lang];
  const question = list[pickUnused(list.length, memory.used[settings.lang])];
  const spotlight = nextSpotlight(players, memory.lastSpotlight);
  memory.lastSpotlight = spotlight;
  memory.round++;
  return new FriendsGame(ctx, memory.round, players, spotlight, question);
}

export class FriendsGame implements Game {
  readonly id = "friends";
  phase: FriendsPhase = "answer";
  deadline: number | null;
  picks = new Map<string, number>();
  points: Record<string, number> = {};
  readonly question: string;

  constructor(
    private ctx: GameContext,
    readonly round: number,
    readonly order: string[],
    readonly spotlightId: string,
    private q: FriendsQuestion,
  ) {
    this.question = q.q.split("{name}").join(ctx.nameOf(spotlightId));
    this.deadline = ctx.now() + TIMERS.friendsAnswer * 1000;
  }

  get finished() {
    return this.phase === "results";
  }

  private active(): string[] {
    return this.order.filter((id) => this.ctx.isConnected(id));
  }

  private everyoneAnswered(): boolean {
    const active = this.active();
    return active.length > 0 && active.every((id) => this.picks.has(id));
  }

  handle(playerId: string, action: GameAction): ActionResult {
    if (action.type !== "pick" || this.phase !== "answer" || !this.order.includes(playerId)) return NO_CHANGE;
    const option = Number(action.option);
    if (!Number.isInteger(option) || option < 0 || option >= this.q.options.length) return NO_CHANGE;
    this.picks.set(playerId, option);
    if (this.everyoneAnswered()) this.finish();
    return CHANGED;
  }

  onTimeout(): boolean {
    if (this.phase !== "answer" || this.deadline === null || this.ctx.now() < this.deadline - 250) return false;
    this.finish();
    return true;
  }

  onPresenceChange(): boolean {
    if (this.phase === "answer" && this.everyoneAnswered()) {
      this.finish();
      return true;
    }
    return false;
  }

  private finish() {
    const answer = this.picks.get(this.spotlightId);
    if (answer !== undefined) {
      for (const [id, pick] of this.picks) {
        if (id === this.spotlightId || pick !== answer) continue;
        award(this.ctx, this.points, id, 1);
        award(this.ctx, this.points, this.spotlightId, 1);
      }
    }
    this.phase = "results";
    this.deadline = null;
  }

  view(playerId: string): FriendsView {
    const results = this.phase === "results";
    return {
      id: "friends",
      round: this.round,
      phase: this.phase,
      playing: this.order.includes(playerId),
      order: this.order,
      deadline: this.deadline,
      spotlightId: this.spotlightId,
      question: this.question,
      options: this.q.options,
      answeredIds: [...this.picks.keys()],
      yourPick: this.picks.get(playerId) ?? null,
      results: results
        ? {
            answer: this.picks.get(this.spotlightId) ?? null,
            picks: Object.fromEntries(this.picks),
            points: this.points,
          }
        : null,
    };
  }
}
