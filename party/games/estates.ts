/**
 * Sudan Estates (عقارات السودان): a property-trading board game on a board of
 * Sudanese cities and places (see content/estates.ts).
 *
 * A turn:
 *   roll  -> the player rolls two dice and moves. Passing Start pays 200.
 *            Doubles roll again; three doubles in a row go to the police station.
 *   buy   -> landed on a place nobody owns: buy it or leave it.
 *            Landing on someone else's place pays them rent automatically.
 *   court -> landed on The Court (المحكمة): the only way to trade places.
 *            The player picks a place to trade (or skips), everyone else
 *            offers one of theirs (or passes), the player picks an offer (or
 *            skips). Both traders get 100 from the bank.
 *   end   -> the player can build or mortgage, then ends the turn.
 *   debt  -> someone owes more cash than they have: they sell houses or
 *            mortgage until they can pay, or give up (bankrupt).
 *
 * Anyone can build, sell houses and mortgage at any time during the game,
 * not just on their own turn. Trading only happens at The Court.
 *
 * The game ends when one player is left, when someone's net worth reaches the
 * host's goal, after the number of rounds the host picked, or when the host
 * finishes it; the richest player wins (cash + places + houses). Rounds and
 * the goal can both be unlimited.
 *
 * Host options: rounds, winning net worth, starting money, Start pay, turn
 * speed, and the tea break jackpot (taxes and fines collect on the tea break
 * square for whoever lands there).
 *
 * Scoring: 1st +5, 2nd +3, 3rd +1.
 *
 * Nothing in this game is secret.
 */
import {
  ESTATES_CASH_RANGE,
  ESTATES_ROUNDS,
  ESTATES_SALARY,
  ESTATES_SPEED_FACTOR,
  ESTATES_TARGETS,
  LIMITS,
  TIMERS,
  type RoomSettings,
  type EstatesEvent,
  type EstatesCourt,
  type EstatesPhase,
  type EstatesPlayer,
  type EstatesView,
  type GameAction,
  type Points,
} from "../../shared/types";
import {
  BOARD,
  CARDS,
  COURT_BONUS,
  HOTEL,
  JAIL_FINE,
  JAIL_SQUARE,
  PASS_START,
  START_MONEY,
  groupSquares,
  isOwnable,
  mortgageValue,
  priceOf,
  unmortgageCost,
  type Deck,
} from "../../content/estates";
import { CHANGED, NO_CHANGE, award, randomInt, shuffle, type ActionResult, type Game, type GameContext, type RoundSetup } from "./game";

export interface EstatesMemory {
  round: number;
}

export const newEstatesMemory = (): EstatesMemory => ({ round: 0 });

export interface EstatesOptions {
  laps: number; // 0 = no limit
  target: number; // 0 = off
  cash: number;
  salary: number;
  speed: number; // timer multiplier
  pot: boolean;
}

const pick = (value: number, allowed: readonly number[], fallback: number) => (allowed.includes(value) ? value : fallback);

/** Any starting money in range, in steps of 50. */
export function validCash(v: unknown): v is number {
  const { min, max, step } = ESTATES_CASH_RANGE;
  return typeof v === "number" && Number.isInteger(v) && v >= min && v <= max && v % step === 0;
}

export function estatesOptions(s: Partial<RoomSettings>): EstatesOptions {
  const cash = validCash(s.estatesCash) ? s.estatesCash! : START_MONEY;
  const goal = pick(s.estatesTarget ?? 0, ESTATES_TARGETS, 0);
  return {
    laps: pick(s.estatesRounds ?? 20, ESTATES_ROUNDS, 20),
    target: goal ? cash + goal : 0,
    cash,
    salary: pick(s.estatesSalary ?? PASS_START, ESTATES_SALARY, PASS_START),
    speed: ESTATES_SPEED_FACTOR[s.estatesSpeed ?? "normal"] ?? 1,
    pot: !!s.estatesPot,
  };
}

export function startEstates({ ctx, players, settings, memory }: RoundSetup<EstatesMemory>): EstatesGame {
  memory.round++;
  return new EstatesGame(ctx, memory.round, shuffle(players).slice(0, LIMITS.estatesPlayers), estatesOptions(settings));
}

