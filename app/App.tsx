import { useCallback, useEffect, useMemo, useState } from "react";
import type { ErrorCode, Lang } from "../shared/types";
import { Confetti } from "./Confetti";
import { ContactSheet } from "./ContactSheet";
import { setMuted, sfx, unlockAudio, useMuted } from "./fx";
import { useGameFx } from "./useGameFx";
import { Toast } from "./components";
import { LangContext, browserLang, makeT, type StringKey } from "./i18n";
import { Home } from "./screens/Home";
import { GameScreen } from "./screens/games";
import { Lobby } from "./screens/Lobby";
import { load, newRoomCode, save, useRoom, type Session } from "./useRoom";

/** Errors that end your time in the room and send you back home. */
const FATAL: ErrorCode[] = ["room_not_found", "room_full", "kicked"];

function roomFromUrl(): string {
  const code = new URLSearchParams(window.location.search).get("room") ?? "";
  return /^\d{4}$/.test(code) ? code : "";
}

function setUrlRoom(code: string | null) {
  const url = code ? `/?room=${code}` : "/";
  window.history.replaceState(null, "", url);
}

/** The room this tab is in, so a refresh puts you straight back in your seat. */
const SEAT_KEY = "sahra.seat";

function loadSeat(): { code: string; name: string } | null {
  try {
    const seat = JSON.parse(sessionStorage.getItem(SEAT_KEY) ?? "null");
    return seat && seat.code === roomFromUrl() && seat.name ? seat : null;
  } catch {
    return null;
  }
}

function saveSeat(seat: { code: string; name: string } | null) {
  try {
    if (seat) sessionStorage.setItem(SEAT_KEY, JSON.stringify(seat));
    else sessionStorage.removeItem(SEAT_KEY);
  } catch {
    /* storage unavailable: a refresh will show the join screen instead */
  }
}

export function App() {
  const [lang, setLang] = useState<Lang>(() => (load("sahra.lang") as Lang) || browserLang());
  const [session, setSession] = useState<Session | null>(() => {
    const seat = loadSeat();
    return seat ? { code: seat.code, name: seat.name, lang, create: false } : null;
  });
  const [homeError, setHomeError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [linkCode, setLinkCode] = useState(roomFromUrl);
  const [contactOpen, setContactOpen] = useState(false);
  const closeContact = useCallback(() => setContactOpen(false), []);
  const t = useMemo(() => makeT(lang), [lang]);

  // Right-to-left for Arabic: flips the whole layout.
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    document.title = t("appName");
    save("sahra.lang", lang);
  }, [lang, t]);

  const onError = useCallback(
    (code: ErrorCode) => {
      const message = t(`err_${code}` as StringKey);
      if (code === "room_taken") {
        setSession((s) => (s ? { ...s, code: newRoomCode() } : s));
        return;
      }
      if (FATAL.includes(code)) {
        setSession(null);
        saveSeat(null);
        setUrlRoom(null);
        setLinkCode("");
        setHomeError(message);
        return;
      }
      setToast(message);
    },
    [t],
  );

  const { state, status, clockOffset, send, listen } = useRoom(session, onError);
  const muted = useMuted();
  useGameFx(session ? state : null);

  // A new game (or going back to the lobby) starts at the top of the page, not
  // wherever the long lobby list was scrolled to.
  const screenKey = !session ? "home" : !state ? "wait" : state.game ? `${state.game.id}:${state.game.round}` : "lobby";
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [screenKey]);

  // Sound needs one tap to start; after that, buttons click softly.
  useEffect(() => {
    const onTap = (e: PointerEvent) => {
      unlockAudio();
      const el = e.target as HTMLElement | null;
      if (el?.closest?.(".btn:not(:disabled), .segmented button:not(:disabled), .game-pick:not(:disabled), .vote-option:not(:disabled), .option:not(:disabled), .est-chip, .sq, .team-player:not(:disabled)")) {
        sfx.tap();
      }
    };
    window.addEventListener("pointerdown", onTap);
    return () => window.removeEventListener("pointerdown", onTap);
  }, []);

  // Keep the room code in the address bar (so the link can be shared) and
  // remember this tab's seat (so refreshing goes straight back into the room).
  useEffect(() => {
    if (!state?.code || !session) return;
    setUrlRoom(state.code);
    saveSeat({ code: state.code, name: session.name });
  }, [state?.code, session]);

  const start = (name: string, code: string, create: boolean) => {
    save("sahra.name", name);
    setHomeError(null);
    setSession({ name, code, lang, create });
  };

  const leave = () => {
    setSession(null);
    saveSeat(null);
    setUrlRoom(null);
    setLinkCode("");
  };

  let screen;
  if (!session) {
    screen = (
      <Home
        initialName={load("sahra.name") ?? ""}
        initialCode={linkCode}
        error={homeError}
        onCreate={(name) => start(name, newRoomCode(), true)}
        onJoin={(name, code) => start(name, code, false)}
        onContact={() => setContactOpen(true)}
      />
    );
  } else if (!state) {
    screen = (
      <main className="screen center">
        <p className="loading">{t("connecting")}</p>
      </main>
    );
  } else if (state.game) {
    screen = <GameScreen state={state} send={send} clockOffset={clockOffset} listen={listen} />;
  } else {
    screen = <Lobby state={state} send={send} />;
  }

  return (
    <LangContext.Provider value={{ lang, t }}>
      <div className="app">
        <nav className="topbar">
          {session ? (
            <button type="button" className="btn-link" onClick={leave}>
              {t("leave")}
            </button>
          ) : (
            <span />
          )}
          <span className="topbar-end">
            <button
              type="button"
              className={`sound-toggle${muted ? " is-off" : ""}`}
              aria-pressed={!muted}
              aria-label={muted ? t("soundOff") : t("soundOn")}
              title={muted ? t("soundOff") : t("soundOn")}
              onClick={() => setMuted(!muted)}
            >
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
                {muted ? (
                  <path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                ) : (
                  <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                )}
              </svg>
            </button>
            <button type="button" className="btn-link contact-link" onClick={() => setContactOpen(true)}>
              {t("contactLink")}
            </button>
            <button
              type="button"
              className="lang-switch"
              lang={lang === "ar" ? "en" : "ar"}
              onClick={() => setLang(lang === "ar" ? "en" : "ar")}
            >
              {t("switchLang")}
            </button>
          </span>
        </nav>
        {session && state && status === "reconnecting" && (
          <p className="banner banner-warn" role="status">
            {t("connecting")}
          </p>
        )}
        {screen}
        <Toast message={toast} onDone={() => setToast(null)} />
        {contactOpen && <ContactSheet state={session ? state : null} onClose={closeContact} />}
        <Confetti />
      </div>
    </LangContext.Provider>
  );
}
