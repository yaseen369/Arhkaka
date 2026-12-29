/** Home screen extras: friends online for signed-in players, a sign-in nudge for guests. */
import { useEffect, useState } from "react";
import { api, type Friend, type PresenceStatus } from "./account";
import { Avatar } from "./components";
import { useT } from "./i18n";
import { PresenceDot } from "./Profile";

export function HomeFriends({
  presence,
  onOpenFriends,
}: {
  presence: Record<string, PresenceStatus>;
  onOpenFriends: () => void;
}) {
  const { t } = useT();
  const [friends, setFriends] = useState<Friend[] | null>(null);
  const [asked, setAsked] = useState<Set<string>>(new Set());
  useEffect(() => {
    void api.myFriends().then((f) => setFriends((f ?? []).filter((x) => x.status === "friend")));
  }, []);
  if (!friends) return null;
  const online = friends.filter((f) => presence[f.id]);
  return (
    <section className="home-card home-friends" aria-labelledby="home-friends-title">
      <h2 id="home-friends-title" className="block-title">
        {t("homeFriendsOnline")}
        <button type="button" className="btn-link block-aside" onClick={onOpenFriends}>
          {t("homeFriendsAll")}
        </button>
      </h2>
      {!online.length ? (
        <p className="hint-line">{friends.length ? t("homeFriendsNone") : t("homeFriendsEmpty")}</p>
      ) : (
        <ul className="tally">
          {online.slice(0, 6).map((f) => {
            const inRoom = presence[f.id] === "room" || presence[f.id] === "playing";
            return (
              <li key={f.id}>
                <Avatar player={{ id: f.id, name: f.name, avatar: f.avatar_url ?? undefined }} size={32} />
                <span className="tally-name">
                  {f.name}
                  <PresenceDot status={presence[f.id]} />
                </span>
                {inRoom && (
                  <button
                    type="button"
                    className="btn btn-quiet btn-small"
                    disabled={asked.has(f.id)}
                    onClick={() => void api.askToJoin(f.id).then((ok) => ok && setAsked((s) => new Set(s).add(f.id)))}
                  >
                    {asked.has(f.id) ? t("askSent") : t("askToJoin")}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function GuestNudge({ onSignIn }: { onSignIn: () => void }) {
  const { t } = useT();
  return (
    <section className="home-nudge">
      <p>{t("homeSignInNudge")}</p>
      <button type="button" className="btn btn-quiet btn-small" onClick={onSignIn}>
        {t("homeSignIn")}
      </button>
    </section>
  );
}
