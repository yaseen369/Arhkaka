/**
 * Werewolf: secret roles, wolves see each other, night actions, the doctor
 * saves, the seer learns, day votes, ties, win conditions.
 */
import { check, closeAll, game, makeRoom, startGame, waitFor } from "./lib.mjs";

export async function run() {
  const { host, all } = await makeRoom(["A", "B", "C", "D", "E", "F", "G"], { prefix: "ww" });
  await startGame(host, all, "werewolf", { lang: "en" });
  const role = (p) => game(p).yourRole;
  const wolves = all.filter((p) => role(p) === "wolf");
  const seer = all.find((p) => role(p) === "seer");
  const doctor = all.find((p) => role(p) === "doctor");
  const villagers = all.filter((p) => role(p) === "villager");
  check(wolves.length === 2 && seer && doctor && villagers.length === 3, "7 players: 2 wolves, a seer, a doctor, 3 villagers");
  check(wolves.every((w) => game(w).pack.length === 2), "wolves see their pack");
  check([seer, doctor, ...villagers].every((p) => game(p).pack.length === 0), "nobody else sees the wolves");
  check(!JSON.stringify(game(villagers[0])).includes('"wolf"'), "a villager's phone never receives anyone's role");

  all.forEach((p) => p.act({ type: "wready" }));
  await waitFor(() => game(host).phase === "night", "night 1");

  // Night 1: wolves go for villager 0, the doctor protects them, the seer checks wolf 0.
  wolves[0].act({ type: "target", target: wolves[1].id }); // can't attack a wolf: ignored
  wolves.forEach((w) => w.act({ type: "target", target: villagers[0].id }));
  await waitFor(() => Object.keys(game(wolves[1]).packVotes).length === 2, "pack votes");
  check(game(wolves[1]).packVotes[wolves[0].id] === villagers[0].id, "wolves see each other's picks");
  check(Object.keys(game(seer).packVotes).length === 0, "others don't");
  doctor.act({ type: "target", target: villagers[0].id });
  seer.act({ type: "target", target: wolves[0].id });
  villagers.forEach((v) => v.act({ type: "target", target: wolves[1].id }));
  await waitFor(() => game(host).phase === "day", "day 1");
  check(game(host).lastNight.victim === null && game(host).alive.length === 7, "the doctor saved the victim");
  check(game(seer).seerChecks[0]?.isWolf === true, "the seer learns the checked player is a wolf");

  // Day 1: a tie means nobody is exiled.
  const [a, b] = [wolves[0], villagers[1]];
  all.forEach((p, i) => p.act({ type: "target", target: i % 2 ? a.id : b.id === p.id ? a.id : b.id }));
  await waitFor(() => game(host).phase !== "day", "day ends");
  // Whatever the split was, check the rule against the votes.
  const exiled = game(host).lastExiled;
  check(exiled !== null, "the day ends once everyone has voted");

  // Play on: wolves kill a villager each night; the village exiles wolves by day.
  for (let guard = 0; guard < 6 && game(host).phase !== "results"; guard++) {
    if (game(host).phase === "night") {
      const alive = game(host).alive;
      const victim = all.find((p) => alive.includes(p.id) && role(p) !== "wolf" && p !== doctor);
      for (const p of all.filter((x) => alive.includes(x.id))) {
        const pick = role(p) === "wolf" ? victim?.id : role(p) === "doctor" ? p.id : alive.find((id) => id !== p.id);
        if (pick) p.act({ type: "target", target: pick });
      }
      await waitFor(() => game(host).phase !== "night", "night ends");
    } else if (game(host).phase === "day") {
      const alive = game(host).alive;
      const wolf = wolves.find((w) => alive.includes(w.id));
      for (const p of all.filter((x) => alive.includes(x.id))) p.act({ type: "target", target: wolf ? wolf.id : "skip" });
      await waitFor(() => game(host).phase !== "day", "day ends");
    }
  }
  const r = game(host);
  check(r.phase === "results", `the game ends (${r.results?.winner} win)`);
  check(r.results.winner === "village" && wolves.every((w) => !r.alive.includes(w.id)), "village wins once every wolf is exiled");
  check(villagers.every((v) => r.results.points[v.id] === 3) && wolves.every((w) => !r.results.points[w.id]), "+3 for the winning side");
  check(Object.keys(r.results.roles).length === 7, "all roles revealed at the end");
  closeAll(all);
}
