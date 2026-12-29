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
  const [key, ui, viewer] = id.split("~");
  const lang = (ui === "ar" ? "ar" : "en") as Lang;
  const t = useMemo(() => makeT(lang), [lang]);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  }, [lang]);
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
  const [ui, setUi] = useState<"auto" | Lang>("auto");
  const keys = ["home", ...Object.keys(ALL).sort()];
  const [only, setOnly] = useState("");
  return (
    <main style={{ padding: 16, color: "#fff", fontFamily: "system-ui" }}>
      <h1 style={{ fontSize: 22 }}>Sahra screens</h1>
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
            const viewers = (ALL[k]?.length ?? 1) > 1 ? [0, 1] : [0];
            return viewers.map((v) => (
              <figure key={k + v} style={{ margin: 0 }}>
                <figcaption style={{ fontSize: 12 }}>
                  {k} · viewer {v}
                </figcaption>
                <iframe title={k} src={`#${k}~${lang}~${v}`} width={390} height={780} style={{ border: "1px solid #555", borderRadius: 12 }} />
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
