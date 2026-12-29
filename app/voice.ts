/**
 * Voice chat for a room. Everyone who joins the voice chat gets a direct
 * audio connection (WebRTC) to everyone else in it; the room server only
 * passes the set-up messages between phones and keeps the list of who is in
 * the chat (RoomView.voice). Audio never goes through our server.
 *
 * The connections themselves are handled by VoiceMesh (voiceMesh.ts); this
 * hook adds the microphone, playing other people's audio, the speaking
 * lights, and the buttons' state.
 *
 * ICE servers come from /api/turn: STUN only, or Cloudflare's TURN relay
 * when the TURN key secrets are set (needed on most mobile networks).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { ClientMsg, RoomView, ServerMsg } from "../shared/types";
import { VoiceMesh, type LinkState } from "./voiceMesh";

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
  links: Record<string, LinkState>;
  /** The site has a relay for phones that can't reach each other directly. */
  relay: boolean;
  /** The browser blocked playing sound until the next tap. */
  needsTap: boolean;
  join: () => Promise<void>;
  leave: () => void;
  toggleMute: () => void;
  toggleSilence: (id: string) => void;
  /** Try failed connections again, and start any sound the browser held back. */
  retry: () => void;
  /** Play a short beep, to check the phone's speaker and volume. */
  testSound: () => void;
  /** The last few things that went wrong, for the details line in the voice sheet. */
  problems: string[];
}

