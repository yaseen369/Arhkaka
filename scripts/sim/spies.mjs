/**
 * Spymasters: only spymasters see the key, clue rules, suggest-then-open,
 * wrong colour ends the turn, assassin loses, finding all words wins.
 */
import { byTeam, check, closeAll, game, makeRoom, startGame, waitFor } from "./lib.mjs";

export async function run() {
  const { host, all } = await makeRoom(["A", "B", "C", "D", "E", "F"], { prefix: "sp" });
  await startGame(host, all, "spies", { lang: "en" });
  const by = (id) => all.find((p) => p.id === id);
  let g = game(host);
  const masters = g.spymasters.map(by);
  check(g.cards.length === 25, "25 cards");
  check(masters.every((m) => game(m).cards.every((c) => c.color)), "spymasters see every colour");
  check(all.filter((p) => !masters.includes(p)).every((p) => game(p).cards.every((c) => c.color === null)), "everyone else sees no colours");
  const key = game(masters[0]).cards.map((c) => c.color);
  const first = g.turn;
  check(key.filter((c) => c === `team${first}`).length === 9 && key.filter((c) => c === "assassin").length === 1, "starting team has 9 words, one assassin");

  const teams = byTeam(host, all);
  const op = (t) => teams[t].find((p) => !masters.includes(p));
  const master = masters[first];

  master.act({ type: "spyclue", word: g.cards[0].word, count: 2 });
  await waitFor(() => master.errors.includes("clue_on_board"), "board word refused");
  check(master.errors.includes("clue_on_board"), "a clue can't be a word on the board");
  op(first).act({ type: "spyclue", word: "zzzz", count: 1 });
  master.act({ type: "spyclue", word: "Zorblax", count: 2 });
  await waitFor(() => game(host).phase === "guess", "guess phase");
  check(game(host).clue.word === "Zorblax" && game(host).guessesLeft === 3, "clue given by the spymaster only; number + 1 guesses");

  // Suggest, then open, one of our own cards.
  const own = key.findIndex((c) => c === `team${first}`);
  const o = op(first);
  o.act({ type: "tap", card: own });
  await waitFor(() => (game(host).marks[own] ?? []).includes(o.id), "suggestion shown");
  check(!game(host).cards[own].revealed, "first tap only suggests");
  op(1 - first).act({ type: "tap", card: own });
  o.act({ type: "tap", card: own });
  await waitFor(() => game(host).cards[own].revealed, "opened");
  check(game(host).cards[own].color === `team${first}` && game(host).turn === first, "second tap opens it; right colour keeps the turn");
  check(game(op(1 - first)).cards[own].color !== null, "opened cards show their colour to everyone");

  // A neutral card ends the turn.
  const neutral = key.findIndex((c) => c === "neutral");
  o.act({ type: "tap", card: neutral });
  o.act({ type: "tap", card: neutral });
  await waitFor(() => game(host).turn !== first, "turn passed");
  check(game(host).turn === 1 - first && game(host).phase === "clue", "a neutral card ends the turn");

  // The other team opens the assassin and loses.
  const second = 1 - first;
  masters[second].act({ type: "spyclue", word: "Quixx", count: 11 });
  masters[second].act({ type: "spyclue", word: "Quixx", count: 0 });
  await waitFor(() => game(host).phase === "guess", "guess");
  check(game(host).clue.count === 0 && game(host).guessesLeft === 25, "a 0 clue gives unlimited guesses; 11 is refused");
  const log = game(host).log;
  check(log.length === 2 && log[0].by === masters[first].id && log[1].by === masters[second].id, "the log names each clue's spymaster");
  check(log[0].picks.every((p) => p.by === o.id) && log[0].picks.length === 2, "the log names who opened each card");
  const assassin = key.findIndex((c) => c === "assassin");
  op(second).act({ type: "tap", card: assassin });
  op(second).act({ type: "tap", card: assassin });
  await waitFor(() => game(host).phase === "results", "results");
  const r = game(host).results;
  check(r.winner === first && r.reason === "assassin", "opening the assassin loses");
  check(host.state.teamScores[first] === 3, "+3 for the winning team");

  // New game: the starting team finds all its words.
  host.send({ type: "next" });
  await waitFor(() => game(host).round === 2, "round 2");
  g = game(host);
  const masters2 = g.spymasters.map(by);
  check(masters2.some((m, t) => m !== masters[t]), "spymasters move around the team");
  const key2 = game(masters2[0]).cards.map((c) => c.color);
  const t = g.turn;
  const ops = byTeam(host, all)[t].filter((p) => p !== masters2[t]);
  masters2[t].act({ type: "spyclue", word: "Vrummo", count: 10 });
  await waitFor(() => game(host).phase === "guess", "guess");
  check(game(host).clue.count === 10 && game(host).guessesLeft === 25, "an ∞ clue gives unlimited guesses");
  for (const [i, c] of key2.entries()) {
    if (c !== `team${t}`) continue;
    ops[0].act({ type: "tap", card: i });
    ops[0].act({ type: "tap", card: i });
  }
  await waitFor(() => game(host).phase === "results", "results");
  check(game(host).results?.winner === t && game(host).results?.reason === "found_all", "finding all your words wins");
  closeAll(all);
}
