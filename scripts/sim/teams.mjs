/**
 * Teams: joiners are spread over both teams, the host can shuffle and move
 * players, and team games refuse to start with an uneven split.
 */
import { byTeam, check, closeAll, makeRoom, waitFor } from "./lib.mjs";

export async function run() {
  const { host, all } = await makeRoom(["A", "B", "C", "D", "E"], { prefix: "tm" });
  const [blue, orange] = byTeam(host, all);
  check(blue.length === 3 && orange.length === 2, `joiners alternate between teams (${blue.length}–${orange.length})`);
  check(all.every((p) => JSON.stringify(p.state.teams) === JSON.stringify(host.state.teams)), "everyone sees the same teams");
  check(host.state.teamScores.join(",") === "0,0", "team scores start at 0");

  all[1].send({ type: "teams", shuffle: true });
  await waitFor(() => all[1].errors.includes("not_host"), "non-host refused");
  check(all[1].errors.includes("not_host"), "only the host can change teams");

  // Move two blue players to orange: 1 blue, 4 orange.
  const before = host.state.teams;
  host.send({ type: "teams", move: blue[0].id });
  host.send({ type: "teams", move: blue[1].id });
  await waitFor(() => host.state.teams[blue[1].id] !== before[blue[1].id], "moved");
  check(host.state.teams[blue[0].id] === 1 && host.state.teams[blue[1].id] === 1, "host can move players between teams");

  host.send({ type: "settings", settings: { game: "wave" } });
  await waitFor(() => host.state.settings.game === "wave", "wave selected");
  host.send({ type: "start" });
  await waitFor(() => host.errors.includes("need_teams"), "uneven teams refused");
  check(host.errors.includes("need_teams") && host.state.game === null, "a team with only 1 player can't start");

  host.send({ type: "teams", shuffle: true });
  await waitFor(() => {
    const [b, o] = byTeam(host, all);
    return Math.abs(b.length - o.length) <= 1;
  }, "shuffled");
  const [b2, o2] = byTeam(host, all);
  check(Math.abs(b2.length - o2.length) <= 1, `shuffle makes even teams (${b2.length}–${o2.length})`);
  host.send({ type: "start" });
  await waitFor(() => host.state.game?.id === "wave", "started");
  check(host.state.game?.id === "wave", "even teams can start");
  closeAll(all);
}
