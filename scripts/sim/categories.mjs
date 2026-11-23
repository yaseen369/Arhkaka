/**
 * Categories race: letter and categories, private answers, stop button,
 * letter check (Arabic too), rejecting, unique vs shared scoring.
 */
import { check, closeAll, game, makeRoom, sleep, startGame, waitFor } from "./lib.mjs";

/** A word for each category starting with the letter. Good enough for the test. */
const EN = {
  A: ["Adam", "Ant", "Apple tree", "Anchor", "Algeria"],
  B: ["Ben", "Bear", "Bamboo", "Ball", "Brazil"],
  C: ["Carl", "Cat", "Cactus", "Cup", "Chad"],
  D: ["Dina", "Dog", "Daisy", "Desk", "Denmark"],
  E: ["Eva", "Eagle", "Elm", "Egg", "Egypt"],
  F: ["Fadi", "Fox", "Fern", "Fork", "France"],
  G: ["Gina", "Goat", "Grass", "Glass", "Ghana"],
  H: ["Hana", "Horse", "Holly", "Hat", "Hungary"],
  I: ["Ivan", "Ibis", "Ivy", "Iron", "India"],
  J: ["John", "Jaguar", "Jasmine", "Jar", "Japan"],
  K: ["Karim", "Koala", "Kale", "Key", "Kenya"],
  L: ["Lina", "Lion", "Lily", "Lamp", "Libya"],
  M: ["Maya", "Mouse", "Mint", "Mug", "Mali"],
  N: ["Nour", "Newt", "Nettle", "Nail", "Niger"],
  O: ["Omar", "Owl", "Oak", "Oven", "Oman"],
  P: ["Paul", "Panda", "Pine", "Pen", "Peru"],
  R: ["Rami", "Rat", "Rose", "Rope", "Russia"],
  S: ["Sara", "Snake", "Sage", "Spoon", "Sudan"],
  T: ["Tom", "Tiger", "Tulip", "Table", "Togo"],
  W: ["Will", "Wolf", "Wheat", "Watch", "Wales"],
};

