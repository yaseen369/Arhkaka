/**
 * Profiles: anyone's name, picture, short bio, favourite game, totals and
 * badges. The same view is used for your own profile and for other players.
 */
import { useEffect, useState } from "react";
import { GAME_IDS, type ClientMsg, type PublicPlayer, type RoomView } from "../shared/types";
import { api, type PresenceStatus, type PublicProfile } from "./account";
import { Avatar } from "./components";
import { GameMark } from "./gameMarks";
import { useT, type StringKey } from "./i18n";

interface Badge {
  id: string;
  icon: string;
  earned: (p: PublicProfile) => boolean;
}

export const BADGES: Badge[] = [
  { id: "first_win", icon: "🏅", earned: (p) => p.wins >= 1 },
  { id: "ten_games", icon: "🎲", earned: (p) => p.games >= 10 },
  { id: "ten_wins", icon: "🏆", earned: (p) => p.wins >= 10 },
  { id: "fifty_games", icon: "🌙", earned: (p) => p.games >= 50 },
  { id: "all_rounder", icon: "🎯", earned: (p) => p.won_games.length >= 5 },
  { id: "explorer", icon: "🧭", earned: (p) => GAME_IDS.every((g) => p.played_games.includes(g)) },
  { id: "legend", icon: "👑", earned: (p) => GAME_IDS.every((g) => p.won_games.includes(g)) },
  { id: "points_500", icon: "💎", earned: (p) => p.points >= 500 },
  { id: "tycoon", icon: "🏠", earned: (p) => p.won_games.includes("estates") },
  { id: "wolf_hunter", icon: "🐺", earned: (p) => p.won_games.includes("werewolf") },
  { id: "social", icon: "🤝", earned: (p) => p.friends >= 5 },
];

