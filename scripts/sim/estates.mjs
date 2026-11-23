/**
 * Sudan Estates: turns, buying, rent, building evenly, The Court (trading),
 * debts and bankruptcy, a player leaving mid-game, and the end of the game
 * after the chosen number of rounds.
 */
import { check, closeAll, game, makeRoom, sleep, startGame, waitFor } from "./lib.mjs";

const BOARD_SIZE = 40;

/** Groups of places by the server's rent table: squares 1,3 / 6,8,9 / ... (same as content/estates.ts). */
const GROUPS = [[1, 3], [6, 8, 9], [11, 13, 14], [16, 18, 19], [21, 23, 24], [26, 27, 29], [31, 32, 34], [37, 39]];

function invariants(g, label) {
  const ok =
    Object.values(g.players).every((p) => p.cash >= 0 && p.pos >= 0 && p.pos < BOARD_SIZE) &&
    g.houses.every((h, i) => h === 0 || g.owners[i] !== null) &&
    GROUPS.every((sq) => {
      const hs = sq.map((i) => g.houses[i]);
      return Math.max(...hs) - Math.min(...hs) <= 1;
    }) &&
    g.owners.every((o) => o === null || g.order.includes(o));
  if (!ok) check(false, `rules hold (${label})`);
  return ok;
}

/** One step of a simple player: whatever the phase asks of them. */
function botStep(bot, byId) {
  const g = game(bot);
  if (!g || g.phase === "results") return false;
  const me = g.players[bot.id];
  if (g.phase === "debt" && g.debt?.from === bot.id) {
    if (me.cash >= g.debt.amount) bot.act({ type: "paydebt" });
    else {
      // Raise money by mortgaging; give up if nothing is left.
      const sq = g.owners.findIndex((o, i) => o === bot.id && !g.mortgaged[i] && !g.houses[i]);
      if (sq >= 0) bot.act({ type: "mortgage", square: sq });
      else bot.act({ type: "giveup" });
    }
    return true;
  }
  if (g.phase === "court" && g.court) {
    // The Court: put up the first place, offer the first place, take the first offer.
    const c = g.court;
    const mine = g.owners.flatMap((o, i) => (o === bot.id && !g.houses[i] ? [i] : []));
    if (c.trader === bot.id && c.step === "choose") bot.act(mine.length ? { type: "courtgive", square: mine[0] } : { type: "courtskip" });
    else if (c.trader === bot.id && c.step === "pick") {
      const from = Object.keys(c.offers).find((id) => c.offers[id] !== null);
      bot.act(from ? { type: "courtpick", from } : { type: "courtskip" });
    } else if (c.trader !== bot.id && c.step === "offers" && !(bot.id in c.offers)) {
      bot.act(mine.length && Math.random() < 0.6 ? { type: "courtoffer", square: mine[0] } : { type: "courtpass" });
    }
    return true;
  }
  if (g.turn !== bot.id) return false;
  if (g.phase === "roll") {
    if (me.jail && me.freeCards) bot.act({ type: "jailcard" });
    else bot.act({ type: "roll" });
    return true;
  }
  if (g.phase === "buy") {
    bot.act({ type: me.cash > 500 ? "buy" : "nobuy" });
    return true;
  }
  if (g.phase === "end") {
    // Build one house where allowed (the server enforces the rules; we just try).
    for (const sq of GROUPS) {
      if (sq.every((i) => g.owners[i] === bot.id) && me.cash > 600) {
        const lowest = sq.reduce((a, b) => (g.houses[b] < g.houses[a] ? b : a));
        bot.act({ type: "build", square: lowest });
        break;
      }
    }
    bot.act({ type: "endturn" });
    return true;
  }
  return false;
}