type EventBody = EstatesEvent extends infer E ? (E extends { seq: number } ? Omit<E, "seq"> : never) : never;

interface Debt {
  from: string;
  to: string | null; // null = the bank
  amount: number;
  event: EventBody; // logged once paid
}

const MAX_LOG = 40;
const squareOk = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) < BOARD.length;

export class EstatesGame implements Game {
  readonly id = "estates";
  phase: EstatesPhase = "roll";
  deadline: number | null = null;
  p: Record<string, EstatesPlayer> = {};
  owners: (string | null)[] = BOARD.map(() => null);
  houses: number[] = BOARD.map(() => 0);
  mortgaged: boolean[] = BOARD.map(() => false);
  turnIndex = 0;
  lap = 1;
  dice: [number, number] | null = null;
  doubles = 0; // doubles rolled in a row this turn
  rollAgain = false;
  pending: number | null = null;
  debts: Debt[] = [];
  decks: Record<Deck, number[]> = { luck: [], hood: [] };
  heldFree: { deck: Deck; card: number; owner: string }[] = [];
  lastCard: EstatesView["lastCard"] = null;
  log: EstatesEvent[] = [];
  seq = 0;
  court: EstatesCourt | null = null;
  outOrder: string[] = [];
  pot = 0;
  results: EstatesView["results"] = null;

  constructor(
    private ctx: GameContext,
    readonly round: number,
    readonly order: string[],
    readonly opts: EstatesOptions = estatesOptions({}),
  ) {
    for (const id of order) this.p[id] = { cash: opts.cash, pos: 0, jail: 0, freeCards: 0, out: false };
    for (const deck of ["luck", "hood"] as Deck[]) this.decks[deck] = shuffle(CARDS[deck].map((_, i) => i));
    this.setDeadline();
  }

  get finished() {
    return this.phase === "results";
  }

  get turn(): string {
    return this.order[this.turnIndex];
  }

  private alive(): string[] {
    return this.order.filter((id) => !this.p[id].out);
  }

  private say(e: EventBody) {
    this.log.push({ ...e, seq: ++this.seq } as EstatesEvent);
    if (this.log.length > MAX_LOG) this.log.shift();
  }

  // ---------- Timing ----------

  /** Who the game is waiting for right now. */
  private waitingFor(): string | null {
    if (this.phase === "results") return null;
    if (this.phase === "debt") return this.debts[0]?.from ?? null;
    if (this.phase === "court" && this.court?.step === "offers") return this.courtWaiting()[0] ?? null;
    return this.turn;
  }

  private setDeadline() {
    const who = this.waitingFor();
    if (!who) {
      this.deadline = null;
      return;
    }
    const seconds = !this.ctx.isConnected(who)
      ? TIMERS.estOffline
      : this.phase === "roll"
        ? TIMERS.estRoll
        : this.phase === "buy"
          ? TIMERS.estBuy
          : this.phase === "debt"
            ? TIMERS.estDebt
            : this.phase === "court"
              ? TIMERS.estCourt
              : TIMERS.estEnd;
    const factor = this.ctx.isConnected(who) ? this.opts.speed : 1;
    this.deadline = this.ctx.now() + Math.round(seconds * factor * 1000);
  }

  // ---------- Moves ----------

  handle(playerId: string, action: GameAction): ActionResult {
    const me = this.p[playerId];
    if (!me || me.out || this.phase === "results") return NO_CHANGE;
    const myTurn = playerId === this.turn;
    const waiting = this.waitingFor();
    const phase = this.phase;
    const courtStep = this.court?.step;
    const result = this.act(playerId, me, myTurn, action);
    if (result.changed && !this.finished) {
      // Restart the clock when the game moves on, or when the player it waits for acts
      // (a house built by someone else doesn't give the player on turn more time).
      // Offers at The Court share one clock, so answering doesn't give the others more time.
      const sameCourtStep = phase === "court" && this.phase === "court" && this.court?.step === courtStep;
      if (sameCourtStep) {
        if (courtStep !== "offers") this.setDeadline();
      } else if (playerId === waiting || this.phase !== phase || this.waitingFor() !== waiting) this.setDeadline();
    }
    return result;
  }

