/**
 * Forbidden words, Act it out and Draw relay: who sees the card, Got it /
 * Skip / Buzz scoring, turn order, strokes sent to others, guesses checked.
 * One full Forbidden words turn runs on the real 60-second timer.
 */
import { byTeam, check, closeAll, game, makeRoom, sleep, startGame, waitFor } from "./lib.mjs";

export async function run() {
  const { host, all } = await makeRoom(["A", "B", "C", "D"], { prefix: "tu" });
  const by = (id) => all.find((p) => p.id === id);

  console.log("\nForbidden words");
  await startGame(host, all, "taboo", { lang: "en" });
  let g = game(host);
  check(g.phase === "ready" && g.turnsTotal === 4, "4 turns per round (2 per team)");
  const describer = by(g.playerId);
  const teams = byTeam(host, all);
  const mate = teams[g.team].find((p) => p !== describer);
  const rival = teams[1 - g.team][0];
  mate.act({ type: "begin" });
  describer.act({ type: "begin" });
  await waitFor(() => game(host).phase === "play", "playing");
  const card = game(describer).card;
  check(card && card.banned.length === 4, `the describer sees the card: ${card?.word} (${card?.banned.join(", ")})`);
  check(game(mate).card === null, "teammates don't see the card");
  check(game(rival).card?.word === card.word, "the other team sees it, to catch banned words");
  describer.act({ type: "got" });
  await waitFor(() => game(host).done.length === 1, "got");
  describer.act({ type: "skip" });
  await waitFor(() => game(host).done.length === 2, "skip");
  mate.act({ type: "buzz" }); // teammates can't buzz
  rival.act({ type: "buzz" });
  await waitFor(() => game(host).done.length === 3, "buzz");
  g = game(host);
  check(g.done.map((d) => d.result).join(",") === "got,skip,buzz", "got, skip and buzz recorded (teammates can't buzz)");
  check(g.turnPoints === 0 && host.state.teamScores[g.team] === 0, "+1 −1 = 0 this turn");
  describer.act({ type: "got" });
  console.log("  waiting for the 60-second turn to end…");
  await waitFor(() => game(host).phase === "summary", "turn ends on time", 65000);
  check(game(host).turnPoints === 1, "turn ends after 60 seconds; +1 overall");
  await waitFor(() => game(host).phase === "ready", "next turn", 10000);
  const next = game(host);
  check(next.team !== g.team && next.turnIndex === 1, "the other team goes next");
  // The next player leaves: their turn is skipped. Watch from someone who stays.
  const leaver = by(next.playerId);
  const stayer = all.find((p) => p !== leaver);
  leaver.close();
  await waitFor(() => game(stayer).turnIndex >= 2 || game(stayer).phase === "results", "turn skipped");
  check(game(stayer).turnIndex >= 2 || game(stayer).phase === "results", "a player who left loses their turn instead of blocking the game");
  const newHost = by(stayer.state.hostId);
  newHost.send({ type: "lobby" });
  await waitFor(() => stayer.state.game === null, "lobby");
  closeAll(all.filter((p) => p !== leaver));

  console.log("\nAct it out");
  const room2 = await makeRoom(["E", "F", "G", "H"], { prefix: "ch" });
  const by2 = (id) => room2.all.find((p) => p.id === id);
  await startGame(room2.host, room2.all, "charades", { lang: "ar" });
  const actor = by2(game(room2.host).playerId);
  actor.act({ type: "begin" });
  await waitFor(() => game(room2.host).phase === "play", "playing");
  const c2 = game(actor).card;
  check(c2 && c2.hint && /[؀-ۿ]/.test(c2.word), `Arabic card with a hint: ${c2?.word} (${c2?.hint})`);
  actor.act({ type: "got" });
  await waitFor(() => room2.host.state.teamScores[game(room2.host).team] === 1, "point");
  check(room2.host.state.teamScores[game(room2.host).team] === 1, "Got it scores for the actor's team");
  room2.host.send({ type: "lobby" });
  await waitFor(() => room2.host.state.game === null, "lobby");

  console.log("\nDraw relay");
  room2.host.send({ type: "settings", settings: { game: "draw", lang: "en" } });
  await waitFor(() => room2.host.state.settings.game === "draw", "draw selected");
  room2.host.send({ type: "start" });
  await waitFor(() => game(room2.host)?.id === "draw", "draw started");
  const drawer = by2(game(room2.host).playerId);
  const dteams = byTeam(room2.host, room2.all);
  const dteam = game(room2.host).team;
  const guesser = dteams[dteam].find((p) => p !== drawer);
  const watcher = dteams[1 - dteam][0];
  drawer.act({ type: "begin" });
  await waitFor(() => game(room2.host).phase === "play", "playing");
  const word = game(drawer).card.word;
  check(game(guesser).card === null && game(watcher).card?.word === word, "guessers don't see the word; the other team does");
  const sentBefore = guesser.raw.length;
  drawer.act({ type: "stroke", stroke: { c: 1, w: 1, p: [10, 10, 500, 500, 900, 100] } });
  drawer.act({ type: "stroke", stroke: { c: 99, w: 1, p: [1, 1] } }); // bad colour: ignored
  await waitFor(() => guesser.strokeMsgs.length === 1, "stroke delivered");
  check(guesser.strokeMsgs[0].strokes[0].p.length === 6 && drawer.strokeMsgs.length === 0, "strokes go to everyone else, not back to the drawer");
  check(guesser.raw.length === sentBefore + 1, "a stroke doesn't send a full state update");
  guesser.act({ type: "strokesync", from: 0 });
  await waitFor(() => guesser.strokeMsgs.length === 2, "sync");
  check(guesser.strokeMsgs[1].from === 0 && guesser.strokeMsgs[1].strokes.length === 1, "a phone that missed strokes can catch up");
  guesser.act({ type: "drawguess", text: "definitely not it" });
  await waitFor(() => game(room2.host).guesses.length === 1, "wrong guess shown");
  watcher.act({ type: "drawguess", text: word }); // other team can't guess
  await sleep(200);
  guesser.act({ type: "drawguess", text: word.toLowerCase() });
  await waitFor(() => game(room2.host).done.length === 1, "right guess");
  const d = game(room2.host);
  check(d.done[0].result === "got" && d.guesses.at(-1).right && d.guesses.length === 2, "the right guess scores; the other team's guess was ignored");
  check(d.strokeCount === 0 && game(drawer).card.word !== word, "new word, clean canvas");
  closeAll(room2.all);
}