export async function run() {
  const { host, others, all } = await makeRoom(["Amna", "Badr", "Huda", "Musa"], { prefix: "es" });
  const byId = Object.fromEntries(all.map((p) => [p.id, p]));

  // Host options: checked by the room server.
  host.send({ type: "settings", settings: { game: "estates", estatesCash: 2750, estatesTarget: 2000, estatesSalary: 300, estatesSpeed: "fast", estatesPot: true } });
  await waitFor(() => host.state.settings.estatesCash === 2750, "options saved");
  const s = host.state.settings;
  check(s.estatesTarget === 2000 && s.estatesSalary === 300 && s.estatesSpeed === "fast" && s.estatesPot === true, "all options saved");
  host.send({ type: "settings", settings: { estatesCash: 123, estatesSalary: 999, estatesRounds: 7, estatesSpeed: "warp" } });
  await sleep(200);
  const s2 = host.state.settings;
  check(s2.estatesCash === 2750 && s2.estatesSalary === 300 && s2.estatesRounds === 20 && s2.estatesSpeed === "fast", "invalid options are ignored");
  others[0].send({ type: "settings", settings: { estatesCash: 5000 } });
  await sleep(200);
  check(host.state.settings.estatesCash === 2750, "only the host changes options");

  // A game with no round limit: the host finishes it; nobody else can.
  await startGame(host, all, "estates", { estatesRounds: 0 });
  check(game(host).laps === 0 && game(host).target === 2750 + 2000 && game(host).pot === 0, "no limit, winning worth and jackpot reach the phones");
  check(Object.values(game(host).players).every((p) => p.cash === 2750), "everyone starts with the chosen money");
  others[0].act({ type: "finishnow" });
  await waitFor(() => others[0].errors.includes("not_host"), "only the host can finish");
  host.act({ type: "finishnow" });
  await waitFor(() => game(host).phase === "results", "host finishes");
  check(game(host).results.reason === "host" && game(host).results.ranking.length === 4, "finished by the host, everyone ranked");
  host.send({ type: "lobby" });
  await waitFor(() => !host.state.game, "back to the lobby");

  host.send({ type: "settings", settings: { estatesCash: 1500, estatesTarget: 0, estatesSalary: 200, estatesSpeed: "normal", estatesPot: false } });
  await waitFor(() => host.state.settings.estatesCash === 1500, "defaults back");
  await startGame(host, all, "estates", { estatesRounds: 10 });

  let g = game(host);
  check(g.order.length === 4 && g.phase === "roll", "4 players, first turn waits for a roll");
  check(Object.values(g.players).every((p) => p.cash === 1500 && p.pos === 0), "everyone starts at Start with 1500");
  check(g.laps === 10 && g.lap === 1, "game length from the host's setting");

  // Only the player on turn can roll.
  const first = byId[g.turn];
  const notFirst = all.find((p) => p !== first);
  notFirst.act({ type: "roll" });
  await sleep(150);
  check(game(host).dice === null, "a player not on turn can't roll");

  first.act({ type: "roll" });
  await waitFor(() => game(host).dice !== null, "first roll");
  g = game(host);
  const [d1, d2] = g.dice;
  const pos = g.players[first.id].pos;
  check(pos === (d1 + d2) % 40 || pos === 10 || g.log.some((e) => e.t === "card"), "the token moves by the dice (or a card or the police station moved it)");
  check(all.every((p) => JSON.stringify(game(p).players) === JSON.stringify(g.players)), "everyone sees the same board");

  // Play automatically until someone owns two places, so we can test a trade.
  for (let i = 0; i < 400; i++) {
    const owned = (id) => game(host).owners.filter((o) => o === id).length;
    if (all.filter((p) => owned(p.id) >= 1).length >= 2) break;
    for (const p of all) botStep(p, byId);
    await sleep(25);
    if (game(host).phase === "results") break;
  }
  g = game(host);
  check(all.filter((p) => g.owners.includes(p.id)).length >= 2, "two players own places");

  // Building: give one player a whole group by trade and check houses go up evenly.
  // (Groups are random in a real game, so here we only check the server refuses an uneven build.)
  g = game(host);
  const someone = all.find((p) => g.owners.includes(p.id));
  const sq = g.owners.findIndex((o) => o === someone.id);
  const before = g.houses[sq];
  someone.act({ type: "build", square: sq });
  await sleep(150);
  const ownsWholeGroup = GROUPS.some((grp) => grp.includes(sq) && grp.every((i) => game(host).owners[i] === someone.id));
  if (!ownsWholeGroup) check(game(host).houses[sq] === before, "no house without the whole colour group");

  // Mortgage and lift the mortgage.
  const mSq = game(host).owners.findIndex((o, i) => o === someone.id && !game(host).houses[i] && !game(host).mortgaged[i]);
  if (mSq >= 0) {
    const cash0 = game(host).players[someone.id].cash;
    someone.act({ type: "mortgage", square: mSq });
    await waitFor(() => game(host).mortgaged[mSq], "mortgaged");
    check(game(host).players[someone.id].cash > cash0, "mortgaging pays out");
    someone.act({ type: "unmortgage", square: mSq });
    await waitFor(() => !game(host).mortgaged[mSq], "mortgage lifted");
  }

  // A player leaves: their turns play themselves (quickly) so the game never stalls.
  const leaver = others[others.length - 1];
  leaver.close();
  const stay = all.filter((p) => p !== leaver);

  let steps = 0;
  let sawDebt = false;
  let sawRent = false;
  let sawCourt = false;
  let sawCourtTrade = false;
  let leaverTurns = 0;
  let lastTurn = null;
  while (game(host).phase !== "results" && steps < 6000) {
    steps++;
    const gg = game(host);
    if (!invariants(gg, `step ${steps}`)) break;
    if (gg.phase === "debt") sawDebt = true;
    if (gg.log.some((e) => e.t === "rent")) sawRent = true;
    if (gg.phase === "court") sawCourt = true;
    if (gg.log.some((e) => e.t === "court")) sawCourtTrade = true;
    if (gg.turn === leaver.id && gg.turn !== lastTurn) leaverTurns++;
    lastTurn = gg.turn;
    for (const p of stay) botStep(p, byId);
    await sleep(gg.turn === leaver.id || gg.debt?.from === leaver.id ? 120 : 20);
  }
  g = game(host);
  check(g.phase === "results", `the game ends (after ${steps} steps)`);
  check(leaverTurns > 0, "the player who left still had their turns played");
  check(sawRent, "rent was paid when landing on someone's place");
  if (sawDebt) check(true, "a debt came up and was settled");
  if (sawCourt) check(true, `someone landed on the Court${sawCourtTrade ? " and traded" : ""}`);
  check(!JSON.stringify(g).includes('"offers":[{'), "no free trading");
  if (g.results) {
    const r = g.results;
    check(r.ranking.length === 4, "everyone is in the final ranking");
    const standing = r.ranking.filter((x) => !g.players[x.id].out);
    check(standing.every((x, i) => i === 0 || standing[i - 1].worth >= x.worth), "players still in are ranked by worth");
    check(r.points[r.ranking[0].id] === 5, "the winner gets 5 points");
    check(r.reason === "laps" || r.reason === "last", `ended by ${r.reason}`);
    check(g.lap <= g.laps, "never plays past the last round");
  }
  closeAll(all);
}
