/**
 * Categories race (حيوان نبات جماد). Runs only on the server.
 *
 * Flow of one round:
 *   write   -> a random letter and five categories; everyone fills in a word
 *              for each. The first player to fill all five can press stop,
 *              which ends writing for everyone after a short grace period.
 *   review  -> everyone's answers are shown. Answers that don't start with the
 *              letter are out automatically; players can reject any other
 *              answer they don't accept.
 *   results -> points per answer
 *
 * Scoring per category:
 *   +2 for a valid answer nobody else gave
 *   +1 for a valid answer someone else also gave
 *    0 for an empty, wrong-letter or rejected answer
 * An answer is rejected when more than half of the other players reject it.
 */
import {
  LIMITS,
  TIMERS,
  type AnswerStatus,
  type CategoriesPhase,
  type CategoriesRow,
  type CategoriesView,
  type GameAction,
  type Lang,
} from "../../shared/types";
import { CLASSIC, LETTERS, MIXED, type Letter } from "../../content/categories";
import { normalizeAnswer, sameAnswer, stripArticle } from "../../shared/normalize";
import { CHANGED, NO_CHANGE, award, cleanText, pickUnused, shuffle, type ActionResult, type Game, type GameContext, type RoundSetup } from "./game";

export interface CategoriesMemory {
  round: number;
  usedLetters: Record<Lang, Set<number>>;
}

export const newCategoriesMemory = (): CategoriesMemory => ({
  round: 0,
  usedLetters: { en: new Set(), ar: new Set() },
});

const COUNT = 5;

/**
 * Does the answer start with the letter? Lenient on purpose: "the"/"a" and the
 * Arabic "ال" may be there or not (so both "الأسد" and "أسد" count for أ).
 * Players can still reject anything that games this in the review.
 */
export function startsWithLetter(answer: string, letter: Letter): boolean {
  const n = normalizeAnswer(answer);
  if (!n) return false;
  return [n, stripArticle(n)].some((form) => form.startsWith(letter.match));
}

export function startCategories({ ctx, players, settings, memory }: RoundSetup<CategoriesMemory>): CategoriesGame {
  const lang = settings.lang;
  const letter = LETTERS[lang][pickUnused(LETTERS[lang].length, memory.usedLetters[lang])];
  const categories = settings.categoriesMode === "classic" ? CLASSIC[lang] : shuffle(MIXED[lang]).slice(0, COUNT);
  memory.round++;
  return new CategoriesGame(ctx, memory.round, players, letter, categories);
}

export class CategoriesGame implements Game {
  readonly id = "categories";
  phase: CategoriesPhase = "write";
  deadline: number | null;
  answers = new Map<string, string[]>();
  stoppedBy: string | null = null;
  rejects = new Map<string, Set<string>>(); // "playerId:category" -> who rejected it
  done = new Set<string>();
  status: Record<string, AnswerStatus[]> = {};
  points: Record<string, number> = {};

  constructor(
    private ctx: GameContext,
    readonly round: number,
    readonly order: string[],
    readonly letter: Letter,
    readonly categories: string[],
  ) {
    this.deadline = ctx.now() + TIMERS.categoriesWrite * 1000;
  }

  get finished() {
    return this.phase === "results";
  }

  private active(): string[] {
    return this.order.filter((id) => this.ctx.isConnected(id));
  }

  private answersOf(id: string): string[] {
    return this.answers.get(id) ?? this.categories.map(() => "");
  }

  private wrongLetter(id: string): boolean[] {
    return this.answersOf(id).map((a) => a !== "" && !startsWithLetter(a, this.letter));
  }

