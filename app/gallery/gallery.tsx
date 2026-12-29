/**
 * Screen gallery, for checking the look of every game without playing it.
 * Not part of the real site: `node scripts/build.mjs --gallery` builds it
 * into public/gallery/, and the preview site serves it at /gallery/.
 *
 *   /gallery/            every screen, each in a phone-sized frame
 *   /gallery/#KEY~ar     one screen (KEY from scripts/gallery-states.json), Arabic interface
 *
 * The screens are real room states saved while `CAPTURE=1 npm run simulate`
 * played every game, shown with nothing connected (buttons do nothing).
 */
import { createRoot } from "react-dom/client";
import { useEffect, useMemo, useState } from "react";
import { getBoard } from "../../content/estates";
import "@fontsource-variable/baloo-bhaijaan-2";
import "@fontsource-variable/rubik";
import "../styles.css";
import "../themes.css";
import type { Lang, RoomView } from "../../shared/types";
import { LangContext, makeT } from "../i18n";
import { GameScreen } from "../screens/games";
import { Lobby } from "../screens/Lobby";
import { Home } from "../screens/Home";
import { Welcome } from "../screens/Welcome";
import { AboutSheet } from "../AboutSheet";
import { AccountSheet } from "../AccountSheet";
import { GuestNudge, HomeFriends } from "../HomeFriends";
import { ProfileSheet } from "../Profile";
import { VoiceBar } from "../VoiceChat";
import { PasswordAuth } from "../PasswordAuth";
import type { Voice } from "../voice";
import { galleryData, type Account, type PresenceStatus } from "../account";
import states from "../../scripts/gallery-states.json";

const ALL = states as unknown as Record<string, RoomView[]>;
/* The lobby after a few rounds, to show the night summary (podium and awards). */
for (const lang of ["en", "ar"]) {
  const base = ALL[`lobby|lobby|${lang}`];
  if (!base) continue;
  const extra = ["rc-2", "rc-3", "rc-4"];
  ALL[`lobby|night|${lang}`] = base.map((v) => ({
    ...v,
    code: "4821",
    players: [
      ...v.players.map((p, i) => ({ ...p, connected: true, score: [42, 31][i] ?? 0 })),
      ...extra.map((id, i) => ({ id, name: id, score: [27, 18, 9][i], connected: true })),
    ],
    night: {
      rounds: { imposter: 2, bomb: 1, friends: 1 },
      wins: { [v.players[0].id]: 2, [v.players[1]?.id ?? "rc-1"]: 1, "rc-2": 1 },
      best: { id: "rc-2", game: "friends", points: 12 },
    },
  })) as RoomView[];
}
/* Sample answers for the signed-in screens (friends, profiles, activity). */
const ago = (min: number) => new Date(Date.now() - min * 60000).toISOString();
const FRIENDS = ["f1", "f2", "f3", "f4", "f5"];
const PRESENCE: Record<string, PresenceStatus> = { f1: "online", f2: "playing", f3: "room" };
let galleryLang: Lang = "en";
const fname = (id: string) => {
  const i = Number(id.replace(/\D/g, "")) || 0;
  return NAMES[galleryLang][(i + 2) % 10];
};
galleryData.rpc = (fn, args) => {
  switch (fn) {
    case "my_friends":
      return [
        ...FRIENDS.map((id, i) => ({ id, name: fname(id), avatar_url: null, friend_code: `K${i}Q7P`, status: "friend" })),
        { id: "f9", name: fname("f9"), avatar_url: null, friend_code: "Z9X2C", status: "incoming" },
      ];
    case "recent_players":
      return [];
    case "my_stats":
      return [
        { game: "imposter", games: 14, wins: 6, points: 188, best: 24, last_played: ago(60) },
        { game: "bomb", games: 9, wins: 4, points: 97, best: 18, last_played: ago(300) },
        { game: "estates", games: 3, wins: 1, points: 41, best: 22, last_played: ago(3000) },
      ];
    case "public_profile": {
      const me = args.uid === "me";
      return [{
        id: args.uid,
        name: me ? NAMES[galleryLang][0] : fname(String(args.uid)),
        avatar_url: null,
        bio: me ? (galleryLang === "ar" ? "أحب لعبة المحتال وسهرات الجمعة" : "Imposter on Fridays, Estates on weekends") : galleryLang === "ar" ? "الفائز الدائم في القنبلة" : "Never loses at Bomb",
        fav_game: me ? "imposter" : "bomb",
        joined: ago(60 * 24 * 40),
        games: me ? 26 : 51,
        wins: me ? 11 : 23,
        points: me ? 326 : 612,
        best: 24,
        friends: me ? 5 : 9,
        won_games: me ? ["imposter", "bomb", "estates"] : ["bomb", "werewolf", "friends", "imposter", "spies"],
        played_games: me ? ["imposter", "bomb", "estates", "friends"] : ["bomb", "werewolf", "friends", "imposter", "spies", "teams"],
        relation: me ? "self" : args.uid === "u-new" ? "none" : "friend",
      }];
    }
    case "my_activity":
      return [
        { game: "imposter", points: 24, won: true, played_at: ago(35) },
        { game: "bomb", points: 9, won: false, played_at: ago(80) },
        { game: "estates", points: 22, won: true, played_at: ago(60 * 26) },
      ];
    case "friends_activity":
      return [
        { user_id: "f2", name: fname("f2"), avatar_url: null, game: "werewolf", points: 15, played_at: ago(12) },
        { user_id: "f1", name: fname("f1"), avatar_url: null, game: "bomb", points: 11, played_at: ago(60 * 5) },
      ];
    case "leaderboard":
      return FRIENDS.map((id, i) => ({ user_id: id, name: fname(id), avatar_url: null, points: 600 - i * 90, wins: 20 - i * 3, games: 40 - i * 4 }));
    default:
      return true;
  }
};
const fakeAccount = (lang: Lang): Account =>
  ({
    enabled: true,
    ready: true,
    user: { id: "me" },
    profile: { id: "me", name: NAMES[lang][0], avatar_url: null, friend_code: "A7K2M", bio: "", fav_game: "imposter" },
    avatar: undefined,
    signIn: async () => {},
    logIn: async () => "wrong",
    signUp: async () => "taken",
    signOut: async () => {},
    rename: async () => true,
    updateProfile: async () => true,
  }) as unknown as Account;

