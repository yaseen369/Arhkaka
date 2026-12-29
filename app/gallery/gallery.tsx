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
import "@fontsource-variable/baloo-bhaijaan-2";
import "@fontsource-variable/rubik";
import "../styles.css";
import "../themes.css";
import type { Lang, RoomView } from "../../shared/types";
import { LangContext, makeT } from "../i18n";
import { GameScreen } from "../screens/games";
import { Lobby } from "../screens/Lobby";
import { Home } from "../screens/Home";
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
  const [key, ui, viewer, shell] = id.split("~");
  const lang = (ui === "ar" ? "ar" : "en") as Lang;
  const t = useMemo(() => makeT(lang), [lang]);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    if (shell) document.documentElement.dataset.shell = shell;
  }, [lang, shell]);
  const list = ALL[key];
  const noop = () => {};
  const listen = () => () => {};
  let screen;
  if (key === "home") {
    screen = <Home initialName="" initialCode="" error={null} onCreate={noop} onJoin={noop} onContact={noop} />;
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
        {screen}
      </div>
    </LangContext.Provider>
  );
}

function Index() {
  const q = new URLSearchParams(location.search);
  const [ui, setUi] = useState<"auto" | Lang>((q.get("ui") as Lang) || "auto");
  const keys = ["home", ...Object.keys(ALL).sort()];
  const [only, setOnly] = useState(q.get("f") ?? "");
  return (
    <main style={{ padding: 16, color: "#fff", fontFamily: "system-ui" }}>
      <h1 style={{ fontSize: 22 }}>Arhakaka screens</h1>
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
                <iframe title={k} src={`#${k}~${lang}~${v}${q.get("shell") ? `~${q.get("shell")}` : ""}`} width={390} height={Number(q.get("h")) || 780} style={{ border: "1px solid #555", borderRadius: 12 }} />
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
