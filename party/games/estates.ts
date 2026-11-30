/**
 * Sudan Estates (عقارات السودان): a property-trading board game on a board of
 * Sudanese places (see content/estates.ts), played with the rules of Plato's
 * "Bankroll". The host picks the board: 20 places (Bankroll's own board), 25,
 * 30 or 35 (for bigger groups).
 *
 * A turn:
 *   roll  -> the player rolls one die and moves. A 6 rolls again.
 *            Passing Start pays the Start money.
 *            At the police station: pay 150 and roll, or stay (3 turns in all).
 *   buy   -> landed on a place nobody owns: buy it or leave it.
 *            Landing on someone else's place pays them rent automatically.
 *   court -> landed on The Court (المحكمة): the only way to trade places.
 *            The player picks a place to trade (or skips), everyone else
 *            offers one of theirs (or passes), the player picks an offer (or
 *            skips). Both traders get 100 from the bank.
 *   end   -> the player can build or sell, then ends the turn.
 *   debt  -> someone's cash fell below −500: they sell places until it's back
 *            above, or go bankrupt.
 *
 * Rent: the place's rent; double for a whole colour set with no buildings;
 * more with 1–3 buildings (build only on a whole colour set, on your own
 * turn). Stations: 35 × the number of stations the owner has.
 *
 * Money: cash may go negative. A player is out (bankrupt) when their net
 * worth reaches 0, or when their cash is below −500 and selling can't fix it.
 * Their places go back to the bank. Places sell back to the bank for 80% of
 * what they cost (with their buildings), on your own turn.
 *
 * The game ends when one player is left, when someone's net worth reaches the
 * host's goal (checked after every turn), after the number of rounds the host
 * picked, or when the host finishes it; the richest player wins.
 *
 * Scoring: 1st +5, 2nd +3, 3rd +1. Nothing in this game is secret.
 */
import {
  ESTATES_BOARDS,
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
  CARDS,
  COURT_BONUS,
  DEBT_LIMIT,
  JAIL_FINE,
  JAIL_TURNS,
  LATE_BONUS,
  MAX_BUILDINGS,
  PASS_START,
  STATION_RENT,
  START_MONEY,
  getBoard,
  type Board,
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
  board: number; // places on the board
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
    laps: pick(s.estatesRounds ?? 30, ESTATES_ROUNDS, 30),
    // A goal at or below the starting money would end the game at once: it's off.
    target: goal > cash ? goal : 0,
    cash,
    salary: pick(s.estatesSalary ?? PASS_START, ESTATES_SALARY, PASS_START),
    speed: ESTATES_SPEED_FACTOR[s.estatesSpeed ?? "normal"] ?? 1,
    board: pick(s.estatesBoard ?? 25, ESTATES_BOARDS, 25),
  };
}

export function startEstates({ ctx, players, settings, memory }: RoundSetup<EstatesMemory>): EstatesGame {
  memory.round++;
  return new EstatesGame(ctx, memory.round, shuffle(players).slice(0, LIMITS.estatesPlayers), estatesOptions(settings));
}

type EventBody = EstatesEvent extends infer E ? (E extends { seq: number } ? Omit<E, "seq"> : never) : never;

const MAX_LOG = 40;

export class EstatesGame implements Game {
  readonly id = "estates";
  phase: EstatesPhase = "roll";
  deadline: number | null = null;
  p: Record<string, EstatesPlayer> = {};
  readonly board: Board;
  owners: (string | null)[];
  buildings: number[];
  turnIndex = 0;
  lap = 1;
  die: number | null = null;
  rollAgain = false;
  pending: number | null = null;
  /** Players whose cash fell below the limit, in order; the first one is selling now. */
  broke: string[] = [];
  deck: number[] = [];
  lastCard: EstatesView["lastCard"] = null;
  log: EstatesEvent[] = [];
  seq = 0;
  court: EstatesCourt | null = null;
  outOrder: string[] = [];
  results: EstatesView["results"] = null;

  constructor(
    private ctx: GameContext,
    readonly round: number,
    readonly order: string[],
    readonly opts: EstatesOptions = estatesOptions({}),
  ) {
    this.board = getBoard(opts.board);
    this.owners = this.board.squares.map(() => null);
    this.buildings = this.board.squares.map(() => 0);
    // Later players start with a little more, to make up for going later.
    order.forEach((id, i) => (this.p[id] = { cash: opts.cash + i * LATE_BONUS, pos: 0, jail: 0, out: false }));
    this.deck = shuffle(CARDS.map((_, i) => i));
    this.setDeadline();
  }