/** Sound level (RMS) that counts as talking, and how long the light stays on after it. */
const SPEAK_LEVEL = 0.012;
const SPEAK_HOLD_MS = 450;
/** The same for other people, from the connection's own level (0 to 1). */
const REMOTE_SPEAK_LEVEL = 0.02;
const STUN_ONLY: RTCConfiguration = { iceServers: [{ urls: ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"] }] };

async function fetchIce(): Promise<RTCConfiguration> {
  try {
    const r = await fetch("/api/turn", { cache: "no-store" });
    if (r.ok) return (await r.json()) as RTCConfiguration;
  } catch {
    /* fall through */
  }
  return STUN_ONLY;
}

const hasRelay = (c: RTCConfiguration) =>
  (c.iceServers ?? []).some((s) => (Array.isArray(s.urls) ? s.urls : [s.urls]).some((u) => /^turns?:/.test(u)));

function level(analyser: AnalyserNode, buf: Uint8Array<ArrayBuffer>): number {
  analyser.getByteTimeDomainData(buf);
  let sum = 0;
  for (let i = 0; i < buf.length; i++) {
    const v = (buf[i] - 128) / 128;
    sum += v * v;
  }
  return Math.sqrt(sum / buf.length);
}

const MIC: MediaStreamConstraints = {
  audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  video: false,
};

export function useVoice(state: RoomView | null, send: (m: ClientMsg) => void, listen: (fn: (m: ServerMsg) => void) => () => void): Voice {
  const supported = typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof RTCPeerConnection !== "undefined";
  const [joined, setJoined] = useState(false);
  const [joining, setJoining] = useState(false);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState<VoiceError>(null);
  const [speaking, setSpeaking] = useState<Set<string>>(new Set());
  const [silenced, setSilenced] = useState<Set<string>>(new Set());
  const [links, setLinks] = useState<Record<string, LinkState>>({});
  const [relay, setRelay] = useState(true);
  const [needsTap, setNeedsTap] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const note = useCallback((what: string) => {
    console.warn("[voice]", what);
    setProblems((p) => [...p.slice(-4), `${new Date().toLocaleTimeString()} ${what}`]);
  }, []);

  const me = state?.you ?? "";
  const meRef = useRef(me);
  meRef.current = me;
  const sendRef = useRef(send);
  sendRef.current = send;
  const stream = useRef<MediaStream | null>(null);
  const mesh = useRef<VoiceMesh | null>(null);
  const audios = useRef(new Map<string, HTMLAudioElement>());
  const audioCtx = useRef<AudioContext | null>(null);
  const myAnalyser = useRef<AnalyserNode | null>(null);
  const joinedRef = useRef(false);
  const mutedRef = useRef(false);
  mutedRef.current = muted;
  const silencedRef = useRef(silenced);
  silencedRef.current = silenced;
  const lastAnnounce = useRef(0);

  const play = useCallback(
    (audio: HTMLAudioElement) => {
      let p: Promise<void> | undefined;
      try {
        p = audio.play();
      } catch (e) {
        note(`play: ${(e as Error)?.name ?? e}`);
        return;
      }
      p?.then(
        () => setNeedsTap(false),
        (e: Error) => {
          if (e?.name === "AbortError") return; // a newer play() took over
          if (e?.name !== "NotAllowedError") note(`play: ${e?.name}: ${e?.message}`);
          setNeedsTap(true);
        },
      );
    },
    [note],
  );

  const onAudio = useCallback(
    (id: string, remote: MediaStream) => {
      let audio = audios.current.get(id);
      if (!audio) {
        audio = document.createElement("audio");
        audio.autoplay = true;
        audio.setAttribute("playsinline", "");
        audio.setAttribute("aria-hidden", "true");
        // Kept in the page but out of sight: some browsers won't play an element that isn't rendered.
        audio.style.cssText = "position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;bottom:0;left:0";
        document.body.appendChild(audio);
        audios.current.set(id, audio);
      }
      audio.muted = silencedRef.current.has(id);
      audio.volume = 1;
      if (audio.srcObject !== remote) audio.srcObject = remote;
      const el = audio;
      // Their sound can arrive a moment after the connection: start playing again when it does.
      for (const track of remote.getAudioTracks()) track.addEventListener("unmute", () => play(el));
      play(audio);
      // Note: the incoming sound is NOT routed through the page's sound engine
      // (Web Audio). On iPhones and Safari that silences the audio element, which
      // was why people could talk but nobody heard them. Speaking lights read
      // the level from the connection instead (VoiceMesh.levels).
    },
    [play],
  );

  const onClosed = useCallback((id: string) => {
    const audio = audios.current.get(id);
    if (audio) {
      audio.srcObject = null;
      audio.remove();
    }
    audios.current.delete(id);
    setLinks((l) => {
      if (!(id in l)) return l;
      const n = { ...l };
      delete n[id];
      return n;
    });
  }, []);

  const connectMyAnalyser = useCallback((mic: MediaStream) => {
    const ctx = audioCtx.current;
    if (!ctx) return;
    try {
      const a = ctx.createAnalyser();
      a.fftSize = 512;
      ctx.createMediaStreamSource(mic).connect(a);
      myAnalyser.current = a;
    } catch {
      /* no speaking light for yourself */
    }
  }, []);

  // Set-up messages from other phones.
  useEffect(
    () =>
      listen((msg) => {
        if (msg.type === "rtc" && joinedRef.current) mesh.current?.handle(msg.from, msg.signal);
      }),
    [listen],
  );

  // Keep the calls in step with who is in the voice chat.
  const voiceKey = (state?.voice ?? []).map((v) => v.id).sort().join(",");
  useEffect(() => {
    if (!joined || !state || !mesh.current) return;
    const members = state.voice.map((v) => v.id);
    if (!members.includes(me)) {
      // The room forgot us (we were away too long): join again. The calls
      // pick up when the room lists us again.
      if (Date.now() - lastAnnounce.current > 1500) {
        lastAnnounce.current = Date.now();
        send({ type: "voice", on: true, muted: mutedRef.current });
      }
      return;
    }
    mesh.current.sync(members);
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
      for (const [id, lvl] of mesh.current?.levels() ?? []) if (lvl > REMOTE_SPEAK_LEVEL) lastLoud.set(id, t);
      const now = new Set([...lastLoud].filter(([, at]) => t - at < SPEAK_HOLD_MS).map(([id]) => id));
      setSpeaking((prev) => (prev.size === now.size && [...now].every((x) => prev.has(x)) ? prev : now));
    }, 100);
    return () => clearInterval(tick);
  }, [joined]);

  // Phones stop the microphone when the page goes to the background (or a
  // call comes in). When the page is back, get a fresh one and keep going.
  useEffect(() => {
    if (!joined) return;
    const onVisible = async () => {
      if (document.visibilityState !== "visible" || !joinedRef.current) return;
      void audioCtx.current?.resume();
      for (const a of audios.current.values()) if (a.paused) play(a);
      const track = stream.current?.getAudioTracks()[0];
      if (track && track.readyState === "live") return;
      try {
        const mic = await navigator.mediaDevices.getUserMedia(MIC);
        if (!joinedRef.current) {
          for (const t of mic.getTracks()) t.stop();
          return;
        }
        for (const t of mic.getAudioTracks()) t.enabled = !mutedRef.current;
        stream.current = mic;
        await mesh.current?.replaceMic(mic);
        connectMyAnalyser(mic);
      } catch {
        /* keep listening even without a microphone */
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [joined, play, connectMyAnalyser]);

  const stopAll = useCallback(() => {
    mesh.current?.close();
    mesh.current = null;
    for (const id of [...audios.current.keys()]) onClosed(id);
    for (const t of stream.current?.getTracks() ?? []) t.stop();
    stream.current = null;
    myAnalyser.current = null;
    audioCtx.current?.close().catch(() => {});
    audioCtx.current = null;
    joinedRef.current = false;
    setJoined(false);
    setNeedsTap(false);
    setSpeaking(new Set());
    setLinks({});
  }, [onClosed]);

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
      const [mic, ice] = await Promise.all([navigator.mediaDevices.getUserMedia(MIC), fetchIce()]);
      stream.current = mic;
      audioCtx.current = ctx;
      void ctx?.resume();
      connectMyAnalyser(mic);
      for (const t of mic.getAudioTracks()) t.enabled = true;
      setRelay(hasRelay(ice));
      mesh.current = new VoiceMesh(meRef.current, ice, mic, {
        createConnection: (c) => new RTCPeerConnection(c),
        send: (to, signal) => sendRef.current({ type: "rtc", to, signal }),
        onAudio,
        onClosed,
        onLink: (id, st) => setLinks((l) => (l[id] === st ? l : { ...l, [id]: st })),
        onError: (id, e) => note(`${id.slice(0, 4)}: ${(e as Error)?.message ?? String(e)}`),
      });
      setMuted(false);
      joinedRef.current = true;
      setJoined(true);
      lastAnnounce.current = Date.now();
      sendRef.current({ type: "voice", on: true, muted: false });
    } catch (e) {
      ctx?.close().catch(() => {});
      const name = (e as { name?: string })?.name;
      note(`join: ${name}: ${(e as Error)?.message ?? ""}`);
      setError(name === "NotFoundError" || name === "OverconstrainedError" ? "nomic" : "denied");
    } finally {
      setJoining(false);
    }
  }, [joining, supported, onAudio, onClosed, connectMyAnalyser, note]);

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
      const a = audios.current.get(id);
      if (a) a.muted = n.has(id);
      return n;
    });
  }, []);

  const retry = useCallback(() => {
    void audioCtx.current?.resume();
    for (const a of audios.current.values()) play(a);
    mesh.current?.retry();
  }, [play]);

  const testSound = useCallback(() => {
    let ctx = audioCtx.current;
    try {
      if (!ctx) {
        const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        ctx = new Ctx();
      }
      void ctx.resume();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 660;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.5);
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.55);
      if (ctx !== audioCtx.current) setTimeout(() => ctx?.close().catch(() => {}), 800);
    } catch {
      /* no sound engine */
    }
    for (const a of audios.current.values()) play(a);
  }, [play]);

  // The browser held the sound back: the next tap anywhere starts it.
  useEffect(() => {
    if (!needsTap) return;
    const onTap = () => {
      void audioCtx.current?.resume();
      for (const a of audios.current.values()) play(a);
    };
    window.addEventListener("pointerdown", onTap, { once: true });
    return () => window.removeEventListener("pointerdown", onTap);
  }, [needsTap, play]);

  // Leaving the room ends the voice chat too.
  const code = state?.code ?? null;
  useEffect(() => {
    if (!code && joinedRef.current) stopAll();
  }, [code, stopAll]);
  useEffect(() => () => stopAll(), [stopAll]);

  return { supported, joined, joining, muted, error, speaking, silenced, links, relay, needsTap, join, leave, toggleMute, toggleSilence, retry, testSound, problems };
}
