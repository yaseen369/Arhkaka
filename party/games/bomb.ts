/**
 * Word bomb (قنبلة الكلمات). Runs only on the server.
 *
 * Players sit in a circle passing a bomb. Whoever holds it must type a word
 * that contains the letters shown (like "ar" or "لم"). A valid word passes
 * the bomb to the next player with new letters. The fuse burns for a secret,
 * random time; whoever holds the bomb when it goes off loses a life. The last
 * player with lives left wins.
 *
 * Scoring: +3 for the winner, +1 for the last player knocked out.
 *
 * Words are checked against the dictionary in public/words/. Each word can
 * only be used once per round.
 */
import { LIMITS, TIMERS, type BombPhase, type BombReject, type BombView, type GameAction, type Lang } from "../../shared/types";
import { BOMB_PROMPTS } from "../../content/bomb-prompts";
import { normalizeAnswer, stripArticle } from "../../shared/normalize";
import { getDictionary } from "./dictionary";
import { CHANGED, NO_CHANGE, award, cleanText, randomInt, shuffle, type ActionResult, type Game, type GameContext, type RoundSetup } from "./game";

export interface BombMemory {
  round: number;
}

export const newBombMemory = (): BombMemory => ({ round: 0 });

/** Pause after an explosion before the fuse starts burning again, so everyone sees it. */
const AFTER_BOOM_MS = 1500;
/** Arabic words are often written with a joined prefix: و، ف، ب، ل، ك. */
const AR_PREFIX = /^[وفبلك]/;

export function startBomb({ ctx, players, settings, memory }: RoundSetup<BombMemory>): BombGame {
  memory.round++;
  return new BombGame(ctx, memory.round, shuffle(players), settings.bombLives, settings.lang, getDictionary(settings.lang));
}

export class BombGame implements Game {
  readonly id = "bomb";
  phase: BombPhase = "play";
  /** When the fuse runs out. Kept secret: the view always sends `deadline: null`. */
  deadline: number | null;
  lives: Record<string, number> = {};
  holder: string;
  prompt: string;
  typing = "";
  used = new Set<string>();
  recentPrompts: string[] = [];
  lastWord: BombView["lastWord"] = null;
  lastReject: BombView["lastReject"] = null;
  explosion: BombView["explosion"] = null;
  wordsPlayed = 0;
  knockedOut: string[] = [];
  winnerId: string | null = null;
  points: Record<string, number> = {};

  constructor(
    private ctx: GameContext,
    readonly round: number,
    readonly order: string[],
    readonly maxLives: number,
    readonly lang: Lang,
    /** null if the word list couldn't be loaded: then any word with the letters counts. */
    private dictionary: Set<string> | null,
  ) {
    for (const id of order) this.lives[id] = maxLives;
    this.holder = order[0];
    this.prompt = this.newPrompt();
    this.deadline = ctx.now() + this.fuse();
  }

  get finished() {
    return this.phase === "results";
  }

  private fuse(): number {
    return randomInt(TIMERS.bombFuseMin * 1000, TIMERS.bombFuseMax * 1000);
  }

  private hasLives(id: string): boolean {
    return (this.lives[id] ?? 0) > 0;
  }

  /**
   * The next player after `from` who still has lives, preferring players who
   * are online. (Someone whose phone locked keeps their lives and gets the
   * bomb again when they're back.)
   */
  private nextHolder(from: string): string | null {
    const start = this.order.indexOf(from);
    const after = this.order.map((_, step) => this.order[(start + 1 + step) % this.order.length]);
    return (
      after.find((id) => this.hasLives(id) && this.ctx.isConnected(id)) ??
      after.find((id) => this.hasLives(id)) ??
      null
    );
  }

  private newPrompt(): string {
    const all = BOMB_PROMPTS[this.lang];
    const fresh = all.filter((p) => !this.recentPrompts.includes(p) && p !== this.prompt);
    const prompt = (fresh.length ? fresh : all)[Math.floor(Math.random() * (fresh.length || all.length))];
    this.recentPrompts = [...this.recentPrompts.slice(-11), prompt];
    return prompt;
  }

