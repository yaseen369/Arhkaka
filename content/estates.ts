/**
 * Board and cards for Sudan Estates (عقارات السودان), a property-trading
 * board game played with the rules of Plato's "Bankroll": one die, a small
 * 28-square board, up to three buildings per place, no mortgages, and a
 * trading square (here: The Court).
 *
 * Every place is in Sudan. Each side of the board has a pair of places, a
 * station in the middle of the side, and three more places (the last side is
 * the other way round so the board ends with Al-Zakyab and Shambat, the
 * finest places). The trip starts in the far north at Wadi Halfa, follows the
 * Nile, goes east, then to the centre and the west, reaches the capital's
 * three towns, and ends at Al-Zakyab and Shambat.
 *
 * Used by both the server (rules) and the phones (names in each player's own
 * interface language), so every name and card is written in both languages.
 * The Arabic cards are in Sudanese Arabic, the way people talk at home.
 */

export type Text = { en: string; ar: string };

export type StationIcon = "train" | "ferry" | "power" | "plane" | "bus";

export type EstateSquare =
  | { kind: "start" }
  | { kind: "prop"; group: number; price: number; rent: number[]; build: number; name: Text; short: Text; key: PlaceKey; color: string }
  | { kind: "station"; price: number; icon: StationIcon; name: Text; short: Text }
  | { kind: "luck" } // draw a card
  | { kind: "jail" } // the police station: landing here locks you up for 3 turns
  | { kind: "court" }; // The Court: the only place where players can trade

/** Group colours, cheapest first; the last two groups are always the capital (red) and the finest places (purple). */
const GROUP_PALETTE = ["#7ccf5a", "#59c3f5", "#f472b6", "#ff9f43", "#2fbf9b", "#b0794d", "#ffd84a", "#3d7bff", "#e05fd0", "#00b3c7", "#c7a35a", "#8a9bb0"];
const CAPITAL_COLOR = "#ff5a5a";
const FINEST_COLOR = "#9b6bff";

/** Buildings per place, most. */
export const MAX_BUILDINGS = 3;
/** Rent = base (a fifth of the price) × this, by number of buildings (0–3). A whole colour set with no buildings pays double. */
export const RENT_STEPS = [1, 3, 8, 15];
/** Station rent = this × the number of stations the owner has. */
export const STATION_RENT = 50;
export const STATION_PRICE = 200;

const t = (en: string, ar: string): Text => ({ en, ar });

/** Every place that can be on a board, with its name and a short name for the square. */
const PLACES = {
  halfa: [t("Wadi Halfa", "وادي حلفا"), t("Halfa", "حلفا")],
  dongola: [t("Dongola", "دنقلا"), t("Don\u00adgola", "دنقلا")],
  kerma: [t("Kerma", "كرمة")],
  karima: [t("Karima", "كريمة")],
  abuhamad: [t("Abu Hamad", "أبو حمد"), t("Abu Hamad", "أبو حمد")],
  berber: [t("Berber", "بربر")],
  atbara: [t("Atbara", "عطبرة")],
  damer: [t("Ed Damer", "الدامر"), t("Damer", "الدامر")],
  bajrawiya: [t("Bajrawiya Pyramids", "أهرامات البجراوية"), t("Bajra\u00adwiya", "البجراوية")],
  shendi: [t("Shendi", "شندي")],
  tokar: [t("Tokar", "طوكر")],
  suakin: [t("Suakin", "سواكن"), t("Sua\u00adkin", "سواكن")],
  portsudan: [t("Port Sudan", "بورتسودان"), t("Port Sudan", "بورت\u00adسودان")],
  kassala: [t("Kassala", "كسلا")],
  newhalfa: [t("New Halfa", "حلفا الجديدة"), t("New Halfa", "حلفا الجديدة")],
  gedaref: [t("Gedaref", "القضارف"), t("Geda\u00adref", "القضارف")],
  damazin: [t("Ad-Damazin", "الدمازين"), t("Dama\u00adzin", "الدمازين")],
  singa: [t("Singa", "سنجة")],
  sennar: [t("Sennar", "سنار")],
  madani: [t("Wad Madani", "ود مدني"), t("Madani", "مدني")],
  managil: [t("Al-Managil", "المناقل"), t("Mana\u00adgil", "المناقل")],
  kosti: [t("Kosti", "كوستي")],
  dueim: [t("Ed Dueim", "الدويم"), t("Dueim", "الدويم")],
  kadugli: [t("Kadugli", "كادقلي"), t("Kadu\u00adgli", "كادقلي")],
  nahud: [t("En Nahud", "النهود"), t("Nahud", "النهود")],
  obeid: [t("El Obeid", "الأبيض"), t("Obeid", "الأبيض")],
  geneina: [t("Geneina", "الجنينة"), t("Ge\u00adneina", "الجنينة")],
  zalingei: [t("Zalingei", "زالنجي"), t("Zalin\u00adgei", "زالنجي")],
  fasher: [t("El Fasher", "الفاشر"), t("Fasher", "الفاشر")],
  nyala: [t("Nyala", "نيالا")],
  omdurman: [t("Omdurman", "أم درمان"), t("Omdur\u00adman", "أم درمان")],
  khartoum: [t("Khartoum", "الخرطوم"), t("Khar\u00adtoum", "الخرطوم")],
  bahri: [t("Bahri", "بحري")],
  zakyab: [t("Al-Zakyab", "الزاكياب"), t("Zakyab", "الزاكياب")],
  shambat: [t("Shambat", "شمبات")],
} satisfies Record<string, [Text] | [Text, Text]>;

