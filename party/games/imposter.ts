/**
 * Imposter (الدخيل). Runs only on the server.
 *
 * Flow of one round:
 *   reveal  -> everyone privately looks at their word and taps "Ready"
 *   clues   -> players take turns typing a short clue about their word
 *   vote    -> everyone votes for who they think the imposter is
 *   guess   -> ("No word" mode only) a caught imposter gets one try to guess the word
 *   results -> reveal the imposter, both words, the votes and points
 *
 * Scoring:
 *   +1 for each player who voted for the imposter
 *   +3 for the imposter if they escape (not the single most-voted player)
 *   +2 for a caught imposter who guesses the word ("No word" mode)
 */
import { LIMITS, TIMERS, type Clue, type GameAction, type ImposterMode, type ImposterPhase, type ImposterResults, type ImposterView, type Lang } from "../../shared/types";
import { IMPOSTER_WORDS, type WordPair } from "../../content/imposter-words";
import { containsWord, sameAnswer } from "../../shared/normalize";
import { CHANGED, NO_CHANGE, cleanText, pickUnused, shuffle, type ActionResult, type Game, type GameContext, type RoundSetup } from "./game";

export interface ImposterMemory {
  round: number;
  usedPairs: Record<Lang, Set<number>>;
  lastImposter: string | null;
}

export const newImposterMemory = (): ImposterMemory => ({
  round: 0,
  usedPairs: { en: new Set(), ar: new Set() },
  lastImposter: null,
});

/** Pick an imposter, avoiding the same person twice in a row. */
export function pickImposter(players: string[], last: string | null): string {
  const pool = players.length > 1 ? players.filter((p) => p !== last) : players;
  return pool[Math.floor(Math.random() * pool.length)];
}

export function startImposter({ ctx, players, settings, memory }: RoundSetup<ImposterMemory>): ImposterGame {
  const list = IMPOSTER_WORDS[settings.lang];
  const pair = list[pickUnused(list.length, memory.usedPairs[settings.lang])];
  const imposterId = pickImposter(players, memory.lastImposter);
  memory.lastImposter = imposterId;
  memory.round++;
  return new ImposterGame(ctx, memory.round, players, imposterId, pair, settings.imposterMode, settings.clueRounds);
}

export class ImposterGame implements Game {
  readonly id = "imposter";
  phase: ImposterPhase = "reveal";
  readonly order: string[];
  readonly category: string;
  readonly word: string;
  readonly imposterWord: string | null;
  turnIndex = 0;
  clueRound = 1;
  clues: Clue[] = [];
  deadline: number | null;
  ready = new Set<string>();
  votes = new Map<string, string>();
  caught = false;
  guess: string | null = null;
  guessCorrect: boolean | null = null;
  results: ImposterResults | null = null;

  constructor(
    private ctx: GameContext,
    readonly round: number,
    players: string[],
    readonly imposterId: string,
    pair: WordPair,
    readonly mode: ImposterMode,
    readonly clueRounds: number,
  ) {
    this.category = pair.category;
    // Randomly decide which word of the pair the imposter gets.
    const [normal, other] = Math.random() < 0.5 ? pair.words : [pair.words[1], pair.words[0]];
    this.word = normal;
    this.imposterWord = mode === "undercover" ? other : null;

    // Shuffle turn order. In "No word" mode the imposter never goes first,
    // since they'd have nothing to build their clue on.
    let order = shuffle(players);
    if (mode === "noword" && order[0] === imposterId && order.length > 1) {
      order = [...order.slice(1), order[0]];
    }
    this.order = order;
    this.deadline = ctx.now() + TIMERS.reveal * 1000;
  }

  get finished() {
    return this.phase === "results";
  }

  /** Players in this round who are currently online. */
  private activePlayers(): string[] {
    return this.order.filter((id) => this.ctx.isConnected(id));
  }

  private wordFor(playerId: string): string | null {
    if (!this.order.includes(playerId)) return null;
    if (playerId === this.imposterId) return this.imposterWord;
    return this.word;
  }

  handle(playerId: string, action: GameAction): ActionResult {
    if (!this.order.includes(playerId)) return NO_CHANGE;

    switch (action.type) {
      case "ready": {
        if (this.phase !== "reveal" || this.ready.has(playerId)) return NO_CHANGE;
        this.ready.add(playerId);
        if (this.activePlayers().every((id) => this.ready.has(id))) this.startClues();
        return CHANGED;
      }

      case "clue": {
        if (this.phase !== "clues" || this.order[this.turnIndex] !== playerId) return NO_CHANGE;
        const text = cleanText(action.text, LIMITS.clueLength);
        if (!text) return NO_CHANGE;
        const own = this.wordFor(playerId);
        if (own && containsWord(text, own)) return { changed: false, error: "clue_has_word" };
        this.clues.push({ playerId, text, round: this.clueRound });
        this.advanceTurn();
        return CHANGED;
      }

      case "vote": {
        if (this.phase !== "vote") return NO_CHANGE;
        const target = String(action.target);
        if (target === playerId || !this.order.includes(target)) return NO_CHANGE;
        this.votes.set(playerId, target);
        if (this.activePlayers().every((id) => this.votes.has(id))) this.tally();
        return CHANGED;
      }

      case "guess": {
        if (this.phase !== "guess" || playerId !== this.imposterId) return NO_CHANGE;
        const text = cleanText(action.text, LIMITS.guessLength);
        if (!text) return NO_CHANGE;
        this.guess = text;
        this.guessCorrect = sameAnswer(text, this.word);
        this.finish();
        return CHANGED;
      }
    }
    return NO_CHANGE;
  }

