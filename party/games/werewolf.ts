/**
 * Werewolf (الذئاب). Hidden roles. Runs only on the server, which is also
 * the narrator, so nobody has to sit out to run the game.
 *
 * Roles: wolves (1 for 5–6 players, 2 for 7–9, 3 for 10+), one seer, one
 * doctor, and villagers.
 *
 *   roles   -> everyone privately looks at their role and taps ready
 *   night   -> wolves choose someone to attack (they see each other's picks),
 *              the seer checks one player, the doctor protects one player.
 *              Villagers pick someone they suspect, so every phone is busy
 *              and nobody can tell roles apart by who's tapping.
 *   day     -> the night's victim (if any) is announced; everyone alive
 *              discusses and votes to exile someone, or skip. The player with
 *              the most votes is exiled and their role shown. Ties: no exile.
 *   ...nights and days repeat...
 *   results -> village wins when all wolves are gone; wolves win when they
 *              equal or outnumber everyone else.
 *
 * Scoring: +3 for every player on the winning side.
 */
import { TIMERS, type GameAction, type Points, type WerewolfPhase, type WerewolfView, type WolfRole } from "../../shared/types";
import { CHANGED, NO_CHANGE, award, shuffle, type ActionResult, type Game, type GameContext, type RoundSetup } from "./game";

export interface WerewolfMemory {
  round: number;
}

export const newWerewolfMemory = (): WerewolfMemory => ({ round: 0 });

export function wolfCount(players: number): number {
  return players >= 10 ? 3 : players >= 7 ? 2 : 1;
}

export function startWerewolf({ ctx, players, memory }: RoundSetup<WerewolfMemory>): WerewolfGame {
  const shuffled = shuffle(players);
  const roles: Record<string, WolfRole> = {};
  const wolves = wolfCount(players.length);
  shuffled.forEach((id, i) => {
    roles[id] = i < wolves ? "wolf" : i === wolves ? "seer" : i === wolves + 1 ? "doctor" : "villager";
  });
  memory.round++;
  return new WerewolfGame(ctx, memory.round, players, roles);
}

export class WerewolfGame implements Game {
  readonly id = "werewolf";
  phase: WerewolfPhase = "roles";
  deadline: number | null;
  day = 1;
  dead = new Set<string>();
  ready = new Set<string>();
  night = new Map<string, string>(); // player -> chosen target (night) — every role picks
  votes = new Map<string, string>(); // player -> target or "skip" (day)
  seerChecks: { target: string; isWolf: boolean }[] = [];
  lastNight: WerewolfView["lastNight"] = null;
  lastExiled: WerewolfView["lastExiled"] = null;
  winner: "wolves" | "village" | null = null;
  points: Points = {};

  constructor(
    private ctx: GameContext,
    readonly round: number,
    readonly order: string[],
    readonly roles: Record<string, WolfRole>,
  ) {
    this.deadline = ctx.now() + TIMERS.wolfRoles * 1000;
  }

  get finished() {
    return this.phase === "results";
  }

  private alive(): string[] {
    return this.order.filter((id) => !this.dead.has(id));
  }

  private aliveOnline(): string[] {
    return this.alive().filter((id) => this.ctx.isConnected(id));
  }

  private isWolf(id: string) {
    return this.roles[id] === "wolf";
  }

  handle(playerId: string, action: GameAction): ActionResult {
    if (!this.order.includes(playerId)) return NO_CHANGE;

    if (action.type === "wready" && this.phase === "roles") {
      this.ready.add(playerId);
      if (this.order.filter((id) => this.ctx.isConnected(id)).every((id) => this.ready.has(id))) this.startNight();
      return CHANGED;
    }

    if (action.type === "target") {
      if (this.dead.has(playerId)) return NO_CHANGE;
      const target = String(action.target);

      if (this.phase === "night") {
        if (!this.order.includes(target) || this.dead.has(target)) return NO_CHANGE;
        const role = this.roles[playerId];
        // Wolves can't attack wolves; the seer doesn't check themself. The doctor may protect themself.
        if (role === "wolf" && this.isWolf(target)) return NO_CHANGE;
        if (role !== "doctor" && target === playerId) return NO_CHANGE;
        this.night.set(playerId, target);
        if (this.aliveOnline().every((id) => this.night.has(id))) this.endNight();
        return CHANGED;
      }

      if (this.phase === "day") {
        if (target !== "skip" && (!this.order.includes(target) || this.dead.has(target))) return NO_CHANGE;
        this.votes.set(playerId, target);
        if (this.aliveOnline().every((id) => this.votes.has(id))) this.endDay();
        return CHANGED;
      }
    }
    return NO_CHANGE;
  }

