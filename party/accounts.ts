/**
 * Accounts on the room server: checks who a signed-in player is, and saves
 * each finished round to their account. Results are written with the secret
 * key, so players can't give themselves points.
 */
import { SUPABASE, accountsEnabled } from "../shared/accounts";
import type { GameView, TeamId } from "../shared/types";

/** The Supabase user id behind an access token, or null if it isn't valid. */
export async function verifyToken(token: string, fetcher: typeof fetch = fetch): Promise<string | null> {
  if (!accountsEnabled() || !token || token.length > 4000) return null;
  try {
    const res = await fetcher(`${SUPABASE.url}/auth/v1/user`, {
      headers: { apikey: SUPABASE.publishableKey, Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const user = (await res.json()) as { id?: unknown };
    return typeof user.id === "string" ? user.id : null;
  } catch {
    return null;
  }
}

export interface ResultRow {
  user_id: string;
  game: string;
  points: number;
  won: boolean;
  room: string;
  played_at: string;
}

/** Save rows to game_results with the secret key. */
export async function saveResults(rows: ResultRow[], secretKey: string, fetcher: typeof fetch = fetch): Promise<boolean> {
  if (!accountsEnabled() || !secretKey || !rows.length) return false;
  const headers: Record<string, string> = {
    apikey: secretKey,
    "Content-Type": "application/json",
    Prefer: "return=minimal",
  };
  // Old-style service_role keys are JWTs and also go in Authorization; new sb_secret_ keys must not.
  if (secretKey.startsWith("eyJ")) headers.Authorization = `Bearer ${secretKey}`;
  try {
    const res = await fetcher(`${SUPABASE.url}/rest/v1/game_results`, { method: "POST", headers, body: JSON.stringify(rows) });
    if (!res.ok) console.error("Saving results failed:", res.status, await res.text());
    return res.ok;
  } catch (e) {
    console.error("Saving results failed:", e);
    return false;
  }
}

/**
 * Points and wins for everyone in a finished round, worked out from any
 * game's results: solo games give points per player (the top scorer wins),
 * team games give points per team (everyone on the higher team wins).
 */
export function roundResults(view: GameView, teams: Record<string, TeamId>): { playerId: string; points: number; won: boolean }[] {
  const v = view as { order?: string[]; results?: { points?: unknown } | null };
  const order = v.order ?? [];
  const points = v.results?.points;
  if (!points) return [];
  if (Array.isArray(points)) {
    const [a, b] = points as [number, number];
    return order.map((id) => {
      const team = teams[id] ?? 0;
      const mine = team === 0 ? a : b;
      const theirs = team === 0 ? b : a;
      return { playerId: id, points: mine, won: mine > theirs };
    });
  }
  const map = points as Record<string, number>;
  const best = Math.max(0, ...order.map((id) => map[id] ?? 0));
  return order.map((id) => ({ playerId: id, points: map[id] ?? 0, won: best > 0 && (map[id] ?? 0) === best }));
}
