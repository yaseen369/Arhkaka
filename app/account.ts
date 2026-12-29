/**
 * Accounts in the app (optional): Google sign-in with Supabase, your
 * profile, stats, leaderboards, friends and room invites.
 *
 * Everything here is skipped while shared/accounts.ts is empty, so Sahra
 * works the same with or without accounts. Playing never needs an account.
 */
import type { Session, SupabaseClient, User } from "@supabase/supabase-js";
import { useCallback, useEffect, useState } from "react";
import { SUPABASE, accountsEnabled, isGooglePicture } from "../shared/accounts";

let client: Promise<SupabaseClient> | null = null;

/**
 * The Supabase client, loaded on demand (its code is a separate download),
 * so players who never sign in don't pay for it. Null when accounts are off.
 */
export function supabase(): Promise<SupabaseClient> | null {
  if (!accountsEnabled()) return null;
  client ??= import("@supabase/supabase-js").then(({ createClient }) =>
    createClient(SUPABASE.url, SUPABASE.publishableKey, {
      auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    }),
  );
  return client;
}

/**
 * Accounts with a username and password. Supabase needs an email for these,
 * so each username gets a made-up address on this site's own domain, which has
 * no mail server and so can never receive mail. Nobody types or sees it.
 * (Supabase refuses reserved domains like .invalid, so it has to be a real one.)
 * This needs "Confirm email" switched off in Supabase, so it never mails them.
 */
const USER_DOMAIN = "arhkaka.yaseen369.workers.dev";
export const USERNAME_RE = /^[a-z0-9][a-z0-9_.]{2,15}$/;
export const cleanUsername = (u: string) => u.trim().toLowerCase();
const loginEmail = (who: string) => (who.includes("@") ? who.trim() : `${cleanUsername(who)}@${USER_DOMAIN}`);

export type AuthError = "wrong" | "taken" | "weak" | "badName" | "off" | "confirm" | "busy" | "network" | "other";

function authError(e: { message?: string; status?: number; code?: string } | null): AuthError | null {
  if (!e) return null;
  const m = `${e.code ?? ""} ${e.message ?? ""}`.toLowerCase();
  if (/invalid.*(credential|grant)|invalid_credentials/.test(m)) return "wrong";
  if (/already (registered|exists)|user_already_exists|email_exists/.test(m)) return "taken";
  if (/password.*(at least|short|weak)|weak_password/.test(m)) return "weak";
  if (/not confirmed|email_not_confirmed|confirmation/.test(m)) return "confirm";
  if (/signups? not allowed|disabled|provider/.test(m)) return "off";
  if (/invalid.*email|email_address_invalid/.test(m)) return "badName";
  if (/rate|too many|429/.test(m) || e.status === 429) return "busy";
  if (/fetch|network/.test(m)) return "network";
  return "other";
}

export interface Profile {
  id: string;
  name: string;
  avatar_url: string | null;
  friend_code: string;
  bio?: string;
  fav_game?: string | null;
}

/** Anyone's profile, as public_profile() gives it. */
export interface PublicProfile {
  id: string;
  name: string;
  avatar_url: string | null;
  bio: string;
  fav_game: string | null;
  joined: string;
  games: number;
  wins: number;
  points: number;
  best: number;
  friends: number;
  won_games: string[];
  played_games: string[];
  relation: "self" | "friend" | "incoming" | "outgoing" | "none";
}

export interface ActivityRow {
  game: string;
  points: number;
  won: boolean;
  played_at: string;
}

export interface FriendWin {
  user_id: string;
  name: string;
  avatar_url: string | null;
  game: string;
  points: number;
  played_at: string;
}

/** Where a signed-in player is right now, as their friends see it. */
export type PresenceStatus = "online" | "room" | "playing";

export interface Friend {
  id: string;
  name: string;
  avatar_url: string | null;
  friend_code: string;
  status: "friend" | "incoming" | "outgoing";
}

export interface Invite {
  id: number;
  from_user: string;
  name: string;
  avatar_url: string | null;
  room: string | null;
  created_at: string;
  /** "invite": come to my room. "ask": a friend asks you to invite them. */
  kind?: "invite" | "ask";
}

export interface StatRow {
  game: string;
  games: number;
  wins: number;
  points: number;
  best: number;
  last_played: string;
}

export interface LeaderRow {
  user_id: string;
  name: string;
  avatar_url: string | null;
  points: number;
  wins: number;
  games: number;
}

/** The signed-in player's access token, for the room server (null when signed out). */
export async function currentToken(): Promise<string | null> {
  const sb = await supabase();
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  return data.session?.access_token ?? null;
}