  private act(id: string, me: EstatesPlayer, myTurn: boolean, action: GameAction): ActionResult {
    switch (action.type) {
      case "roll":
        if (!myTurn || this.phase !== "roll") return NO_CHANGE;
        this.roll();
        return CHANGED;

      case "jailpay":
        if (!myTurn || this.phase !== "roll" || !me.jail) return NO_CHANGE;
        if (me.cash < JAIL_FINE) return { changed: false, error: "no_money" };
        me.cash -= JAIL_FINE;
        this.toBank(JAIL_FINE);
        me.jail = 0;
        this.say({ t: "leave", p: id, how: "paid" });
        return CHANGED;

      case "jailcard": {
        if (!myTurn || this.phase !== "roll" || !me.jail || !me.freeCards) return NO_CHANGE;
        this.useFreeCard(id);
        me.jail = 0;
        this.say({ t: "leave", p: id, how: "card" });
        return CHANGED;
      }

      case "buy": {
        if (!myTurn || this.phase !== "buy" || this.pending === null) return NO_CHANGE;
        const sq = this.pending;
        const price = priceOf(sq);
        if (me.cash < price) return { changed: false, error: "no_money" };
        me.cash -= price;
        this.owners[sq] = id;
        this.say({ t: "buy", p: id, sq, n: price });
        this.pending = null;
        this.phase = "end";
        return CHANGED;
      }

      case "nobuy":
        if (!myTurn || this.phase !== "buy") return NO_CHANGE;
        this.pending = null;
        this.phase = "end";
        return CHANGED;

      case "endturn":
        if (!myTurn || this.phase !== "end") return NO_CHANGE;
        this.endTurn();
        return CHANGED;

      case "build":
        return this.build(id, action.square) ? CHANGED : NO_CHANGE;

      case "sellhouse":
        return this.sellHouse(id, action.square) ? CHANGED : NO_CHANGE;

      case "mortgage":
        return this.mortgage(id, action.square) ? CHANGED : NO_CHANGE;

      case "unmortgage": {
        const sq = action.square;
        if (!squareOk(sq) || this.owners[sq] !== id || !this.mortgaged[sq]) return NO_CHANGE;
        const cost = unmortgageCost(sq);
        if (me.cash < cost) return { changed: false, error: "no_money" };
        me.cash -= cost;
        this.mortgaged[sq] = false;
        this.say({ t: "unmortgage", p: id, sq });
        return CHANGED;
      }

      case "paydebt": {
        const debt = this.debts[0];
        if (this.phase !== "debt" || !debt || debt.from !== id) return NO_CHANGE;
        if (me.cash < debt.amount) return { changed: false, error: "no_money" };
        this.payDebt();
        return CHANGED;
      }

      case "giveup": {
        const debt = this.debts[0];
        if (this.phase !== "debt" || !debt || debt.from !== id) return NO_CHANGE;
        this.bankrupt(id, debt.to);
        this.afterDebts();
        return CHANGED;
      }

      case "courtgive":
      case "courtoffer":
      case "courtpass":
      case "courtpick":
      case "courtskip":
        return this.courtAction(id, action);

      case "finishnow":
        // The room server only passes this on from the host.
        this.finish("host");
        return CHANGED;

      default:
        return NO_CHANGE;
    }
  }

  // ---------- Dice and movement ----------

