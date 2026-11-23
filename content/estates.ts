/**
 * Board and cards for Sudan Estates (عقارات السودان), a property-trading
 * board game. Every place on the board is in Sudan. The trip starts in the
 * far north at Wadi Halfa, follows the Nile south, goes east, then to the
 * centre and the west, reaches the three towns of the capital (Omdurman,
 * Khartoum, Bahri), and ends at Al-Zakyab and Shambat.
 *
 * Used by both the server (rules) and the phones (names in each player's own
 * interface language), so every name and card is written in both languages.
 * The Arabic cards are written in Sudanese Arabic, the way people talk at home.
 * Money is in Sudanese pounds.
 */

export type Text = { en: string; ar: string };

export type EstateSquare =
  | { kind: "start" }
  | { kind: "prop"; group: number; price: number; rent: number[]; house: number; name: Text; short: Text }
  | { kind: "station"; price: number; name: Text; short: Text }
  | { kind: "utility"; price: number; name: Text; short: Text }
  | { kind: "tax"; amount: number; name: Text; short: Text }
  | { kind: "luck" }
  | { kind: "hood" }
  | { kind: "court" } // The Court: the only place where players can trade
  | { kind: "jail" }
  | { kind: "rest" }
  | { kind: "gotojail" };

/** Colour of each group of places, cheapest first. */
export const GROUP_COLORS = ["#b07a4f", "#8fd3ff", "#ff7ac6", "#ff9f43", "#ff5a5a", "#ffd84a", "#4fd18b", "#5b86ff"];

const t = (en: string, ar: string): Text => ({ en, ar });

/** rent[0] is the bare rent, rent[1..4] with 1–4 houses, rent[5] with a hotel. */
function place(group: number, price: number, house: number, rent: number[], name: Text, short: Text = name): EstateSquare {
  return { kind: "prop", group, price, house, rent, name, short };
}

export const BOARD: EstateSquare[] = [
  /* 0 */ { kind: "start" },
  // Northern
  /* 1 */ place(0, 60, 50, [2, 10, 30, 90, 160, 250], t("Wadi Halfa", "وادي حلفا"), t("Halfa", "حلفا")),
  /* 2 */ { kind: "hood" },
  /* 3 */ place(0, 60, 50, [4, 20, 60, 180, 320, 450], t("Dongola", "دنقلا")),
  /* 4 */ { kind: "tax", amount: 200, name: t("Customs", "الجمارك"), short: t("Cus\u00adtoms", "جمارك") },
  /* 5 */ { kind: "station", price: 200, name: t("Railway", "السكة حديد"), short: t("Rail\u00adway", "القطر") },
  /* 6 */ place(1, 100, 50, [6, 30, 90, 270, 400, 550], t("Karima", "كريمة")),
  /* 7 */ { kind: "luck" },
  /* 8 */ place(1, 100, 50, [6, 30, 90, 270, 400, 550], t("Abu Hamad", "أبو حمد")),
  /* 9 */ place(1, 120, 50, [8, 40, 100, 300, 450, 600], t("Atbara", "عطبرة")),
  /* 10 */ { kind: "jail" },
  // River Nile
  /* 11 */ place(2, 140, 100, [10, 50, 150, 450, 625, 750], t("Shendi", "شندي")),
  /* 12 */ { kind: "utility", price: 150, name: t("Merowe Dam", "سد مروي"), short: t("Merowe Dam", "سد مروي") },
  /* 13 */ place(2, 140, 100, [10, 50, 150, 450, 625, 750], t("Bajrawiya Pyramids", "أهرامات البجراوية"), t("Pyra\u00admids", "البجراوية")),
  /* 14 */ place(2, 160, 100, [12, 60, 180, 500, 700, 900], t("Ed Damer", "الدامر")),
  /* 15 */ { kind: "station", price: 200, name: t("River ferry", "البنطون"), short: t("Ferry", "البنطون") },
  // East
  /* 16 */ place(3, 180, 100, [14, 70, 200, 550, 750, 950], t("Kassala", "كسلا"), t("Kas\u00adsala", "كسلا")),
  /* 17 */ { kind: "court" },
  /* 18 */ place(3, 180, 100, [14, 70, 200, 550, 750, 950], t("Gedaref", "القضارف"), t("Ged\u00adaref", "القضارف")),
  /* 19 */ place(3, 200, 100, [16, 80, 220, 600, 800, 1000], t("Port Sudan", "بورتسودان")),
  /* 20 */ { kind: "rest" },
  // The centre: Sennar, Gezira and the White Nile
  /* 21 */ place(4, 220, 150, [18, 90, 250, 700, 875, 1050], t("Sennar", "سنار")),
  /* 22 */ { kind: "luck" },
  /* 23 */ place(4, 220, 150, [18, 90, 250, 700, 875, 1050], t("Wad Madani", "ود مدني"), t("Madani", "مدني")),
  /* 24 */ place(4, 240, 150, [20, 100, 300, 750, 925, 1100], t("Kosti", "كوستي")),
  /* 25 */ { kind: "station", price: 200, name: t("Bus terminal", "الميناء البري"), short: t("Buses", "الميناء البري") },
  // Kordofan and Darfur
  /* 26 */ place(5, 260, 150, [22, 110, 330, 800, 975, 1150], t("El Obeid", "الأبيض")),
  /* 27 */ place(5, 260, 150, [22, 110, 330, 800, 975, 1150], t("Nyala", "نيالا")),
  /* 28 */ { kind: "utility", price: 150, name: t("Roseires Dam", "خزان الروصيرص"), short: t("Rose\u00adires", "الروصيرص") },
  /* 29 */ place(5, 280, 150, [24, 120, 360, 850, 1025, 1200], t("El Fasher", "الفاشر")),
  /* 30 */ { kind: "gotojail" },
  // The capital's three towns
  /* 31 */ place(6, 300, 200, [26, 130, 390, 900, 1100, 1275], t("Omdurman", "أم درمان"), t("Omdur\u00adman", "أم درمان")),
  /* 32 */ place(6, 300, 200, [26, 130, 390, 900, 1100, 1275], t("Khartoum", "الخرطوم"), t("Khar\u00adtoum", "الخرطوم")),
  /* 33 */ { kind: "hood" },
  /* 34 */ place(6, 320, 200, [28, 150, 450, 1000, 1200, 1400], t("Bahri", "بحري")),
  /* 35 */ { kind: "station", price: 200, name: t("Airport", "المطار"), short: t("Air\u00adport", "المطار") },
  // The two finest places on the board
  /* 36 */ { kind: "luck" },
  /* 37 */ place(7, 350, 200, [35, 175, 500, 1100, 1300, 1500], t("Al-Zakyab", "الزاكياب"), t("Zak\u00adyab", "الزاكياب")),
  /* 38 */ { kind: "tax", amount: 100, name: t("Electricity bill", "فاتورة الكهرباء"), short: t("Power", "كهرباء") },
  /* 39 */ place(7, 400, 200, [50, 200, 600, 1400, 1700, 2000], t("Shambat", "شمبات")),
];

