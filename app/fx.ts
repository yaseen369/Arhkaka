/**
 * Sound effects and vibration. Every sound is made on the phone with the Web
 * Audio API (no sound files to download). Players can mute from the top bar;
 * the choice is remembered on the phone.
 *
 * Browsers only allow sound after the player has tapped something, so the
 * audio starts on the first tap anywhere on the page.
 */
import { useEffect, useRef, useSyncExternalStore } from "react";

const KEY = "sahra.sound";
let muted = (() => {
  try {
    return localStorage.getItem(KEY) === "off";
  } catch {
    return false;
  }
})();
const listeners = new Set<() => void>();

export function setMuted(m: boolean) {
  muted = m;
  try {
    localStorage.setItem(KEY, m ? "off" : "on");
  } catch {
    /* private mode: remember for this visit only */
  }
  listeners.forEach((fn) => fn());
}

/** True when sound is off. Re-renders the caller when it changes. */
export function useMuted(): boolean {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => muted,
  );
}

/** The player asked their phone for less motion: keep effects calm. */
export const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (muted || typeof window === "undefined") return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

/** Unlock audio on the first tap (browsers block sound until then). */
export function unlockAudio() {
  const ac = audio();
  if (ac && ac.state === "suspended") void ac.resume();
}

function tone(freq: number, dur: number, opts: { type?: OscillatorType; vol?: number; to?: number; at?: number } = {}) {
  const ac = audio();
  if (!ac) return;
  const t0 = ac.currentTime + (opts.at ?? 0);
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = opts.type ?? "sine";
  osc.frequency.setValueAtTime(freq, t0);
  if (opts.to) osc.frequency.exponentialRampToValueAtTime(opts.to, t0 + dur);
  const vol = opts.vol ?? 0.1;
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur: number, opts: { vol?: number; at?: number; filter?: BiquadFilterType; freq?: number; to?: number } = {}) {
  const ac = audio();
  if (!ac) return;
  const t0 = ac.currentTime + (opts.at ?? 0);
  const buffer = ac.createBuffer(1, Math.max(1, Math.floor(ac.sampleRate * dur)), ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = opts.filter ?? "bandpass";
  filter.frequency.setValueAtTime(opts.freq ?? 1200, t0);
  if (opts.to) filter.frequency.exponentialRampToValueAtTime(opts.to, t0 + dur);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(opts.vol ?? 0.08, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(gain).connect(ac.destination);
  src.start(t0);
}

function vibrate(pattern: number | number[]) {
  if (muted) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* not supported (iPhone): fine */
  }
}

/** The sound library. Each one is short and quiet; none of them loop. */
export const sfx = {
  tap: () => tone(520, 0.05, { type: "sine", vol: 0.035 }),
  pop: () => tone(620, 0.09, { type: "triangle", vol: 0.07, to: 990 }),
  whoosh: () => noise(0.28, { vol: 0.05, freq: 500, to: 2600 }),
  tick: () => tone(1250, 0.035, { type: "square", vol: 0.025 }),
  ding: () => {
    tone(880, 0.22, { type: "sine", vol: 0.1 });
    tone(1320, 0.3, { type: "sine", vol: 0.07, at: 0.07 });
  },
  buzz: () => {
    tone(150, 0.28, { type: "sawtooth", vol: 0.06 });
    vibrate(120);
  },
  coin: () => {
    tone(988, 0.08, { type: "square", vol: 0.04 });
    tone(1319, 0.18, { type: "square", vol: 0.04, at: 0.07 });
  },
  pay: () => tone(660, 0.18, { type: "triangle", vol: 0.06, to: 330 }),
  flip: () => noise(0.09, { vol: 0.06, filter: "highpass", freq: 2500 }),
  dice: () => {
    for (let i = 0; i < 7; i++) noise(0.04, { vol: 0.09, filter: "highpass", freq: 1800 + Math.random() * 1500, at: i * 0.07 + Math.random() * 0.03 });
    vibrate([15, 40, 15, 40, 15]);
  },
  yourTurn: () => {
    [523, 659, 784].forEach((f, i) => tone(f, 0.18, { type: "triangle", vol: 0.08, at: i * 0.09 }));
    vibrate([60, 60, 60]);
  },
  fanfare: () => {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, i === 3 ? 0.5 : 0.16, { type: "triangle", vol: 0.09, at: i * 0.12 }));
    tone(1319, 0.6, { type: "sine", vol: 0.05, at: 0.36 });
    vibrate([40, 50, 40, 50, 120]);
  },
  boom: () => {
    noise(0.9, { vol: 0.25, filter: "lowpass", freq: 900, to: 80 });
    tone(90, 0.7, { type: "sine", vol: 0.2, to: 30 });
    vibrate([200, 60, 120]);
  },
  siren: () => {
    [0, 0.25, 0.5].forEach((at, i) => tone(i % 2 ? 560 : 760, 0.22, { type: "square", vol: 0.035, at }));
    vibrate([80, 80, 80]);
  },
  gavel: () => {
    tone(180, 0.09, { type: "square", vol: 0.07, to: 90 });
    tone(180, 0.09, { type: "square", vol: 0.07, to: 90, at: 0.16 });
    vibrate([30, 120, 30]);
  },
  build: () => {
    tone(392, 0.07, { type: "square", vol: 0.04 });
    tone(523, 0.12, { type: "square", vol: 0.04, at: 0.08 });
  },
};

/** Run `fn` when `value` changes (not on the first render). For one-off effects like a sound. */
export function useChange<T>(value: T, fn: (value: T, previous: T) => void) {
  const prev = useRef(value);
  useEffect(() => {
    if (Object.is(prev.current, value)) return;
    const before = prev.current;
    prev.current = value;
    fn(value, before);
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Throw confetti across the screen (see Confetti.tsx). Bigger power, more confetti. */
export function confetti(power = 1) {
  if (reducedMotion()) return;
  window.dispatchEvent(new CustomEvent("sahra:confetti", { detail: { power } }));
}
