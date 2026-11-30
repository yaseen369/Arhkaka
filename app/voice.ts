/**
 * Voice chat for a room. Everyone who joins the voice chat gets a direct
 * audio connection (WebRTC) to everyone else in it; the room server only
 * passes the set-up messages between phones and keeps the list of who is in
 * the chat (RoomView.voice). Audio never goes through our server.
 *
 * To avoid both sides calling each other at once, the player with the
 * smaller id always makes the call (the offer).
 *
 * ICE servers come from /api/turn: STUN only, or Cloudflare's TURN relay
 * when the TURN key secrets are set (needed on most mobile networks).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { ClientMsg, RoomView, RtcSignal, ServerMsg } from "../shared/types";

export type VoiceError = "denied" | "unsupported" | "nomic" | null;

export interface Voice {
  /** The browser can do voice (needs https, or localhost). */
  supported: boolean;
  joined: boolean;
  joining: boolean;
  muted: boolean;
  error: VoiceError;
  /** Players talking right now (including you). */
  speaking: Set<string>;
  /** Players you turned down on your own phone. */
  silenced: Set<string>;
  /** Connection to each other player: "connecting", "connected" or "failed". */
  links: Record<string, "connecting" | "connected" | "failed">;
  join: () => Promise<void>;
  leave: () => void;
  toggleMute: () => void;
  toggleSilence: (id: string) => void;
}

interface Peer {
  pc: RTCPeerConnection;
  audio: HTMLAudioElement;
  analyser: AnalyserNode | null;
}

/** Sound level (RMS) that counts as talking, and how long the light stays on after it. */
const SPEAK_LEVEL = 0.012;
const SPEAK_HOLD_MS = 450;

