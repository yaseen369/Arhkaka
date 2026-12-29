/**
 * The phone-to-phone part of the voice chat, kept apart from React and the
 * page so it can be tested in Node with real WebRTC (scripts/voice-rtc-test.mjs).
 *
 * Everyone in the voice chat has one direct connection to everyone else.
 * For each pair, the player with the smaller id makes the call (the offer);
 * the other answers. The room server only passes the set-up messages along.
 *
 * What keeps it working on real phones:
 *  - Set-up messages for one person are handled strictly one after another,
 *    so an ICE candidate can never race ahead of its offer or answer.
 *  - An offer from a brand-new connection (the caller left and came back, or
 *    reloaded) replaces the old connection instead of being applied to it,
 *    which browsers refuse because the security fingerprint changed.
 *  - A connection that drops ("disconnected" for a few seconds, or "failed")
 *    is restarted with fresh routes, a few times with growing waits, and only
 *    then shown as failed. A new try starts whenever the set of people in the
 *    chat changes, or when asked (retry()).
 *  - Losing the room connection for a moment doesn't end the call: the audio
 *    doesn't go through the room server, so connections are kept.
 */
import type { RtcSignal } from "../shared/types";

export type LinkState = "connecting" | "connected" | "failed";

export interface MeshHooks {
  /** Make a connection (window.RTCPeerConnection in the browser). */
  createConnection: (config: RTCConfiguration) => RTCPeerConnection;
  /** Send a set-up message to one other player through the room. */
  send: (to: string, signal: RtcSignal) => void;
  /** Their audio arrived (or changed): play it. */
  onAudio: (id: string, stream: MediaStream) => void;
  /** The connection to someone was closed: stop playing them. */
  onClosed: (id: string) => void;
  /** Connection state for someone changed. */
  onLink: (id: string, state: LinkState) => void;
  /** Something went wrong setting up a call (for the details line in the voice sheet). */
  onError?: (id: string, error: unknown) => void;
  /** Timers (replaceable in tests). */
  setTimeout?: (fn: () => void, ms: number) => unknown;
  clearTimeout?: (t: unknown) => void;
}

interface Peer {
  pc: RTCPeerConnection;
  /** Set-up messages for this person, handled one at a time. */
  queue: Promise<void>;
  /** Candidates that came before the offer or answer they belong to. */
  pendingIce: RTCIceCandidateInit[];
  /** Restarts tried since the connection last worked. */
  restarts: number;
  timer: unknown;
  state: LinkState;
}

/** How long "disconnected" may last before we restart, and the waits between restarts. */
const DISCONNECT_GRACE_MS = 4000;
const RESTART_WAITS_MS = [500, 2000, 5000, 10000];

/** The DTLS fingerprint in an SDP: different for every new connection. */
export function fingerprint(sdp: string | undefined | null): string {
  return /a=fingerprint:\S+ (\S+)/.exec(sdp ?? "")?.[1] ?? "";
}

export class VoiceMesh {
  private peers = new Map<string, Peer>();
  private members = new Set<string>();
  /** People we asked to call us, when we (re)joined while they kept an old connection. */
  private greeted = new Set<string>();
  private closed = false;
  private readonly setT: (fn: () => void, ms: number) => unknown;
  private readonly clearT: (t: unknown) => void;
  private readonly me: string;
  private ice: RTCConfiguration;
  private stream: MediaStream | null;
  private readonly hooks: MeshHooks;

  constructor(me: string, ice: RTCConfiguration, stream: MediaStream | null, hooks: MeshHooks) {
    this.me = me;
    this.ice = ice;
    this.stream = stream;
    this.hooks = hooks;
    this.setT = hooks.setTimeout ?? ((fn, ms) => setTimeout(fn, ms));
    this.clearT = hooks.clearTimeout ?? ((t) => clearTimeout(t as ReturnType<typeof setTimeout>));
  }

  /** True when this side makes the call to `id`. */
  private isCaller(id: string) {
    return this.me < id;
  }

  /** The people in the voice chat right now (including yourself or not). */
  sync(memberIds: Iterable<string>) {
    if (this.closed) return;
    this.members = new Set([...memberIds].filter((id) => id !== this.me));
    for (const id of [...this.peers.keys()]) if (!this.members.has(id)) this.closePeer(id);
    for (const id of this.members) {
      const p = this.peers.get(id);
      if (!p && this.isCaller(id)) this.call(id);
      // We're new here (or reloaded) but they may still hold a connection
      // from before: ask them to call us fresh.
      else if (!p && !this.greeted.has(id)) {
        this.greeted.add(id);
        this.hooks.send(id, { kind: "retry" });
      }
      // Someone we gave up on is still here: try again from scratch.
      else if (p?.state === "failed" && this.isCaller(id)) this.call(id);
    }
  }