export type PlaceKey = keyof typeof PLACES;

/** Stations, in the order they appear around the board. The Airport is always the capital's. */
const STATIONS: { icon: StationIcon; name: Text; short: Text }[] = [
  { icon: "train", name: t("Railway", "السكة حديد"), short: t("Rail\u00adway", "القطر") },
  { icon: "ferry", name: t("River ferry", "البنطون"), short: t("Ferry", "البنطون") },
  { icon: "bus", name: t("Bus terminal", "الميناء البري"), short: t("Bus", "البصات") },
  { icon: "ferry", name: t("Sea port", "الميناء"), short: t("Port", "الميناء") },
  { icon: "power", name: t("Merowe Dam", "سد مروي"), short: t("Merowe", "سد مروي") },
  { icon: "power", name: t("Roseires Dam", "خزان الروصيرص"), short: t("Rose\u00adires", "الروصيرص") },
];
const AIRPORT = { icon: "plane" as StationIcon, name: t("Airport", "المطار"), short: t("Air\u00adport", "المطار") };
/** Which stations a board with this many 3-city groups uses (the last group's is the Airport). */
const STATION_PICKS: Record<number, number[]> = { 4: [0, 1, 4], 5: [0, 1, 2, 4], 6: [0, 1, 2, 3, 4], 7: [0, 1, 2, 3, 4, 5] };

/** Board sizes the host can pick: how many places are on the board. 20 is Bankroll's own board. */
export const BOARD_SIZES = [20, 25, 30, 35] as const;
export type BoardSize = (typeof BOARD_SIZES)[number];
export const DEFAULT_BOARD: BoardSize = 25;

/**
 * Each board: 8 squares wide (so names stay readable on a phone) and as tall
 * as it needs. Sides go clockwise from Start (bottom-left): left (going up),
 * top, right (going down), bottom (going left). `groups` are the colour
 * groups along a side, in order. A group of 3 always has a station inside it
 * (city, station, city, city), so three cities of one colour are never side
 * by side (the user's rule); a pair is two cities next to each other.
 * `luck` adds Luck squares to the side (one at the start and one at the end).
 *
 * The bottom row, read left to right from Start, is always: Al-Zakyab,
 * Shambat, Khartoum, Airport, Bahri, Omdurman (the user's layout). Going
 * round the board that's Omdurman, Bahri, Airport, Khartoum, Shambat,
 * Al-Zakyab, so the capital is the second most expensive group and Al-Zakyab
 * and Shambat are the finest.
 */
interface Side {
  groups: number[];
  luck?: 1 | 2;
}
interface Layout {
  side: number; // squares between two corners on the left and right sides (top and bottom always have 6)
  sides: [Side, Side, Side, Side];
  places: PlaceKey[];
}

/** The bottom row, in the order of play: the capital (with the Airport inside), then the two finest places. */
const CAPITAL: PlaceKey[] = ["omdurman", "bahri", "khartoum", "shambat", "zakyab"];
const BOTTOM: Side = { groups: [3, 2] };