export function Badges({ profile }: { profile: PublicProfile }) {
  const { t } = useT();
  const earned = BADGES.filter((b) => b.earned(profile)).length;
  return (
    <section className="badges">
      <h3 className="game-group-title">{t("badgesN", { n: earned, total: BADGES.length })}</h3>
      <ul className="badge-grid">
        {BADGES.map((b) => {
          const on = b.earned(profile);
          return (
            <li key={b.id} className={`badge${on ? " is-on" : ""}`} title={t(`badge_${b.id}_how` as StringKey)}>
              <span className="badge-icon" aria-hidden="true">
                {b.icon}
              </span>
              <span className="badge-name">{t(`badge_${b.id}` as StringKey)}</span>
              <span className="badge-how">{t(`badge_${b.id}_how` as StringKey)}</span>
              <span className="visually-hidden">{on ? t("badgeEarned") : t("badgeLocked")}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function PresenceDot({ status }: { status?: PresenceStatus }) {
  const { t } = useT();
  if (!status) return null;
  return (
    <span className={`presence presence-${status}`}>
      <span className="presence-dot" aria-hidden="true" />
      {t(`presence_${status}` as StringKey)}
    </span>
  );
}

/** The numbers, bio and favourite game of a profile (no buttons). */
export function ProfileBody({ profile }: { profile: PublicProfile }) {
  const { t, lang } = useT();
  const joined = new Date(profile.joined).toLocaleDateString(lang === "ar" ? "ar" : "en", { month: "long", year: "numeric" });
  return (
    <>
      {profile.bio && (
        <p className="profile-bio" dir="auto">
          {profile.bio}
        </p>
      )}
      <p className="profile-meta">
        {profile.fav_game && (
          <span className="profile-fav">
            <GameMark id={profile.fav_game as (typeof GAME_IDS)[number]} />
            {t("profileFav", { game: t(`game_${profile.fav_game}` as StringKey) })}
          </span>
        )}
        <span>{t("profileJoined", { date: joined })}</span>
      </p>
      <div className="stat-tiles">
        <div className="stat-tile">
          <span className="stat-num">{profile.games}</span>
          <span className="stat-label">{t("accGames")}</span>
        </div>
        <div className="stat-tile">
          <span className="stat-num">{profile.wins}</span>
          <span className="stat-label">{t("accWins")}</span>
        </div>
        <div className="stat-tile">
          <span className="stat-num">{profile.points}</span>
          <span className="stat-label">{t("accPoints")}</span>
        </div>
      </div>
      <Badges profile={profile} />
    </>
  );
}

/**
 * A player's card: opened by tapping a player in the room, a friend, or a
 * name on the leaderboard. Shows their profile when they're signed in, and the
 * host's buttons (make host, remove) when opened from the room.
 */
export function ProfileSheet({
  userId,
  player,
  state,
  send,
  signedIn,
  presence,
  onClose,
}: {
  userId?: string;
  player?: Pick<PublicPlayer, "id" | "name" | "avatar" | "connected">;
  state?: RoomView | null;
  send?: (m: ClientMsg) => void;
  signedIn: boolean;
  presence?: Record<string, PresenceStatus>;
  onClose: () => void;
}) {
  const { t } = useT();
  const [profile, setProfile] = useState<PublicProfile | null | undefined>(undefined);
  const [note, setNote] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [invited, setInvited] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const load = () => {
    if (!userId || !signedIn) return setProfile(null);
    void api.publicProfile(userId).then(setProfile);
  };
  useEffect(load, [userId, signedIn]);

  const name = player?.name ?? profile?.name ?? "";
  const avatar = player?.avatar ?? profile?.avatar_url;
  const isHost = !!state && state.you === state.hostId;
  const inRoom = !!player && !!state && player.id !== state.you;
  const status = userId ? presence?.[userId] : undefined;
  const meInRoom = !!state;

  const addFriend = async () => {
    if (!userId) return;
    const r = await api.requestFriend(userId);
    setNote(t(`accFriend_${r ?? "error"}` as StringKey));
    load();
  };

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <section className="sheet profile-sheet" role="dialog" aria-modal="true" aria-labelledby="profile-title" onClick={(e) => e.stopPropagation()}>
        <div className="profile-head">
          <Avatar player={{ id: player?.id ?? userId ?? "?", name: name || "?", avatar: avatar ?? undefined }} size={64} />
          <div className="profile-head-main">
            <h2 id="profile-title" className="sheet-title" dir="auto">
              {name}
            </h2>
            <span className="profile-tags">
              {state && player && player.id === state.hostId && <span className="tag tag-host">{t("host")}</span>}
              {player && !player.connected && <span className="tag">{t("offline")}</span>}
              {!userId && <span className="tag">{t("profileGuest")}</span>}
              <PresenceDot status={status} />
            </span>
          </div>
        </div>

        {userId && signedIn && profile === undefined && <p className="hint-line">{t("connecting")}</p>}
        {userId && !signedIn && <p className="hint-line">{t("profileSignInToSee")}</p>}
        {profile && <ProfileBody profile={profile} />}

        <div className="profile-actions">
          {profile && profile.relation === "none" && (
            <button type="button" className="btn btn-primary" onClick={() => void addFriend()}>
              {t("accAddFriend")}
            </button>
          )}
          {profile && profile.relation === "incoming" && (
            <button type="button" className="btn btn-primary" onClick={() => void api.answerFriend(userId!, true).then(load)}>
              {t("accAccept")}
            </button>
          )}
          {profile && profile.relation === "outgoing" && <span className="tag">{t("profileRequested")}</span>}
          {profile && profile.relation === "friend" && <span className="tag tag-friend">{t("profileFriends")}</span>}
          {profile && profile.relation === "friend" && meInRoom && !state!.players.some((p) => p.userId === userId && p.connected) && (
            <button
              type="button"
              className="btn btn-quiet"
              disabled={invited}
              onClick={() => void api.inviteFriend(userId!, state!.code).then((ok) => ok && setInvited(true))}
            >
              {invited ? t("accInvited") : t("accInvite")}
            </button>
          )}
          {profile && profile.relation === "friend" && !meInRoom && status && status !== "online" && (
            <button
              type="button"
              className="btn btn-quiet"
              disabled={invited}
              onClick={() => void api.askToJoin(userId!).then((ok) => ok && setInvited(true))}
            >
              {invited ? t("askSent") : t("askToJoin")}
            </button>
          )}
          {inRoom && isHost && send && player!.connected && (
            <button
              type="button"
              className="btn btn-quiet"
              onClick={() => {
                send({ type: "host", target: player!.id });
                onClose();
              }}
            >
              {t("makeHost")}
            </button>
          )}
          {inRoom && isHost && send && (
            <button
              type="button"
              className={`btn ${confirmRemove ? "btn-danger" : "btn-quiet"}`}
              onClick={() => {
                if (!confirmRemove) return setConfirmRemove(true);
                send({ type: "kick", target: player!.id });
                onClose();
              }}
            >
              {confirmRemove ? t("removeSure", { name }) : t("remove")}
            </button>
          )}
        </div>
        {note && <p className="setting-hint">{note}</p>}

        <button type="button" className="btn btn-quiet btn-big" onClick={onClose}>
          {t("close")}
        </button>
      </section>
    </div>
  );
}