  private isWord(n: string): boolean {
    if (!this.dictionary) return n.length >= 2;
    if (this.dictionary.has(n)) return true;
    if (this.lang === "ar") {
      const bare = stripArticle(n);
      if (this.dictionary.has(bare)) return true;
      if (AR_PREFIX.test(n) && n.length > 3) {
        const rest = n.slice(1);
        return this.dictionary.has(rest) || this.dictionary.has(stripArticle(rest));
      }
    }
    return false;
  }

  /** Pass the bomb on with new letters; give the next player at least the minimum time. */
  private passTo(next: string) {
    this.holder = next;
    this.prompt = this.newPrompt();
    this.typing = "";
    const minEnd = this.ctx.now() + TIMERS.bombMinTurn * 1000;
    if (this.deadline !== null && this.deadline < minEnd) this.deadline = minEnd;
  }

  handle(playerId: string, action: GameAction): ActionResult {
    if (this.phase !== "play" || playerId !== this.holder) return NO_CHANGE;

    if (action.type === "typing") {
      const text = cleanText(action.text, LIMITS.wordLength);
      if (text === this.typing) return NO_CHANGE;
      this.typing = text;
      return CHANGED;
    }

    if (action.type === "word") {
      const word = cleanText(action.text, LIMITS.wordLength);
      const n = normalizeAnswer(word).replace(/ /g, "");
      if (!n) return NO_CHANGE;
      let reason: BombReject | null = null;
      if (!n.includes(this.prompt)) reason = "missing_letters";
      else if (this.used.has(n)) reason = "used";
      else if (!this.isWord(n)) reason = "not_a_word";
      if (reason) {
        this.lastReject = { playerId, word, reason, at: this.ctx.now() };
        this.typing = "";
        return CHANGED;
      }
      this.used.add(n);
      this.wordsPlayed++;
      this.lastWord = { playerId, word };
      this.lastReject = null;
      this.passTo(this.nextHolder(playerId) ?? playerId);
      return CHANGED;
    }

    return NO_CHANGE;
  }

  onTimeout(): boolean {
    if (this.phase !== "play" || this.deadline === null || this.ctx.now() < this.deadline - 100) return false;
    const victim = this.holder;
    this.lives[victim] = Math.max(0, (this.lives[victim] ?? 0) - 1);
    this.explosion = { playerId: victim, at: this.ctx.now() };
    this.lastReject = null;
    if (this.lives[victim] === 0) this.knockedOut.push(victim);
    if (this.checkEnd()) return true;
    this.passTo(this.nextHolder(victim) ?? victim);
    this.deadline = this.ctx.now() + AFTER_BOOM_MS + this.fuse();
    return true;
  }

  onPresenceChange(): boolean {
    if (this.phase !== "play" || this.ctx.isConnected(this.holder)) return false;
    // The bomb holder went offline: pass it on without costing them a life.
    const next = this.nextHolder(this.holder);
    if (!next || next === this.holder || !this.ctx.isConnected(next)) return false;
    this.passTo(next);
    return true;
  }

  /** End the round when one player (or nobody) has lives left. */
  private checkEnd(): boolean {
    const left = this.order.filter((id) => this.hasLives(id));
    if (left.length > 1) return false;
    this.winnerId = left[0] ?? null;
    if (this.winnerId) award(this.ctx, this.points, this.winnerId, 3);
    const runnerUp = this.knockedOut.at(-1);
    if (runnerUp && runnerUp !== this.winnerId) award(this.ctx, this.points, runnerUp, 1);
    this.phase = "results";
    this.deadline = null;
    this.typing = "";
    return true;
  }

  view(playerId: string): BombView {
    const results = this.phase === "results";
    return {
      id: "bomb",
      round: this.round,
      phase: this.phase,
      playing: this.order.includes(playerId),
      order: this.order,
      deadline: null,
      lives: this.lives,
      maxLives: this.maxLives,
      turn: results ? null : this.holder,
      prompt: this.prompt,
      typing: this.typing,
      lastWord: this.lastWord,
      lastReject: this.lastReject,
      explosion: this.explosion,
      wordsPlayed: this.wordsPlayed,
      results: results ? { winnerId: this.winnerId, points: this.points } : null,
    };
  }
}