/** Signed-in state and profile; re-renders when either changes. */
export function useAccount() {
  const enabled = accountsEnabled();
  const [sb, setSb] = useState<SupabaseClient | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [ready, setReady] = useState(!enabled);

  // Load the Supabase code once the page is up.
  useEffect(() => {
    let alive = true;
    void supabase()?.then((c) => alive && setSb(c));
    return () => {
      alive = false;
    };
  }, []);

  const loadProfile = useCallback(
    async (user: User | null) => {
      if (!sb || !user) {
        setProfile(null);
        return;
      }
      // The profile is made by a database trigger on first sign-in; try a few times in case it's not there yet.
      for (let i = 0; i < 3; i++) {
        // bio and fav_game come with the newer database; fall back if it hasn't been updated yet.
        let { data, error } = await sb.from("profiles").select("id, name, avatar_url, friend_code, bio, fav_game").eq("id", user.id).maybeSingle();
        if (error) ({ data } = await sb.from("profiles").select("id, name, avatar_url, friend_code").eq("id", user.id).maybeSingle());
        if (data) {
          setProfile(data as Profile);
          return;
        }
        await new Promise((r) => setTimeout(r, 600));
      }
    },
    [sb],
  );

  useEffect(() => {
    if (!sb) return;
    let alive = true;
    void sb.auth.getSession().then(({ data }) => {
      if (!alive) return;
      setSession(data.session);
      void loadProfile(data.session?.user ?? null).finally(() => alive && setReady(true));
    });
    const { data: sub } = sb.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      void loadProfile(s?.user ?? null);
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, [sb, loadProfile]);

  /** Sign in with Google, then come back to this same page (and room). */
  const signIn = useCallback(async () => {
    if (!sb) return;
    await sb.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}${window.location.pathname}${window.location.search}` },
    });
  }, [sb]);

  /** Log in with a username (or email) and password. Returns a problem, or null when it worked. */
  const logIn = useCallback(
    async (who: string, password: string): Promise<AuthError | null> => {
      if (!sb) return "network";
      if (!who.includes("@") && !USERNAME_RE.test(cleanUsername(who))) return "wrong";
      const { error } = await sb.auth.signInWithPassword({ email: loginEmail(who), password });
      return authError(error);
    },
    [sb],
  );

  /** Make a new account with a username and password, and sign in to it. */
  const signUp = useCallback(
    async (username: string, password: string): Promise<AuthError | null> => {
      if (!sb) return "network";
      const name = cleanUsername(username);
      if (!USERNAME_RE.test(name)) return "badName";
      if (password.length < 6) return "weak";
      const { data, error } = await sb.auth.signUp({
        email: loginEmail(name),
        password,
        options: { data: { full_name: name, username: name } },
      });
      if (error) return authError(error);
      // Supabase hides "already taken" when email confirmation is on: it answers with a user that has no identities.
      if (data.user && (data.user.identities?.length ?? 0) === 0) return "taken";
      if (!data.session) return "confirm";
      return null;
    },
    [sb],
  );

  const signOut = useCallback(async () => {
    await sb?.auth.signOut();
    setProfile(null);
  }, [sb]);

  const rename = useCallback(
    async (name: string) => {
      const clean = name.replace(/\s+/g, " ").trim().slice(0, 16);
      if (!sb || !profile || !clean) return false;
      const { error } = await sb.from("profiles").update({ name: clean }).eq("id", profile.id);
      if (!error) setProfile({ ...profile, name: clean });
      return !error;
    },
    [sb, profile],
  );

  /** Change your short bio and favourite game. */
  const updateProfile = useCallback(
    async (changes: { bio?: string; fav_game?: string | null }) => {
      if (!sb || !profile) return false;
      const clean: { bio?: string; fav_game?: string | null } = {};
      if (changes.bio !== undefined) clean.bio = changes.bio.replace(/\s+/g, " ").trim().slice(0, 80);
      if (changes.fav_game !== undefined) clean.fav_game = changes.fav_game || null;
      const { error } = await sb.from("profiles").update(clean).eq("id", profile.id);
      if (!error) setProfile({ ...profile, ...clean });
      return !error;
    },
    [sb, profile],
  );

  return {
    enabled,
    ready,
    updateProfile,
    user: session?.user ?? null,
    profile,
    /** Google picture to show next to your name in rooms. */
    avatar: isGooglePicture(profile?.avatar_url) ? profile!.avatar_url! : undefined,
    signIn,
    logIn,
    signUp,
    signOut,
    rename,
    /** Signed in with a username and password (not Google). */
    username: (session?.user?.email ?? "").endsWith(`@${USER_DOMAIN}`) ? session!.user.email!.split("@")[0] : null,
  };
}

export type Account = ReturnType<typeof useAccount>;

// ---------- Calls to the database functions (see supabase/schema.sql) ----------

/** The screen gallery fills this with sample answers, so signed-in screens can be checked without a database. */
export const galleryData: { rpc: ((fn: string, args: Record<string, unknown>) => unknown) | null } = { rpc: null };

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T | null> {
  if (galleryData.rpc) return galleryData.rpc(fn, args) as T;
  const sb = await supabase();
  if (!sb) return null;
  const { data, error } = await sb.rpc(fn, args);
  if (error) {
    console.error(`${fn} failed:`, error.message);
    return null;
  }
  return data as T;
}

export const api = {
  myStats: () => rpc<StatRow[]>("my_stats"),
  leaderboard: (period: "week" | "all", game: string | null) =>
    rpc<LeaderRow[]>("leaderboard", { period, game_id: game, max_rows: 50 }),
  myFriends: () => rpc<Friend[]>("my_friends"),
  addFriendByCode: (code: string) => rpc<"sent" | "accepted" | "already" | "self" | "not_found">("add_friend_by_code", { code }),
  requestFriend: (other: string) => rpc<"sent" | "accepted" | "already" | "self" | "not_found">("request_friend", { other }),
  answerFriend: (other: string, accept: boolean) => rpc<null>("answer_friend", { other, accept }),
  removeFriend: (other: string) => rpc<null>("remove_friend", { other }),
  inviteFriend: (other: string, room: string) => rpc<boolean>("invite_friend", { other, room_code: room }),
  myInvites: () => rpc<Invite[]>("my_invites"),
  recentPlayers: () => rpc<{ id: string; name: string; avatar_url: string | null }[]>("recent_players"),
  askToJoin: (other: string) => rpc<boolean>("ask_to_join", { other }),
  publicProfile: async (uid: string) => (await rpc<PublicProfile[]>("public_profile", { uid }))?.[0] ?? null,
  myActivity: () => rpc<ActivityRow[]>("my_activity"),
  friendsActivity: () => rpc<FriendWin[]>("friends_activity"),
  dismissInvite: async (id: number) => {
    await (await supabase())?.from("invites").delete().eq("id", id);
  },
};

/** Room invites sent to you, live: a friend taps "Invite" and it shows up here. */
export function useInvites(userId: string | null) {
  const [invites, setInvites] = useState<Invite[]>([]);
  const refresh = useCallback(async () => {
    if (!userId) return setInvites([]);
    setInvites((await api.myInvites()) ?? []);
  }, [userId]);

  useEffect(() => {
    const pending = supabase();
    if (!pending || !userId) {
      setInvites([]);
      return;
    }
    void refresh();
    let stop = () => {};
    let alive = true;
    void pending.then((sb) => {
      if (!alive) return;
      const channel = sb
        .channel(`invites:${userId}`)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "invites", filter: `to_user=eq.${userId}` }, () => {
          void refresh();
        })
        .subscribe();
      stop = () => void sb.removeChannel(channel);
    });
    return () => {
      alive = false;
      stop();
    };
  }, [userId, refresh]);

  const dismiss = useCallback(async (id: number) => {
    setInvites((list) => list.filter((i) => i.id !== id));
    await api.dismissInvite(id);
  }, []);

  return { invites, dismiss };
}

/**
 * Who's online: every signed-in player shares "online", "in a room" or
 * "playing" while the app is open (no room code, so nobody can walk in
 * uninvited). Returns the status of everyone online, by account id.
 */
export function usePresence(userId: string | null, status: PresenceStatus): Record<string, PresenceStatus> {
  const [online, setOnline] = useState<Record<string, PresenceStatus>>({});
  const [channel, setChannel] = useState<ReturnType<SupabaseClient["channel"]> | null>(null);

  useEffect(() => {
    const pending = supabase();
    if (!pending || !userId) {
      setOnline({});
      return;
    }
    let alive = true;
    let stop = () => {};
    void pending.then((sb) => {
      if (!alive) return;
      const ch = sb.channel("online", { config: { presence: { key: userId } } });
      ch.on("presence", { event: "sync" }, () => {
        const next: Record<string, PresenceStatus> = {};
        for (const [id, metas] of Object.entries(ch.presenceState<{ status: PresenceStatus }>())) {
          const s = metas.map((m) => m.status);
          next[id] = s.includes("playing") ? "playing" : s.includes("room") ? "room" : "online";
        }
        setOnline(next);
      });
      ch.subscribe((st) => {
        if (st === "SUBSCRIBED" && alive) setChannel(ch);
      });
      stop = () => {
        setChannel(null);
        void sb.removeChannel(ch);
      };
    });
    return () => {
      alive = false;
      stop();
    };
  }, [userId]);

  // Share the current status whenever it changes.
  useEffect(() => {
    if (channel) void channel.track({ status });
  }, [channel, status]);

  return online;
}