  private roll() {
    const me = this.p[this.turn];
    const d: [number, number] = [randomInt(1, 6), randomInt(1, 6)];
    const isDouble = d[0] === d[1];
    this.dice = d;
    this.rollAgain = false;
    this.say({ t: "roll", p: this.turn, dice: d });

    if (me.jail) {
      if (isDouble) {
        me.jail = 0;
        this.say({ t: "leave", p: this.turn, how: "doubles" });
        this.move(d[0] + d[1]);
      } else if (me.jail >= 3) {
        // Third try failed: pay the fine and move anyway.
        me.jail = 0;
        if (me.cash >= JAIL_FINE) {
          me.cash -= JAIL_FINE;
          this.toBank(JAIL_FINE);
          this.say({ t: "leave", p: this.turn, how: "paid" });
          this.move(d[0] + d[1]);
        } else {
          this.charge(this.turn, JAIL_FINE, null, { t: "leave", p: this.turn, how: "paid" });
        }
      } else {
        me.jail++;
      }
      this.settle();
      return;
    }

    if (isDouble) {
      this.doubles++;
      if (this.doubles >= 3) {
        this.goToJail(this.turn);
        this.settle();
        return;
      }
      this.rollAgain = true;
    }
    this.move(d[0] + d[1]);
    this.settle();
  }

  /** After a move or card: wait for a buy decision, collect debts, or let the player finish the turn. */
  private settle() {
    if (this.finished) return;
    if (this.debts.length) {
      this.phase = "debt";
      return;
    }
    if (this.pending !== null) {
      this.phase = "buy";
      return;
    }
    if (this.court) {
      this.phase = "court";
      return;
    }
    this.phase = "end";
  }

  private move(steps: number) {
    const me = this.p[this.turn];
    const to = (me.pos + steps) % BOARD.length;
    if (me.pos + steps >= BOARD.length) this.collectStart(this.turn);
    me.pos = to;
    this.land(to);
  }

  /** Move forward to a square, collecting at Start on the way. */
  private moveTo(target: number) {
    const me = this.p[this.turn];
    if (target <= me.pos) this.collectStart(this.turn);
    me.pos = target;
    this.land(target);
  }

  private collectStart(id: string) {
    this.p[id].cash += this.opts.salary;
    this.say({ t: "start", p: id, n: this.opts.salary });
  }

  private goToJail(id: string) {
    const pl = this.p[id];
    pl.pos = JAIL_SQUARE;
    pl.jail = 1;
    this.rollAgain = false;
    this.doubles = 0;
    this.say({ t: "jail", p: id });
  }

  private land(sq: number) {
    const id = this.turn;
    const square = BOARD[sq];
    switch (square.kind) {
      case "prop":
      case "station":
      case "utility": {
        const owner = this.owners[sq];
        if (owner === null) {
          this.pending = sq;
        } else if (owner !== id && !this.mortgaged[sq] && !this.p[owner].out) {
          const rent = this.rentFor(sq);
          if (rent > 0) this.charge(id, rent, owner, { t: "rent", p: id, to: owner, sq, n: rent });
        }
        return;
      }
      case "tax":
        this.charge(id, square.amount, null, { t: "tax", p: id, sq, n: square.amount });
        return;
      case "luck":
      case "hood":
        this.drawCard(square.kind);
        return;
      case "gotojail":
        this.goToJail(id);
        return;
      case "court":
        this.openCourt(id);
        return;
      case "rest":
        if (this.opts.pot && this.pot > 0) {
          this.p[id].cash += this.pot;
          this.say({ t: "pot", p: id, n: this.pot });
          this.pot = 0;
        }
        return;
      default:
        return; // Start (already paid), police station visit, tea break
    }
  }

  rentFor(sq: number): number {
    const owner = this.owners[sq];
    const square = BOARD[sq];
    if (!owner) return 0;
    if (square.kind === "prop") {
      const h = this.houses[sq];
      if (h > 0) return square.rent[h];
      return square.rent[0] * (this.ownsGroup(owner, square.group) ? 2 : 1);
    }
    if (square.kind === "station") {
      const n = BOARD.filter((s, i) => s.kind === "station" && this.owners[i] === owner).length;
      return 25 * 2 ** (n - 1);
    }
    if (square.kind === "utility") {
      const n = BOARD.filter((s, i) => s.kind === "utility" && this.owners[i] === owner).length;
      const sum = this.dice ? this.dice[0] + this.dice[1] : 7;
      return (n >= 2 ? 10 : 4) * sum;
    }
    return 0;
  }

  private ownsGroup(id: string, group: number): boolean {
    return groupSquares(group).every((i) => this.owners[i] === id);
  }