  /**
   * How loud each person's incoming sound is right now (0 to 1), read from
   * the connection itself, so the speaking lights never touch the sound
   * that plays (some phones go silent when a page analyses incoming audio).
   */
  levels(): Map<string, number> {
    const out = new Map<string, number>();
    for (const [id, p] of this.peers) {
      let lvl = 0;
      for (const r of p.pc.getReceivers?.() ?? []) {
        if (r.track?.kind !== "audio") continue;
        for (const src of r.getSynchronizationSources?.() ?? []) {
          // Browsers disagree on the clock for timestamp (page time or wall time): accept either.
          const fresh = Math.abs(Date.now() - src.timestamp) < 1500 || Math.abs(performance.now() - src.timestamp) < 1500;
          if (typeof src.audioLevel === "number" && fresh) lvl = Math.max(lvl, src.audioLevel);
        }
      }
      out.set(id, lvl);
    }
    return out;
  }

  /** Try every failed connection again now (the player tapped "try again"). */
  retry() {
    for (const [id, p] of this.peers) {
      if (p.state !== "failed") continue;
      p.restarts = 0;
      if (this.isCaller(id)) this.call(id);
      else this.hooks.send(id, { kind: "retry" });
    }
  }

  /** Swap in a new microphone track (the phone lost the old one when it went to the background). */
  async replaceMic(stream: MediaStream) {
    this.stream = stream;
    const track = stream.getAudioTracks()[0] ?? null;
    for (const p of this.peers.values()) {
      for (const s of p.pc.getSenders()) {
        if (s.track?.kind === "audio" || (!s.track && track)) await s.replaceTrack(track).catch(() => {});
      }
    }
  }

  setIce(ice: RTCConfiguration) {
    this.ice = ice;
  }

  links(): Record<string, LinkState> {
    return Object.fromEntries([...this.peers].map(([id, p]) => [id, p.state]));
  }

  close() {
    this.closed = true;
    for (const id of [...this.peers.keys()]) this.closePeer(id);
  }

  // ---------- Set-up messages from other phones ----------

  handle(from: string, s: RtcSignal) {
    if (this.closed || from === this.me) return;
    // An offer can arrive before we know the sender joined (their message overtook the room update).
    let peer = this.peers.get(from);
    if (!peer) {
      if (s.kind !== "offer" && s.kind !== "retry") return; // nothing to attach it to
      if (s.kind === "retry") {
        if (this.isCaller(from)) this.call(from);
        return;
      }
      peer = this.newPeer(from);
    }
    const p = peer;
    p.queue = p.queue.then(() => this.apply(from, s)).catch((e) => this.fail(from, e));
  }

  private async apply(from: string, s: RtcSignal) {
    let p = this.peers.get(from);
    if (!p) return;
    if (s.kind === "retry") {
      // Ignore it while our offer is still on its way: that call is the fresh one.
      if (this.isCaller(from) && !(p.state === "connecting" && p.pc.signalingState === "have-local-offer")) this.call(from);
      return;
    }
    if (s.kind === "offer") {
      const current = p.pc.remoteDescription?.sdp;
      // A different connection on their side: start ours again too.
      if (current && fingerprint(current) !== fingerprint(s.sdp)) p = this.newPeer(from);
      if (p.pc.signalingState === "have-local-offer") {
        // Both called at once (shouldn't happen: only one side calls). The caller's offer wins.
        if (this.isCaller(from)) return;
        await p.pc.setLocalDescription({ type: "rollback" });
      }
      await p.pc.setRemoteDescription({ type: "offer", sdp: s.sdp });
      await this.flushIce(p);
      const answer = await p.pc.createAnswer();
      await p.pc.setLocalDescription(answer);
      this.hooks.send(from, { kind: "answer", sdp: p.pc.localDescription?.sdp ?? answer.sdp ?? "" });
    } else if (s.kind === "answer") {
      if (p.pc.signalingState !== "have-local-offer") return; // an old answer
      await p.pc.setRemoteDescription({ type: "answer", sdp: s.sdp });
      await this.flushIce(p);
    } else if (s.kind === "ice") {
      const c: RTCIceCandidateInit = { candidate: s.candidate, sdpMid: s.sdpMid, sdpMLineIndex: s.sdpMLineIndex };
      if (p.pc.remoteDescription) await p.pc.addIceCandidate(c).catch(() => {});
      else p.pendingIce.push(c);
    }
  }

  private async flushIce(p: Peer) {
    const queued = p.pendingIce;
    p.pendingIce = [];
    for (const c of queued) await p.pc.addIceCandidate(c).catch(() => {});
  }

  // ---------- Calling ----------

  /** Start a new connection to `id` and send the offer. */
  private call(id: string) {
    const p = this.newPeer(id);
    p.queue = p.queue.then(() => this.offer(id, p, false)).catch((e) => this.fail(id, e));
  }

