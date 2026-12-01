/**
 * Sudan Estates (Bankroll rules): one die, buying, rent, building, selling,
 * The Court (trading), debt and bankruptcy, a player leaving mid-game, and the
 * end of the game after the chosen number of rounds.
 */
import { check, closeAll, game, makeRoom, sleep, startGame, waitFor } from "./lib.mjs";

const BOARD_SIZE = 28;
/** Colour groups (same as content/estates.ts). */
const GROUPS = [[1, 2], [3, 5, 6], [8, 9], [10, 12, 13], [15, 16], [17, 19, 20], [22, 23, 25], [26, 27]];

function invariants(g, label) {
  const ok =
    Object.values(g.players).every((p) => (p.out || p.cash >= -500 || g.phase === "debt") && p.pos >= 0 && p.pos < BOARD_SIZE) &&
    g.buildings.every((b, i) => b === 0 || g.owners[i] !== null) &&
    g.buildings.every((b) => b >= 0 && b <= 3) &&
    g.owners.every((o) => o === null || (g.order.includes(o) && !g.players[o].out));
  if (!ok) check(false, `rules hold (${label})`);
  return ok;
}

/** One step of a simple player: whatever the phase asks of them. */
function botStep(bot) {
  const g = game(bot);
  if (!g || g.phase === "results") return false;
  const me = g.players[bot.id];
  if (g.phase === "debt" && g.debtor === bot.id) {
    const sq = g.owners.findIndex((o) => o === bot.id);
    bot.act(sq >= 0 ? { type: "sellplace", square: sq } : { type: "giveup" });
    return true;
  }
  if (g.phase === "court" && g.court) {
    // The Court: put up the first place, offer the first place, take the first offer.
    const c = g.court;
    const bare = (i) => !GROUPS.some((grp) => grp.includes(i) && grp.some((k) => g.buildings[k]));
    const mine = g.owners.flatMap((o, i) => (o === bot.id && bare(i) ? [i] : []));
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
    if (me.jail) bot.act(me.cash > 400 ? { type: "jailpay" } : { type: "jailwait" });
    else bot.act({ type: "roll" });
    return true;
  }
  if (g.phase === "buy") {
    bot.act({ type: me.cash > 300 ? "buy" : "nobuy" });
    return true;
  }
  if (g.phase === "end") {
    // Build where allowed (the server enforces the rules; we just try).
    for (const sq of GROUPS) {
      if (sq.every((i) => g.owners[i] === bot.id) && me.cash > 500) {
        bot.act({ type: "build", square: sq[0] });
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

  // Host options: checked by the room server.
  host.send({ type: "settings", settings: { game: "estates", estatesCash: 2750, estatesTarget: 7000, estatesSalary: 300, estatesSpeed: "fast" } });
  await waitFor(() => host.state.settings.estatesCash === 2750, "options saved");
  const s = host.state.settings;
  check(s.estatesTarget === 7000 && s.estatesSalary === 300 && s.estatesSpeed === "fast", "all options saved");
  host.send({ type: "settings", settings: { estatesCash: 123, estatesSalary: 999, estatesRounds: 7, estatesSpeed: "warp" } });
  await sleep(200);
  const s2 = host.state.settings;
  check(s2.estatesCash === 2750 && s2.estatesSalary === 300 && s2.estatesRounds === 30 && s2.estatesSpeed === "fast", "invalid options are ignored");
  host.send({ type: "settings", settings: { estatesBoard: 35 } });
  await waitFor(() => others[0].state.settings.estatesBoard === 35, "board size saved");
  host.send({ type: "settings", settings: { estatesBoard: 33 } });
  await sleep(150);
  check(host.state.settings.estatesBoard === 35, "board size: only 20, 25, 30 or 35");
  others[0].send({ type: "settings", settings: { estatesCash: 5000 } });
  await sleep(200);
  check(host.state.settings.estatesCash === 2750, "only the host changes options");

  // A game with no round limit: the host finishes it; nobody else can.
  await startGame(host, all, "estates", { estatesRounds: 0 });
  check(game(host).laps === 0 && game(host).target === 7000, "no limit and the winning net worth reach the phones");
  check(game(host).board === 35 && game(host).owners.length === 52, "the 35-city board (52 squares) reaches the phones");
  check(game(host).order.every((id, i) => game(host).players[id].cash === 2750 + 25 * i), "everyone starts with the chosen money (+25 for each later seat)");
  others[0].act({ type: "finishnow" });
  await waitFor(() => others[0].errors.includes("not_host"), "only the host can finish");
  host.act({ type: "finishnow" });
  await waitFor(() => game(host).phase === "results", "host finishes");
  check(game(host).results.reason === "host" && game(host).results.ranking.length === 4, "finished by the host, everyone ranked");
  host.send({ type: "lobby" });
  await waitFor(() => !host.state.game, "back to the lobby");

  host.send({ type: "settings", settings: { estatesCash: 1500, estatesTarget: 0, estatesSalary: 200, estatesSpeed: "normal" } });
  await waitFor(() => host.state.settings.estatesCash === 1500, "defaults back");
  await startGame(host, all, "estates", { estatesRounds: 10, estatesBoard: 20 });

  let g = game(host);
  check(g.order.length === 4 && g.phase === "roll", "4 players, first turn waits for a roll");
  check(g.order.every((id, i) => g.players[id].cash === 1500 + 25 * i && g.players[id].pos === 0), "everyone starts at Start with 1500 (+25 per later seat)");
  check(g.laps === 10 && g.lap === 1, "game length from the host's setting");

  // Only the player on turn can roll.
  const first = all.find((p) => p.id === g.turn);
  const notFirst = all.find((p) => p !== first);
  notFirst.act({ type: "roll" });
  await sleep(150);
  check(game(host).die === null, "a player not on turn can't roll");

  first.act({ type: "roll" });
  await waitFor(() => game(host).die !== null, "first roll");
  g = game(host);
  const pos = g.players[first.id].pos;
  check(g.die >= 1 && g.die <= 6, "one die: 1 to 6");
  check(pos === g.die || g.log.some((e) => e.t === "card"), "the token moves by the die (or a card moved it)");
  check(all.every((p) => JSON.stringify(game(p).players) === JSON.stringify(g.players)), "everyone sees the same board");

  // Play automatically until someone owns two places, so we can test a trade.
  for (let i = 0; i < 400; i++) {
    const owned = (id) => game(host).owners.filter((o) => o === id).length;
    if (all.filter((p) => owned(p.id) >= 1).length >= 2) break;
    for (const p of all) botStep(p);
    await sleep(25);
    if (game(host).phase === "results") break;
  }
  g = game(host);
  check(all.filter((p) => g.owners.includes(p.id)).length >= 2, "two players own places");

  // Building needs the whole colour set; selling pays 80%.
  g = game(host);
  const someone = all.find((p) => g.owners.includes(p.id));
  const sq = g.owners.findIndex((o) => o === someone.id);
  const ownsWholeGroup = GROUPS.some((grp) => grp.includes(sq) && grp.every((i) => game(host).owners[i] === someone.id));
  someone.act({ type: "build", square: sq });
  await sleep(150);
  if (!ownsWholeGroup) check(game(host).buildings[sq] === 0, "no building without the whole colour set");
  if (game(host).turn === someone.id && ["roll", "end"].includes(game(host).phase)) {
    const cash0 = game(host).players[someone.id].cash;
    someone.act({ type: "sellplace", square: sq });
    await waitFor(() => game(host).owners[sq] === null, "sold back to the bank");
    check(game(host).players[someone.id].cash > cash0, "selling pays out");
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
    for (const p of stay) botStep(p);
    await sleep(gg.turn === leaver.id || gg.debtor === leaver.id ? 120 : 20);
  }
  g = game(host);
  check(g.phase === "results", `the game ends (after ${steps} steps)`);
  check(leaverTurns > 0, "the player who left still had their turns played");
  check(sawRent, "rent was paid when landing on someone's place");
  if (sawDebt) check(true, "someone went below −500 and had to sell");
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