const LAYOUTS: Record<BoardSize, Layout> = {
  20: {
    side: 6,
    sides: [{ groups: [2, 3] }, { groups: [2, 3] }, { groups: [2, 3] }, BOTTOM],
    places: ["halfa", "dongola", "karima", "bajrawiya", "atbara", "shendi", "damer", "portsudan", "kassala", "gedaref", "madani", "sennar", "obeid", "fasher", "nyala", ...CAPITAL],
  },
  25: {
    side: 10,
    sides: [{ groups: [3, 3, 2] }, { groups: [2, 3] }, { groups: [2, 2, 3], luck: 2 }, BOTTOM],
    places: [
      ...(["halfa", "dongola", "kerma", "karima", "abuhamad", "atbara", "bajrawiya", "shendi"] as const),
      ...(["suakin", "portsudan", "kassala", "newhalfa", "gedaref"] as const),
      ...(["madani", "sennar", "kosti", "kadugli", "obeid", "fasher", "nyala"] as const),
      ...CAPITAL,
    ],
  },
  30: {
    side: 12,
    sides: [{ groups: [3, 3, 2, 2] }, { groups: [2, 3] }, { groups: [3, 3, 2, 2] }, BOTTOM],
    places: [
      ...(["halfa", "dongola", "kerma", "karima", "abuhamad", "berber", "atbara", "damer", "bajrawiya", "shendi"] as const),
      ...(["suakin", "portsudan", "kassala", "newhalfa", "gedaref"] as const),
      ...(["damazin", "singa", "sennar", "madani", "kosti", "dueim", "obeid", "nahud", "fasher", "nyala"] as const),
      ...CAPITAL,
    ],
  },
  35: {
    side: 16,
    sides: [{ groups: [3, 3, 3, 2, 2] }, { groups: [2, 3] }, { groups: [3, 3, 2, 2, 2], luck: 2 }, BOTTOM],
    places: [
      ...(["halfa", "dongola", "kerma", "karima", "abuhamad", "berber", "atbara", "damer", "bajrawiya", "shendi", "tokar", "suakin", "portsudan"] as const),
      ...(["kassala", "newhalfa", "gedaref", "damazin", "singa"] as const),
      ...(["sennar", "madani", "managil", "kosti", "dueim", "kadugli", "nahud", "obeid", "geneina", "zalingei", "fasher", "nyala"] as const),
      ...CAPITAL,
    ],
  },
};

const round10 = (n: number) => Math.round(n / 10) * 10;

/** One board: its squares and everything worked out from them. */
export class Board {
  readonly squares: EstateSquare[] = [];
  readonly rows: number;
  readonly cols = 8;
  readonly side: number;
  readonly jail: number;
  readonly court: number;
  readonly groupCount: number;
  readonly places: number;
  /** How many stations (one per group of 3). */
  readonly stations: number;
  private groups: number[][] = [];
  private keys = new Map<PlaceKey, number>();