  private startNight() {
    this.phase = "night";
    this.night.clear();
    this.deadline = this.ctx.now() + TIMERS.wolfNight * 1000;
  }

  private endNight() {
    // Wolves' choice: the most picked target among living wolves (ties broken at random).
    const tally = new Map<string, number>();
    for (const [id, target] of this.night) {
      if (this.isWolf(id) && !this.dead.has(id)) tally.set(target, (tally.get(target) ?? 0) + 1);
    }
    const max = Math.max(0, ...tally.values());
    const top = shuffle([...tally].filter(([, n]) => n === max && n > 0).map(([t]) => t));
    let victim: string | null = top[0] ?? null;

    const doctor = this.alive().find((id) => this.roles[id] === "doctor");
    if (victim && doctor && this.night.get(doctor) === victim) victim = null; // saved

    const seer = this.alive().find((id) => this.roles[id] === "seer");
    const checked = seer ? this.night.get(seer) : undefined;
    if (seer && checked) this.seerChecks.push({ target: checked, isWolf: this.isWolf(checked) });

    if (victim) this.dead.add(victim);
    this.lastNight = { victim };
    this.lastExiled = null;
    if (this.checkWin()) return;
    this.phase = "day";
    this.votes.clear();
    this.deadline = this.ctx.now() + TIMERS.wolfDay * 1000;
  }

  private endDay() {
    const tally = new Map<string, number>();
    for (const target of this.votes.values()) tally.set(target, (tally.get(target) ?? 0) + 1);
    const max = Math.max(0, ...tally.values());
    const top = [...tally].filter(([, n]) => n === max).map(([t]) => t);
    const exiled = top.length === 1 && top[0] !== "skip" ? top[0] : null;
    if (exiled) this.dead.add(exiled);
    this.lastExiled = { id: exiled, role: exiled ? this.roles[exiled] : null };
    if (this.checkWin()) return;
    this.day++;
    this.startNight();
  }

  private checkWin(): boolean {
    const alive = this.alive();
    const wolves = alive.filter((id) => this.isWolf(id)).length;
    if (wolves === 0) this.winner = "village";
    else if (wolves >= alive.length - wolves) this.winner = "wolves";
    else return false;
    for (const id of this.order) {
      if (this.isWolf(id) === (this.winner === "wolves")) award(this.ctx, this.points, id, 3);
    }
    this.phase = "results";
    this.deadline = null;
    return true;
  }

  onTimeout(): boolean {
    if (this.deadline === null || this.ctx.now() < this.deadline - 250) return false;
    if (this.phase === "roles") this.startNight();
    else if (this.phase === "night") this.endNight();
    else if (this.phase === "day") this.endDay();
    else return false;
    return true;
  }

  onPresenceChange(): boolean {
    const online = this.aliveOnline();
    if (!online.length) return false;
    if (this.phase === "roles" && this.order.filter((id) => this.ctx.isConnected(id)).every((id) => this.ready.has(id))) {
      this.startNight();
      return true;
    }
    if (this.phase === "night" && online.every((id) => this.night.has(id))) {
      this.endNight();
      return true;
    }
    if (this.phase === "day" && online.every((id) => this.votes.has(id))) {
      this.endDay();
      return true;
    }
    return false;
  }

  view(playerId: string): WerewolfView {
    const results = this.phase === "results";
    const role = this.order.includes(playerId) ? this.roles[playerId] : null;
    const iAmWolf = role === "wolf";
    const packVotes: Record<string, string> = {};
    if (iAmWolf && this.phase === "night") {
      for (const [id, target] of this.night) if (this.isWolf(id)) packVotes[id] = target;
    }
    return {
      id: "werewolf",
      round: this.round,
      phase: this.phase,
      playing: this.order.includes(playerId),
      order: this.order,
      deadline: this.deadline,
      day: this.day,
      yourRole: role,
      pack: iAmWolf || results ? this.order.filter((id) => this.isWolf(id)) : [],
      alive: this.alive(),
      readyIds: [...this.ready],
      doneIds: this.phase === "night" ? [...this.night.keys()] : [],
      yourTarget: (this.phase === "night" ? this.night.get(playerId) : this.votes.get(playerId)) ?? null,
      packVotes,
      seerChecks: role === "seer" ? this.seerChecks : [],
      lastNight: this.lastNight,
      votes: this.phase === "day" || results ? Object.fromEntries(this.votes) : {},
      lastExiled: this.lastExiled,
      results: results ? { winner: this.winner!, roles: this.roles, points: this.points } : null,
    };
  }
}
