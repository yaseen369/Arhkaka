/**
 * Same wavelength: only the psychic sees the target, the dial moves live,
 * the other team bets, scoring by distance, turns alternate.
 */
import { byTeam, check, closeAll, game, makeRoom, startGame, waitFor } from "./lib.mjs";

export async function run() {
  const { host, all } = await makeRoom(["A", "B", "C", "D"], { prefix: "wv" });
  await startGame(host, all, "wave", { lang: "en" });
  const g = game(host);
  const [t0, t1] = byTeam(host, all);
  const team = g.team === 0 ? t0 : t1;
  const others = g.team === 0 ? t1 : t0;
  const psychic = all.find((p) => p.id === g.psychicId);
  const guesser = team.find((p) => p !== psychic);

  check(team.includes(psychic), "the psychic is on the guessing team");
  check(typeof game(psychic).target === "number", `the psychic sees the target (${game(psychic).target})`);
  check(all.filter((p) => p !== psychic).every((p) => game(p).target === null), "nobody else sees the target");
  check(g.left && g.right, `scale: ${g.left} ↔ ${g.right}`);

  guesser.act({ type: "waveclue", text: "nope" });
  psychic.act({ type: "waveclue", text: "Tea" });
  await waitFor(() => game(host).phase === "dial", "dial phase");
  check(game(host).clue === "Tea", "only the psychic can give the clue");

  const target = game(psychic).target;
  const aim = Math.min(100, target + 5);
  others[0].act({ type: "dial", value: 0 });
  psychic.act({ type: "dial", value: 0 });
  guesser.act({ type: "dial", value: aim });
  await waitFor(() => game(others[0]).dial === aim, "dial moved");
  check(game(others[0]).dial === aim && game(host).dialBy === guesser.id, "the dial moves live for everyone, only for guessers");
  guesser.act({ type: "lock" });
  await waitFor(() => game(host).phase === "bet", "bet phase");

  guesser.act({ type: "bet", side: "left" });
  others[0].act({ type: "bet", side: "left" }); // target is left of the dial (dial = target + 5)
  await waitFor(() => game(host).phase === "results", "results");
  const r = game(host).results;
  const mine = g.team;
  check(r.zone === 3, "5 away from the target (within 9): +3");
  check(r.points[mine] === 3 && r.points[1 - mine] === 1 && r.betRight === true, "right bet: +1 for the other team");
  check(host.state.teamScores[mine] === 3 && host.state.teamScores[1 - mine] === 1, "team scores updated");

  host.send({ type: "next" });
  await waitFor(() => game(host).round === 2, "round 2");
  check(game(host).team !== g.team, "teams take turns");
  closeAll(all);
}
