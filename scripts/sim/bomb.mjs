/**
 * Word bomb: dictionary checks, used words, passing the bomb, secret fuse,
 * a holder who goes offline, explosions, lives, the winner, Arabic words.
 */
import { readFileSync } from "node:fs";
import { check, closeAll, game, makeRoom, score, startGame, waitFor } from "./lib.mjs";

const dict = {
  en: readFileSync(new URL("../../public/words/en.txt", import.meta.url), "utf8").split("\n").filter(Boolean),
  ar: readFileSync(new URL("../../public/words/ar.txt", import.meta.url), "utf8").split("\n").filter(Boolean),
};
/** A dictionary word containing the letters, skipping ones already played. */
function wordFor(lang, prompt, used = new Set()) {
  return dict[lang].find((w) => w.includes(prompt) && !used.has(w) && w.length > 3 && w.length < 12);
}

export async function run() {
  // ---------------------------------------------------------------
  console.log("\nRound 1, English: words, passing, a holder goes offline");
  const room1 = await makeRoom(["Lina", "Omar", "Sara"], { prefix: "w" });
  const all = room1.all;
  const by = (id) => all.find((p) => p.id === id);
  await startGame(room1.host, all, "bomb", { bombLives: 2 });
  const host = room1.host;
  let g = game(host);
  check(g.phase === "play" && g.prompt.length >= 2, `letters to use: "${g.prompt}"`);
  check(g.deadline === null && !/"deadline":\d/.test(host.raw.at(-1)), "the fuse time is never sent");
  check(Object.values(g.lives).every((n) => n === 2), "everyone starts with 2 lives");

  const holder = by(g.turn);
  const other = all.find((p) => p !== holder);
  other.act({ type: "word", text: wordFor("en", g.prompt) });
  holder.act({ type: "typing", text: "ab" });
  await waitFor(() => game(other).typing === "ab", "typing shown to others");
  check(game(host).wordsPlayed === 0 && game(host).turn === holder.id, "only the holder can play");

  holder.act({ type: "word", text: `zz${g.prompt}qqj` });
  await waitFor(() => game(host).lastReject?.reason === "not_a_word", "made-up word refused");
  check(game(host).lastReject?.reason === "not_a_word" && game(host).turn === holder.id, "a made-up word is refused and the bomb stays");
  holder.act({ type: "word", text: "xyzzy" });
  await waitFor(() => game(host).lastReject?.reason === "missing_letters", "word without the letters refused");
  check(game(host).lastReject?.reason === "missing_letters", "a word without the letters is refused");

  const used = new Set();
  const w1 = wordFor("en", g.prompt, used);
  used.add(w1);
  holder.act({ type: "word", text: w1.toUpperCase() });
  await waitFor(() => game(host).turn !== holder.id, "bomb passed");
  g = game(host);
  check(g.lastWord?.word === w1.toUpperCase() && g.wordsPlayed === 1, `"${w1}" accepted (capitals don't matter)`);
  const second = by(g.turn);
  check(second !== holder && g.prompt.length >= 2, "bomb moved to the next player with new letters");

  // "Used" check: find a word with the new letters, play it... then the bomb moves on,
  // so instead check reuse from the third player if the letters allow.
  const w2 = wordFor("en", g.prompt, used);
  used.add(w2);
  second.act({ type: "word", text: w2 });
  await waitFor(() => game(host).wordsPlayed === 2, "second word");
  const third = by(game(host).turn);
  const again = [w1, w2].find((w) => w.includes(game(host).prompt));
  if (again) {
    third.act({ type: "word", text: again });
    await waitFor(() => game(host).lastReject?.reason === "used", "used refused");
    check(game(host).lastReject?.reason === "used", "a word can only be used once per round");
  }

  // The holder's phone locks: the bomb moves on, and they keep their lives.
  // (Watch from a phone that stays connected: the holder may be the host.)
  const dropper = by(game(host).turn);
  const watch = all.find((p) => p !== dropper);
  dropper.close();
  await waitFor(() => game(watch).turn !== dropper.id, "bomb passed on");
  check(game(watch).turn !== dropper.id && game(watch).lives[dropper.id] === 2, "an offline holder passes the bomb without losing a life");
  await waitFor(() => watch.state.hostId !== dropper.id, "a host is connected");
  const newHost = all.find((p) => p.id === watch.state.hostId);
  newHost.send({ type: "lobby" });
  await waitFor(() => watch.state.game === null, "back to lobby");
  closeAll(all);

  // ---------------------------------------------------------------
  console.log("\nRound 2, two players, 1 life: the bomb goes off (up to ~30s)");
  const room2 = await makeRoom(["Hana", "Ali"], { prefix: "x" });
  const [hana, ali] = room2.all;
  await startGame(hana, room2.all, "bomb", { bombLives: 1 });
  const victim = game(hana).turn;
  const start = Date.now();
  await waitFor(() => game(hana).phase === "results", "explosion", 35000);
  const secs = Math.round((Date.now() - start) / 1000);
  g = game(hana);
  check(secs >= 11 && secs <= 30, `fuse burned for ${secs}s (secret, between 12 and 28)`);
  check(g.explosion?.playerId === victim && g.lives[victim] === 0, "the holder lost their life");
  const winner = victim === hana.id ? ali.id : hana.id;
  check(g.results.winnerId === winner, "the other player wins");
  check(g.results.points[winner] === 3 && g.results.points[victim] === 1, "winner +3, runner-up +1");
  check(score(hana, winner) === 3, "score added");

  // ---------------------------------------------------------------
  console.log("\nRound 3, Arabic words");
  hana.send({ type: "settings", settings: { lang: "ar" } });
  await waitFor(() => hana.state.settings.lang === "ar", "Arabic");
  hana.send({ type: "next" });
  await waitFor(() => game(hana).round === 2 && game(hana).phase === "play", "round 3");
  g = game(hana);
  check(/[؀-ۿ]/.test(g.prompt), `Arabic letters: "${g.prompt}"`);
  const p = g.turn === hana.id ? hana : ali;
  const plain = wordFor("ar", g.prompt);
  // Write it with ة/أ forms where possible and an extra "و" prefix, as people type.
  const typed = "و" + plain.replace(/ه$/, "ة");
  p.act({ type: "word", text: typed });
  await waitFor(() => game(hana).wordsPlayed === 1 || game(hana).lastReject, "Arabic word checked");
  check(game(hana).wordsPlayed === 1, `"${typed}" accepted (prefix و and ة handled)`);

  closeAll(room2.all);
}
