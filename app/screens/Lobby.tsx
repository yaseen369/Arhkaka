import { useEffect, useState } from "react";
import { api, type Friend, type PresenceStatus } from "../account";
import { PresenceDot, ProfileSheet } from "../Profile";
import {
  ESTATES_BOARDS,
  ESTATES_CASH,
  ESTATES_CASH_RANGE,
  ESTATES_ROUNDS,
  ESTATES_SALARY,
  ESTATES_SPEEDS,
  ESTATES_TARGETS,
  MIN_PLAYERS,
  SOLO_GAMES,
  TEAM_GAMES,
  isTeamGame,
  type ClientMsg,
  type GameId,
  type RoomSettings,
  type RoomView,
  type TeamId,
} from "../../shared/types";
import { Avatar, QrCode, Segmented, nameOf } from "../components";
import { GameMark } from "../gameMarks";
import { HowToSheet } from "../HowToPlay";
import { useT, type StringKey } from "../i18n";
import { NightCourtyard } from "../scenes";

export function Lobby({
  state,
  send,
  signedIn = false,
  presence = {},
  initialSetup = false,
}: {
  state: RoomView;
  send: (m: ClientMsg) => void;
  signedIn?: boolean;
  /** Gallery only: open the settings step. */
  initialSetup?: boolean;
  presence?: Record<string, PresenceStatus>;
}) {
  const { t } = useT();
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const roomUrl = `${window.location.origin}/?room=${state.code}`;
  const [how, setHow] = useState(false);
  const [setup, setSetup] = useState(initialSetup);
  const [openPlayer, setOpenPlayer] = useState<string | null>(null);
  const shown = state.players.find((p) => p.id === openPlayer);
  const isHost = state.you === state.hostId;
  const online = state.players.filter((p) => p.connected).length;
  const { settings } = state;
  const min = MIN_PLAYERS[settings.game];
  const canStart = online >= min;
  const set = (s: Partial<RoomSettings>) => send({ type: "settings", settings: s });

  const share = async () => {
    const url = roomUrl;
    const text = t("shareText", { code: state.code });
    try {
      if (navigator.share) {
        await navigator.share({ title: t("appName"), text, url });
        return;
      }
    } catch {
      return; // user closed the share sheet
    }
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked: the code is on screen anyway */
    }
  };

  return (
    <main className="screen lobby">
      <NightCourtyard />
      <div className="lobby-side">
      <section className="room-code" aria-label={t("room")}>
        <p className="room-code-label">{t("room")}</p>
        <p className="room-code-digits" dir="ltr">
          {state.code.split("").map((d, i) => (
            <span key={i}>{d}</span>
          ))}
        </p>
        <div className="room-code-actions">
          <button type="button" className="btn btn-quiet" onClick={share}>
            {copied ? t("linkCopied") : t("shareLink")}
          </button>
          <button type="button" className="btn btn-quiet" aria-expanded={showQr} onClick={() => setShowQr((v) => !v)}>
            {showQr ? t("qrHide") : t("qrShow")}
          </button>
        </div>
        {showQr && (
          <figure className="room-qr">
            <QrCode text={roomUrl} label={t("qrLabel", { code: state.code })} />
            <figcaption>{t("qrHint")}</figcaption>
          </figure>
        )}
        {isHost ? (
          <button
            type="button"
            className={`lock-toggle${state.locked ? " is-locked" : ""}`}
            aria-pressed={state.locked}
            onClick={() => send({ type: "lock", on: !state.locked })}
          >
            <LockIcon locked={state.locked} />
            {state.locked ? t("roomLocked") : t("lockRoom")}
          </button>
        ) : (
          state.locked && (
            <p className="lock-toggle is-locked is-static">
              <LockIcon locked />
              {t("roomLocked")}
            </p>
          )
        )}
      </section>

      <NightSummary state={state} />

      <section className="block">
        <h2 className="block-title">{t("players", { n: online })}</h2>
        <ul className="player-list">
          {state.players.map((p) => (
            <li key={p.id} className={p.connected ? "" : "is-offline"}>
              <button type="button" className="player-open" onClick={() => setOpenPlayer(p.id)} aria-label={t("playerOpen", { name: p.name })}>
                <Avatar player={p} />
                <span className="player-name">{p.name}</span>
                <span className="player-tags">
                  {p.id === state.hostId && <span className="tag tag-host">{t("host")}</span>}
                  {p.id === state.you && <span className="tag">{t("you")}</span>}
                  {!p.connected && <span className="tag">{t("offline")}</span>}
                </span>
                {p.score > 0 && <span className="player-score">{p.score}</span>}
                <span className="player-more" aria-hidden="true">
                  ›
                </span>
              </button>
            </li>
          ))}
        </ul>
        <p className="setting-hint">{isHost ? t("playersHintHost") : t("playersHint")}</p>
      </section>
      {shown && (
        <ProfileSheet
          userId={shown.userId}
          player={shown}
          state={state}
          send={send}
          signedIn={signedIn}
          presence={presence}
          onClose={() => setOpenPlayer(null)}
        />
      )}

      {signedIn && <InviteFriends state={state} presence={presence} />}
      </div>

      <div className="lobby-main">
      <section className="block game-block">
        <h2 className="block-title">
          {t("game")}
          {!isHost && <span className="block-aside">{t("hostPicks")}</span>}
        </h2>
        {!isHost ? (
          <div className="game-picker is-single">
            <GameOption id={settings.game} selected disabled onSelect={() => {}} />
          </div>
        ) : ([
          ["groupSolo", SOLO_GAMES],
          ["groupTeams", TEAM_GAMES],
        ] as const).map(([label, ids]) => (
          <div key={label} className="game-group">
            <h3 className="game-group-title">{t(label)}</h3>
            <div className="game-picker" role="radiogroup" aria-label={t(label)}>
              {ids.map((id) => (
                <GameOption
                  key={id}
                  id={id}
                  selected={settings.game === id}
                  disabled={!isHost}
                  onSelect={() => set({ game: id })}
                />
              ))}
            </div>
          </div>
        ))}
      </section>

      <button type="button" className="how-link" onClick={() => setHow(true)}>
        <span className="how-link-q" aria-hidden="true">
          ?
        </span>
        {t("howToGame", { game: t(`game_${settings.game}` as StringKey) })}
      </button>
      {how && <HowToSheet id={settings.game} onClose={() => setHow(false)} />}

      {isTeamGame(settings.game) && <TeamsPanel state={state} send={send} isHost={isHost} />}

      </div>

      <footer className="action-bar">
        {isHost ? (
          <>
            {!canStart && <p className="action-note">{t("needPlayers", { min, n: online })}</p>}
            <button
              type="button"
              className="btn btn-primary btn-big"
              onClick={() => setSetup(true)}
            >
              {t("nextSettings")}
            </button>
          </>
        ) : (
          <p className="action-note">{t("waitingForHost", { name: nameOf(state.players, state.hostId) })}</p>
        )}
      </footer>

      {isHost && setup && (
        <GameSetupSheet
          settings={settings}
          set={set}
          canStart={canStart}
          note={canStart ? null : t("needPlayers", { min, n: online })}
          onBack={() => setSetup(false)}
          onStart={() => {
            setSetup(false);
            send({ type: "start" });
          }}
        />
      )}
    </main>
  );
}

