/**
 * Spymasters (الجواسيس). A team game. Runs only on the server.
 *
 * 25 words on a grid. The starting team has 9 words hidden on it, the other
 * team 8; 7 are neutral and 1 is the assassin. Each team has a spymaster who
 * sees the colours (the "key"); everyone else only sees words.
 *
 * On a team's turn:
 *   clue  -> their spymaster gives a one-word clue and a number
 *   guess -> teammates tap a card to suggest it (everyone sees who tapped
 *            what) and tap it again to open it. They can open up to
 *            number + 1 cards (any number for a 0 or ∞ clue), and stop
 *            early with "End turn".
 * Opening the other team's word or a neutral word ends the turn.
 * Opening the assassin loses the game. Finding all your words wins it.
 *
 * Scoring: +3 for the winning team. Spymasters move around each team.
 */
import { SPY_UNLIMITED, TIMERS, type GameAction, type Lang, type SpyColor, type SpyLogEntry, type SpiesPhase, type SpiesView, type TeamId, type TeamPoints } from "../../shared/types";
import { SPY_WORDS } from "../../content/spy-words";
import { containsWord } from "../../shared/normalize";
import { CHANGED, NO_CHANGE, awardTeam, cleanText, shuffle, teamMembers, type ActionResult, type Game, type GameContext, type RoundSetup } from "./game";

export interface SpiesMemory {
  round: number;
  usedWords: Record<Lang, Set<string>>;
  spymasterTurn: TeamPoints;
}

export const newSpiesMemory = (): SpiesMemory => ({
  round: 0,
  usedWords: { en: new Set(), ar: new Set() },
  spymasterTurn: [0, 0],
});

const other = (t: TeamId): TeamId => (t === 0 ? 1 : 0);

export function startSpies({ ctx, players, teams, settings, memory }: RoundSetup<SpiesMemory>): SpiesGame {
  const lang = settings.lang;
  const used = memory.usedWords[lang];
  let fresh = SPY_WORDS[lang].filter((w) => !used.has(w));
  if (fresh.length < 25) {
    used.clear();
    fresh = SPY_WORDS[lang];
  }
  const words = shuffle(fresh).slice(0, 25);
  words.forEach((w) => used.add(w));

  const first: TeamId = Math.random() < 0.5 ? 0 : 1;
  const key: SpyColor[] = shuffle([
    ...Array<SpyColor>(9).fill(`team${first}`),
    ...Array<SpyColor>(8).fill(`team${other(first)}`),
    ...Array<SpyColor>(7).fill("neutral"),
    "assassin",
  ]);

  const spymasters = ([0, 1] as TeamId[]).map((t) => {
    const members = teamMembers(players, teams, t);
    return members[memory.spymasterTurn[t]++ % members.length];
  }) as [string, string];
  memory.round++;
  return new SpiesGame(ctx, memory.round, players, teams, words, key, first, spymasters);
}

export class SpiesGame implements Game {
  readonly id = "spies";
  phase: SpiesPhase = "clue";
  deadline: number | null;
  revealed: boolean[];
  clue: { word: string; count: number } | null = null;
  guessesLeft = 0;
  marks = new Map<string, number>(); // player -> card they suggested
  log: SpyLogEntry[] = [];
  winner: TeamId | null = null;
  reason: "found_all" | "assassin" = "found_all";
  points: TeamPoints = [0, 0];

  constructor(
    private ctx: GameContext,
    readonly round: number,
    readonly order: string[],
    private teams: Record<string, TeamId>,
    readonly words: string[],
    readonly key: SpyColor[],
    public turn: TeamId,
    readonly spymasters: [string, string],
  ) {
    this.revealed = words.map(() => false);
    this.deadline = ctx.now() + TIMERS.spyClue * 1000;
  }

  get finished() {
    return this.phase === "results";
  }

  private left(team: TeamId): number {
    return this.key.filter((c, i) => c === `team${team}` && !this.revealed[i]).length;
  }

  private isOperative(id: string): boolean {
    return this.order.includes(id) && this.teams[id] === this.turn && id !== this.spymasters[this.turn];
  }