  private squareOk(n: unknown): n is number {
    return Number.isInteger(n) && (n as number) >= 0 && (n as number) < this.board.length;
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
    if (this.phase === "debt") return this.broke[0] ?? null;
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
    const waiting = this.waitingFor();
    const phase = this.phase;
    const courtStep = this.court?.step;
    const result = this.act(playerId, me, playerId === this.turn, action);
    if (result.changed && !this.finished) {
      // Restart the clock when the game moves on, or when the player it waits for acts.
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
        if (!myTurn || this.phase !== "roll" || me.jail) return NO_CHANGE;
        this.roll();
        return CHANGED;

      case "jailpay":
        if (!myTurn || this.phase !== "roll" || !me.jail) return NO_CHANGE;
        if (me.cash < JAIL_FINE) return { changed: false, error: "no_money" };
        me.cash -= JAIL_FINE;
        me.jail = 0;
        this.say({ t: "leave", p: id, how: "paid" });
        this.roll();
        return CHANGED;

      case "jailwait":
        if (!myTurn || this.phase !== "roll" || !me.jail) return NO_CHANGE;
        this.jailWait();
        return CHANGED;

      case "buy": {
        if (!myTurn || this.phase !== "buy" || this.pending === null) return NO_CHANGE;
        const sq = this.pending;
        const price = this.board.priceOf(sq);
        if (me.cash < price) return { changed: false, error: "no_money" };
        me.cash -= price;
        this.owners[sq] = id;
        this.say({ t: "buy", p: id, sq, n: price });
        this.pending = null;
        this.settle();
        return CHANGED;
      }

      case "nobuy":
        if (!myTurn || this.phase !== "buy") return NO_CHANGE;
        this.pending = null;
        this.settle();
        return CHANGED;

      case "endturn":
        if (!myTurn || this.phase !== "end") return NO_CHANGE;
        this.endTurn();
        return CHANGED;

      case "build":
        return this.build(id, action.square) ? CHANGED : NO_CHANGE;

      case "sellplace":
        return this.sellPlace(id, action.square) ? CHANGED : NO_CHANGE;

      case "giveup":
        if (this.phase !== "debt" || this.broke[0] !== id) return NO_CHANGE;
        this.bankrupt(id);
        this.afterDebt();
        return CHANGED;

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

  // ---------- The die and moving ----------

  private roll() {
    const n = randomInt(1, 6);
    this.die = n;
    this.rollAgain = n === 6;
    this.say({ t: "roll", p: this.turn, n });
    this.move(n);
    this.settle();
  }

  private jailWait() {
    const me = this.p[this.turn];
    me.jail--;
    if (me.jail > 0) this.say({ t: "jailwait", p: this.turn, n: me.jail });
    else this.say({ t: "leave", p: this.turn, how: "served" });
    this.die = null;
    this.nextTurn();
  }

  /** After a move or card: wait for a buy decision, a player in debt, The Court, or let the player finish the turn. */
  private settle() {
    if (this.finished) return;
    if (this.broke.length) {
      this.phase = "debt";
      return;
    }
    if (this.p[this.turn].out) {
      this.nextTurn();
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
    const to = (me.pos + steps + this.board.length) % this.board.length;
    if (steps > 0 && me.pos + steps >= this.board.length) this.collectStart(this.turn);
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
    pl.pos = this.board.jail;
    pl.jail = JAIL_TURNS;
    if (id === this.turn) this.rollAgain = false;
    this.say({ t: "jail", p: id });
  }

  private land(sq: number) {
    const id = this.turn;
    const square = this.board.squares[sq];
    switch (square.kind) {
      case "prop":
      case "station": {
        const owner = this.owners[sq];
        if (owner === null) {
          if (this.p[id].cash >= this.board.priceOf(sq)) this.pending = sq;
        } else if (owner !== id && !this.p[owner].out) {
          const rent = this.rentFor(sq);
          if (rent > 0) this.pay(id, rent, owner, { t: "rent", p: id, to: owner, sq, n: rent });
        }
        return;
      }
      case "luck":
        this.drawCard();
        return;
      case "jail":
        this.goToJail(id);
        return;
      case "court":
        this.openCourt(id);
        return;
      default:
        return; // Start (already paid)
    }
  }

  rentFor(sq: number): number {
    const owner = this.owners[sq];
    const square = this.board.squares[sq];
    if (!owner) return 0;
    if (square.kind === "prop") {
      const b = this.buildings[sq];
      if (b > 0) return square.rent[b];
      return square.rent[0] * (this.ownsGroup(owner, square.group) ? 2 : 1);
    }
    if (square.kind === "station") {
      return STATION_RENT * this.board.squares.filter((s, i) => s.kind === "station" && this.owners[i] === owner).length;
    }
    return 0;
  }

  ownsGroup(id: string, group: number): boolean {
    return this.board.groupSquares(group).every((i) => this.owners[i] === id);
  }

  // ---------- Cards ----------

  private drawCard() {
    const id = this.turn;
    const card = this.deck.shift()!;
    this.deck.push(card); // back to the bottom of the pile
    const { effect } = CARDS[card];
    this.lastCard = { card, p: id, seq: this.seq + 1 };
    this.say({ t: "card", p: id, card });

    const me = this.p[id];
    switch (effect.type) {
      case "move":
        this.moveTo(effect.to === "start" ? 0 : this.board.indexOf(effect.to));
        break;
      case "back":
        this.move(-effect.n);
        break;
      case "nextStation": {
        let i = (me.pos + 1) % this.board.length;
        while (this.board.squares[i].kind !== "station") i = (i + 1) % this.board.length;
        this.moveTo(i);
        break;
      }
      case "money":
        if (effect.n > 0) me.cash += effect.n;
        else this.pay(id, -effect.n, null, { t: "pay", p: id, to: null, n: -effect.n });
        break;
      case "each":
        for (const other of this.alive()) {
          if (other === id) continue;
          if (effect.n > 0) this.pay(other, effect.n, id, { t: "pay", p: other, to: id, n: effect.n });
          else this.pay(id, -effect.n, other, { t: "pay", p: id, to: other, n: -effect.n });
        }
        break;
      case "repairs": {
        const count = this.owners.reduce((sum, owner, i) => sum + (owner === id ? this.buildings[i] : 0), 0);
        if (count > 0) this.pay(id, count * effect.n, null, { t: "pay", p: id, to: null, n: count * effect.n });
        break;
      }
      case "jail":
        this.goToJail(id);
        break;
    }
  }

  // ---------- Money ----------

  /** Payments always go through; cash may go negative. Then check whether the payer is broke. */
  private pay(from: string, amount: number, to: string | null, event: EventBody) {
    this.p[from].cash -= amount;
    if (to && !this.p[to].out) this.p[to].cash += amount;
    this.say(event);
    this.checkBroke(from);
  }

  /** Out at net worth 0; below the cash limit, sell places first (or out if there's nothing to sell). */
  private checkBroke(id: string) {
    const pl = this.p[id];
    if (pl.out || this.broke.includes(id)) return;
    if (this.worth(id) <= 0) {
      this.bankrupt(id);
      return;
    }
    if (pl.cash >= DEBT_LIMIT) return;
    if (!this.owners.includes(id)) {
      this.bankrupt(id);
      return;
    }
    this.broke.push(id);
    this.say({ t: "debt", p: id });
  }

  /** After a sale or a bankruptcy during the debt phase: next debtor, or back to the turn. */
  private afterDebt() {
    if (this.finished) return;
    this.broke = this.broke.filter((id) => !this.p[id].out && this.p[id].cash < DEBT_LIMIT);
    if (this.broke.length) {
      this.phase = "debt";
      return;
    }
    this.settle();
  }

  private bankrupt(id: string) {
    const pl = this.p[id];
    // Everything goes back to the bank.
    this.owners.forEach((owner, i) => {
      if (owner !== id) return;
      this.owners[i] = null;
      this.buildings[i] = 0;
    });
    pl.out = true;
    pl.jail = 0;
    this.outOrder.push(id);
    this.broke = this.broke.filter((b) => b !== id);
    if (this.court) {
      if (this.court.trader === id) this.court = null;
      else delete this.court.offers[id];
      this.courtCheck();
    }
    if (this.pending !== null && this.turn === id) this.pending = null;
    this.say({ t: "bankrupt", p: id });
    if (this.alive().length <= 1) this.finish("last");
  }

  /** Time ran out in debt: sell the cheapest places until back above the limit, or go bankrupt. */
  private autoSell(id: string) {
    const pl = this.p[id];
    while (pl.cash < DEBT_LIMIT) {
      const mine = this.owners
        .map((_, i) => i)
        .filter((i) => this.owners[i] === id && this.sellable(id, i))
        .sort((a, b) => this.board.valueOf(a, this.buildings[a]) - this.board.valueOf(b, this.buildings[b]));
      if (!mine.length || !this.sellPlace(id, mine[0])) break;
    }
    if (pl.cash < DEBT_LIMIT && !pl.out) this.bankrupt(id);
  }

  // ---------- Building and selling ----------

  canBuild(id: string, sq: number): boolean {
    const s = this.board.squares[sq];
    if (s.kind !== "prop" || this.owners[sq] !== id || this.buildings[sq] >= MAX_BUILDINGS) return false;
    return this.ownsGroup(id, s.group);
  }

  /** Building and selling happen on your own turn (and selling also while you're in debt). */
  private myMoment(id: string, selling: boolean): boolean {
    if (selling && this.phase === "debt") return this.broke[0] === id;
    return id === this.turn && (this.phase === "roll" || this.phase === "end");
  }

  private build(id: string, sq: unknown): boolean {
    if (!this.squareOk(sq) || !this.myMoment(id, false) || !this.canBuild(id, sq)) return false;
    const cost = this.board.buildCost(sq);
    if (this.p[id].cash < cost) return false;
    this.p[id].cash -= cost;
    this.buildings[sq]++;
    this.say({ t: "build", p: id, sq, n: this.buildings[sq] });
    return true;
  }

  private sellable(id: string, sq: number): boolean {
    if (!this.board.isOwnable(sq) || this.owners[sq] !== id) return false;
    // Not while it's on the table at The Court.
    return !(this.court && (this.court.give === sq || Object.values(this.court.offers).includes(sq)));
  }

  /** Sell a place (and its buildings) back to the bank for 80% of what they cost. It goes back on sale. */
  private sellPlace(id: string, sq: unknown): boolean {
    if (!this.squareOk(sq) || !this.sellable(id, sq)) return false;
    const inDebt = this.phase === "debt";
    if (!this.myMoment(id, true)) return false;
    const n = this.board.sellValue(sq, this.buildings[sq]);
    this.owners[sq] = null;
    this.buildings[sq] = 0;
    this.p[id].cash += n;
    this.say({ t: "sellplace", p: id, sq, n });
    if (inDebt && this.p[id].cash >= DEBT_LIMIT) this.afterDebt();
    return true;
  }

  // ---------- The Court (trading) ----------

  /** A place can change hands only while its colour group has no buildings. */
  tradable(id: string, sq: number): boolean {
    if (!this.board.isOwnable(sq) || this.owners[sq] !== id) return false;
    const s = this.board.squares[sq];
    return s.kind !== "prop" || this.board.groupSquares(s.group).every((i) => !this.buildings[i]);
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
        if (!isTrader || c.step !== "choose" || !this.squareOk(action.square) || !this.tradable(id, action.square)) return NO_CHANGE;
        c.give = action.square;
        c.step = "offers";
        this.courtCheck();
        return CHANGED;
      }
      case "courtoffer": {
        if (isTrader || c.step !== "offers" || !this.squareOk(action.square) || !this.tradable(id, action.square)) return NO_CHANGE;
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
    if (this.rollAgain && !this.p[this.turn].jail && !this.p[this.turn].out) {
      this.rollAgain = false;
      this.phase = "roll";
      return;
    }
    this.nextTurn();
  }

  private nextTurn() {
    if (this.finished) return;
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
    this.rollAgain = false;
    this.pending = null;
  }

  /** Cash + what the places and buildings cost. */
  worth(id: string): number {
    const pl = this.p[id];
    if (pl.out) return 0;
    return this.owners.reduce((sum, owner, i) => sum + (owner === id ? this.board.valueOf(i, this.buildings[i]) : 0), pl.cash);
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
    this.broke = [];
    this.court = null;
    this.pending = null;
  }

  onTimeout(): boolean {
    if (this.deadline === null || this.ctx.now() < this.deadline - 250) return false;
    switch (this.phase) {
      case "roll":
        if (this.p[this.turn].jail) this.jailWait();
        else this.roll();
        break;
      case "buy":
        this.pending = null;
        this.settle();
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
        const id = this.broke[0];
        if (id) this.autoSell(id);
        this.afterDebt();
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
    return {
      id: "estates",
      round: this.round,
      board: this.board.size,
      phase: this.phase,
      playing: this.order.includes(playerId),
      order: this.order,
      deadline: this.deadline,
      turn: this.turn,
      lap: this.lap,
      laps: this.opts.laps,
      target: this.opts.target,
      salary: this.opts.salary,
      worth: Object.fromEntries(this.order.map((id) => [id, this.worth(id)])),
      players: this.p,
      owners: this.owners,
      buildings: this.buildings,
      die: this.die,
      rollAgain: this.rollAgain,
      pending: this.pending,
      debtor: this.phase === "debt" ? (this.broke[0] ?? null) : null,
      lastCard: this.lastCard,
      log: this.log,
      court: this.court,
      results: this.results,
    };
  }
}