  // ---------- Cards ----------

  private drawCard(deck: Deck) {
    const id = this.turn;
    const card = this.decks[deck].shift()!;
    const { effect } = CARDS[deck][card];
    if (effect.type === "free") {
      this.heldFree.push({ deck, card, owner: id });
      this.p[id].freeCards++;
    } else {
      this.decks[deck].push(card); // back to the bottom of the pile
    }
    this.lastCard = { deck, card, p: id, seq: this.seq + 1 };
    this.say({ t: "card", p: id, deck, card });

    const me = this.p[id];
    switch (effect.type) {
      case "move":
        this.moveTo(effect.to);
        break;
      case "back":
        me.pos = (me.pos - effect.n + BOARD.length) % BOARD.length;
        this.land(me.pos);
        break;
      case "nextStation": {
        let i = (me.pos + 1) % BOARD.length;
        while (BOARD[i].kind !== "station") i = (i + 1) % BOARD.length;
        this.moveTo(i);
        break;
      }
      case "money":
        if (effect.n > 0) me.cash += effect.n;
        else this.charge(id, -effect.n, null, { t: "pay", p: id, to: null, n: -effect.n });
        break;
      case "each":
        for (const other of this.alive()) {
          if (other === id) continue;
          if (effect.n > 0) this.charge(other, effect.n, id, { t: "pay", p: other, to: id, n: effect.n });
          else this.charge(id, -effect.n, other, { t: "pay", p: id, to: other, n: -effect.n });
        }
        break;
      case "repairs": {
        let total = 0;
        this.owners.forEach((owner, i) => {
          if (owner !== id) return;
          const h = this.houses[i];
          total += h === HOTEL ? effect.hotel : h * effect.house;
        });
        if (total > 0) this.charge(id, total, null, { t: "pay", p: id, to: null, n: total });
        break;
      }
      case "jail":
        this.goToJail(id);
        break;
      case "free":
        break;
    }
  }

  private useFreeCard(id: string) {
    const i = this.heldFree.findIndex((c) => c.owner === id);
    if (i < 0) return;
    const [held] = this.heldFree.splice(i, 1);
    this.decks[held.deck].push(held.card);
    this.p[id].freeCards--;
  }

  // ---------- Money ----------

  /** Pay now if possible; otherwise it becomes a debt to settle in the "debt" phase. */
  private charge(from: string, amount: number, to: string | null, event: EventBody) {
    const payer = this.p[from];
    const queued = this.debts.some((d) => d.from === from);
    if (!queued && payer.cash >= amount) {
      payer.cash -= amount;
      if (to) this.p[to].cash += amount;
      else this.toBank(amount);
      this.say(event);
    } else {
      this.debts.push({ from, to, amount, event });
    }
  }

  private payDebt() {
    const debt = this.debts.shift()!;
    this.p[debt.from].cash -= debt.amount;
    if (debt.to && !this.p[debt.to].out) this.p[debt.to].cash += debt.amount;
    else if (!debt.to) this.toBank(debt.amount);
    this.say(debt.event);
    this.afterDebts();
  }

  /** Taxes and fines: into the tea break jackpot when it's on. */
  private toBank(amount: number) {
    if (this.opts.pot) this.pot += amount;
  }

  /** Move on once the first debt is settled. */
  private afterDebts() {
    if (this.finished) return;
    // Debts owed to a player who has since gone bankrupt go to the bank.
    if (this.debts.length) {
      this.phase = "debt";
      return;
    }
    if (this.p[this.turn].out) this.nextTurn();
    else this.settle();
  }