/** The step between picking a game and starting it: only that game's own options. */
function GameSetupSheet({
  settings,
  set,
  canStart,
  note,
  onBack,
  onStart,
}: {
  settings: RoomSettings;
  set: (s: Partial<RoomSettings>) => void;
  canStart: boolean;
  note: string | null;
  onBack: () => void;
  onStart: () => void;
}) {
  const { t } = useT();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onBack();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onBack]);
  const game = t(`game_${settings.game}` as StringKey);
  return (
    <div className="sheet-backdrop" onClick={onBack}>
      <section
        className="sheet setup-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="setup-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-head setup-head">
          <GameMark id={settings.game} />
          <h2 id="setup-title" className="block-title">
            {t("setupTitle", { game })}
          </h2>
          <button type="button" className="btn-link" onClick={onBack}>
            {t("setupBack")}
          </button>
        </div>
        <div className="setup-body">
          <GameSettings settings={settings} disabled={false} set={set} />
          {/* Sudan Estates shows each player the board in their own language. */}
          {settings.game !== "estates" && (
            <div className="setting">
              <p className="setting-label">{t("contentLangLabel")}</p>
              <Segmented
                label={t("contentLangLabel")}
                value={settings.lang}
                onChange={(v) => set({ lang: v })}
                options={[
                  { value: "ar", label: t("langAr") },
                  { value: "en", label: t("langEn") },
                ]}
              />
            </div>
          )}
        </div>
        <div className="setup-foot">
          {note && <p className="action-note">{note}</p>}
          <button type="button" className="btn btn-primary btn-big" disabled={!canStart} onClick={onStart}>
            {t("start")}
          </button>
        </div>
      </section>
    </div>
  );
}

