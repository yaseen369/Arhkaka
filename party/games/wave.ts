/**
 * Same wavelength (على نفس الموجة). A team game. Runs only on the server.
 *
 * Each round one team plays:
 *   clue    -> the team's psychic sees a hidden spot on a scale (e.g. Cold ↔ Hot)
 *              and writes a clue that belongs at that spot ("tea")
 *   dial    -> the psychic's teammates move a shared dial to where they think
 *              the spot is, then lock it in
 *   bet     -> the other team bets whether the real spot is further left or right
 *   results -> reveal
 *
 * Scoring (distance between dial and spot, on a 0–100 scale):
 *   within 3: +4, within 9: +3, within 15: +2 for the guessing team
 *   +1 for the other team if their left/right bet was right
 *
 * Teams take turns; the psychic role moves around each team.
 */
import { LIMITS, TIMERS, type GameAction, type Lang, type TeamId, type TeamPoints, type WavePhase, type WaveView } from "../../shared/types";
import { WAVE_SCALES, type Scale } from "../../content/wave-scales";
import { CHANGED, NO_CHANGE, awardTeam, cleanText, pickUnused, randomInt, teamMembers, type ActionResult, type Game, type GameContext, type RoundSetup } from "./game";

export interface WaveMemory {
  round: number;
  used: Record<Lang, Set<number>>;
  nextTeam: TeamId;
  psychicTurn: TeamPoints; // how many times each team has had a psychic
}

export const newWaveMemory = (): WaveMemory => ({
  round: 0,
  used: { en: new Set(), ar: new Set() },
  nextTeam: Math.random() < 0.5 ? 0 : 1,
  psychicTurn: [0, 0],
});

export function waveZone(distance: number): 0 | 2 | 3 | 4 {
  if (distance <= 3) return 4;
  if (distance <= 9) return 3;
  if (distance <= 15) return 2;
  return 0;
}

export function startWave({ ctx, players, teams, settings, memory }: RoundSetup<WaveMemory>): WaveGame {
  const lang = settings.lang;
  const scale = WAVE_SCALES[lang][pickUnused(WAVE_SCALES[lang].length, memory.used[lang])];
  const team = memory.nextTeam;
  memory.nextTeam = team === 0 ? 1 : 0;
  const members = teamMembers(players, teams, team);
  const psychic = members[memory.psychicTurn[team] % members.length];
  memory.psychicTurn[team]++;
  memory.round++;
  // Keep the spot away from the very ends, where clues are too easy.
  return new WaveGame(ctx, memory.round, players, teams, team, psychic, scale, randomInt(6, 94));
}

export class WaveGame implements Game {
  readonly id = "wave";
  phase: WavePhase = "clue";
  deadline: number | null;
  clue: string | null = null;
  dial = 50;
  dialBy: string | null = null;
  bet: "left" | "right" | null = null;
  points: TeamPoints = [0, 0];
  zone: 0 | 2 | 3 | 4 = 0;

  constructor(
    private ctx: GameContext,
    readonly round: number,
    readonly order: string[],
    private teams: Record<string, TeamId>,
    readonly team: TeamId,
    readonly psychicId: string,
    readonly scale: Scale,
    readonly target: number,
  ) {
    this.deadline = ctx.now() + TIMERS.waveClue * 1000;
  }

  get finished() {
    return this.phase === "results";
  }

  private onTeam(id: string, team: TeamId) {
    return this.order.includes(id) && this.teams[id] === team;
  }

  private guessers(): string[] {
    return this.order.filter((id) => this.teams[id] === this.team && id !== this.psychicId);
  }

  handle(playerId: string, action: GameAction): ActionResult {
    switch (action.type) {
      case "waveclue": {
        if (this.phase !== "clue" || playerId !== this.psychicId) return NO_CHANGE;
        const text = cleanText(action.text, LIMITS.waveClueLength);
        if (!text) return NO_CHANGE;
        this.clue = text;
        this.phase = "dial";
        this.deadline = this.ctx.now() + TIMERS.waveDial * 1000;
        return CHANGED;
      }
      case "dial": {
        if (this.phase !== "dial" || !this.guessers().includes(playerId)) return NO_CHANGE;
        const value = Math.round(Number(action.value));
        if (!Number.isFinite(value)) return NO_CHANGE;
        this.dial = Math.min(100, Math.max(0, value));
        this.dialBy = playerId;
        return CHANGED;
      }
      case "lock": {
        if (this.phase !== "dial" || !this.guessers().includes(playerId)) return NO_CHANGE;
        this.startBet();
        return CHANGED;
      }
      case "bet": {
        const other: TeamId = this.team === 0 ? 1 : 0;
        if (this.phase !== "bet" || !this.onTeam(playerId, other)) return NO_CHANGE;
        if (action.side !== "left" && action.side !== "right") return NO_CHANGE;
        this.bet = action.side;
        this.finish();
        return CHANGED;
      }
    }
    return NO_CHANGE;
  }

  private startBet() {
    this.phase = "bet";
    this.deadline = this.ctx.now() + TIMERS.waveBet * 1000;
  }

  onTimeout(): boolean {
    if (this.deadline === null || this.ctx.now() < this.deadline - 250) return false;
    if (this.phase === "clue") this.finish(); // no clue, no points
    else if (this.phase === "dial") this.startBet(); // the dial stays where it is
    else if (this.phase === "bet") this.finish();
    else return false;
    return true;
  }

  onPresenceChange(): boolean {
    return false; // anyone on the team can move the dial, so nobody is waited for
  }

  private finish() {
    if (this.clue !== null) {
      this.zone = waveZone(Math.abs(this.dial - this.target));
      awardTeam(this.ctx, this.points, this.team, this.zone);
      if (this.bet && this.betRight()) awardTeam(this.ctx, this.points, this.team === 0 ? 1 : 0, 1);
    }
    this.phase = "results";
    this.deadline = null;
  }

  private betRight(): boolean | null {
    if (!this.bet || this.dial === this.target) return this.bet ? false : null;
    return this.bet === (this.target < this.dial ? "left" : "right");
  }

  view(playerId: string): WaveView {
    const results = this.phase === "results";
    return {
      id: "wave",
      round: this.round,
      phase: this.phase,
      playing: this.order.includes(playerId),
      order: this.order,
      deadline: this.deadline,
      team: this.team,
      psychicId: this.psychicId,
      left: this.scale[0],
      right: this.scale[1],
      target: results || playerId === this.psychicId ? this.target : null,
      clue: this.clue,
      dial: this.dial,
      dialBy: this.dialBy,
      bet: this.bet,
      results: results
        ? { target: this.target, dial: this.dial, zone: this.zone, betRight: this.clue ? this.betRight() : null, points: this.points }
        : null,
    };
  }
}
