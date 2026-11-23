/**
 * Bluff trivia: fake answers, refusing the real answer, merging duplicates,
 * secrecy, scoring, fillers when nobody writes, Arabic.
 */
import { check, closeAll, game, makeRoom, score, startGame, waitFor } from "./lib.mjs";

export async function run() {
  const { host, all } = await makeRoom(["Lina", "Omar", "Sara", "Yusuf"], { prefix: "b" });
  const [lina, omar, sara, yusuf] = all;

  console.log("\nRound 1, English");
  await startGame(host, all, "bluff");
  const g = game(host);
  check(g.phase === "write" && g.fact.includes("___"), `fact with a blank: "${g.fact}"`);
  check(all.every((p) => game(p).fact === g.fact), "everyone sees the same fact");
  check(!host.raw.at(-1).includes('"truth"'), "the real answer isn't sent while writing");

  // Find the real answer by trying it: the server refuses the truth as a fake.
  // (We can't see it, so read it from the content file.)
  const { BLUFF_FACTS } = await import("../../content/bluff-facts.ts");
  const fact = BLUFF_FACTS.en.find((f) => f.fact === g.fact);
  lina.act({ type: "lie", text: fact.answer.toUpperCase() });
  await waitFor(() => lina.errors.includes("lie_is_truth"), "truth refused");
  check(lina.errors.includes("lie_is_truth"), "typing the real answer as a fake is refused");
  check(!game(host).wroteIds.includes(lina.id), "refused fake isn't recorded");

  lina.act({ type: "lie", text: "pancakes" });
  omar.act({ type: "lie", text: "Pancakes!" }); // same as Lina's
  sara.act({ type: "lie", text: "jellybeans" });
  await waitFor(() => game(host).wroteIds.length === 3, "three wrote");
  check(game(lina).yourLie === "pancakes" && game(omar).yourLie === "Pancakes!", "each sees their own fake");
  check(!sara.raw.at(-1).includes("pancakes"), "others' fakes stay secret while writing");
  yusuf.act({ type: "lie", text: "submarines" });
  await waitFor(() => all.every((p) => game(p).phase === "pick"), "pick phase");

  const choicesFor = (p) => game(p).choices.map((c) => c.text.toLowerCase());
  check(game(yusuf).choices.length === 3, "duplicate fakes merged: 3 choices for Yusuf (2 fakes + truth, minus his own)");
  check(!choicesFor(lina).includes("pancakes") && !choicesFor(omar).includes("pancakes"), "you can't see your own fake");
  check(choicesFor(yusuf).includes(fact.answer.toLowerCase()), "the truth is among the choices");
  check(!host.raw.at(-1).includes('"isTruth"'), "which one is true isn't sent while picking");

  const id = (p, text) => game(p).choices.find((c) => c.text.toLowerCase() === text.toLowerCase())?.id;
  lina.act({ type: "choose", choice: id(lina, fact.answer) }); // truth +2
  omar.act({ type: "choose", choice: id(omar, "jellybeans") }); // Sara +1
  sara.act({ type: "choose", choice: id(sara, "pancakes") }); // Lina +1, Omar +1
  yusuf.act({ type: "choose", choice: id(yusuf, "pancakes") }); // Lina +1, Omar +1
  await waitFor(() => all.every((p) => game(p).phase === "results"), "results");
  const r = game(host).results;
  check(r.truth === fact.answer, "the truth is revealed");
  check(r.points[lina.id] === 4, "Lina: +2 truth, +2 fooled two players");
  check(r.points[omar.id] === 2, "Omar: shared fake fooled two players");
  check(r.points[sara.id] === 1 && !r.points[yusuf.id], "Sara +1, Yusuf nothing");
  const pancake = r.choices.find((c) => c.text.toLowerCase() === "pancakes");
  check(pancake.authors.length === 2 && pancake.pickedBy.length === 2, "results show authors and who fell for it");
  check(score(host, lina.id) === 4, "score added");

  console.log("\nRound 2, Arabic, only two players left");
  host.send({ type: "settings", settings: { lang: "ar" } });
  await waitFor(() => host.state.settings.lang === "ar", "Arabic");
  host.send({ type: "next" });
  await waitFor(() => game(host).round === 2, "round 2");
  check(/[؀-ۿ]/.test(game(host).fact), `Arabic fact: "${game(host).fact}"`);
  // Everyone leaves but two players, who never write: the round should still be playable.
  sara.close();
  yusuf.close();
  await waitFor(() => host.state.players.filter((p) => p.connected).length === 2, "two left");
  lina.act({ type: "lie", text: "شيء غريب" });
  omar.act({ type: "lie", text: "قطط" });
  await waitFor(() => game(host).phase === "pick", "pick");
  check(game(lina).choices.length >= 2, `still something to pick from (${game(lina).choices.length} choices)`);

  closeAll([lina, omar]);
}
