/**
 * Keeps the screen on while you're in a room, so phones don't lock in the
 * middle of a round. Browsers drop the lock when the page is hidden, so it's
 * asked for again when the page comes back. Does nothing where unsupported.
 */
import { useEffect } from "react";

type Sentinel = { release: () => Promise<void>; released?: boolean };
type WakeLockApi = { request: (type: "screen") => Promise<Sentinel> };

export function useWakeLock(active: boolean) {
  useEffect(() => {
    const api = (navigator as unknown as { wakeLock?: WakeLockApi }).wakeLock;
    if (!active || !api) return;
    let lock: Sentinel | null = null;
    let stopped = false;
    const take = async () => {
      if (stopped || document.visibilityState !== "visible" || (lock && !lock.released)) return;
      try {
        lock = await api.request("screen");
        if (stopped) void lock.release().catch(() => {});
      } catch {
        /* battery saver or not allowed: the phone just behaves as usual */
      }
    };
    void take();
    document.addEventListener("visibilitychange", take);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", take);
      void lock?.release().catch(() => {});
    };
  }, [active]);
}