function GameOption({
  id,
  selected,
  disabled,
  onSelect,
}: {
  id: GameId;
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
}) {
  const { t } = useT();
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      className={`game-pick game-${id}${selected ? " is-on" : ""}`}
      disabled={disabled}
      onClick={onSelect}
    >
      <GameMark id={id} />
      <span className="game-pick-text">
        <strong>{t(`game_${id}` as StringKey)}</strong>
        <span className="game-pick-desc">{t(`desc_${id}` as StringKey)}</span>
      </span>
      <span className="game-pick-min">{t("minPlayers", { n: MIN_PLAYERS[id] })}</span>
    </button>
  );
}

/** Settings that only apply to the selected game. */
function GameSettings({
  settings,
  disabled,
  set,
}: {
  settings: RoomSettings;
  disabled: boolean;
  set: (s: Partial<RoomSettings>) => void;
}) {
  const { t } = useT();
  switch (settings.game) {
    case "imposter":
      return (
        <>
          <div className="setting">
            <p className="setting-label">{t("modeLabel")}</p>
            <Segmented
              label={t("modeLabel")}
              value={settings.imposterMode}
              disabled={disabled}
              onChange={(v) => set({ imposterMode: v })}
              options={[
                { value: "undercover", label: t("modeUndercover") },
                { value: "noword", label: t("modeNoword") },
              ]}
            />
            <p className="setting-hint">
              {settings.imposterMode === "undercover" ? t("modeUndercoverHint") : t("modeNowordHint")}
            </p>
          </div>
          <div className="setting">
            <p className="setting-label">{t("clueRoundsLabel")}</p>
            <Segmented
              label={t("clueRoundsLabel")}
              value={settings.clueRounds}
              disabled={disabled}
              onChange={(v) => set({ clueRounds: v })}
              options={[1, 2, 3].map((n) => ({ value: n, label: String(n) }))}
            />
          </div>
        </>
      );
    case "categories":
      return (
        <div className="setting">
          <p className="setting-label">{t("catSettingLabel")}</p>
          <Segmented
            label={t("catSettingLabel")}
            value={settings.categoriesMode}
            disabled={disabled}
            onChange={(v) => set({ categoriesMode: v })}
            options={[
              { value: "classic", label: t("catClassic") },
              { value: "mixed", label: t("catMixed") },
            ]}
          />
          <p className="setting-hint">
            {settings.categoriesMode === "classic" ? t("catClassicHint") : t("catMixedHint")}
          </p>
        </div>
      );
    case "bomb":
      return (
        <div className="setting">
          <p className="setting-label">{t("bombLivesLabel")}</p>
          <Segmented
            label={t("bombLivesLabel")}
            value={settings.bombLives}
            disabled={disabled}
            onChange={(v) => set({ bombLives: v })}
            options={[1, 2, 3].map((n) => ({ value: n, label: String(n) }))}
          />
        </div>
      );
    case "estates":
      return <EstatesSettings settings={settings} disabled={disabled} set={set} />;
    default:
      return null;
  }
}

