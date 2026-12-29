/**
 * Helpers for the fake-player tests: connect players to a room, wait for
 * things to happen, and record checks.
 */
import PartySocket from "partysocket";

export const HOST = process.env.HOST ?? "localhost:1999";
export const stats = { failures: 0, passed: 0 };

/**
 * `CAPTURE=1 npm run simulate` also keeps a few real room states from every
 * game phase, as each player saw them, for the screen gallery
 * (scripts/gallery.mjs). Keyed by game, phase and player.
 */
export const captured = new Map();
function capture(state) {
  if (!process.env.CAPTURE || !state) return;
  const g = state.game;
  const key = g ? `${g.id}|${g.phase}|${state.settings.lang}` : `lobby|lobby|${state.settings.lang}`;
  const byPlayer = captured.get(key) ?? new Map();
  if (!byPlayer.has(state.you) && byPlayer.size >= 4) return;
  byPlayer.set(state.you, state);
  captured.set(key, byPlayer);
}

export function newRoomCode() {
  return "T" + Math.random().toString(36).slice(2, 7).toUpperCase();
}

export function check(cond, label) {
  if (cond) {
    stats.passed++;
    console.log("  ✓", label);
  } else {
    stats.failures++;
    console.log("  ✗", label);
  }
  return cond;
}

export function connect(id, name, { create = false, room, lang = "en" } = {}) {
  const p = { id, name, state: null, raw: [], errors: [], strokeMsgs: [] };
  p.sock = new PartySocket({ host: HOST, room, id, maxRetries: 0 });
  p.sock.addEventListener("open", () => p.sock.send(JSON.stringify({ type: "join", name, lang, create })));
  p.sock.addEventListener("message", (e) => {
    p.raw.push(e.data);
    const msg = JSON.parse(e.data);
    if (msg.type === "state") {
      p.state = msg.state;
      capture(msg.state);
    }
    if (msg.type === "error") p.errors.push(msg.code);
    if (msg.type === "strokes") p.strokeMsgs.push(msg);
  });
  p.send = (m) => p.sock.send(JSON.stringify(m));
  p.act = (action) => p.send({ type: "game", action });
  p.close = () => p.sock.close();
  return p;
}

export async function waitFor(pred, label, ms = 5000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    try {
      if (pred()) return true;
    } catch {
      /* state not there yet */
    }
    await sleep(30);
  }
  check(false, `timed out waiting: ${label}`);
  return false;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const game = (p) => p.state?.game;
export const score = (p, id) => p.state.players.find((x) => x.id === id)?.score ?? 0;

/** Create a room with a host plus named players, all connected. */
export async function makeRoom(names, { lang = "en", prefix = "p" } = {}) {
  const room = newRoomCode();
  const host = connect(`${prefix}-0`, names[0], { create: true, room, lang });
  await waitFor(() => host.state, "host joined");
  // One at a time, so the room's player order is the order of `names`.
  const others = [];
  for (const [i, n] of names.slice(1).entries()) {
    others.push(connect(`${prefix}-${i + 1}`, n, { room }));
    await waitFor(() => host.state?.players.length === i + 2, `${n} joined`);
  }
  const all = [host, ...others];
  await waitFor(() => all.every((p) => p.state?.players.length === names.length), `${names.length} players joined`);
  return { room, host, others, all };
}

/** The team ("0" or "1") a player is on, as the room sees it. */
export const teamOf = (p, id) => p.state.teams[id];

/** Players grouped by team, using the host's view. */
export function byTeam(host, all) {
  return [0, 1].map((t) => all.filter((p) => host.state.teams[p.id] === t));
}

/** Host picks a game (and settings), then starts it; waits until everyone is in. */
export async function startGame(host, all, game, settings = {}) {
  host.send({ type: "settings", settings: { game, ...settings } });
  await waitFor(() => all.every((p) => p.state.settings.game === game), `${game} selected`);
  host.send({ type: "start" });
  await waitFor(() => all.every((p) => p.state.game?.id === game), `${game} started`);
}

export function closeAll(players) {
  for (const p of players) p.close();
}
