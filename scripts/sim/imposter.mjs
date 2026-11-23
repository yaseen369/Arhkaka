/**
 * Imposter: full rounds in both modes, joining rules, secrecy of the words,
 * scoring, disconnects and reconnects.
 */
import { check, connect, game, newRoomCode, waitFor } from "./lib.mjs";

async function playClues(players, clueFor) {
  for (let guard = 0; guard < 40; guard++) {
    const g = game(players[0]);
    if (g.phase !== "clues") return;
    const turn = g.turn;
    const count = g.clues.length;
    const player = players.find((p) => p.id === turn);
    player.act({ type: "clue", text: clueFor(player) });
    await waitFor(
      () => game(players[0]).clues.length > count || game(players[0]).phase !== "clues",
      "clue accepted",
    );
  }
}

export async function run() {
  const ROOM = newRoomCode();

  // ---- Joining ----
  console.log("\nJoining");
  const host = connect("p-host", "Host", { create: true, lang: "en", room: ROOM });
  await waitFor(() => host.state, "host joined");
  const others = ["Amira", "Omar", "Sara"].map((n) => connect(`p-${n.toLowerCase()}`, n, { room: ROOM }));
  const all = [host, ...others];
  await waitFor(() => all.every((p) => p.state?.players.length === 4), "4 players joined");
  check(host.state.hostId === "p-host", "first player is host");

  const lost = connect("p-lost", "Lost", { room: "ZZZZ9" });
  await waitFor(() => lost.errors.length > 0, "wrong code rejected");
  check(lost.errors[0] === "room_not_found", "joining a code that doesn't exist -> room_not_found");
  lost.sock.close();

  const clash = connect("p-clash", "Clash", { create: true, room: ROOM });
  await waitFor(() => clash.errors.length > 0, "taken code rejected");
  check(clash.errors[0] === "room_taken", "creating an existing live room -> room_taken");
  clash.sock.close();

  others[0].send({ type: "start" });
  await waitFor(() => others[0].errors.includes("not_host"), "non-host start rejected");
  check(others[0].errors.includes("not_host"), "only the host can start");

  // ---- Round 1: No word mode, Arabic, imposter caught and guesses the word ----
  console.log("\nRound 1 — No word mode, Arabic");
  host.send({ type: "settings", settings: { imposterMode: "noword", clueRounds: 1, lang: "ar" } });
  await waitFor(() => all.every((p) => p.state.settings.lang === "ar"), "settings applied");
  all.forEach((p) => (p.raw = []));
  host.send({ type: "start" });
  await waitFor(() => all.every((p) => game(p)?.phase === "reveal"), "round started");

  const imp1 = all.find((p) => game(p).youKnowYouAreImposter);
  const civ1 = all.filter((p) => p !== imp1);
  const word1 = game(civ1[0]).yourWord;
  check(!!imp1 && all.filter((p) => game(p).youKnowYouAreImposter).length === 1, "exactly one imposter");
  check(civ1.every((p) => game(p).yourWord === word1), `all normal players got the same word (${word1})`);
  check(game(imp1).yourWord === null, "imposter got no word");
  check(game(imp1).category === game(civ1[0]).category, `everyone sees the category (${game(imp1).category})`);
  check(game(imp1).order[0] !== imp1.id, "imposter doesn't go first in No word mode");
  check(civ1.every((p) => game(p).youKnowYouAreImposter === false), "normal players don't know who the imposter is");

  all.forEach((p) => p.act({ type: "ready" }));
  await waitFor(() => game(host).phase === "clues", "clues phase");

  // A clue that contains your own word is refused
  const firstTurn = all.find((p) => p.id === game(host).turn);
  firstTurn.act({ type: "clue", text: `ال${word1}` });
  await waitFor(() => firstTurn.errors.includes("clue_has_word"), "giveaway clue refused");
  check(game(host).clues.length === 0, "refused clue was not recorded");

  await playClues(all, (p) => (p === imp1 ? "مممم" : `دليل ${p.name}`));
  await waitFor(() => game(host).phase === "vote", "vote phase");
  check(game(host).clues.length === 4, "4 clues recorded (1 round × 4 players)");

  civ1.forEach((p) => p.act({ type: "vote", target: imp1.id }));
  imp1.act({ type: "vote", target: civ1[0].id });
  await waitFor(() => game(host).phase === "guess", "guess phase");
  check(game(host).guesserId === imp1.id, "caught imposter gets to guess");

  // Guess with a different spelling: no hamza, ta marbuta as ha, with "ال"
  const variant = "ال" + word1.replace(/[أإآ]/g, "ا").replace(/ة/g, "ه");
  imp1.act({ type: "guess", text: variant });
  await waitFor(() => game(host).phase === "results", "results");
  const r1 = game(host).results;
  check(r1.caught === true, "imposter was caught");
  check(r1.guessCorrect === true, `guess "${variant}" accepted as "${word1}"`);
  check(r1.points[imp1.id] === 2, "imposter +2 for correct guess");
  check(civ1.every((p) => r1.points[p.id] === 1), "each correct voter +1");

  const leakedR1 = imp1.raw.slice(0, -1).some((m) => m.includes(`"${word1}"`));
  check(!leakedR1, "the word never reached the imposter's phone before results");

  // ---- Round 2: Undercover mode, English, imposter escapes ----
  console.log("\nRound 2 — Undercover mode, English");
  host.send({ type: "settings", settings: { imposterMode: "undercover", lang: "en" } });
  await waitFor(() => host.state.settings.lang === "en", "settings applied");
  const before = Object.fromEntries(host.state.players.map((p) => [p.id, p.score]));
  all.forEach((p) => (p.raw = []));
  host.send({ type: "next" });
  await waitFor(() => all.every((p) => game(p)?.round === 2), "round 2 started");

  const words = all.map((p) => game(p).yourWord);
  const majority = words.find((w) => words.filter((x) => x === w).length === 3);
  const imp2 = all.find((p) => game(p).yourWord !== majority);
  const civ2 = all.filter((p) => p !== imp2);
  const word2 = game(imp2).yourWord;
  check(!!majority && !!imp2, `3 players got "${majority}", one got "${word2}"`);
  check(all.every((p) => game(p).youKnowYouAreImposter === false), "nobody is told they're the imposter");

  all.forEach((p) => p.act({ type: "ready" }));
  await waitFor(() => game(host).phase === "clues", "clues phase");
  await playClues(all, (p) => `hint-${p.name}`);
  await waitFor(() => game(host).phase === "vote", "vote phase");

  const scapegoat = civ2[0];
  all.forEach((p) =>
    p.act({ type: "vote", target: p === scapegoat ? civ2[1].id : scapegoat.id }),
  );
  await waitFor(() => game(host).phase === "results", "results");
  const r2 = game(host).results;
  check(r2.caught === false, "wrong person voted out -> imposter escapes");
  check(r2.points[imp2.id] === 3, "escaped imposter +3");
  check(host.state.players.find((p) => p.id === imp2.id).score === before[imp2.id] + 3, "score added to total");

  const civLeak = civ2.some((p) => p.raw.slice(0, -1).some((m) => m.includes(`"${word2}"`)));
  const impLeak = imp2.raw.slice(0, -1).some((m) => m.includes(`"${majority}"`));
  check(!civLeak && !impLeak, "neither word reached the other side before results");

  // ---- Disconnects ----
  console.log("\nDisconnects and reconnects");
  host.send({ type: "next" });
  await waitFor(() => game(host)?.round === 3 && game(host).phase === "reveal", "round 3 started");
  all.forEach((p) => p.act({ type: "ready" }));
  await waitFor(() => game(host).phase === "clues", "clues phase");

  const leaver = all.find((p) => p.id === game(host).turn && p !== host) ?? null;
  if (leaver) {
    leaver.sock.close();
    await waitFor(() => game(host).turn !== leaver.id, "turn skipped");
    check(game(host).turn !== leaver.id, "player who disconnects on their turn is skipped");
  } else {
    check(true, "(host had the first turn; skip test not applicable this run)");
  }

  const dropper = leaver ?? others[2];
  if (!leaver) dropper.sock.close();
  await waitFor(
    () => host.state.players.find((p) => p.id === dropper.id)?.connected === false,
    "marked offline",
  );
  const scoreBefore = host.state.players.find((p) => p.id === dropper.id).score;
  const back = connect(dropper.id, dropper.name, { room: ROOM });
  await waitFor(() => host.state.players.find((p) => p.id === dropper.id)?.connected, "came back");
  check(host.state.players.length === 4, "rejoined the same seat (no duplicate player)");
  check(host.state.players.find((p) => p.id === dropper.id).score === scoreBefore, "score kept after reconnect");
  await waitFor(() => game(back)?.round === 3, "got game state back");
  check(game(back).playing === true, "back in the current round");

  const watcher = [back, ...others].find((p) => p !== dropper && p.sock.readyState === 1);
  host.sock.close();
  await waitFor(() => watcher.state.hostId !== "p-host", "host transferred");
  check(watcher.state.hostId !== "p-host", "host role passes on when the host leaves");

  [back, ...others].forEach((p) => p.sock.close());
}