/* A pretend voice chat for the voice bar: ~v0 not joined, ~v1 joined and talking, ~v2 joined and muted. */
function fakeVoice(mode: string, state: RoomView): Voice {
  const ids = state.players.map((p) => p.id);
  const joined = mode === "1" || mode === "2" || mode === "3";
  return {
    supported: true,
    joined,
    joining: false,
    muted: mode === "2",
    error: null,
    speaking: new Set(joined ? [ids[1] ?? ids[0], ...(mode === "1" ? [state.you] : [])] : [ids[1] ?? ids[0]]),
    silenced: new Set(),
    links: joined
      ? Object.fromEntries(ids.filter((x) => x !== state.you).map((x, i) => [x, mode === "3" ? (i === 0 ? "connecting" : "failed") : "connected"]))
      : {},
    relay: true,
    needsTap: false,
    join: async () => {},
    leave: () => {},
    toggleMute: () => {},
    toggleSilence: () => {},
    retry: () => {},
    testSound: () => {},
    problems: mode === "3" ? ["10:41:02 a1b2: connection failed (ice failed, gathering complete)"] : [],
  } as unknown as Voice;
}

const NAMES: Record<Lang, string[]> = {
  en: ["Sara", "Omar", "Lina", "Yousif", "Huda", "Adam", "Reem", "Tariq", "Nour", "Malik"],
  ar: ["سارة", "عمر", "لينا", "يوسف", "هدى", "آدم", "ريم", "طارق", "نور", "مالك"],
};

/** Give the test players (A, B, Sara...) friendly names in the screen's language. */
function named(state: RoomView, lang: Lang): RoomView {
  const players = state.players.map((p, i) => ({ ...p, name: NAMES[lang][i % 10] }));
  return { ...state, players };
}