  constructor(readonly size: BoardSize) {
    const layout = LAYOUTS[size];
    const top = this.cols - 2;
    this.side = layout.side;
    this.rows = layout.side + 2;
    const sideLength = [layout.side, top, layout.side, top];
    const allGroups = layout.sides.flatMap((s) => s.groups);
    this.groupCount = allGroups.length;
    this.places = layout.places.length;
    if (allGroups.reduce((a, b) => a + b, 0) !== layout.places.length) throw new Error(`board ${size}: groups don't match places`);

    // Prices: the cheapest group starts at 60, the finest at 350; the last place of each group costs a little more.
    const G = this.groupCount;
    const price = (g: number, k: number, n: number) => {
      const low = round10(60 + (g / (G - 1)) * 290);
      return k < n - 1 ? low : low + (g === G - 1 ? 50 : 20);
    };
    const build = (g: number) => [50, 100, 150, 200][Math.min(3, Math.floor((g / G) * 4))];
    const color = (g: number) => (g === G - 1 ? FINEST_COLOR : g === G - 2 ? CAPITAL_COLOR : GROUP_PALETTE[g % GROUP_PALETTE.length]);

    const triples = allGroups.filter((n) => n === 3).length;
    const stations = [...(STATION_PICKS[triples] ?? [0, 1, 2, 3, 4, 5]).map((k) => STATIONS[k]), AIRPORT];
    let next = 0; // next place
    let group = 0;
    let station = 0;
    const corners: EstateSquare[] = [{ kind: "start" }, { kind: "luck" }, { kind: "jail" }, { kind: "court" }];
    layout.sides.forEach((side, s) => {
      this.squares.push(corners[s]);
      const row: EstateSquare[] = [];
      for (const n of side.groups) {
        const cities: EstateSquare[] = [];
        for (let k = 0; k < n; k++) {
          const key = layout.places[next++];
          const [name, short = name] = PLACES[key] as [Text, Text?];
          const p = price(group, k, n);
          const base = Math.round(p / 5);
          cities.push({ kind: "prop", group, price: p, build: build(group), rent: RENT_STEPS.map((x) => base * x), name, short, key, color: color(group) });
        }
        if (n === 3) {
          // A station inside every group of 3: city, station, city, city.
          // The capital's (the Airport) sits between Bahri and Khartoum: Omdurman, Bahri, Airport, Khartoum.
          const at = group === G - 2 ? 2 : 1;
          cities.splice(at, 0, { kind: "station", price: STATION_PRICE, ...stations[station++] });
        }
        row.push(...cities);
        group++;
      }
      if (side.luck === 2) {
        row.unshift({ kind: "luck" });
        row.push({ kind: "luck" });
      } else if (side.luck === 1) row.push({ kind: "luck" });
      if (row.length !== sideLength[s]) throw new Error(`board ${size}: side ${s} has ${row.length} squares, not ${sideLength[s]}`);
      this.squares.push(...row);
    });
    this.stations = station;
    this.jail = layout.side + top + 2;
    this.court = 2 * layout.side + top + 3;
    this.squares.forEach((sq, i) => {
      if (sq.kind !== "prop") return;
      (this.groups[sq.group] ??= []).push(i);
      this.keys.set(sq.key, i);
    });
  }

  get length() {
    return this.squares.length;
  }

  groupSquares(group: number): number[] {
    return this.groups[group] ?? [];
  }

  groupColor(group: number): string {
    const i = this.groupSquares(group)[0];
    const sq = this.squares[i];
    return sq?.kind === "prop" ? sq.color : "#888";
  }

  /** Where a place is on this board (cards send you to places by name). */
  indexOf(key: PlaceKey): number {
    return this.keys.get(key) ?? 0;
  }

  isOwnable(i: number): boolean {
    const k = this.squares[i]?.kind;
    return k === "prop" || k === "station";
  }

  priceOf(i: number): number {
    const s = this.squares[i];
    return s?.kind === "prop" || s?.kind === "station" ? s.price : 0;
  }

  buildCost(i: number): number {
    const s = this.squares[i];
    return s?.kind === "prop" ? s.build : 0;
  }

  /** What a place is worth (its price plus its buildings). Counts towards net worth. */
  valueOf(i: number, buildings: number): number {
    return this.priceOf(i) + buildings * this.buildCost(i);
  }

  /** What the bank pays for a place and its buildings: 80% of what they cost. */
  sellValue(i: number, buildings: number): number {
    return Math.floor(this.valueOf(i, buildings) * SELL_SHARE);
  }

  /** Grid cell [row, column] (1-based). Start is the bottom-left corner; play goes clockwise. */
  cellOf(i: number): [number, number] {
    const H = this.side;
    const W = this.cols - 2;
    const R = this.rows;
    const C = this.cols;
    if (i === 0) return [R, 1];
    if (i <= H) return [R - i, 1];
    if (i === H + 1) return [1, 1];
    if (i <= H + W + 1) return [1, i - H];
    if (i === H + W + 2) return [1, C];
    if (i <= 2 * H + W + 2) return [i - (H + W + 1), C];
    if (i === 2 * H + W + 3) return [R, C];
    return [R, C - (i - (2 * H + W + 3))];
  }
}

const boards = new Map<BoardSize, Board>();
export function getBoard(size: number): Board {
  const s = (BOARD_SIZES as readonly number[]).includes(size) ? (size as BoardSize) : DEFAULT_BOARD;
  let b = boards.get(s);
  if (!b) boards.set(s, (b = new Board(s)));
  return b;
}

/** Turns spent at the police station, unless you pay to leave. */
export const JAIL_TURNS = 3;
export const JAIL_FINE = 150;
/** Defaults; the host can change both in the lobby. Card texts say {start} for the Start money. */
export const START_MONEY = 1500;
export const PASS_START = 200;
/** Players after the first start with a little more: 2nd +25, 3rd +50, and so on. */
export const LATE_BONUS = 25;
/** Paid by the bank to BOTH players when they trade at The Court. */
export const COURT_BONUS = 100;
/** Selling a place back to the bank pays this share of what it cost (with its buildings). */
export const SELL_SHARE = 0.8;
/** Cash may go negative, down to this. Below it you must sell places, or you're out. */
export const DEBT_LIMIT = -500;

