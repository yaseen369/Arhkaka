/**
 * Voice chat with real WebRTC connections, in Node, against a running dev
 * server: three "phones" join the voice chat through a real room, connect to
 * each other and send each other audio; then one reloads, one loses the room
 * connection for a moment, one asks to be called again, and one leaves.
 *
 *   npm run dev                       (in one terminal)
 *   npm i --no-save @roamhq/wrtc      (once: WebRTC for Node)
 *   npm run test:voice
 *
 * It checks the connections, not the sound itself or real phone networks.
 */
import PartySocket from "partysocket";
import { VoiceMesh, type LinkState } from "../app/voiceMesh.ts";

const HOST = process.env.HOST ?? "localhost:1999";
let wrtc: any;
try {
  wrtc = (await import("@roamhq/wrtc")).default;
} catch {
  console.log("Skipped: run `npm i --no-save @roamhq/wrtc` first.");
  process.exit(0);
}
(globalThis as any).MediaStream = wrtc.MediaStream;

let failures = 0;
let passed = 0;
function check(cond: unknown, label: string) {
  if (cond) passed++;
  else failures++;
  console.log(cond ? "  ✓" : "  ✗", label);
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function waitFor(pred: () => unknown, label: string, ms = 15000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    if (pred()) return true;
    await sleep(50);
  }
  check(false, `timed out: ${label}`);
  return false;
}

interface Phone {
  id: string;
  sock: PartySocket;
  state: any;
  mesh: VoiceMesh | null;
  links: Record<string, LinkState>;
  heard: Set<string>;
  closedEvents: string[];
  source: any;
  connect: () => void;
  joinVoice: () => void;
}

function phone(id: string, room: string, create = false): Phone {
  const source = new wrtc.nonstandard.RTCAudioSource();
  const track = source.createTrack();
  const stream = new wrtc.MediaStream([track]);
  const p: Phone = {
    id,
    sock: null as unknown as PartySocket,
    state: null,
    mesh: null,
    links: {},
    heard: new Set(),
    closedEvents: [],
    source,
    connect() {
      p.sock = new PartySocket({ host: HOST, room, id, maxRetries: 0 });
      p.sock.addEventListener("open", () => p.sock.send(JSON.stringify({ type: "join", name: id, lang: "en", create })));
      p.sock.addEventListener("message", (e: MessageEvent) => {
        const msg = JSON.parse(e.data);
        if (msg.type === "state") {
          p.state = msg.state;
          const ids = msg.state.voice.map((v: { id: string }) => v.id);
          if (p.mesh && ids.includes(id)) p.mesh.sync(ids);
        } else if (msg.type === "rtc") p.mesh?.handle(msg.from, msg.signal);
      });
    },
    joinVoice() {
      p.mesh = new VoiceMesh(id, { iceServers: [] }, stream, {
        createConnection: (c) => new wrtc.RTCPeerConnection(c),
        send: (to, signal) => p.sock.send(JSON.stringify({ type: "rtc", to, signal })),
        onAudio: (from) => p.heard.add(from),
        onClosed: (from) => {
          p.closedEvents.push(from);
          delete p.links[from];
        },
        onLink: (from, st) => (p.links[from] = st),
      });
      p.sock.send(JSON.stringify({ type: "voice", on: true, muted: false }));
    },
  };
  p.connect();
  return p;
}

const connectedTo = (p: Phone, others: Phone[]) => others.every((o) => p.links[o.id] === "connected");

const room = "V" + Math.random().toString(36).slice(2, 7).toUpperCase();
// Ids chosen so "a" calls "b" and "c", and "b" calls "c".
const a = phone("a-phone", room, true);
await waitFor(() => a.state, "a in room");
const b = phone("b-phone", room);
const c = phone("c-phone", room);
await waitFor(() => a.state?.players.length === 3, "three in room");

console.log("\n=== real WebRTC voice ===");
a.joinVoice();
b.joinVoice();
c.joinVoice();
await waitFor(() => connectedTo(a, [b, c]) && connectedTo(b, [a, c]) && connectedTo(c, [a, b]), "everyone connected");
check(connectedTo(a, [b, c]) && connectedTo(b, [a, c]) && connectedTo(c, [a, b]), "three phones in voice: every pair connects");
await waitFor(() => [a, b, c].every((p) => p.heard.size === 2), "audio arrives");
check([a, b, c].every((p) => p.heard.size === 2), "everyone receives the other two's audio");

// b reloads the page: same player, brand-new connections. a (the caller to b)
// and c (called by b) must replace their old connection, not reuse it.
console.log("  … b reloads");
b.mesh!.close();
b.sock.close();
await sleep(300);
b.links = {};
b.heard.clear();
b.connect();
await waitFor(() => b.state, "b back in room");
b.joinVoice();
await waitFor(() => connectedTo(b, [a, c]) && a.links[b.id] === "connected" && c.links[b.id] === "connected", "b reconnects after reload");
check(connectedTo(b, [a, c]) && a.links[b.id] === "connected" && c.links[b.id] === "connected", "after a reload, the phone reconnects to everyone");
check(b.heard.size === 2, "and hears everyone again");

// c loses the room connection for a moment (switched apps): the calls stay up.
console.log("  … c loses the room connection for 2 seconds");
const closedBefore = a.closedEvents.length + b.closedEvents.length;
c.sock.close();
await waitFor(() => a.state.voice.find((v: { id: string; away?: boolean }) => v.id === c.id)?.away, "c marked away");
if (process.env.DEBUG) console.log(JSON.stringify(a.state.voice), JSON.stringify(a.state.players.map((x: any) => [x.id, x.connected])));
check(a.state.voice.some((v: { id: string }) => v.id === c.id), "c keeps its voice seat while away");
await sleep(2000);
c.connect();
await waitFor(() => a.state.voice.find((v: { id: string; away?: boolean }) => v.id === c.id && !v.away), "c back");
check(a.closedEvents.length + b.closedEvents.length === closedBefore, "nobody's call to c was dropped");
check(connectedTo(c, [a, b]) && a.links[c.id] === "connected", "c is still connected to everyone");

// c (answering side for a) asks a to call again.
console.log("  … c asks a to call again");
c.sock.send(JSON.stringify({ type: "rtc", to: a.id, signal: { kind: "retry" } }));
await sleep(500);
await waitFor(() => a.links[c.id] === "connected" && c.links[a.id] === "connected", "a and c reconnected");
check(a.links[c.id] === "connected" && c.links[a.id] === "connected", "a retry request starts a fresh call that connects");

// a leaves the voice chat: the others close their connection to a.
console.log("  … a leaves");
a.mesh!.close();
a.sock.send(JSON.stringify({ type: "voice", on: false }));
await waitFor(() => b.closedEvents.includes(a.id) && c.closedEvents.includes(a.id), "others drop a");
check(!(a.id in b.links) && !(a.id in c.links), "leaving closes everyone's connection to you");
check(b.links[c.id] === "connected", "the others stay connected to each other");

for (const p of [a, b, c]) {
  p.mesh?.close();
  p.sock.close();
}
console.log(failures ? `\n${failures} check(s) failed, ${passed} passed` : `\nAll ${passed} checks passed`);
process.exit(failures ? 1 : 0);