function One({ id }: { id: string }) {
  const [key, ui, viewer, shell, vmode] = id.split("~");
  const lang = (ui === "ar" ? "ar" : "en") as Lang;
  const t = useMemo(() => makeT(lang), [lang]);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    document.documentElement.dataset.shell = shell || "sand";
  }, [lang, shell]);
  galleryLang = lang;
  const list = ALL[key];
  const noop = () => {};
  const listen = () => () => {};
  const lobbyState = () => {
    const base = named(ALL[`lobby|lobby|${lang}`]?.[0] ?? ALL["lobby|lobby|en"][0], lang);
    return {
      ...base,
      code: "4821",
      locked: key !== "social|lobby-guest",
      players: base.players.map((p, i) => ({ ...p, connected: true, userId: i === 0 ? "me" : i === 1 ? "u-new" : undefined })),
    } as RoomView;
  };
  let screen;
  let voiceState: RoomView | null = null;
  if (vmode !== undefined && list) {
    const st = named(list[Math.min(Number(viewer) || 0, list.length - 1)], lang);
    const ids = st.players.map((p) => p.id);
    voiceState = { ...st, voice: ids.slice(0, Math.min(ids.length, vmode === "0" ? 2 : 3)).filter((x) => vmode !== "0" || x !== st.you).map((x, i) => ({ id: x, muted: vmode === "2" && x === st.you, away: false, i })) } as unknown as RoomView;
  }
  if (key === "home") {
    screen = <Home initialName="" initialCode="" error={null} onCreate={noop} onJoin={noop} onContact={noop} />;
  } else if (key === "social|welcome-login" || key === "social|welcome-signup") {
    screen = (
      <Welcome
        code=""
        onSignIn={noop}
        onGuest={noop}
        onAbout={noop}
        passwordAuth={<PasswordAuth account={fakeAccount(lang)} startOpen initialMode={key.endsWith("signup") ? "signup" : "login"} />}
      />
    );
  } else if (key === "social|account-signedout") {
    screen = (
      <>
        <Home initialName="" initialCode="" error={null} onCreate={noop} onJoin={noop} onContact={noop} />
        <AccountSheet account={{ ...fakeAccount(lang), user: null, profile: null } as unknown as Account} state={null} presence={PRESENCE} onClose={noop} />
      </>
    );
  } else if (key === "social|welcome" || key === "social|welcome-join") {
    screen = <Welcome code={key.endsWith("join") ? "4821" : ""} onSignIn={noop} onGuest={noop} onAbout={noop} />;
  } else if (key === "social|home-guest" || key === "social|home-signed") {
    screen = (
      <Home
        initialName={key.endsWith("signed") ? NAMES[lang][0] : ""}
        initialCode=""
        error={null}
        onCreate={noop}
        onJoin={noop}
        onContact={noop}
        onAbout={noop}
        extra={key.endsWith("signed") ? <HomeFriends presence={PRESENCE} onOpenFriends={noop} /> : <GuestNudge onSignIn={noop} />}
      />
    );
  } else if (key === "social|about") {
    screen = (
      <>
        <Home initialName="" initialCode="" error={null} onCreate={noop} onJoin={noop} onContact={noop} />
        <AboutSheet onClose={noop} />
      </>
    );
  } else if (key === "social|lobby" || key === "social|lobby-guest") {
    screen = <Lobby state={lobbyState()} send={noop} signedIn={key === "social|lobby"} presence={PRESENCE} />;
  } else if (key.startsWith("social|setup-")) {
    const base = lobbyState();
    const game = key.slice("social|setup-".length) as RoomView["settings"]["game"];
    const state = { ...base, you: base.hostId, settings: { ...base.settings, game } } as RoomView;
    screen = <Lobby state={state} send={noop} signedIn presence={PRESENCE} initialSetup />;
  } else if (key === "social|player" || key === "social|player-guest") {
    const state = lobbyState();
    const p = state.players[key === "social|player" ? 1 : 2];
    screen = (
      <>
        <Lobby state={state} send={noop} signedIn presence={PRESENCE} />
        <ProfileSheet userId={p.userId} player={p} state={state} send={noop} signedIn presence={PRESENCE} onClose={noop} />
      </>
    );
  } else if (key === "social|friend") {
    screen = (
      <>
        <Home initialName="" initialCode="" error={null} onCreate={noop} onJoin={noop} onContact={noop} />
        <ProfileSheet userId="f2" state={null} signedIn presence={PRESENCE} onClose={noop} />
      </>
    );
  } else if (key.startsWith("social|account-")) {
    screen = (
      <>
        <Home initialName="" initialCode="" error={null} onCreate={noop} onJoin={noop} onContact={noop} />
        <AccountSheet key={key} account={fakeAccount(lang)} state={null} presence={PRESENCE} onClose={noop} initialTab={key.slice(15) as never} />
      </>
    );
  } else if (key === "estates|walk") {
    screen = <EstatesWalkDemo lang={lang} />;
  } else if (!list) {
    screen = <p>Unknown screen {key}</p>;
  } else {
    const raw = list[Math.min(Number(viewer) || 0, list.length - 1)];
    const state = named(raw, lang);
    screen = state.game ? (
      <GameScreen state={state} send={noop} clockOffset={raw.serverNow - Date.now()} listen={listen} />
    ) : (
      <Lobby state={state} send={noop} />
    );
  }
  return (
    <LangContext.Provider value={{ lang, t }}>
      <div className="app">
        <nav className="topbar">
          <span className="topbar-start">
            <button type="button" className="btn-link">
              {t("leave")}
            </button>
          </span>
          <span className="topbar-end">
            <button type="button" className="lang-switch">
              {t("switchLang")}
            </button>
          </span>
        </nav>
        {voiceState && <VoiceBar state={voiceState} voice={fakeVoice(vmode === "4" ? "3" : vmode, voiceState)} initialOpen={vmode === "4"} />}
        {screen}
      </div>
    </LangContext.Provider>
  );
}

