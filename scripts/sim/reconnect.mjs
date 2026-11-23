/**
 * Reconnecting: a phone's new socket can open before its old one has finished
 * closing (refresh, flaky signal). The player must keep their seat, stay
 * online, and keep getting updates on the new socket.
 */
import { check, closeAll, connect, makeRoom, sleep, waitFor } from "./lib.mjs";

export async function run() {
  const { room, host, others, all } = await makeRoom(["Host", "Phone"], { prefix: "rc" });
  const old = others[0];

  // Same player id, second socket, while the first is still open.
  const fresh = connect(old.id, "Phone", { room });
  await waitFor(() => fresh.state?.players.length === 2, "new socket joined");
  old.close(); // the old socket closes late
  await sleep(300);

  check(host.state.players.find((p) => p.id === old.id)?.connected === true, "still online after the old socket closed");
  host.send({ type: "settings", settings: { clueRounds: 3 } });
  await waitFor(() => fresh.state.settings.clueRounds === 3, "new socket still gets updates");
  check(fresh.state.settings.clueRounds === 3, "new socket still gets updates");

  fresh.close();
  await waitFor(() => host.state.players.find((p) => p.id === old.id)?.connected === false, "goes offline when the last socket closes");
  check(true, "offline once every socket has closed");
  closeAll([host]);
  void room;
}