  private bankrupt(id: string, to: string | null) {
    const pl = this.p[id];
    // Houses go back to the bank for half their cost first.
    this.owners.forEach((owner, i) => {
      if (owner !== id || !this.houses[i]) return;
      const sq = BOARD[i];
      if (sq.kind === "prop") pl.cash += Math.floor((this.houses[i] * sq.house) / 2);
      this.houses[i] = 0;
    });
    const heir = to && !this.p[to].out ? to : null;
    if (heir) this.p[heir].cash += Math.max(0, pl.cash);
    this.owners.forEach((owner, i) => {
      if (owner !== id) return;
      if (heir) this.owners[i] = heir;
      else {
        this.owners[i] = null;
        this.mortgaged[i] = false;
      }
    });
    for (const card of this.heldFree.filter((c) => c.owner === id)) {
      if (heir) {
        card.owner = heir;
        this.p[heir].freeCards++;
      } else this.decks[card.deck].push(card.card);
    }
    this.heldFree = this.heldFree.filter((c) => c.owner !== id);
    pl.cash = 0;
    pl.freeCards = 0;
    pl.out = true;
    pl.jail = 0;
    this.outOrder.push(id);
    this.debts = this.debts.filter((d) => d.from !== id);
    for (const d of this.debts) if (d.to === id) d.to = null;
    if (this.court) {
      if (this.court.trader === id) this.court = null;
      else delete this.court.offers[id];
    }
    if (this.pending !== null && this.turn === id) this.pending = null;
    this.say({ t: "bankrupt", p: id, to: heir });
    if (this.alive().length <= 1) this.finish("last");
  }

  /** Sell houses and mortgage places until the debt can be paid (used when time runs out). */
  private raiseCash(id: string, amount: number) {
    const pl = this.p[id];
    while (pl.cash < amount) {
      const withHouses = this.owners
        .map((o, i) => i)
        .filter((i) => this.owners[i] === id && this.canSellHouse(id, i))
        .sort((a, b) => this.houseCost(b) - this.houseCost(a));
      if (withHouses.length) {
        this.sellHouse(id, withHouses[0]);
        continue;
      }
      const toMortgage = this.owners.map((o, i) => i).find((i) => this.canMortgage(id, i));
      if (toMortgage === undefined) break;
      this.mortgage(id, toMortgage);
    }
  }

  // ---------- Houses and mortgages ----------

  private houseCost(sq: number): number {
    const s = BOARD[sq];
    return s.kind === "prop" ? s.house : 0;
  }

  private canBuild(id: string, sq: number): boolean {
    const s = BOARD[sq];
    if (s.kind !== "prop" || this.owners[sq] !== id || this.houses[sq] >= HOTEL) return false;
    const group = groupSquares(s.group);
    if (!this.ownsGroup(id, s.group) || group.some((i) => this.mortgaged[i])) return false;
    // Build evenly: never more than one house ahead of the rest of the group.
    return this.houses[sq] <= Math.min(...group.map((i) => this.houses[i]));
  }

  private canSellHouse(id: string, sq: number): boolean {
    const s = BOARD[sq];
    if (s.kind !== "prop" || this.owners[sq] !== id || !this.houses[sq]) return false;
    return this.houses[sq] >= Math.max(...groupSquares(s.group).map((i) => this.houses[i]));
  }

  private canMortgage(id: string, sq: number): boolean {
    if (!isOwnable(sq) || this.owners[sq] !== id || this.mortgaged[sq]) return false;
    const s = BOARD[sq];
    return s.kind !== "prop" || groupSquares(s.group).every((i) => !this.houses[i]);
  }

  private build(id: string, sq: unknown): boolean {
    if (!squareOk(sq) || !this.canBuild(id, sq)) return false;
    const cost = this.houseCost(sq);
    if (this.p[id].cash < cost) return false;
    this.p[id].cash -= cost;
    this.houses[sq]++;
    this.say({ t: "build", p: id, sq });
    return true;
  }

  private sellHouse(id: string, sq: unknown): boolean {
    if (!squareOk(sq) || !this.canSellHouse(id, sq)) return false;
    this.houses[sq]--;
    this.p[id].cash += Math.floor(this.houseCost(sq) / 2);
    this.say({ t: "sell", p: id, sq });
    return true;
  }

  private mortgage(id: string, sq: unknown): boolean {
    if (!squareOk(sq) || !this.canMortgage(id, sq)) return false;
    this.mortgaged[sq] = true;
    this.p[id].cash += mortgageValue(sq);
    this.say({ t: "mortgage", p: id, sq });
    return true;
  }