/** Sudan Estates with a roll every few seconds, to watch the token walk square by square. */
function EstatesWalkDemo({ lang }: { lang: Lang }) {
  const base = named(ALL["estates|roll|en"][0], lang);
  const [state, setState] = useState(base);
  useEffect(() => {
    const tick = setInterval(() => {
      setState((st) => {
        const g = st.game as unknown as { order: string[]; turn: string; die: number; players: Record<string, { pos: number }>; log: { seq: number; t: string; p: string; n: number }[]; phase: string; board: number };
        const n = 1 + Math.floor(Math.random() * 6);
        const who = g.turn;
        const size = getBoard(g.board).length;
        const seq = (g.log.at(-1)?.seq ?? 0) + 1;
        const nextTurn = g.order[(g.order.indexOf(who) + 1) % g.order.length];
        return {
          ...st,
          game: {
            ...g,
            phase: "roll",
            die: n,
            turn: nextTurn,
            players: { ...g.players, [who]: { ...g.players[who], pos: (g.players[who].pos + n) % size } },
            log: [...g.log, { seq, t: "roll", p: who, n }],
          },
        } as unknown as typeof st;
      });
    }, 4500);
    return () => clearInterval(tick);
  }, []);
  return <GameScreen state={state} send={() => {}} clockOffset={0} listen={() => () => {}} />;
}

const SOCIAL = [
  "estates|walk",
  "social|welcome",
  "social|welcome-join",
  "social|welcome-login",
  "social|welcome-signup",
  "social|account-signedout",
  "social|home-guest",
  "social|home-signed",
  "social|about",
  "social|lobby",
  "social|lobby-guest",
  "social|setup-imposter",
  "social|setup-categories",
  "social|setup-bomb",
  "social|setup-estates",
  "social|setup-spies",
  "social|player",
  "social|player-guest",
  "social|friend",
  "social|account-friends",
  "social|account-profile",
  "social|account-activity",
  "social|account-board",
];

function Index() {
  const q = new URLSearchParams(location.search);
  const [ui, setUi] = useState<"auto" | Lang>((q.get("ui") as Lang) || "auto");
  const keys = ["home", ...SOCIAL, ...Object.keys(ALL).sort()];
  const [only, setOnly] = useState(q.get("f") ?? "");
  return (
    <main style={{ padding: 16, color: "#fff", fontFamily: "system-ui" }}>
      <h1 style={{ fontSize: 22 }}>Arhkaka screens</h1>
      <p>
        Interface:{" "}
        {(["auto", "en", "ar"] as const).map((u) => (
          <button key={u} onClick={() => setUi(u)} style={{ fontWeight: ui === u ? 700 : 400, marginInlineEnd: 6 }}>
            {u}
          </button>
        ))}{" "}
        Filter: <input value={only} onChange={(e) => setOnly(e.target.value)} />
      </p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>
        {keys
          .filter((k) => k.includes(only))
          .flatMap((k) => {
            const lang = ui === "auto" ? (k.endsWith("|ar") ? "ar" : "en") : ui;
            const viewers = q.get("all") ? (ALL[k] ?? [0]).map((_, i) => i) : (ALL[k]?.length ?? 1) > 1 ? [0, 1] : [0];
            return viewers.map((v) => (
              <figure key={k + v} style={{ margin: 0 }}>
                <figcaption style={{ fontSize: 12 }}>
                  {k} · viewer {v}
                </figcaption>
                <iframe title={k} src={`#${k}~${lang}~${v}${q.get("shell") ? `~${q.get("shell")}` : ""}`} width={Number(q.get("w")) || 390} height={Number(q.get("h")) || 780} style={{ border: "1px solid #555", borderRadius: 12 }} />
              </figure>
            ));
          })}
      </div>
    </main>
  );
}

function Gallery() {
  const [hash, setHash] = useState(() => decodeURIComponent(location.hash.slice(1)));
  useEffect(() => {
    const on = () => setHash(decodeURIComponent(location.hash.slice(1)));
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  return hash ? <One id={hash} /> : <Index />;
}

createRoot(document.getElementById("app")!).render(<Gallery />);