  onTimeout(): boolean {
    if (this.deadline === null || this.ctx.now() < this.deadline - 250) return false;
    switch (this.phase) {
      case "reveal":
        this.startClues();
        return true;
      case "clues":
        // Player ran out of time: record an empty clue and move on.
        this.clues.push({ playerId: this.order[this.turnIndex], text: "", round: this.clueRound });
        this.advanceTurn();
        return true;
      case "vote":
        this.tally();
        return true;
      case "guess":
        this.finish();
        return true;
      default:
        return false;
    }
  }

  onPresenceChange(): boolean {
    const active = this.activePlayers();
    if (this.phase === "reveal" && active.length > 0 && active.every((id) => this.ready.has(id))) {
      this.startClues();
      return true;
    }
    if (this.phase === "clues" && !this.ctx.isConnected(this.order[this.turnIndex])) {
      this.advanceTurn();
      return true;
    }
    if (this.phase === "vote" && active.length > 0 && active.every((id) => this.votes.has(id))) {
      this.tally();
      return true;
    }
    return false;
  }

  private startClues() {
    this.phase = "clues";
    this.turnIndex = 0;
    this.clueRound = 1;
    if (!this.ctx.isConnected(this.order[0])) {
      this.advanceTurn();
    } else {
      this.deadline = this.ctx.now() + TIMERS.clue * 1000;
    }
  }

  /** Move to the next online player; after the last clue round, go to voting. */
  private advanceTurn() {
    for (let steps = 0; steps < this.order.length * (this.clueRounds + 1); steps++) {
      this.turnIndex++;
      if (this.turnIndex >= this.order.length) {
        this.turnIndex = 0;
        this.clueRound++;
        if (this.clueRound > this.clueRounds) {
          this.startVote();
          return;
        }
      }
      if (this.ctx.isConnected(this.order[this.turnIndex])) {
        this.deadline = this.ctx.now() + TIMERS.clue * 1000;
        return;
      }
    }
    this.startVote();
  }

  private startVote() {
    this.phase = "vote";
    this.deadline = this.ctx.now() + TIMERS.vote * 1000;
  }

  private tally() {
    const counts = new Map<string, number>();
    for (const target of this.votes.values()) counts.set(target, (counts.get(target) ?? 0) + 1);
    const max = Math.max(0, ...counts.values());
    const top = [...counts.entries()].filter(([, n]) => n === max).map(([id]) => id);
    // Caught only if the imposter is the single most-voted player. Ties let them escape.
    this.caught = max > 0 && top.length === 1 && top[0] === this.imposterId;

    if (this.caught && this.mode === "noword") {
      this.phase = "guess";
      this.deadline = this.ctx.now() + TIMERS.guess * 1000;
    } else {
      this.finish();
    }
  }

  private finish() {
    const points: Record<string, number> = {};
    const add = (id: string, n: number) => {
      points[id] = (points[id] ?? 0) + n;
    };
    for (const [voter, target] of this.votes) {
      if (voter !== this.imposterId && target === this.imposterId) add(voter, 1);
    }
    if (!this.caught) add(this.imposterId, 3);
    if (this.caught && this.guessCorrect) add(this.imposterId, 2);
    for (const [id, n] of Object.entries(points)) this.ctx.addPoints(id, n);

    this.results = {
      imposterId: this.imposterId,
      word: this.word,
      imposterWord: this.imposterWord,
      votes: Object.fromEntries(this.votes),
      caught: this.caught,
      guess: this.guess,
      guessCorrect: this.guessCorrect,
      points,
    };
    this.phase = "results";
    this.deadline = null;
  }

  view(playerId: string): ImposterView {
    const playing = this.order.includes(playerId);
    return {
      id: "imposter",
      round: this.round,
      phase: this.phase,
      mode: this.mode,
      category: this.category,
      yourWord: this.wordFor(playerId),
      youKnowYouAreImposter: this.mode === "noword" && playerId === this.imposterId,
      playing,
      order: this.order,
      turn: this.phase === "clues" ? this.order[this.turnIndex] : null,
      clueRound: this.clueRound,
      clueRounds: this.clueRounds,
      clues: this.clues,
      deadline: this.deadline,
      readyIds: [...this.ready],
      votedIds: [...this.votes.keys()],
      yourVote: this.votes.get(playerId) ?? null,
      guesserId: this.phase === "guess" ? this.imposterId : null,
      results: this.phase === "results" ? this.results : null,
    };
  }
}