export const JAIL_SQUARE = 10;
/** Defaults; the host can change both in the lobby. Card texts say {start} for the Start money. */
export const START_MONEY = 1500;
export const PASS_START = 200;
export const JAIL_FINE = 50;
/** Paid by the bank to BOTH players when they trade at The Court. */
export const COURT_BONUS = 100;
/** A hotel counts as 5 houses. */
export const HOTEL = 5;

export type CardEffect =
  | { type: "move"; to: number } // forward to a square, collecting at Start if you pass it
  | { type: "back"; n: number }
  | { type: "money"; n: number } // positive: collect from the bank; negative: pay the bank
  | { type: "each"; n: number } // positive: every other player pays you; negative: you pay each of them
  | { type: "repairs"; house: number; hotel: number }
  | { type: "nextStation" }
  | { type: "jail" }
  | { type: "free" }; // keep it: leave the police station once for free

export interface EstateCard {
  text: Text;
  effect: CardEffect;
}

export type Deck = "luck" | "hood";

export const CARDS: Record<Deck, EstateCard[]> = {
  luck: [
    {
      text: t("The road is clear all the way. Go to Start and collect {start}.", "الشارع فاضي والدرب سالك! امشِ للبداية واستلم {start}."),
      effect: { type: "move", to: 0 },
    },
    {
      text: t("A friend gives you a lift to Shambat. Go there (collect {start} if you pass Start).", "واحد صاحبك شالك بعربيته لحدي شمبات. امشِ هناك (واستلم {start} لو فتّ البداية)."),
      effect: { type: "move", to: 39 },
    },
    {
      text: t("Your cousin invites you to Port Sudan. Go there (collect {start} if you pass Start).", "ود عمك عازمك في بورتسودان. امشِ هناك (واستلم {start} لو فتّ البداية)."),
      effect: { type: "move", to: 19 },
    },
    {
      text: t("Business trip to El Obeid. Go there (collect {start} if you pass Start).", "عندك مشوار شغل للأبيض. امشِ هناك (واستلم {start} لو فتّ البداية)."),
      effect: { type: "move", to: 26 },
    },
    {
      text: t("Trip to the Bajrawiya Pyramids. Go there (collect {start} if you pass Start).", "رحلة للبجراوية تشوف الأهرامات. امشِ هناك (واستلم {start} لو فتّ البداية)."),
      effect: { type: "move", to: 13 },
    },
    {
      text: t("Catch the next ride. Go to the next transport square.", "الحق أول مواصلات قدامك. امشِ لأقرب خانة مواصلات."),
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
      text: t("A friend at the police station owes you a favour. Keep this card: it gets you out once.", "عندك زول في القسم بيعرفك. خلّي البطاقة دي معاك، بتطلعك مرة واحدة."),
      effect: { type: "free" },
    },
    {
      text: t("Your gum arabic harvest sold well. Collect 150.", "الصمغ العربي جاب ليك قروش كتيرة. استلم 150."),
      effect: { type: "money", n: 150 },
    },
    {
      text: t("Your shop in the souq had a good month. Collect 50.", "دكانك في السوق شغّال شديد الشهر ده. استلم 50."),
      effect: { type: "money", n: 50 },
    },
    {
      text: t("Speeding fine. Pay 15.", "مخالفة سرعة. ادفع 15."),
      effect: { type: "money", n: -15 },
    },
    {
      text: t("Rainy season repairs: pay 25 for each house and 100 for each hotel.", "الخريف خرب البيوت: ادفع 25 عن كل بيت و100 عن كل فندق."),
      effect: { type: "repairs", house: 25, hotel: 100 },
    },
    {
      text: t("You're organising the wedding this time. Pay each player 50.", "إنت المسؤول من العرس المرة دي. ادفع لكل لاعب 50."),
      effect: { type: "each", n: -50 },
    },
  ],
  hood: [
    {
      text: t("Go to Start and collect {start}.", "امشِ للبداية واستلم {start}."),
      effect: { type: "move", to: 0 },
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
      text: t("A new baby in the family! Every player gives you 10 for the naming party.", "جاكم مولود جديد! كل لاعب يدفع ليك 10 في السماية."),
      effect: { type: "each", n: 10 },
    },
    {
      text: t("An old debt was paid back to you. Collect 100.", "زول كان مدين ليك رجّع القروش. استلم 100."),
      effect: { type: "money", n: 100 },
    },
    {
      text: t("You sold your old bicycle. Collect 50.", "بعت عجلتك القديمة. استلم 50."),
      effect: { type: "money", n: 50 },
    },
    {
      text: t("You helped fix a neighbour's roof. Collect 25.", "مشيت النفير وصلّحت سقف جارك. استلم 25."),
      effect: { type: "money", n: 25 },
    },
    {
      text: t("Your water bill was too high. Collect 20 back.", "فاتورة المويه كانت زايدة. استرد 20."),
      effect: { type: "money", n: 20 },
    },
    {
      text: t("Second place at the poetry evening. Collect 10.", "جيت التاني في ليلة الشعر. استلم 10."),
      effect: { type: "money", n: 10 },
    },
    {
      text: t("Keep this card: it gets you out of the police station once.", "خلّي البطاقة دي معاك، بتطلعك من القسم مرة واحدة."),
      effect: { type: "free" },
    },
    {
      text: t("A neighbour's goat ate the market's vegetables and you got the blame. Go to the police station.", "غنماية الجيران أكلت خضار السوق وجوا ليك إنت! امشِ القسم."),
      effect: { type: "jail" },
    },
    {
      text: t("Doctor's visit. Pay 50.", "مشيت للدكتور. ادفع 50."),
      effect: { type: "money", n: -50 },
    },
    {
      text: t("School fees. Pay 100.", "رسوم المدرسة. ادفع 100."),
      effect: { type: "money", n: -100 },
    },
    {
      text: t("Hospital bill. Pay 100.", "فاتورة المستشفى. ادفع 100."),
      effect: { type: "money", n: -100 },
    },
    {
      text: t("Street repairs in your area: pay 40 for each house and 115 for each hotel.", "نفير صيانة شوارع الحلة: ادفع 40 عن كل بيت و115 عن كل فندق."),
      effect: { type: "repairs", house: 40, hotel: 115 },
    },
  ],
};

/** Squares that can be owned. */
export const isOwnable = (i: number) => {
  const k = BOARD[i]?.kind;
  return k === "prop" || k === "station" || k === "utility";
};

/** The squares of one colour group. */
export function groupSquares(group: number): number[] {
  return BOARD.flatMap((s, i) => (s.kind === "prop" && s.group === group ? [i] : []));
}

export function priceOf(i: number): number {
  const s = BOARD[i];
  return s.kind === "prop" || s.kind === "station" || s.kind === "utility" ? s.price : 0;
}

/** Money from the bank for mortgaging, and the cost to lift the mortgage (10% more). */
export const mortgageValue = (i: number) => Math.floor(priceOf(i) / 2);
export const unmortgageCost = (i: number) => Math.ceil((mortgageValue(i) * 11) / 10);
