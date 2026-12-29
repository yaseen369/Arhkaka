/**
 * Motion and sound for Sudan Estates: a tumbling die, tokens hopping square by
 * square, floating money changes, flashes on bought squares, and a sound for
 * each kind of event. Everything here is just for show; the server decides
 * what happens.
 */
import { useEffect, useRef, useState } from "react";
import type { EstatesEvent, EstatesView } from "../../../shared/types";
import { getBoard } from "../../../content/estates";
import { reducedMotion, sfx } from "../../fx";

/** How long the die tumbles, and how long the token takes for each square (slow enough to follow). */
export const ROLL_MS = 900;
export const HOP_MS = 360;

/** Pip positions on a 3 × 3 grid. */
const PIPS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

export function DieFace({ n, rolling = false }: { n: number; rolling?: boolean }) {
  return (
    <span className={`die${rolling ? " is-rolling" : " is-landed"}`}>
      {Array.from({ length: 9 }, (_, k) => (
        <span key={k} className={PIPS[n]?.includes(k) ? "pip" : ""} />
      ))}
    </span>
  );
}

/** One die that tumbles for a moment whenever a new roll arrives, then lands on the real number. */
export function RollingDie({ n, rollSeq }: { n: number; rollSeq: number }) {
  const [shown, setShown] = useState(n);
  const [rolling, setRolling] = useState(false);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      setShown(n);
      return;
    }
    if (reducedMotion()) {
      setShown(n);
      return;
    }
    sfx.dice();
    setRolling(true);
    const spin = setInterval(() => setShown(1 + Math.floor(Math.random() * 6)), 70);
    const stop = setTimeout(() => {
      clearInterval(spin);
      setShown(n);
      setRolling(false);
    }, ROLL_MS);
    return () => {
      clearInterval(spin);
      clearTimeout(stop);
    };
  }, [rollSeq]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={`dice${!rolling && n === 6 ? " is-double" : ""}`} dir="ltr" aria-label={rolling ? "" : String(n)}>
      <DieFace n={shown} rolling={rolling} />
    </div>
  );
}

/**
 * Where each token is drawn. When a token moves forward a few squares it hops
 * there one square at a time (after the dice land); long jumps (police
 * station, cards going back) go straight there.
 */
export function useHops(g: EstatesView): { at: Record<string, number>; moving: Set<string> } {
  const BOARD_SIZE = getBoard(g.board).length;
  const target = Object.fromEntries(g.order.map((id) => [id, g.players[id].pos]));
  const key = g.order.map((id) => target[id]).join(",");
  const [at, setAt] = useState<Record<string, number>>(target);
  const [moving, setMoving] = useState<Set<string>>(new Set());
  const shown = useRef<Record<string, number>>({ ...target });
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const place = (id: string, sq: number) => {
    shown.current = { ...shown.current, [id]: sq };
    setAt((a) => (a[id] === sq ? a : { ...a, [id]: sq }));
  };
  const setMove = (id: string, on: boolean) =>
    setMoving((m) => {
      if (m.has(id) === on) return m;
      const n = new Set(m);
      if (on) n.add(id);
      else n.delete(id);
      return n;
    });

  useEffect(() => {
    for (const id of g.order) {
      const to = target[id];
      const from = shown.current[id] ?? to;
      if (from === to) continue;
      // Each token walks on its own: a new move for one player never cuts another's walk short.
      const running = timers.current.get(id);
      if (running) clearTimeout(running);
      const steps = (to - from + BOARD_SIZE) % BOARD_SIZE;
      // Long jumps (to the police station, a card sending you back) go straight there.
      if (reducedMotion() || g.players[id].jail > 0 || steps > 12) {
        timers.current.delete(id);
        place(id, to);
        setMove(id, false);
        continue;
      }
      setMove(id, true);
      let s = 0;
      const hop = () => {
        s++;
        place(id, (from + s) % BOARD_SIZE);
        sfx.tick();
        if (s < steps) timers.current.set(id, setTimeout(hop, HOP_MS));
        else {
          timers.current.delete(id);
          setMove(id, false);
        }
      };
      // Wait for the die to land first (or keep going if it was already walking).
      timers.current.set(id, setTimeout(hop, running ? HOP_MS : ROLL_MS));
    }
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(
    () => () => {
      for (const t of timers.current.values()) clearTimeout(t);
    },
    [],
  );

  return { at, moving };
}

/** The last change in each player's cash, for the floating +/− numbers. */
export function useCashChanges(g: EstatesView): Record<string, { n: number; key: number }> {
  const prev = useRef<Record<string, number>>(Object.fromEntries(g.order.map((id) => [id, g.players[id].cash])));
  const [changes, setChanges] = useState<Record<string, { n: number; key: number }>>({});
  const cashKey = g.order.map((id) => g.players[id].cash).join(",");
  useEffect(() => {
    const next: Record<string, { n: number; key: number }> = {};
    for (const id of g.order) {
      const before = prev.current[id];
      const now = g.players[id].cash;
      if (before !== undefined && before !== now) next[id] = { n: now - before, key: Date.now() + Math.random() };
      prev.current[id] = now;
    }
    if (Object.keys(next).length) setChanges((c) => ({ ...c, ...next }));
  }, [cashKey]); // eslint-disable-line react-hooks/exhaustive-deps
  return changes;
}

/** Squares whose owner or houses just changed, for a short flash. */
export function useFreshSquares(g: EstatesView): Set<number> {
  const key = g.owners.map((o, i) => `${o ?? ""}:${g.buildings[i]}`).join("|");
  const prev = useRef(key.split("|"));
  const [fresh, setFresh] = useState<Set<number>>(new Set());
  useEffect(() => {
    const now = key.split("|");
    const changed = new Set<number>();
    now.forEach((v, i) => v !== prev.current[i] && changed.add(i));
    prev.current = now;
    if (!changed.size) return;
    setFresh(changed);
    const id = setTimeout(() => setFresh(new Set()), 1400);
    return () => clearTimeout(id);
  }, [key]);
  return fresh;
}

/** A sound for whatever just happened (the most important event of each update). */
export function useEstatesSounds(g: EstatesView, you: string) {
  const lastSeq = useRef(g.log.at(-1)?.seq ?? 0);
  const latest = g.log.at(-1)?.seq ?? 0;
  useEffect(() => {
    const fresh = g.log.filter((e) => e.seq > lastSeq.current);
    lastSeq.current = latest;
    if (!fresh.length) return;
    const has = (t: EstatesEvent["t"]) => fresh.find((e) => e.t === t);
    // After the dice have landed, so the sounds don't pile up.
    const later = (fn: () => void) => setTimeout(fn, has("roll") ? ROLL_MS + 250 : 0);
    const bankrupt = has("bankrupt");
    const jail = has("jail");
    const rent = has("rent") as Extract<EstatesEvent, { t: "rent" }> | undefined;
    if (bankrupt) later(sfx.boom);
    else if (jail) later(sfx.siren);
    else if (has("debt")) later(sfx.pay);
    else if (rent) later(rent.p === you ? sfx.pay : rent.to === you ? sfx.coin : sfx.pay);
    else if (has("card")) later(sfx.flip);
    else if (has("court"))
      later(() => {
        sfx.gavel();
        sfx.coin();
      });
    else if (has("buy") || has("start")) later(sfx.coin);
    else if (has("build")) sfx.build();
    else if (has("sellplace")) sfx.coin();
    else if (has("leave")) later(sfx.ding);
  }, [latest]); // eslint-disable-line react-hooks/exhaustive-deps
}