/** Sudan Estates has the most options: board size, length, winning net worth, money, speed. */
function EstatesSettings({
  settings,
  disabled,
  set,
}: {
  settings: RoomSettings;
  disabled: boolean;
  set: (s: Partial<RoomSettings>) => void;
}) {
  const { t } = useT();
  const money = (n: number) => t("money", { n });
  const { min, max, step } = ESTATES_CASH_RANGE;
  const custom = !(ESTATES_CASH as readonly number[]).includes(settings.estatesCash);
  const [draft, setDraft] = useState(custom ? String(settings.estatesCash) : "");
  useEffect(() => {
    if (!(ESTATES_CASH as readonly number[]).includes(settings.estatesCash)) setDraft(String(settings.estatesCash));
  }, [settings.estatesCash]);
  const commit = () => {
    const n = Math.round(Number(draft) / step) * step;
    if (Number.isFinite(n) && n >= min && n <= max) {
      set({ estatesCash: n });
      setDraft(String(n));
    }
  };
  return (
    <>
      <div className="setting">
        <p className="setting-label">{t("estBoardLabel")}</p>
        <Segmented
          label={t("estBoardLabel")}
          value={settings.estatesBoard}
          disabled={disabled}
          onChange={(v) => set({ estatesBoard: v })}
          options={ESTATES_BOARDS.map((n) => ({ value: n, label: String(n) }))}
        />
        <p className="setting-hint">{t("estBoardHint")}</p>
      </div>
      <div className="setting">
        <p className="setting-label">{t("estRoundsLabel")}</p>
        <Segmented
          label={t("estRoundsLabel")}
          value={settings.estatesRounds}
          disabled={disabled}
          onChange={(v) => set({ estatesRounds: v })}
          options={ESTATES_ROUNDS.map((n) => ({ value: n, label: n ? String(n) : t("estNoLimit") }))}
        />
        <p className="setting-hint">{t("estRoundsHint")}</p>
      </div>
      <div className="setting">
        <p className="setting-label">{t("estTargetLabel")}</p>
        <Segmented
          label={t("estTargetLabel")}
          value={settings.estatesTarget}
          disabled={disabled}
          onChange={(v) => set({ estatesTarget: v })}
          options={ESTATES_TARGETS.map((n) => ({ value: n, label: n ? String(n) : t("estTargetOff") }))}
        />
        <p className="setting-hint">
          {settings.estatesTarget > 0 && settings.estatesTarget <= settings.estatesCash ? t("estTargetTooLow") : t("estTargetHint")}
        </p>
      </div>
      <div className="setting">
        <p className="setting-label">{t("estCashLabel")}</p>
        <Segmented
          label={t("estCashLabel")}
          value={custom ? -1 : settings.estatesCash}
          disabled={disabled}
          onChange={(v) => set({ estatesCash: v })}
          options={ESTATES_CASH.map((n) => ({ value: n, label: String(n) }))}
        />
        <div className="setting-custom">
          <label htmlFor="est-cash">{t("estCashCustom")}</label>
          <input
            id="est-cash"
            type="number"
            inputMode="numeric"
            dir="ltr"
            min={min}
            max={max}
            step={step}
            value={draft}
            placeholder={String(settings.estatesCash)}
            disabled={disabled}
            className={custom ? "is-on" : ""}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => e.key === "Enter" && commit()}
          />
        </div>
        <p className="setting-hint">{t("estCashHint", { min: money(min), max: money(max) })}</p>
      </div>
      <div className="setting">
        <p className="setting-label">{t("estSalaryLabel")}</p>
        <Segmented
          label={t("estSalaryLabel")}
          value={settings.estatesSalary}
          disabled={disabled}
          onChange={(v) => set({ estatesSalary: v })}
          options={ESTATES_SALARY.map((n) => ({ value: n, label: String(n) }))}
        />
      </div>
      <div className="setting">
        <p className="setting-label">{t("estSpeedLabel")}</p>
        <Segmented
          label={t("estSpeedLabel")}
          value={settings.estatesSpeed}
          disabled={disabled}
          onChange={(v) => set({ estatesSpeed: v })}
          options={ESTATES_SPEEDS.map((v) => ({ value: v, label: t(`estSpeed_${v}` as StringKey) }))}
        />
        <p className="setting-hint">{t("estSpeedHint")}</p>
      </div>
    </>
  );
}