export type CardEffect =
  | { type: "move"; to: PlaceKey | "start" } // forward to a square, collecting at Start if you pass it
  | { type: "back"; n: number }
  | { type: "money"; n: number } // positive: collect from the bank; negative: pay the bank
  | { type: "each"; n: number } // positive: every other player pays you; negative: you pay each of them
  | { type: "repairs"; n: number } // pay this for each building you own
  | { type: "nextStation" }
  | { type: "jail" };

export interface EstateCard {
  text: Text;
  effect: CardEffect;
}

export const CARDS: EstateCard[] = [
  {
    text: t("The road is clear all the way. Go to Start and collect {start}.", "الشارع فاضي والدرب سالك! امشِ للبداية واستلم {start}."),
    effect: { type: "move", to: "start" },
  },
  {
    text: t("A friend gives you a lift to Shambat. Go there (collect {start} if you pass Start).", "واحد صاحبك شالك بعربيته لحدي شمبات. امشِ هناك (واستلم {start} لو فتّ البداية)."),
    effect: { type: "move", to: "shambat" },
  },
  {
    text: t("Your cousin invites you to Port Sudan. Go there (collect {start} if you pass Start).", "ود عمك عازمك في بورتسودان. امشِ هناك (واستلم {start} لو فتّ البداية)."),
    effect: { type: "move", to: "portsudan" },
  },
  {
    text: t("Business trip to El Obeid. Go there (collect {start} if you pass Start).", "عندك مشوار شغل للأبيض. امشِ هناك (واستلم {start} لو فتّ البداية)."),
    effect: { type: "move", to: "obeid" },
  },
  {
    text: t("Catch the next ride. Go to the next station.", "الحق أول مواصلات قدامك. امشِ لأقرب محطة."),
    effect: { type: "nextStation" },
  },
  {
    text: t("Your car got stuck in the mud in the rainy season. Go back 3 squares.", "عربيتك ركبت الزوط في الخريف! ارجع 3 خانات."),
    effect: { type: "back", n: 3 },
  },
  {
    text: t("Caught driving without a licence. Go straight to the police station.", "سايق بدون رخصة… جوا ليك ناس المرور! امشِ القسم عديل."),
    effect: { type: "jail" },
  },
  {
    text: t("Your gum arabic harvest sold well. Collect 150.", "الصمغ العربي جاب ليك قروش كتيرة. استلم 150."),
    effect: { type: "money", n: 150 },
  },
  {
    text: t("Your uncle abroad sent you money. Collect 200.", "عمك المغترب رسّل ليك قروش. استلم 200."),
    effect: { type: "money", n: 200 },
  },
  {
    text: t("It's your turn in the neighbours' savings circle. Collect 100.", "جاك الدور في صندوق الحلة. استلم 100."),
    effect: { type: "money", n: 100 },
  },
  {
    text: t("A new baby in the family! Every player gives you 25 for the naming party.", "جاكم مولود جديد! كل لاعب يدفع ليك 25 في السماية."),
    effect: { type: "each", n: 25 },
  },
  {
    text: t("You're organising the wedding this time. Pay each player 50.", "إنت المسؤول من العرس المرة دي. ادفع لكل لاعب 50."),
    effect: { type: "each", n: -50 },
  },
  {
    text: t("Speeding fine. Pay 50.", "مخالفة سرعة. ادفع 50."),
    effect: { type: "money", n: -50 },
  },
  {
    text: t("School fees. Pay 100.", "رسوم المدرسة. ادفع 100."),
    effect: { type: "money", n: -100 },
  },
  {
    text: t("Rainy season repairs: pay 40 for each of your buildings.", "الخريف خرب البيوت: ادفع 40 عن كل مبنى عندك."),
    effect: { type: "repairs", n: 40 },
  },
  {
    text: t("A neighbour's goat ate the market's vegetables and you got the blame. Go to the police station.", "غنماية الجيران أكلت خضار السوق وجوا ليك إنت! امشِ القسم."),
    effect: { type: "jail" },
  },
];
