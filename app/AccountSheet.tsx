import { useCallback, useEffect, useState, type FormEvent } from "react";
import { GAME_IDS, type GameId, type RoomView } from "../shared/types";
import { api, type Account, type ActivityRow, type Friend, type FriendWin, type LeaderRow, type PresenceStatus, type PublicProfile, type StatRow } from "./account";
import { PasswordAuth } from "./PasswordAuth";
import { Badges, PresenceDot, ProfileSheet } from "./Profile";
import { GameMark } from "./gameMarks";
import { Avatar, Segmented } from "./components";
import { useT, type StringKey } from "./i18n";

type Tab = "profile" | "friends" | "activity" | "board";

/** Your account: sign in with Google, your stats, the leaderboards and your friends. */
export function AccountSheet({
  account,
  state,
  presence = {},
  onClose,
  initialTab,
}: {
  account: Account;
  state: RoomView | null;
  presence?: Record<string, PresenceStatus>;
  onClose: () => void;
  initialTab?: Tab;
}) {
  const { t } = useT();
  const [tab, setTab] = useState<Tab>(initialTab ?? (account.user ? "friends" : "board"));
  const [viewing, setViewing] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const signedIn = !!account.user;

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <section className="sheet account-sheet" role="dialog" aria-modal="true" aria-labelledby="account-title" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2 id="account-title" className="block-title">
            {t("accTitle")}
          </h2>
          <button type="button" className="btn-link" onClick={onClose}>
            {t("contactClose")}
          </button>
        </div>

        {signedIn && account.profile ? (
          <ProfileHeader account={account} />
        ) : signedIn ? (
          <p className="hint-line">{t("connecting")}</p>
        ) : (
          <div className="account-signin">
            <p className="sheet-intro hint-line">{t("accWhy")}</p>
            <button type="button" className="btn btn-google btn-big" onClick={() => void account.signIn()}>
              <GoogleMark />
              {t("accGoogle")}
            </button>
            <PasswordAuth account={account} />
            <p className="setting-hint">{t("accOptional")}</p>
          </div>
        )}

        <Segmented
          label={t("accTitle")}
          value={tab}
          onChange={setTab}
          options={[
            { value: "friends", label: t("accTabFriends") },
            { value: "profile", label: t("accTabProfile") },
            { value: "activity", label: t("accTabActivity") },
            { value: "board", label: t("accTabBoard") },
          ]}
        />

        {tab === "board" && <Leaderboard me={account.user?.id ?? null} onOpen={signedIn ? setViewing : undefined} />}
        {tab === "profile" && (signedIn ? <MyProfile account={account} /> : <p className="hint-line">{t("accSignInFor")}</p>)}
        {tab === "activity" && (signedIn ? <Activity onOpen={setViewing} /> : <p className="hint-line">{t("accSignInFor")}</p>)}
        {tab === "friends" &&
          (signedIn ? <Friends state={state} presence={presence} onOpen={setViewing} /> : <p className="hint-line">{t("accSignInFor")}</p>)}
        {viewing && (
          <ProfileSheet userId={viewing} state={state} signedIn={signedIn} presence={presence} onClose={() => setViewing(null)} />
        )}

        {signedIn && (
          <button type="button" className="btn-link account-signout" onClick={() => void account.signOut()}>
            {t("accSignOut")}
          </button>
        )}
      </section>
    </div>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" width="22" height="22" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.6 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function ProfileHeader({ account }: { account: Account }) {
  const { t } = useT();
  const p = account.profile!;
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(p.name);
  const [copied, setCopied] = useState(false);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (await account.rename(name)) setEditing(false);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(p.friend_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* the code is on screen anyway */
    }
  };

  return (
    <div className="account-profile">
      <Avatar player={{ id: p.id, name: p.name, avatar: account.avatar }} size={56} />
      <div className="account-profile-main">
        {editing ? (
          <form className="join-row" onSubmit={save}>
            <input value={name} maxLength={16} dir="auto" aria-label={t("yourName")} onChange={(e) => setName(e.target.value)} />
            <button type="submit" className="btn btn-primary" disabled={!name.trim()}>
              {t("accSave")}
            </button>
          </form>
        ) : (
          <p className="account-name">
            <span className="player-name">{p.name}</span>
            <button type="button" className="btn-link" onClick={() => setEditing(true)}>
              {t("accRename")}
            </button>
          </p>
        )}
        <button type="button" className="friend-code" onClick={copy} title={t("accCopyCode")}>
          <span className="friend-code-label">{t("accYourCode")}</span>
          <span className="friend-code-value" dir="ltr">
            {p.friend_code}
          </span>
          <span className="friend-code-copy">{copied ? t("linkCopied") : t("accCopy")}</span>
        </button>
      </div>
    </div>
  );
}