  // ---------- The Court (trading) ----------

  /** A place can change hands only while its colour group has no houses. */
  tradable(id: string, sq: number): boolean {
    if (!isOwnable(sq) || this.owners[sq] !== id) return false;
    const s = BOARD[sq];
    return s.kind !== "prop" || groupSquares(s.group).every((i) => !this.houses[i]);
  }

  private hasTradable(id: string): boolean {
    return this.owners.some((o, i) => o === id && this.tradable(id, i));
  }

  /** Other players still in the game who could offer something. */
  private courtOthers(): string[] {
    if (!this.court) return [];
    return this.alive().filter((id) => id !== this.court!.trader && this.hasTradable(id));
  }

  /** Others who haven't answered yet (players who left count as passing). */
  private courtWaiting(): string[] {
    if (!this.court) return [];
    return this.courtOthers().filter((id) => !(id in this.court!.offers) && this.ctx.isConnected(id));
  }

  private openCourt(id: string) {
    // Nothing to trade on either side: nothing happens.
    if (!this.hasTradable(id) || !this.alive().some((o) => o !== id && this.hasTradable(o))) {
      this.say({ t: "courtskip", p: id });
      return;
    }
    this.court = { step: "choose", trader: id, give: null, offers: {} };
  }

  private closeCourt(traded: boolean) {
    if (this.court && !traded) this.say({ t: "courtskip", p: this.court.trader });
    this.court = null;
    if (this.phase === "court") this.settle();
  }

  /** Move from "offers" to "pick" once everyone has answered (or to the end if nobody offered). */
  private courtCheck() {
    const c = this.court;
    if (!c || c.step !== "offers" || this.courtWaiting().length) return;
    if (Object.values(c.offers).some((sq) => sq !== null)) c.step = "pick";
    else this.closeCourt(false);
  }

  private courtAction(id: string, action: GameAction): ActionResult {
    const c = this.court;
    if (this.phase !== "court" || !c) return NO_CHANGE;
    const isTrader = id === c.trader;
    switch (action.type) {
      case "courtgive": {
        if (!isTrader || c.step !== "choose" || !squareOk(action.square) || !this.tradable(id, action.square)) return NO_CHANGE;
        c.give = action.square;
        c.step = "offers";
        this.courtCheck();
        return CHANGED;
      }
      case "courtoffer": {
        if (isTrader || c.step !== "offers" || !squareOk(action.square) || !this.tradable(id, action.square)) return NO_CHANGE;
        c.offers[id] = action.square;
        this.courtCheck();
        return CHANGED;
      }
      case "courtpass": {
        if (isTrader || c.step !== "offers" || !this.courtOthers().includes(id)) return NO_CHANGE;
        c.offers[id] = null;
        this.courtCheck();
        return CHANGED;
      }
      case "courtpick": {
        const from = String(action.from);
        const get = c.offers[from];
        if (!isTrader || c.step !== "pick" || get === null || get === undefined || c.give === null) return NO_CHANGE;
        // Someone may have built houses meanwhile: check both places can still change hands.
        if (!this.tradable(id, c.give) || !this.tradable(from, get)) return { changed: false, error: "bad_trade" };
        this.owners[c.give] = from;
        this.owners[get] = id;
        this.p[id].cash += COURT_BONUS;
        this.p[from].cash += COURT_BONUS;
        this.say({ t: "court", p: id, to: from, give: c.give, get, n: COURT_BONUS });
        this.closeCourt(true);
        return CHANGED;
      }
      case "courtskip": {
        if (!isTrader || c.step === "offers") return NO_CHANGE;
        this.closeCourt(false);
        return CHANGED;
      }
      default:
        return NO_CHANGE;
    }
  }

  // ---------- Turns and the end ----------

  private endTurn() {
    if (this.rollAgain && !this.p[this.turn].jail) {
      this.rollAgain = false;
      this.phase = "roll";
      return;
    }
    this.nextTurn();
  }

