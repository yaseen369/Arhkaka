/**
 * Motion and sound for Sudan Estates: tumbling dice, tokens hopping square by
 * square, floating money changes, flashes on bought squares, and a sound for
 * each kind of event. Everything here is just for show; the server decides
 * what happens.
 */
import { useEffect, useRef, useState } from "react";
import type { EstatesEvent, EstatesView } from "../../../shared/types";
import { confetti, reducedMotion, sfx } from "../../fx";

const ROLL_MS = 650;
const HOP_MS = 150;
const BOARD_SIZE = 40;

/** Pip positions on a 3 × 3 grid. */
const PIPS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

function Face({ n, rolling }: { n: number; rolling: boolean }) {
  return (
    <span className={`die${rolling ? " is-rolling" : " is-landed"}`}>
      {Array.from({ length: 9 }, (_, k) => (
        <span key={k} className={PIPS[n]?.includes(k) ? "pip" : ""} />
      ))}
    </span>
  );
}

/** Two dice that tumble for a moment whenever a new roll arrives, then land on the real numbers. */
export function RollingDice({ dice, rollSeq }: { dice: [number, number]; rollSeq: number }) {
  const [shown, setShown] = useState<[number, number]>(dice);
  const [rolling, setRolling] = useState(false);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      setShown(dice);
      return;
    }
    if (reducedMotion()) {
      setShown(dice);
      return;
    }
    sfx.dice();
    setRolling(true);
    const spin = setInterval(() => setShown([1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)]), 70);
    const stop = setTimeout(() => {
      clearInterval(spin);
      setShown(dice);
      setRolling(false);
    }, ROLL_MS);
    return () => {
      clearInterval(spin);
      clearTimeout(stop);
    };
  }, [rollSeq]); // eslint-disable-line react-hooks/exhaustive-deps

  const double = !rolling && dice[0] === dice[1];
  return (
    <div className={`dice${double ? " is-double" : ""}`} dir="ltr" aria-label={rolling ? "" : `${dice[0]} ${dice[1]}`}>
      <Face n={shown[0]} rolling={rolling} />
      <Face n={shown[1]} rolling={rolling} />
    </div>
  );
}

/**
 * Where each token is drawn. When a token moves forward a few squares it hops
 * there one square at a time (after the dice land); long jumps (police
 * station, cards going back) go straight there.
 */
export function useHops(g: EstatesView): { at: Record<string, number>; moving: Set<string> } {
  const target = Object.fromEntries(g.order.map((id) => [id, g.players[id].pos]));
  const key = g.order.map((id) => target[id]).join(",");
  const [at, setAt] = useState<Record<string, number>>(target);
  const [moving, setMoving] = useState<Set<string>>(new Set());
  const shown = useRef(at);
  shown.current = at;

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    for (const id of g.order) {
      const from = shown.current[id] ?? target[id];
      const to = target[id];
      if (from === to) continue;
      const steps = (to - from + BOARD_SIZE) % BOARD_SIZE;
      const jailed = g.players[id].jail > 0;
      if (reducedMotion() || jailed || steps > 12) {
        setAt((a) => ({ ...a, [id]: to }));
        continue;
      }
      // Wait for the dice to land, then hop.
      setMoving((m) => new Set(m).add(id));
      for (let s = 1; s <= steps; s++) {
        timers.push(
          setTimeout(
            () => {
              setAt((a) => ({ ...a, [id]: (from + s) % BOARD_SIZE }));
              sfx.tick();
              if (s === steps)
                setMoving((m) => {
                  const n = new Set(m);
                  n.delete(id);
                  return n;
                });
            },
            ROLL_MS + s * HOP_MS,
          ),
        );
      }
    }
    return () => {
      timers.forEach(clearTimeout);
      // If interrupted (a new move arrived), jump to where things really are.
      shown.current = target;
      setAt(target);
      setMoving(new Set());
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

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
  const key = g.owners.map((o, i) => `${o ?? ""}:${g.houses[i]}`).join("|");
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
    const pot = has("pot");
    const rent = has("rent") as Extract<EstatesEvent, { t: "rent" }> | undefined;
    if (bankrupt) later(sfx.boom);
    else if (jail) later(sfx.siren);
    else if (pot) {
      later(() => {
        sfx.coin();
        if (pot.p === you) confetti(0.5);
      });
    } else if (rent) later(rent.p === you ? sfx.pay : rent.to === you ? sfx.coin : sfx.pay);
    else if (has("card")) later(sfx.flip);
    else if (has("court")) later(() => {
      sfx.gavel();
      sfx.coin();
    });
    else if (has("buy") || has("start")) later(sfx.coin);
    else if (has("build")) sfx.build();
    else if (has("sell") || has("mortgage")) sfx.pay();
    else if (has("unmortgage")) sfx.coin();
    else if (has("leave")) later(sfx.ding);
  }, [latest]); // eslint-disable-line react-hooks/exhaustive-deps
}