  handle(playerId: string, action: GameAction): ActionResult {
    if (!this.order.includes(playerId)) return NO_CHANGE;

    switch (action.type) {
      case "answers": {
        if (this.phase !== "write" || !Array.isArray(action.answers)) return NO_CHANGE;
        const clean = this.categories.map((_, i) => cleanText(action.answers[i], LIMITS.answerLength));
        const old = this.answersOf(playerId);
        if (clean.every((a, i) => a === old[i])) return NO_CHANGE;
        this.answers.set(playerId, clean);
        // Others don't see answers while writing, so only the sender needs an update.
        return CHANGED;
      }

      case "stop": {
        if (this.phase !== "write" || this.stoppedBy) return NO_CHANGE;
        if (this.answersOf(playerId).some((a) => !a)) return { changed: false, error: "fill_all" };
        this.stoppedBy = playerId;
        this.deadline = this.ctx.now() + TIMERS.categoriesStopGrace * 1000;
        return CHANGED;
      }

      case "reject": {
        if (this.phase !== "review" || this.done.has(playerId)) return NO_CHANGE;
        const target = String(action.target);
        const category = Number(action.category);
        if (target === playerId || !this.order.includes(target)) return NO_CHANGE;
        if (!Number.isInteger(category) || category < 0 || category >= this.categories.length) return NO_CHANGE;
        if (!this.answersOf(target)[category] || this.wrongLetter(target)[category]) return NO_CHANGE;
        const key = `${target}:${category}`;
        const set = this.rejects.get(key) ?? new Set<string>();
        if (action.on) set.add(playerId);
        else set.delete(playerId);
        this.rejects.set(key, set);
        return CHANGED;
      }

      case "done": {
        if (this.phase !== "review" || this.done.has(playerId)) return NO_CHANGE;
        this.done.add(playerId);
        if (this.active().every((id) => this.done.has(id))) this.finish();
        return CHANGED;
      }
    }
    return NO_CHANGE;
  }

  onTimeout(): boolean {
    if (this.deadline === null || this.ctx.now() < this.deadline - 250) return false;
    if (this.phase === "write") this.startReview();
    else if (this.phase === "review") this.finish();
    else return false;
    return true;
  }

  onPresenceChange(): boolean {
    if (this.phase === "review") {
      const active = this.active();
      if (active.length > 0 && active.every((id) => this.done.has(id))) {
        this.finish();
        return true;
      }
    }
    return false;
  }

  private startReview() {
    this.phase = "review";
    this.deadline = this.ctx.now() + TIMERS.categoriesReview * 1000;
    // Players with nothing to check are done straight away.
    for (const id of this.order) {
      const others = this.order.filter((o) => o !== id);
      const anythingToCheck = others.some((o) => this.answersOf(o).some((a, i) => a && !this.wrongLetter(o)[i]));
      if (!anythingToCheck) this.done.add(id);
    }
    if (this.active().every((id) => this.done.has(id))) this.finish();
  }

  private finish() {
    const active = this.active();
    // First decide which answers are valid...
    const valid = new Map<string, boolean[]>();
    for (const id of this.order) {
      const wrong = this.wrongLetter(id);
      const voters = Math.max(1, active.filter((o) => o !== id).length);
      this.status[id] = this.answersOf(id).map((a, i) => {
        if (!a) return "empty";
        if (wrong[i]) return "wrong_letter";
        const rejecters = this.rejects.get(`${id}:${i}`)?.size ?? 0;
        return rejecters * 2 > voters ? "rejected" : "unique";
      });
      valid.set(id, this.status[id].map((s) => s === "unique"));
    }
    // ...then compare valid answers in each category.
    for (const id of this.order) {
      this.status[id] = this.status[id].map((s, i) => {
        if (s !== "unique") return s;
        const mine = this.answersOf(id)[i];
        const shared = this.order.some((o) => o !== id && valid.get(o)![i] && sameAnswer(this.answersOf(o)[i], mine));
        return shared ? "shared" : "unique";
      });
      const total = this.status[id].reduce((n, s) => n + (s === "unique" ? 2 : s === "shared" ? 1 : 0), 0);
      award(this.ctx, this.points, id, total);
    }
    this.phase = "results";
    this.deadline = null;
  }

  view(playerId: string): CategoriesView {
    const reveal = this.phase !== "write";
    const rows: CategoriesRow[] | null = reveal
      ? this.order.map((id) => ({ playerId: id, answers: this.answersOf(id), wrongLetter: this.wrongLetter(id) }))
      : null;
    return {
      id: "categories",
      round: this.round,
      phase: this.phase,
      playing: this.order.includes(playerId),
      order: this.order,
      deadline: this.deadline,
      letter: this.letter.show,
      categories: this.categories,
      yourAnswers: this.answersOf(playerId),
      stoppedBy: this.stoppedBy,
      rows,
      rejects: reveal ? Object.fromEntries([...this.rejects].map(([k, v]) => [k, [...v]])) : {},
      doneIds: [...this.done],
      results: this.phase === "results" ? { status: this.status, points: this.points } : null,
    };
  }
}