  private nextTurn() {
    const n = this.order.length;
    let next = this.turnIndex;
    for (let step = 1; step <= n; step++) {
      const i = (this.turnIndex + step) % n;
      if (!this.p[this.order[i]].out) {
        next = i;
        break;
      }
    }
    // A turn is over: has anyone reached the winning net worth?
    if (this.opts.target && this.alive().some((id) => this.worth(id) >= this.opts.target)) {
      this.finish("target");
      return;
    }
    if (next <= this.turnIndex) this.lap++;
    if (this.opts.laps && this.lap > this.opts.laps) {
      this.lap = this.opts.laps;
      this.finish("laps");
      return;
    }
    this.turnIndex = next;
    this.phase = "roll";
    this.dice = null;
    this.doubles = 0;
    this.rollAgain = false;
    this.pending = null;
  }

  worth(id: string): number {
    const pl = this.p[id];
    if (pl.out) return 0;
    let total = pl.cash;
    this.owners.forEach((owner, i) => {
      if (owner !== id) return;
      total += this.mortgaged[i] ? priceOf(i) - mortgageValue(i) : priceOf(i);
      total += this.houses[i] * this.houseCost(i);
    });
    return total;
  }

  private finish(reason: "last" | "laps" | "target" | "host") {
    const standing = this.alive().sort((a, b) => this.worth(b) - this.worth(a));
    const fallen = [...this.outOrder].reverse(); // the last to go bankrupt ranks highest among them
    const ranking = [...standing, ...fallen].map((id) => ({ id, worth: this.worth(id) }));
    const points: Points = {};
    [5, 3, 1].forEach((n, i) => {
      const id = standing[i];
      if (id && (i === 0 || standing.length > 1)) award(this.ctx, points, id, n);
    });
    this.results = { reason, ranking, points };
    this.phase = "results";
    this.deadline = null;
    this.debts = [];
    this.court = null;
    this.pending = null;
  }

  onTimeout(): boolean {
    if (this.deadline === null || this.ctx.now() < this.deadline - 250) return false;
    switch (this.phase) {
      case "roll":
        this.roll();
        break;
      case "buy":
        this.pending = null;
        this.phase = "end";
        break;
      case "end":
        this.endTurn();
        break;
      case "court": {
        const c = this.court;
        if (c?.step === "offers") {
          // Time's up: whoever hasn't answered passes.
          for (const id of this.courtOthers()) if (!(id in c.offers)) c.offers[id] = null;
          this.courtCheck();
        } else this.closeCourt(false);
        break;
      }
      case "debt": {
        const debt = this.debts[0];
        if (!debt) {
          this.afterDebts();
          break;
        }
        this.raiseCash(debt.from, debt.amount);
        if (this.p[debt.from].cash >= debt.amount) this.payDebt();
        else {
          this.bankrupt(debt.from, debt.to);
          this.afterDebts();
        }
        break;
      }
      default:
        return false;
    }
    if (!this.finished) this.setDeadline();
    return true;
  }

  onPresenceChange(): boolean {
    if (this.finished) return false;
    // Players who left count as passing at The Court.
    this.courtCheck();
    // Someone who left plays on automatically; someone who came back gets the full time again.
    this.setDeadline();
    return true;
  }

  view(playerId: string): EstatesView {
    const debt = this.debts[0];
    return {
      id: "estates",
      round: this.round,
      phase: this.phase,
      playing: this.order.includes(playerId),
      order: this.order,
      deadline: this.deadline,
      turn: this.turn,
      lap: this.lap,
      laps: this.opts.laps,
      target: this.opts.target,
      salary: this.opts.salary,
      pot: this.opts.pot ? this.pot : null,
      worth: Object.fromEntries(this.order.map((id) => [id, this.worth(id)])),
      players: this.p,
      owners: this.owners,
      houses: this.houses,
      mortgaged: this.mortgaged,
      dice: this.dice,
      rollAgain: this.rollAgain,
      pending: this.pending,
      debt: this.phase === "debt" && debt ? { from: debt.from, to: debt.to, amount: debt.amount } : null,
      lastCard: this.lastCard,
      log: this.log,
      court: this.court,
      results: this.results,
    };
  }
}
