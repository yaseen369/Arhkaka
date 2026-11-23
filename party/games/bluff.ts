/**
 * Bluff trivia (معلومة ولا كذبة؟). Runs only on the server.
 *
 * Flow of one round:
 *   write   -> everyone sees a true fact with a blank and writes a fake answer
 *   pick    -> all the fake answers plus the real one are shown; everyone picks
 *              the one they think is true (you can't pick your own fake)
 *   results -> who wrote what, who fell for what, points
 *
 * Scoring:
 *   +2 for picking the real answer
 *   +1 for each player who picks your fake answer
 *
 * If two players write the same fake answer, it's shown once and both get
 * the points. Typing the real answer as your fake is refused.
 */
import { LIMITS, TIMERS, type BluffChoice, type BluffPhase, type BluffResultChoice, type BluffView, type GameAction, type Lang } from "../../shared/types";
import { BLUFF_FACTS, type BluffFact } from "../../content/bluff-facts";
import { sameAnswer } from "../../shared/normalize";
import { CHANGED, NO_CHANGE, award, cleanText, pickUnused, shuffle, type ActionResult, type Game, type GameContext, type RoundSetup } from "./game";

export interface BluffMemory {
  round: number;
  used: Record<Lang, Set<number>>;
}

export const newBluffMemory = (): BluffMemory => ({
  round: 0,
  used: { en: new Set(), ar: new Set() },
});

/** Fewest fake answers on screen. If players wrote fewer, real answers to other facts fill in. */
const MIN_FAKES = 2;

interface Choice {
  id: string;
  text: string;
  isTruth: boolean;
  authors: string[];
}

export function startBluff({ ctx, players, settings, memory }: RoundSetup<BluffMemory>): BluffGame {
  const list = BLUFF_FACTS[settings.lang];
  const index = pickUnused(list.length, memory.used[settings.lang]);
  memory.round++;
  // Fillers, in case too few fake answers come in: answers to other facts.
  const fillers = shuffle(list.filter((_, i) => i !== index).map((f) => f.answer)).slice(0, 6);
  return new BluffGame(ctx, memory.round, players, list[index], fillers);
}

export class BluffGame implements Game {
  readonly id = "bluff";
  phase: BluffPhase = "write";
  deadline: number | null;
  lies = new Map<string, string>(); // playerId -> fake answer
  choices: Choice[] = [];
  picks = new Map<string, string>(); // playerId -> choice id
  points: Record<string, number> = {};

  constructor(
    private ctx: GameContext,
    readonly round: number,
    readonly order: string[],
    readonly fact: BluffFact,
    private fillers: string[],
  ) {
    this.deadline = ctx.now() + TIMERS.bluffWrite * 1000;
  }

  get finished() {
    return this.phase === "results";
  }

  private active(): string[] {
    return this.order.filter((id) => this.ctx.isConnected(id));
  }

  private isTruth(text: string): boolean {
    return [this.fact.answer, ...(this.fact.accept ?? [])].some((a) => sameAnswer(text, a));
  }

  handle(playerId: string, action: GameAction): ActionResult {
    if (!this.order.includes(playerId)) return NO_CHANGE;

    if (action.type === "lie" && this.phase === "write") {
      const text = cleanText(action.text, LIMITS.lieLength);
      if (!text) return NO_CHANGE;
      if (this.isTruth(text)) return { changed: false, error: "lie_is_truth" };
      this.lies.set(playerId, text);
      if (this.active().every((id) => this.lies.has(id))) this.startPick();
      return CHANGED;
    }

    if (action.type === "choose" && this.phase === "pick") {
      const choice = this.choices.find((c) => c.id === String(action.choice));
      if (!choice || choice.authors.includes(playerId)) return NO_CHANGE;
      this.picks.set(playerId, choice.id);
      if (this.everyonePicked()) this.finish();
      return CHANGED;
    }

    return NO_CHANGE;
  }

  /** Everyone online has picked (players whose only option is their own fake are skipped). */
  private everyonePicked(): boolean {
    const active = this.active();
    return active.length > 0 && active.every((id) => this.picks.has(id));
  }

  onTimeout(): boolean {
    if (this.deadline === null || this.ctx.now() < this.deadline - 250) return false;
    if (this.phase === "write") this.startPick();
    else if (this.phase === "pick") this.finish();
    else return false;
    return true;
  }

  onPresenceChange(): boolean {
    if (this.phase === "write") {
      const active = this.active();
      if (active.length > 0 && active.every((id) => this.lies.has(id))) {
        this.startPick();
        return true;
      }
    }
    if (this.phase === "pick" && this.everyonePicked()) {
      this.finish();
      return true;
    }
    return false;
  }

  private startPick() {
    // Merge fake answers that are the same word typed differently.
    const groups: { text: string; authors: string[] }[] = [];
    for (const id of this.order) {
      const lie = this.lies.get(id);
      if (!lie) continue;
      const same = groups.find((g) => sameAnswer(g.text, lie));
      if (same) same.authors.push(id);
      else groups.push({ text: lie, authors: [id] });
    }
    for (const filler of this.fillers) {
      if (groups.length >= MIN_FAKES) break;
      if (this.isTruth(filler) || groups.some((g) => sameAnswer(g.text, filler))) continue;
      groups.push({ text: filler, authors: [] });
    }

    const all = shuffle([
      { text: this.fact.answer, authors: [] as string[], isTruth: true },
      ...groups.map((g) => ({ ...g, isTruth: false })),
    ]);
    // Ids are assigned after shuffling, so they say nothing about which one is true.
    this.choices = all.map((c, i) => ({ id: `c${i}`, ...c }));
    this.phase = "pick";
    this.deadline = this.ctx.now() + TIMERS.bluffPick * 1000;
  }

  private finish() {
    const truth = this.choices.find((c) => c.isTruth);
    for (const [picker, choiceId] of this.picks) {
      const choice = this.choices.find((c) => c.id === choiceId);
      if (!choice) continue;
      if (choice === truth) award(this.ctx, this.points, picker, 2);
      else for (const author of choice.authors) award(this.ctx, this.points, author, 1);
    }
    this.phase = "results";
    this.deadline = null;
  }

  view(playerId: string): BluffView {
    const pickPhase = this.phase === "pick";
    const results = this.phase === "results";
    const choices: BluffChoice[] | null = pickPhase
      ? this.choices.filter((c) => !c.authors.includes(playerId)).map(({ id, text }) => ({ id, text }))
      : null;
    const resultChoices: BluffResultChoice[] = results
      ? this.choices.map((c) => ({
          id: c.id,
          text: c.text,
          isTruth: c.isTruth,
          authors: c.authors,
          pickedBy: [...this.picks].filter(([, pick]) => pick === c.id).map(([id]) => id),
        }))
      : [];
    return {
      id: "bluff",
      round: this.round,
      phase: this.phase,
      playing: this.order.includes(playerId),
      order: this.order,
      deadline: this.deadline,
      fact: this.fact.fact,
      wroteIds: [...this.lies.keys()],
      yourLie: this.lies.get(playerId) ?? null,
      choices,
      pickedIds: [...this.picks.keys()],
      yourPick: this.picks.get(playerId) ?? null,
      results: results ? { truth: this.fact.answer, choices: resultChoices, points: this.points } : null,
    };
  }
}
