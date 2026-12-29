/**
 * Know your friends: spotlight rotation, secret picks, scoring, language
 * switch, and a spotlight player who drops out mid-round.
 */
import { check, closeAll, game, makeRoom, score, startGame, waitFor } from "./lib.mjs";

export async function run() {
  const { host, all } = await makeRoom(["Lina", "Omar", "Sara"], { prefix: "f" });
  const [lina, omar, sara] = all;

  console.log("\nRound 1, English");
  await startGame(host, all, "friends");
  const g1 = game(host);
  check(g1.spotlightId === lina.id, "first spotlight is the first player");
  check(g1.question.includes("Lina") && !g1.question.includes("{name}"), `question names the spotlight: "${g1.question}"`);
  check(g1.options.length === 4, "four options");
  check(all.every((p) => game(p).question === g1.question), "everyone sees the same question");

  lina.act({ type: "pick", option: 2 });
  await waitFor(() => game(omar).answeredIds.includes(lina.id), "spotlight answered");
  check(game(omar).results === null && !omar.raw.at(-1).includes('"picks"'), "guessers can't see the spotlight's pick");
  check(game(omar).yourPick === null, "a guesser's own pick starts empty");

  sara.act({ type: "pick", option: 0 }); // wrong
  sara.act({ type: "pick", option: 1 }); // changes mind, still wrong
  await waitFor(() => game(host).answeredIds.includes(sara.id), "sara answered");
  omar.act({ type: "pick", option: 2 }); // right, and the last to answer
  await waitFor(() => all.every((p) => game(p).phase === "results"), "results");
  const r1 = game(host).results;
  check(r1.answer === 2, "real answer revealed");
  check(r1.picks[sara.id] === 1, "last pick counts");
  check(r1.points[omar.id] === 1 && !r1.points[sara.id], "+1 for the right guess only");
  check(r1.points[lina.id] === 1, "+1 for the spotlight per friend who guessed right");
  check(score(host, lina.id) === 1 && score(host, omar.id) === 1 && score(host, sara.id) === 0, "scores added");

  console.log("\nRound 2, Arabic, spotlight moves on");
  host.send({ type: "settings", settings: { lang: "ar" } });
  await waitFor(() => host.state.settings.lang === "ar", "Arabic selected");
  host.send({ type: "next" });
  await waitFor(() => game(host).round === 2, "round 2");
  const g2 = game(host);
  check(g2.spotlightId === omar.id, "spotlight moved to the next player");
  check(/[؀-ۿ]/.test(g2.question), `Arabic question: "${g2.question}"`);
  all.forEach((p) => p.act({ type: "pick", option: 0 }));
  await waitFor(() => game(host).phase === "results", "results");
  const r2 = game(host).results;
  check(r2.points[omar.id] === 2 && r2.points[lina.id] === 1 && r2.points[sara.id] === 1, "everyone right: spotlight +2, guessers +1");

  console.log("\nRound 3, spotlight leaves mid-round");
  host.send({ type: "next" });
  await waitFor(() => game(host).round === 3, "round 3");
  check(game(host).spotlightId === sara.id, "spotlight is the third player");
  sara.close();
  await waitFor(() => host.state.players.find((p) => p.id === sara.id)?.connected === false, "spotlight offline");
  lina.act({ type: "pick", option: 1 });
  omar.act({ type: "pick", option: 1 });
  await waitFor(() => game(host).phase === "results", "round ends once everyone online has answered");
  const r3 = game(host).results;
  check(r3.answer === null && Object.keys(r3.points).length === 0, "no answer from the spotlight: no points");

  console.log("\nNo repeats");
  const seen = new Set([g1.question, g2.question]);
  let repeats = 0;
  for (let i = 0; i < 6; i++) {
    host.send({ type: "next" });
    await waitFor(() => game(host).round === 4 + i, `round ${4 + i}`);
    if (seen.has(game(host).question)) repeats++;
    seen.add(game(host).question);
    [lina, omar].forEach((p) => p.act({ type: "pick", option: 0 }));
    await waitFor(() => game(host).phase === "results", "results");
  }
  check(repeats === 0, "no question repeats within a session");

  console.log("\nThe evening so far");
  const night = host.state.night;
  check(night.rounds.friends === game(host).round, "every finished round is counted for tonight's summary");
  check(Object.values(night.wins).reduce((a, b) => a + b, 0) > 0, "round wins are counted");
  check(night.best && night.best.game === "friends" && night.best.points > 0, "the best single round is remembered");

  closeAll([lina, omar]);
}