  /** Same connection, fresh routes (an ICE restart). */
  private restart(id: string) {
    const p = this.peers.get(id);
    if (!p || this.closed) return;
    if (!this.isCaller(id)) {
      // Only the caller makes offers; ask them.
      this.hooks.send(id, { kind: "retry" });
      return;
    }
    p.queue = p.queue.then(() => this.offer(id, p, true)).catch((e) => this.fail(id, e));
  }

  private async offer(id: string, p: Peer, iceRestart: boolean) {
    if (this.peers.get(id) !== p) return; // replaced meanwhile
    if (p.pc.signalingState !== "stable") {
      if (!iceRestart) return;
      await p.pc.setLocalDescription({ type: "rollback" }).catch(() => {});
    }
    const offer = await p.pc.createOffer({ iceRestart });
    await p.pc.setLocalDescription(offer);
    this.hooks.send(id, { kind: "offer", sdp: p.pc.localDescription?.sdp ?? offer.sdp ?? "" });
  }

  // ---------- Connections ----------

  private newPeer(id: string): Peer {
    this.closePeer(id, false);
    const pc = this.hooks.createConnection(this.ice);
    const peer: Peer = { pc, queue: Promise.resolve(), pendingIce: [], restarts: 0, timer: null, state: "connecting" };
    this.peers.set(id, peer);
    this.hooks.onLink(id, "connecting");

    const mic = this.stream?.getAudioTracks()[0];
    if (mic && this.stream) pc.addTrack(mic, this.stream);
    else pc.addTransceiver("audio", { direction: "recvonly" });

    pc.onicecandidate = (e) => {
      if (this.peers.get(id) !== peer || !e.candidate || !e.candidate.candidate) return;
      this.hooks.send(id, { kind: "ice", candidate: e.candidate.candidate, sdpMid: e.candidate.sdpMid, sdpMLineIndex: e.candidate.sdpMLineIndex });
    };
    pc.ontrack = (e) => {
      if (this.peers.get(id) !== peer) return;
      this.hooks.onAudio(id, e.streams[0] ?? new MediaStream([e.track]));
    };
    const onState = () => {
      if (this.peers.get(id) !== peer) return;
      const st: string = pc.connectionState ?? pc.iceConnectionState;
      if (st === "failed") this.hooks.onError?.(id, new Error(`connection failed (ice ${pc.iceConnectionState}, gathering ${pc.iceGatheringState})`));
      if (st === "connected" || st === "completed") {
        peer.restarts = 0;
        this.clearTimer(peer);
        this.setState(id, "connected");
      } else if (st === "disconnected") {
        // Often comes back by itself (a phone switching networks); restart if it doesn't.
        this.schedule(id, peer, DISCONNECT_GRACE_MS);
      } else if (st === "failed") {
        this.schedule(id, peer, RESTART_WAITS_MS[Math.min(peer.restarts, RESTART_WAITS_MS.length - 1)]);
      }
    };
    pc.onconnectionstatechange = onState;
    pc.oniceconnectionstatechange = onState;
    return peer;
  }

  /** Restart after a wait, unless it recovers first. Gives up after a few tries. */
  private schedule(id: string, peer: Peer, ms: number) {
    if (peer.timer) return;
    peer.timer = this.setT(() => {
      peer.timer = null;
      if (this.peers.get(id) !== peer || this.closed) return;
      const st: string = peer.pc.connectionState ?? peer.pc.iceConnectionState;
      if (st === "connected" || st === "completed") return;
      if (peer.restarts >= RESTART_WAITS_MS.length) {
        this.setState(id, "failed");
        return;
      }
      peer.restarts++;
      this.setState(id, "connecting");
      this.restart(id);
      // If the restart doesn't bring it back, try again.
      this.schedule(id, peer, RESTART_WAITS_MS[Math.min(peer.restarts, RESTART_WAITS_MS.length - 1)] + DISCONNECT_GRACE_MS);
    }, ms);
  }

  private clearTimer(peer: Peer) {
    if (peer.timer) this.clearT(peer.timer);
    peer.timer = null;
  }

  private fail(id: string, e: unknown) {
    this.hooks.onError?.(id, e);
    this.setState(id, "failed");
  }

  private setState(id: string, state: LinkState) {
    const p = this.peers.get(id);
    if (!p || p.state === state) return;
    p.state = state;
    this.hooks.onLink(id, state);
  }

  private closePeer(id: string, notify = true) {
    const p = this.peers.get(id);
    if (!p) return;
    this.clearTimer(p);
    p.pc.onicecandidate = null;
    p.pc.ontrack = null;
    p.pc.onconnectionstatechange = null;
    p.pc.oniceconnectionstatechange = null;
    p.pc.close();
    this.peers.delete(id);
    if (notify) this.hooks.onClosed(id);
  }
}