  handle(playerId: string, action: GameAction): ActionResult {
    switch (action.type) {
      case "spyclue": {
        if (this.phase !== "clue" || playerId !== this.spymasters[this.turn]) return NO_CHANGE;
        const word = cleanText(action.word, 30);
        const count = Math.round(Number(action.count));
        if (!word || !Number.isInteger(count) || count < 0 || count > SPY_UNLIMITED) return NO_CHANGE;
        // The clue can't be (or contain) a word that's still on the board, or the other way round.
        const onBoard = this.words.some(
          (w, i) => !this.revealed[i] && (containsWord(word, w) || (word.length >= 3 && containsWord(w, word))),
        );
        if (onBoard) return { changed: false, error: "clue_on_board" };
        this.clue = { word, count };
        this.log.push({ team: this.turn, by: playerId, word, count, picks: [] });
        // 0 and ∞ both mean "as many as you like"; otherwise one more than the number.
        this.guessesLeft = count === 0 || count === SPY_UNLIMITED ? 25 : count + 1;
        this.marks.clear();
        this.phase = "guess";
        this.deadline = this.ctx.now() + TIMERS.spyGuess * 1000;
        return CHANGED;
      }

      case "tap": {
        if (this.phase !== "guess" || !this.isOperative(playerId)) return NO_CHANGE;
        const card = Number(action.card);
        if (!Number.isInteger(card) || card < 0 || card >= 25 || this.revealed[card]) return NO_CHANGE;
        if (this.marks.get(playerId) === card) this.open(card, playerId);
        else this.marks.set(playerId, card);
        return CHANGED;
      }

      case "endturn": {
        if (this.phase !== "guess" || !this.isOperative(playerId)) return NO_CHANGE;
        this.nextTurn();
        return CHANGED;
      }
    }
    return NO_CHANGE;
  }

  private open(card: number, by: string) {
    this.revealed[card] = true;
    this.log.at(-1)?.picks.push({ card, by, color: this.key[card] });
    for (const [id, c] of this.marks) if (c === card) this.marks.delete(id);
    const color = this.key[card];
    if (color === "assassin") return this.finish(other(this.turn), "assassin");
    if (this.left(0) === 0) return this.finish(0, "found_all");
    if (this.left(1) === 0) return this.finish(1, "found_all");
    if (color !== `team${this.turn}`) return this.nextTurn();
    this.guessesLeft--;
    if (this.guessesLeft <= 0) this.nextTurn();
  }

  private nextTurn() {
    this.turn = other(this.turn);
    this.clue = null;
    this.guessesLeft = 0;
    this.marks.clear();
    this.phase = "clue";
    this.deadline = this.ctx.now() + TIMERS.spyClue * 1000;
  }

  private finish(winner: TeamId, reason: "found_all" | "assassin") {
    this.winner = winner;
    this.reason = reason;
    awardTeam(this.ctx, this.points, winner, 3);
    this.phase = "results";
    this.deadline = null;
  }

  onTimeout(): boolean {
    if (this.phase === "results" || this.deadline === null || this.ctx.now() < this.deadline - 250) return false;
    this.nextTurn(); // no clue in time, or out of time guessing: the other team's turn
    return true;
  }

  onPresenceChange(): boolean {
    return false; // turns are timed, so nobody blocks the game
  }

  view(playerId: string): SpiesView {
    const results = this.phase === "results";
    const seesKey = results || this.spymasters.includes(playerId);
    const marks: Record<number, string[]> = {};
    for (const [id, card] of this.marks) (marks[card] ??= []).push(id);
    return {
      id: "spies",
      round: this.round,
      phase: this.phase,
      playing: this.order.includes(playerId),
      order: this.order,
      deadline: this.deadline,
      spymasters: this.spymasters,
      turn: this.turn,
      cards: this.words.map((word, i) => ({
        word,
        revealed: this.revealed[i],
        color: seesKey || this.revealed[i] ? this.key[i] : null,
      })),
      clue: this.clue,
      guessesLeft: this.guessesLeft,
      marks,
      log: this.log,
      left: [this.left(0), this.left(1)],
      results: results ? { winner: this.winner!, reason: this.reason, points: this.points } : null,
    };
  }
}