async function fetchIce(): Promise<RTCConfiguration> {
  try {
    const r = await fetch("/api/turn", { cache: "no-store" });
    if (r.ok) return (await r.json()) as RTCConfiguration;
  } catch {
    /* fall through */
  }
  return { iceServers: [{ urls: ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"] }] };
}

function level(analyser: AnalyserNode, buf: Uint8Array<ArrayBuffer>): number {
  analyser.getByteTimeDomainData(buf);
  let sum = 0;
  for (let i = 0; i < buf.length; i++) {
    const v = (buf[i] - 128) / 128;
    sum += v * v;
  }
  return Math.sqrt(sum / buf.length);
}

export function useVoice(state: RoomView | null, send: (m: ClientMsg) => void, listen: (fn: (m: ServerMsg) => void) => () => void): Voice {
  const supported = typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof RTCPeerConnection !== "undefined";
  const [joined, setJoined] = useState(false);
  const [joining, setJoining] = useState(false);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState<VoiceError>(null);
  const [speaking, setSpeaking] = useState<Set<string>>(new Set());
  const [silenced, setSilenced] = useState<Set<string>>(new Set());
  const [links, setLinks] = useState<Record<string, "connecting" | "connected" | "failed">>({});

  const me = state?.you ?? "";
  const meRef = useRef(me);
  meRef.current = me;
  const sendRef = useRef(send);
  sendRef.current = send;
  const stream = useRef<MediaStream | null>(null);
  const ice = useRef<RTCConfiguration>({});
  const peers = useRef(new Map<string, Peer>());
  const pendingIce = useRef(new Map<string, RTCIceCandidateInit[]>());
  const audioCtx = useRef<AudioContext | null>(null);
  const myAnalyser = useRef<AnalyserNode | null>(null);
  const joinedRef = useRef(false);
  const mutedRef = useRef(false);
  mutedRef.current = muted;
  const silencedRef = useRef(silenced);
  silencedRef.current = silenced;
  const lastAnnounce = useRef(0);

  const setLink = (id: string, v: "connecting" | "connected" | "failed" | null) =>
    setLinks((l) => {
      const n = { ...l };
      if (v) n[id] = v;
      else delete n[id];
      return n;
    });

  const signal = (to: string, s: RtcSignal) => sendRef.current({ type: "rtc", to, signal: s });

  const closePeer = useCallback((id: string) => {
    const p = peers.current.get(id);
    if (!p) return;
    p.pc.onicecandidate = null;
    p.pc.ontrack = null;
    p.pc.onconnectionstatechange = null;
    p.pc.close();
    p.audio.srcObject = null;
    p.audio.remove();
    peers.current.delete(id);
    pendingIce.current.delete(id);
    setLink(id, null);
  }, []);

  const createPeer = useCallback((id: string): Peer => {
    closePeer(id);
    const pc = new RTCPeerConnection(ice.current);
    const audio = document.createElement("audio");
    audio.autoplay = true;
    audio.setAttribute("playsinline", "");
    audio.muted = silencedRef.current.has(id);
    audio.style.display = "none";
    document.body.appendChild(audio);
    const peer: Peer = { pc, audio, analyser: null };
    peers.current.set(id, peer);
    setLink(id, "connecting");

    for (const track of stream.current?.getTracks() ?? []) pc.addTrack(track, stream.current!);
    pc.onicecandidate = (e) => {
      if (e.candidate) signal(id, { kind: "ice", candidate: e.candidate.candidate, sdpMid: e.candidate.sdpMid, sdpMLineIndex: e.candidate.sdpMLineIndex });
    };
    pc.ontrack = (e) => {
      const remote = e.streams[0] ?? new MediaStream([e.track]);
      audio.srcObject = remote;
      audio.play().catch(() => {});
      const ctx = audioCtx.current;
      if (ctx && !peer.analyser) {
        try {
          const a = ctx.createAnalyser();
          a.fftSize = 512;
          ctx.createMediaStreamSource(remote).connect(a);
          peer.analyser = a;
        } catch {
          /* speaking light only */
        }
      }
    };
    pc.onconnectionstatechange = () => {
      const st = pc.connectionState;
      if (st === "connected") setLink(id, "connected");
      else if (st === "failed") {
        setLink(id, "failed");
        // Try again with fresh routes (the caller restarts).
        if (meRef.current < id) void call(id, true);
      } else if (st === "connecting" || st === "new") setLink(id, "connecting");
    };
    return peer;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const flushIce = async (id: string, pc: RTCPeerConnection) => {
    const queued = pendingIce.current.get(id) ?? [];
    pendingIce.current.delete(id);
    for (const c of queued) await pc.addIceCandidate(c).catch(() => {});
  };

  /** Make the call (offer) to another player. */
  const call = async (id: string, restart = false) => {
    // A fresh call starts a new connection; a restart keeps the one we have.
    const peer = restart ? (peers.current.get(id) ?? createPeer(id)) : createPeer(id);
    try {
      const offer = await peer.pc.createOffer({ iceRestart: restart });
      await peer.pc.setLocalDescription(offer);
      signal(id, { kind: "offer", sdp: offer.sdp ?? "" });
    } catch {
      setLink(id, "failed");
    }
  };

  // Set-up messages from other phones.
  useEffect(
    () =>
      listen(async (msg) => {
        if (msg.type !== "rtc" || !joinedRef.current) return;
        const { from, signal: s } = msg;
        try {
          if (s.kind === "offer") {
            const peer = peers.current.get(from) ?? createPeer(from);
            await peer.pc.setRemoteDescription({ type: "offer", sdp: s.sdp });
            await flushIce(from, peer.pc);
            const answer = await peer.pc.createAnswer();
            await peer.pc.setLocalDescription(answer);
            signal(from, { kind: "answer", sdp: answer.sdp ?? "" });
          } else if (s.kind === "answer") {
            const peer = peers.current.get(from);
            if (peer && peer.pc.signalingState === "have-local-offer") {
              await peer.pc.setRemoteDescription({ type: "answer", sdp: s.sdp });
              await flushIce(from, peer.pc);
            }
          } else if (s.kind === "ice") {
            const c: RTCIceCandidateInit = { candidate: s.candidate, sdpMid: s.sdpMid, sdpMLineIndex: s.sdpMLineIndex };
            const peer = peers.current.get(from);
            if (peer?.pc.remoteDescription) await peer.pc.addIceCandidate(c).catch(() => {});
            else pendingIce.current.set(from, [...(pendingIce.current.get(from) ?? []), c]);
          }
        } catch {
          setLink(from, "failed");
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [listen],
  );

  // Keep the calls in step with who is in the voice chat.
  const voiceKey = (state?.voice ?? []).map((v) => v.id).sort().join(",");
  useEffect(() => {
    if (!joined || !state) return;
    const members = new Set(state.voice.map((v) => v.id));
    if (!members.has(me)) {
      // The server lost us (the phone reconnected): join again.
      for (const id of [...peers.current.keys()]) closePeer(id);
      if (Date.now() - lastAnnounce.current > 1500) {
        lastAnnounce.current = Date.now();
        send({ type: "voice", on: true, muted: mutedRef.current });
      }
      return;
    }
    for (const id of [...peers.current.keys()]) if (!members.has(id)) closePeer(id);
    for (const id of members) if (id !== me && !peers.current.has(id) && me < id) void call(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceKey, joined, me]);

  // Who is speaking: check the sound level a few times a second.
  useEffect(() => {
    if (!joined) return;
    const buf = new Uint8Array(new ArrayBuffer(512));
    const lastLoud = new Map<string, number>();
    const tick = setInterval(() => {
      const t = Date.now();
      if (myAnalyser.current && !mutedRef.current && level(myAnalyser.current, buf) > SPEAK_LEVEL) lastLoud.set(meRef.current, t);
      for (const [id, p] of peers.current) if (p.analyser && level(p.analyser, buf) > SPEAK_LEVEL) lastLoud.set(id, t);
      const now = new Set([...lastLoud].filter(([, at]) => t - at < SPEAK_HOLD_MS).map(([id]) => id));
      setSpeaking((prev) => (prev.size === now.size && [...now].every((x) => prev.has(x)) ? prev : now));
    }, 100);
    return () => clearInterval(tick);
  }, [joined]);

  const stopAll = useCallback(() => {
    for (const id of [...peers.current.keys()]) closePeer(id);
    for (const t of stream.current?.getTracks() ?? []) t.stop();
    stream.current = null;
    myAnalyser.current = null;
    audioCtx.current?.close().catch(() => {});
    audioCtx.current = null;
    joinedRef.current = false;
    setJoined(false);
    setSpeaking(new Set());
    setLinks({});
  }, [closePeer]);

  const join = useCallback(async () => {
    if (joinedRef.current || joining) return;
    if (!supported) {
      setError("unsupported");
      return;
    }
    setJoining(true);
    setError(null);
    // Start the sound engine now, during the tap: phones only allow it then.
    let ctx: AudioContext | null = null;
    try {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctx = new Ctx();
      void ctx.resume();
    } catch {
      ctx = null;
    }
    try {
      const mic = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false,
      });
      stream.current = mic;
      if (ctx) {
        try {
          void ctx.resume();
          const a = ctx.createAnalyser();
          a.fftSize = 512;
          ctx.createMediaStreamSource(mic).connect(a);
          audioCtx.current = ctx;
          myAnalyser.current = a;
        } catch {
          /* no speaking lights, voice still works */
        }
      }
      ice.current = await fetchIce();
      for (const t of mic.getAudioTracks()) t.enabled = true;
      setMuted(false);
      joinedRef.current = true;
      setJoined(true);
      lastAnnounce.current = Date.now();
      sendRef.current({ type: "voice", on: true, muted: false });
    } catch (e) {
      ctx?.close().catch(() => {});
      const name = (e as { name?: string })?.name;
      setError(name === "NotFoundError" || name === "OverconstrainedError" ? "nomic" : "denied");
    } finally {
      setJoining(false);
    }
  }, [joining, supported]);

  const leave = useCallback(() => {
    if (!joinedRef.current) return;
    stopAll();
    sendRef.current({ type: "voice", on: false });
  }, [stopAll]);

  const toggleMute = useCallback(() => {
    const next = !mutedRef.current;
    for (const t of stream.current?.getAudioTracks() ?? []) t.enabled = !next;
    setMuted(next);
    if (joinedRef.current) sendRef.current({ type: "voice", on: true, muted: next });
  }, []);

  const toggleSilence = useCallback((id: string) => {
    setSilenced((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      const p = peers.current.get(id);
      if (p) p.audio.muted = n.has(id);
      return n;
    });
  }, []);

  // Leaving the room ends the voice chat too.
  const code = state?.code ?? null;
  useEffect(() => {
    if (!code && joinedRef.current) stopAll();
  }, [code, stopAll]);
  useEffect(() => () => stopAll(), [stopAll]);

  return { supported, joined, joining, muted, error, speaking, silenced, links, join, leave, toggleMute, toggleSilence };
}