export async function run() {
  const { host, all } = await makeRoom(["Lina", "Omar", "Sara"], { prefix: "c" });
  const [lina, omar, sara] = all;

  console.log("\nRound 1, English classic");
  await startGame(host, all, "categories", { categoriesMode: "classic" });
  const g = game(host);
  check(g.categories.join(",") === "Name,Animal,Plant,Object,Country", "classic categories");
  check(/^[A-Z]$/.test(g.letter) && !"QXZ".includes(g.letter), `a usable letter: ${g.letter}`);
  const words = EN[g.letter];

  lina.act({ type: "answers", answers: ["", "", "", "", ""] });
  lina.act({ type: "stop" });
  await waitFor(() => lina.errors.includes("fill_all"), "stop refused");
  check(lina.errors.includes("fill_all"), "can't stop with empty boxes");

  lina.act({ type: "answers", answers: words });
  omar.act({ type: "answers", answers: [words[0], "Zebra", words[2], "", words[4]] }); // shares 3, one wrong letter, one empty
  sara.act({ type: "answers", answers: ["Sam", words[1], `${g.letter}qqq`, words[3], words[4]] }); // a made-up plant
  await waitFor(() => game(lina).yourAnswers[0] === words[0], "answers saved");
  check(!lina.raw.at(-1).includes("Zebra"), "other players' answers are secret while writing");
  lina.act({ type: "stop" });
  await waitFor(() => game(host).stoppedBy === lina.id, "stopped");
  check(game(omar).stoppedBy === lina.id && game(omar).phase === "write", "short grace period after stop");
  omar.act({ type: "answers", answers: [words[0], "Zebra", words[2], words[3], words[4]] }); // late fill during grace
  await waitFor(() => all.every((p) => game(p).phase === "review"), "review", 6000);

  const rowOf = (p, id) => game(p).rows.find((r) => r.playerId === id);
  check(rowOf(lina, omar.id).answers[3] === words[3], "answer typed during the grace period counts");
  check(rowOf(lina, omar.id).wrongLetter[1] === true, "wrong letter spotted automatically");
  check(rowOf(lina, sara.id).wrongLetter[0] === (words[0][0] !== "S") , "name check is per letter");

  // Sara's made-up plant: both other players reject it.
  lina.act({ type: "reject", target: sara.id, category: 2, on: true });
  omar.act({ type: "reject", target: sara.id, category: 2, on: true });
  // Lina rejects Omar's country, then changes her mind.
  lina.act({ type: "reject", target: omar.id, category: 4, on: true });
  lina.act({ type: "reject", target: omar.id, category: 4, on: false });
  // Sara alone rejects Lina's animal: not a majority.
  sara.act({ type: "reject", target: lina.id, category: 1, on: true });
  await waitFor(() => (game(host).rejects[`${sara.id}:2`] ?? []).length === 2, "rejects recorded");
  all.forEach((p) => p.act({ type: "done" }));
  await waitFor(() => all.every((p) => game(p).phase === "results"), "results");

  const r = game(host).results;
  check(r.status[sara.id][2] === "rejected", "an answer rejected by most players scores nothing");
  check(r.status[lina.id][1] !== "rejected", "one reject out of two isn't enough");
  check(r.status[omar.id][1] === "wrong_letter", "wrong letter scores nothing");
  check(r.status[lina.id][0] === "shared" && r.status[omar.id][0] === "shared", "same name typed by two players is shared");
  check(r.status[lina.id][4] === "shared" && r.status[sara.id][4] === "shared" && r.status[omar.id][4] === "shared", "same country shared by three");
  const expected = r.status[lina.id].reduce((n, s) => n + (s === "unique" ? 2 : s === "shared" ? 1 : 0), 0);
  check((r.points[lina.id] ?? 0) === expected, `points match statuses (Lina +${expected})`);

  console.log("\nRound 2, Arabic mixed, letter check with أ and ال");
  host.send({ type: "settings", settings: { lang: "ar", categoriesMode: "mixed" } });
  await waitFor(() => host.state.settings.lang === "ar", "Arabic");
  // Play rounds until the letter is أ (or give up after a few).
  let tries = 0;
  do {
    host.send({ type: "next" });
    const round = 2 + tries;
    await waitFor(() => game(host).round === round, `round ${round}`);
    if (game(host).letter === "أ") break;
    lina.act({ type: "answers", answers: ["ا", "ا", "ا", "ا", "ا"] });
    lina.act({ type: "stop" });
    // Nothing valid to check, so the review is skipped straight to results.
    await waitFor(() => game(host).phase === "results", "results", 6000);
    tries++;
  } while (tries < 30);
  const ga = game(host);
  check(ga.categories.length === 5 && new Set(ga.categories).size === 5 && /[؀-ۿ]/.test(ga.categories[0]), `five different Arabic categories: ${ga.categories.join("، ")}`);
  if (ga.letter === "أ") {
    lina.act({ type: "answers", answers: ["أحمد", "الأسد", "إجاص", "آلة", "بيت"] });
    omar.act({ type: "answers", answers: ["احمد", "اسد", "", "", ""] });
    await sleep(200);
    lina.act({ type: "stop" });
    await waitFor(() => game(host).phase === "review", "review", 6000);
    const row = game(host).rows.find((x) => x.playerId === lina.id);
    check(row.wrongLetter.join(",") === "false,false,false,false,true", "أ/إ/آ and «ال» accepted, ب refused for أ");
    all.forEach((p) => p.act({ type: "done" }));
    await waitFor(() => game(host).phase === "results", "results");
    const st = game(host).results.status;
    check(st[lina.id][0] === "shared" && st[omar.id][0] === "shared", "أحمد and احمد count as the same answer");
    check(st[lina.id][1] === "shared", "الأسد and اسد count as the same answer");
  } else {
    check(false, "never got the letter أ");
  }

  closeAll(all);
}
