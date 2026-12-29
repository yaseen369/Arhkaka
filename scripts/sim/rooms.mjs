/**
 * Room controls: handing the host role to another player, locking the room,
 * and emoji reactions (with a rate limit).
 */
import { check, closeAll, connect, makeRoom, sleep, waitFor } from "./lib.mjs";

export async function run() {
  const { room, host, others, all } = await makeRoom(["Host", "Ana", "Bo"], { prefix: "rm" });
  const [ana, bo] = others;

  // Host handover
  ana.send({ type: "host", target: bo.id });
  await sleep(250);
  check(host.state.hostId === host.id, "a non-host can't hand over the host role");
  host.send({ type: "host", target: host.id });
  await sleep(200);
  check(host.state.hostId === host.id, "handing the role to yourself does nothing");
  host.send({ type: "host", target: ana.id });
  await waitFor(() => all.every((p) => p.state.hostId === ana.id), "Ana is host for everyone");
  check(all.every((p) => p.state.hostId === ana.id), "host handed to Ana, everyone sees it");
  host.send({ type: "settings", settings: { clueRounds: 3 } });
  await sleep(200);
  check(ana.state.settings.clueRounds !== 3, "the old host can no longer change settings");

  // Can't hand host to someone offline
  bo.close();
  await waitFor(() => ana.state.players.find((p) => p.id === bo.id)?.connected === false, "Bo offline");
  ana.send({ type: "host", target: bo.id });
  await sleep(250);
  check(ana.state.hostId === ana.id, "can't hand the host role to an offline player");

  // Lock
  host.send({ type: "lock", on: true });
  await sleep(200);
  check(ana.state.locked === false, "only the host can lock");
  check(host.errors.includes("not_host"), "non-host lock attempt is refused with a message");
  ana.send({ type: "lock", on: true });
  await waitFor(() => all.every((p) => p === bo || p.state.locked === true), "locked for everyone");
  check(host.state.locked === true, "room locked, everyone sees it");

  const stranger = connect("rm-new", "New", { room });
  await waitFor(() => stranger.errors.length > 0, "stranger refused");
  check(stranger.errors.includes("room_locked"), "a new player can't join a locked room");
  check(!ana.state.players.some((p) => p.id === "rm-new"), "the stranger is not in the player list");
  stranger.close();

  const boBack = connect(bo.id, "Bo", { room });
  await waitFor(() => boBack.state?.players.find((p) => p.id === bo.id)?.connected, "Bo rejoins");
  check(boBack.state.you === bo.id && boBack.errors.length === 0, "a player already in the room can come back while it's locked");

  ana.send({ type: "lock", on: false });
  await waitFor(() => host.state.locked === false, "unlocked");
  const late = connect("rm-late", "Late", { room });
  await waitFor(() => late.state?.players.some((p) => p.id === "rm-late"), "late joins");
  check(late.errors.length === 0, "after unlocking, new players can join again");

  // Reactions
  const seen = () => host.raw.filter((r) => JSON.parse(r).type === "react").map((r) => JSON.parse(r));
  const before = seen().length;
  ana.send({ type: "react", emoji: "🔥" });
  ana.send({ type: "react", emoji: "😂" });
  ana.send({ type: "react", emoji: "💣" });
  await sleep(300);
  const got = seen().slice(before);
  check(got.length === 1 && got[0].emoji === "🔥" && got[0].from === ana.id, "a reaction reaches everyone, spam within 0.6s is dropped");
  await sleep(450);
  ana.send({ type: "react", emoji: "💣" });
  late.send({ type: "react", emoji: "👏" });
  await sleep(300);
  const got2 = seen().slice(before + 1);
  check(got2.length === 1 && got2[0].emoji === "👏", "emojis outside the list are ignored");
  check(late.raw.some((r) => JSON.parse(r).type === "react" && JSON.parse(r).emoji === "👏"), "the sender sees their own reaction");

  // Fresh room on the same code starts unlocked
  ana.send({ type: "lock", on: true });
  await waitFor(() => host.state.locked === true, "locked again");
  closeAll([host, ana, boBack, late]);
  await sleep(400);
  const again = connect("rm-again", "Again", { room, create: true });
  await waitFor(() => again.state, "new room on same code");
  check(again.state.locked === false, "a new room on the same code starts unlocked");
  closeAll([again]);
}
