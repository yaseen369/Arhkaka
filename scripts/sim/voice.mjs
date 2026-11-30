/**
 * Voice chat (server side): who is in it, muting, passing set-up messages
 * only between phones that are both in the voice chat, refusing bad ones,
 * leaving, and dropping out when a phone disconnects.
 * (The audio itself goes phone to phone; a browser test covers that.)
 */
import { HOST, check, closeAll, makeRoom, sleep, waitFor } from "./lib.mjs";

const rtcFrom = (p) => p.raw.map((r) => JSON.parse(r)).filter((m) => m.type === "rtc");

export async function run() {
  const { host, others, all } = await makeRoom(["Sara", "Omar", "Lina"], { prefix: "v" });
  const [omar, lina] = others;
  check(Array.isArray(host.state.voice) && host.state.voice.length === 0, "nobody in voice at first");

  host.send({ type: "voice", on: true });
  omar.send({ type: "voice", on: true, muted: true });
  await waitFor(() => lina.state.voice.length === 2, "two in voice");
  const v = Object.fromEntries(lina.state.voice.map((m) => [m.id, m.muted]));
  check(v[host.id] === false && v[omar.id] === true, "everyone sees who is in voice and who is muted");

  // Set-up messages: passed on between two people in voice.
  host.send({ type: "rtc", to: omar.id, signal: { kind: "offer", sdp: "v=0 test" } });
  await waitFor(() => rtcFrom(omar).length === 1, "offer passed on");
  const got = rtcFrom(omar)[0];
  check(got.from === host.id && got.signal.kind === "offer" && got.signal.sdp === "v=0 test", "the offer reaches only its target, with the sender's id");
  check(rtcFrom(lina).length === 0, "someone not in voice gets nothing");

  // Not passed on: to or from someone not in voice, to yourself, or a malformed / huge message.
  lina.send({ type: "rtc", to: host.id, signal: { kind: "offer", sdp: "x" } });
  host.send({ type: "rtc", to: lina.id, signal: { kind: "offer", sdp: "x" } });
  host.send({ type: "rtc", to: host.id, signal: { kind: "offer", sdp: "x" } });
  host.send({ type: "rtc", to: omar.id, signal: { kind: "evil", sdp: "x" } });
  host.send({ type: "rtc", to: omar.id, signal: { kind: "offer", sdp: "x".repeat(30000) } });
  omar.send({ type: "rtc", to: host.id, signal: { kind: "ice", candidate: "candidate:1 1 udp 1 1.2.3.4 5 typ host", sdpMid: "0", sdpMLineIndex: 0, extra: "dropped" } });
  await sleep(400);
  check(rtcFrom(host).length === 1 && rtcFrom(lina).length === 0 && rtcFrom(omar).length === 1, "only valid messages between two people in voice get through");
  const ice = rtcFrom(host)[0].signal;
  check(ice.kind === "ice" && ice.sdpMid === "0" && !("extra" in ice), "ICE candidates pass through, cleaned");

  // Mute and leave.
  omar.send({ type: "voice", on: true, muted: false });
  await waitFor(() => lina.state.voice.find((m) => m.id === omar.id)?.muted === false, "unmuted");
  check(true, "unmuting shows for everyone");
  host.send({ type: "voice", on: false });
  await waitFor(() => lina.state.voice.length === 1, "host left voice");
  check(lina.state.voice[0].id === omar.id, "leaving voice removes you");

  // A phone that disconnects drops out of voice.
  omar.close();
  await waitFor(() => lina.state.voice.length === 0, "disconnect drops out");
  check(lina.state.voice.length === 0, "a disconnected phone leaves the voice chat");

  // ICE servers for the browser.
  const r = await fetch(`http://${HOST}/api/turn`);
  const body = await r.json();
  check(r.ok && Array.isArray(body.iceServers) && body.iceServers.length > 0, "/api/turn gives ICE servers");
  closeAll(all);
}