/** The two teams. The host taps a player to move them, or shuffles everyone. */
function TeamsPanel({ state, send, isHost }: { state: RoomView; send: (m: ClientMsg) => void; isHost: boolean }) {
  const { t } = useT();
  const hasScores = state.teamScores[0] !== 0 || state.teamScores[1] !== 0;
  return (
    <section className="block">
      <h2 className="block-title">
        {t("teams")}
        {isHost && (
          <button type="button" className="btn-link" onClick={() => send({ type: "teams", shuffle: true })}>
            {t("shuffleTeams")}
          </button>
        )}
      </h2>
      <div className="teams-panel">
        {([0, 1] as TeamId[]).map((team) => (
          <div key={team} className={`team-col team-${team}`}>
            <p className="team-col-head">
              <span className="team-col-name">{t(team === 0 ? "team0" : "team1")}</span>
              {hasScores && <span className="team-col-score">{state.teamScores[team]}</span>}
            </p>
            <ul>
              {state.players
                .filter((p) => state.teams[p.id] === team)
                .map((p) => (
                  <li key={p.id} className={p.connected ? "" : "is-offline"}>
                    <button
                      type="button"
                      className="team-player"
                      disabled={!isHost}
                      onClick={() => send({ type: "teams", move: p.id })}
                    >
                      <Avatar player={p} size={26} />
                      <span className="player-name">{p.name}</span>
                    </button>
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </div>
      {isHost && <p className="setting-hint">{t("teamsHint")}</p>}
    </section>
  );
}

/** The evening so far: a podium and a few awards, once at least one round was played. */
function NightSummary({ state }: { state: RoomView }) {
  const { t } = useT();
  const night = state.night;
  const rounds = Object.values(night?.rounds ?? {}).reduce((a, b) => a + (b ?? 0), 0);
  if (!night || rounds === 0) return null;
  const name = (id: string) => nameOf(state.players, id);
  const podium = [...state.players].filter((p) => p.score > 0).sort((a, b) => b.score - a.score).slice(0, 3);
  const [topWinner] = Object.entries(night.wins).sort((a, b) => b[1] - a[1]);
  const [favourite] = (Object.entries(night.rounds) as [GameId, number][]).sort((a, b) => b[1] - a[1]);
  const awards: { key: string; title: string; who: string; what: string }[] = [];
  if (podium[0]) awards.push({ key: "star", title: t("awardStar"), who: podium[0].name, what: t("awardPoints", { n: podium[0].score }) });
  if (topWinner && topWinner[1] > 1) awards.push({ key: "wins", title: t("awardWins"), who: name(topWinner[0]), what: t("awardWinsN", { n: topWinner[1] }) });
  if (night.best && night.best.points > 0)
    awards.push({ key: "best", title: t("awardBest"), who: name(night.best.id), what: t("awardBestWhat", { n: night.best.points, game: t(`game_${night.best.game}` as StringKey) }) });
  if (favourite) awards.push({ key: "fav", title: t("awardFavourite"), who: t(`game_${favourite[0]}` as StringKey), what: t("awardRounds", { n: favourite[1] }) });
  return (
    <section className="block night" aria-labelledby="night-title">
      <h2 id="night-title" className="block-title">
        {t("nightTitle")}
        <span className="block-aside">{t("nightRounds", { n: rounds })}</span>
      </h2>
      {podium.length > 0 && (
        <ol className="podium">
          {podium.map((p, i) => (
            <li key={p.id} className={`podium-${i + 1}`}>
              <Avatar player={p} size={i === 0 ? 56 : 44} />
              <span className="podium-name">{p.name}</span>
              <span className="podium-score">{p.score}</span>
              <span className="podium-step" aria-hidden="true">
                {i + 1}
              </span>
            </li>
          ))}
        </ol>
      )}
      <ul className="awards">
        {awards.map((a) => (
          <li key={a.key} className={`award award-${a.key}`}>
            <span className="award-title">{a.title}</span>
            <span className="award-who">{a.who}</span>
            <span className="award-what">{a.what}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function LockIcon({ locked }: { locked: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <rect x="5" y="11" width="14" height="10" rx="2.5" fill="currentColor" />
      <path d={locked ? "M8 11V8a4 4 0 0 1 8 0v3" : "M8 11V8a4 4 0 0 1 7.5-2"} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** Signed-in players: invite friends into this room, online ones first. */
function InviteFriends({ state, presence }: { state: RoomView; presence: Record<string, PresenceStatus> }) {
  const { t } = useT();
  const [friends, setFriends] = useState<Friend[] | null>(null);
  const [invited, setInvited] = useState<Set<string>>(new Set());
  useEffect(() => {
    void api.myFriends().then((f) => setFriends((f ?? []).filter((x) => x.status === "friend")));
  }, []);
  if (!friends) return null;
  const here = new Set(state.players.filter((p) => p.connected).map((p) => p.userId));
  const order = { playing: 1, room: 1, online: 0 } as const;
  const list = friends
    .filter((f) => !here.has(f.id))
    .sort((a, b) => (presence[a.id] ? order[presence[a.id]] : 2) - (presence[b.id] ? order[presence[b.id]] : 2));
  return (
    <section className="block invite-friends">
      <h2 className="block-title">
        {t("inviteFriends")}
        <span className="block-aside">{t("inviteFriendsOnline", { n: list.filter((f) => presence[f.id]).length })}</span>
      </h2>
      {!list.length ? (
        <p className="hint-line">{friends.length ? t("inviteAllHere") : t("accNoFriends")}</p>
      ) : (
        <ul className="tally">
          {list.slice(0, 8).map((f) => (
            <li key={f.id}>
              <Avatar player={{ id: f.id, name: f.name, avatar: f.avatar_url ?? undefined }} size={32} />
              <span className="tally-name">
                {f.name}
                <PresenceDot status={presence[f.id]} />
              </span>
              <button
                type="button"
                className="btn btn-primary btn-small"
                disabled={invited.has(f.id)}
                onClick={() => void api.inviteFriend(f.id, state.code).then((ok) => ok && setInvited((s) => new Set(s).add(f.id)))}
              >
                {invited.has(f.id) ? t("accInvited") : t("accInvite")}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