function Stats() {
  const { t } = useT();
  const [rows, setRows] = useState<StatRow[] | null>(null);
  useEffect(() => {
    void api.myStats().then((r) => setRows(r ?? []));
  }, []);
  if (!rows) return <p className="hint-line">{t("connecting")}</p>;
  if (!rows.length) return <p className="hint-line">{t("accNoStats")}</p>;
  const total = rows.reduce((a, r) => ({ games: a.games + Number(r.games), wins: a.wins + Number(r.wins), points: a.points + Number(r.points) }), {
    games: 0,
    wins: 0,
    points: 0,
  });
  return (
    <div className="account-stats">
      <div className="stat-tiles">
        <div className="stat-tile">
          <span className="stat-num">{total.games}</span>
          <span className="stat-label">{t("accGames")}</span>
        </div>
        <div className="stat-tile">
          <span className="stat-num">{total.wins}</span>
          <span className="stat-label">{t("accWins")}</span>
        </div>
        <div className="stat-tile">
          <span className="stat-num">{total.points}</span>
          <span className="stat-label">{t("accPoints")}</span>
        </div>
      </div>
      <ol className="tally">
        {rows.map((r) => (
          <li key={r.game}>
            <span className="tally-name">{t(`game_${r.game}` as StringKey)}</span>
            <span className="stat-cell">{t("accGamesN", { n: r.games })}</span>
            <span className="stat-cell is-wins">{t("accWinsN", { n: r.wins })}</span>
            <span className="tally-count">{r.points}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Leaderboard({ me, onOpen }: { me: string | null; onOpen?: (id: string) => void }) {
  const { t } = useT();
  const [period, setPeriod] = useState<"week" | "all">("week");
  const [game, setGame] = useState<GameId | "">("");
  const [rows, setRows] = useState<LeaderRow[] | null>(null);
  useEffect(() => {
    setRows(null);
    void api.leaderboard(period, game || null).then((r) => setRows(r ?? []));
  }, [period, game]);
  return (
    <div className="account-board">
      <div className="board-filters">
        <Segmented
          label={t("accTabBoard")}
          value={period}
          onChange={setPeriod}
          options={[
            { value: "week", label: t("accThisWeek") },
            { value: "all", label: t("accAllTime") },
          ]}
        />
        <label className="visually-hidden" htmlFor="board-game">
          {t("game")}
        </label>
        <select id="board-game" className="board-game" value={game} onChange={(e) => setGame(e.target.value as GameId | "")}>
          <option value="">{t("accAllGames")}</option>
          {GAME_IDS.map((id) => (
            <option key={id} value={id}>
              {t(`game_${id}` as StringKey)}
            </option>
          ))}
        </select>
      </div>
      {!rows ? (
        <p className="hint-line">{t("connecting")}</p>
      ) : !rows.length ? (
        <p className="hint-line">{t("accNoBoard")}</p>
      ) : (
        <ol className="scoreboard leaderboard">
          {rows.map((r, i) => (
            <li key={r.user_id} className={`${r.user_id === me ? "is-me" : ""}${i < 3 ? ` is-top-${i + 1}` : ""}`}>
              <span className="board-rank">{i + 1}</span>
              <Avatar player={{ id: r.user_id, name: r.name, avatar: r.avatar_url ?? undefined }} size={32} />
              {onOpen && r.user_id !== me ? (
                <button type="button" className="score-name name-open" onClick={() => onOpen(r.user_id)}>
                  {r.name}
                </button>
              ) : (
                <span className="score-name">{r.name}</span>
              )}
              <span className="stat-cell is-wins">{t("accWinsN", { n: r.wins })}</span>
              <span className="score-total">{r.points}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function Friends({
  state,
  presence,
  onOpen,
}: {
  state: RoomView | null;
  presence: Record<string, PresenceStatus>;
  onOpen: (id: string) => void;
}) {
  const { t } = useT();
  const [friends, setFriends] = useState<Friend[] | null>(null);
  const [recent, setRecent] = useState<{ id: string; name: string; avatar_url: string | null }[]>([]);
  const [code, setCode] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [invited, setInvited] = useState<Set<string>>(new Set());

  const refresh = useCallback(async () => {
    setFriends((await api.myFriends()) ?? []);
    setRecent((await api.recentPlayers()) ?? []);
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  const result = (r: string | null) => {
    setNote(r ? t(`accFriend_${r}` as StringKey) : t("accFriend_error"));
    void refresh();
  };

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    result(await api.addFriendByCode(code));
    setCode("");
  };

  const room = state?.code ?? null;
  const list = friends ?? [];
  const incoming = list.filter((f) => f.status === "incoming");
  const rank = (id: string) => (presence[id] === "playing" || presence[id] === "room" ? 0 : presence[id] ? 1 : 2);
  const mine = list.filter((f) => f.status === "friend").sort((a, b) => rank(a.id) - rank(b.id));
  const onlineCount = mine.filter((f) => presence[f.id]).length;
  const outgoing = list.filter((f) => f.status === "outgoing");

  return (
    <div className="account-friends">
      <form className="join-row" onSubmit={add}>
        <label className="visually-hidden" htmlFor="friend-code">
          {t("accAddByCode")}
        </label>
        <input
          id="friend-code"
          value={code}
          dir="ltr"
          maxLength={6}
          autoCapitalize="characters"
          autoComplete="off"
          placeholder={t("accAddByCode")}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
        />
        <button type="submit" className="btn btn-primary" disabled={code.trim().length < 6}>
          {t("accAdd")}
        </button>
      </form>
      {note && <p className="setting-hint">{note}</p>}

      {incoming.length > 0 && (
        <section className="block">
          <h3 className="game-group-title">{t("accRequests")}</h3>
          <ul className="tally">
            {incoming.map((f) => (
              <li key={f.id}>
                <Avatar player={{ id: f.id, name: f.name, avatar: f.avatar_url ?? undefined }} size={32} />
                <span className="tally-name">{f.name}</span>
                <button type="button" className="btn-link" onClick={() => void api.answerFriend(f.id, false).then(refresh)}>
                  {t("accDecline")}
                </button>
                <button type="button" className="btn btn-primary btn-small" onClick={() => void api.answerFriend(f.id, true).then(refresh)}>
                  {t("accAccept")}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="block">
        <h3 className="game-group-title">
          {t("accFriendsN", { n: mine.length })}
          {onlineCount > 0 && <span className="friends-online">{t("inviteFriendsOnline", { n: onlineCount })}</span>}
        </h3>
        {!friends ? (
          <p className="hint-line">{t("connecting")}</p>
        ) : !mine.length ? (
          <p className="hint-line">{t("accNoFriends")}</p>
        ) : (
          <ul className="tally">
            {mine.map((f) => (
              <li key={f.id}>
                <Avatar player={{ id: f.id, name: f.name, avatar: f.avatar_url ?? undefined }} size={32} />
                <button type="button" className="tally-name name-open" onClick={() => onOpen(f.id)}>
                  {f.name}
                  <PresenceDot status={presence[f.id]} />
                </button>
                {!room && (presence[f.id] === "playing" || presence[f.id] === "room") && (
                  <button
                    type="button"
                    className="btn btn-quiet btn-small"
                    disabled={invited.has(f.id)}
                    onClick={() => void api.askToJoin(f.id).then((ok) => ok && setInvited((s) => new Set(s).add(f.id)))}
                  >
                    {invited.has(f.id) ? t("askSent") : t("askToJoin")}
                  </button>
                )}
                {room && (
                  <button
                    type="button"
                    className="btn btn-primary btn-small"
                    disabled={invited.has(f.id)}
                    onClick={() =>
                      void api.inviteFriend(f.id, room).then((ok) => ok && setInvited((s) => new Set(s).add(f.id)))
                    }
                  >
                    {invited.has(f.id) ? t("accInvited") : t("accInvite")}
                  </button>
                )}
                <button type="button" className="btn-link" onClick={() => void api.removeFriend(f.id).then(refresh)}>
                  {t("remove")}
                </button>
              </li>
            ))}
          </ul>
        )}
        {!room && mine.length > 0 && <p className="setting-hint">{t("accInviteHint")}</p>}
      </section>

      {outgoing.length > 0 && (
        <section className="block">
          <h3 className="game-group-title">{t("accSent")}</h3>
          <ul className="tally">
            {outgoing.map((f) => (
              <li key={f.id}>
                <Avatar player={{ id: f.id, name: f.name, avatar: f.avatar_url ?? undefined }} size={28} />
                <span className="tally-name">{f.name}</span>
                <button type="button" className="btn-link" onClick={() => void api.removeFriend(f.id).then(refresh)}>
                  {t("accCancel")}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {recent.length > 0 && (
        <section className="block">
          <h3 className="game-group-title">{t("accRecent")}</h3>
          <ul className="tally">
            {recent.map((p) => (
              <li key={p.id}>
                <Avatar player={{ id: p.id, name: p.name, avatar: p.avatar_url ?? undefined }} size={28} />
                <span className="tally-name">{p.name}</span>
                <button type="button" className="btn btn-quiet btn-small" onClick={() => void api.requestFriend(p.id).then(result)}>
                  {t("accAdd")}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** Your profile: name and friend code, a short bio, your favourite game, stats and badges. */
function MyProfile({ account }: { account: Account }) {
  const { t } = useT();
  const p = account.profile!;
  const [bio, setBio] = useState(p.bio ?? "");
  const [fav, setFav] = useState(p.fav_game ?? "");
  const [saved, setSaved] = useState<"" | "ok" | "error">("");
  const [pub, setPub] = useState<PublicProfile | null>(null);
  useEffect(() => {
    void api.publicProfile(p.id).then(setPub);
  }, [p.id]);
  const dirty = bio !== (p.bio ?? "") || fav !== (p.fav_game ?? "");
  const save = async (e: FormEvent) => {
    e.preventDefault();
    setSaved((await account.updateProfile({ bio, fav_game: fav || null })) ? "ok" : "error");
  };
  return (
    <div className="my-profile">
      <form className="profile-form" onSubmit={save}>
        <label className="field">
          <span className="field-label">{t("profileBio")}</span>
          <input
            value={bio}
            maxLength={80}
            dir="auto"
            placeholder={t("profileBioHint")}
            onChange={(e) => {
              setBio(e.target.value);
              setSaved("");
            }}
          />
        </label>
        <label className="field">
          <span className="field-label">{t("profileFavPick")}</span>
          <select
            className="board-game"
            value={fav}
            onChange={(e) => {
              setFav(e.target.value);
              setSaved("");
            }}
          >
            <option value="">{t("profileFavNone")}</option>
            {GAME_IDS.map((id) => (
              <option key={id} value={id}>
                {t(`game_${id}` as StringKey)}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="btn btn-primary" disabled={!dirty}>
          {t("accSave")}
        </button>
        {saved && <p className="setting-hint">{saved === "ok" ? t("profileSaved") : t("profileSaveFailed")}</p>}
      </form>
      <Stats />
      {pub && <Badges profile={pub} />}
    </div>
  );
}

/** Your last rounds, and what your friends won this week. */
function Activity({ onOpen }: { onOpen: (id: string) => void }) {
  const { t, lang } = useT();
  const [mine, setMine] = useState<ActivityRow[] | null>(null);
  const [friends, setFriends] = useState<FriendWin[] | null>(null);
  useEffect(() => {
    void api.myActivity().then((r) => setMine(r ?? []));
    void api.friendsActivity().then((r) => setFriends(r ?? []));
  }, []);
  const when = (iso: string) => {
    const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    const rtf = new Intl.RelativeTimeFormat(lang === "ar" ? "ar" : "en", { numeric: "auto" });
    if (mins < 60) return rtf.format(-Math.max(mins, 1), "minute");
    if (mins < 60 * 24) return rtf.format(-Math.round(mins / 60), "hour");
    return rtf.format(-Math.round(mins / 1440), "day");
  };
  return (
    <div className="activity">
      <section className="block">
        <h3 className="game-group-title">{t("activityFriends")}</h3>
        {!friends ? (
          <p className="hint-line">{t("connecting")}</p>
        ) : !friends.length ? (
          <p className="hint-line">{t("activityFriendsNone")}</p>
        ) : (
          <ul className="activity-list">
            {friends.map((r, i) => (
              <li key={i}>
                <Avatar player={{ id: r.user_id, name: r.name, avatar: r.avatar_url ?? undefined }} size={32} />
                <span className="activity-text">
                  <button type="button" className="name-open" onClick={() => onOpen(r.user_id)}>
                    {r.name}
                  </button>{" "}
                  {t("activityWon", { game: t(`game_${r.game}` as StringKey), n: r.points })}
                </span>
                <span className="activity-when">{when(r.played_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="block">
        <h3 className="game-group-title">{t("activityMine")}</h3>
        {!mine ? (
          <p className="hint-line">{t("connecting")}</p>
        ) : !mine.length ? (
          <p className="hint-line">{t("accNoStats")}</p>
        ) : (
          <ul className="activity-list">
            {mine.map((r, i) => (
              <li key={i} className={r.won ? "is-win" : ""}>
                <GameMark id={r.game as GameId} />
                <span className="activity-text">
                  {t(`game_${r.game}` as StringKey)}
                  <span className="activity-points">{r.won ? t("activityYouWon", { n: r.points }) : t("activityPoints", { n: r.points })}</span>
                </span>
                <span className="activity-when">{when(r.played_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
