import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ErrorCode, Lang } from "../shared/types";
import { Confetti } from "./Confetti";
import { AccountSheet } from "./AccountSheet";
import { PasswordAuth } from "./PasswordAuth";
import { ErrorBoundary } from "./ErrorBoundary";
import { api, useAccount, useInvites, usePresence } from "./account";
import { Avatar } from "./components";
import { ContactSheet } from "./ContactSheet";
import { AboutSheet } from "./AboutSheet";
import { GuestNudge, HomeFriends } from "./HomeFriends";
import { Welcome } from "./screens/Welcome";
import { ThemeSheet } from "./ThemeSheet";
import { ReactionButton, ReactionLayer } from "./Reactions";
import { loadTheme } from "./theme";
import { VoiceBar } from "./VoiceChat";
import { useVoice } from "./voice";
import { setMuted, sfx, unlockAudio, useMuted } from "./fx";
import { useGameFx } from "./useGameFx";
import { useWakeLock } from "./useWakeLock";
import { Toast } from "./components";
import { LangContext, browserLang, makeT, useT, type StringKey } from "./i18n";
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
  const [themeOpen, setThemeOpen] = useState(false);
  const [theme, setTheme] = useState(loadTheme);
  const [accountOpen, setAccountOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [guest, setGuest] = useState(() => load("arhkaka.guest") === "1");
  const closeAccount = useCallback(() => setAccountOpen(false), []);
  const account = useAccount();
  const { invites, dismiss: dismissInvite } = useInvites(account.user?.id ?? null);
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
  const voice = useVoice(session ? state : null, send, listen);
  const muted = useMuted();
  useGameFx(session ? state : null);
  useWakeLock(!!session && !!state);
  const presence = usePresence(account.user?.id ?? null, !session ? "online" : state?.game ? "playing" : "room");

  // Tell players when the host role or the room lock changes.
  const hostId = state?.hostId ?? null;
  const locked = state?.locked ?? false;
  const prevRoom = useRef<{ host: string | null; locked: boolean } | null>(null);
  useEffect(() => {
    if (!state) {
      prevRoom.current = null;
      return;
    }
    const prev = prevRoom.current;
    prevRoom.current = { host: hostId, locked };
    if (!prev) return;
    if (prev.host !== hostId && hostId) {
      const name = state.players.find((p) => p.id === hostId)?.name ?? "";
      setToast(hostId === state.you ? t("toastYouHost") : t("toastNewHost", { name }));
    } else if (prev.locked !== locked && state.hostId !== state.you) {
      setToast(locked ? t("toastLocked") : t("toastUnlocked"));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hostId, locked, !!state]);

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
    setSession({ name, code, lang, create, avatar: account.avatar });
  };

  /** Accept a friend's invite: leave the current room (if any) and join theirs. */
  const joinInvite = (code: string, id: number) => {
    void dismissInvite(id);
    const name = session?.name || account.profile?.name || load("sahra.name") || "";
    saveSeat(null);
    setUrlRoom(code);
    setLinkCode(code);
    if (!name) {
      setSession(null); // ask for a name first, with the code filled in
      return;
    }
    start(name, code, false);
  };

  const leave = () => {
    setSession(null);
    saveSeat(null);
    setUrlRoom(null);
    setLinkCode("");
  };

  let screen;
  if (!session && account.enabled && !account.ready) {
    screen = (
      <main className="screen center">
        <span className="spinner" aria-hidden="true" />
        <p className="loading">{t("connecting")}</p>
      </main>
    );
  } else if (!session && account.enabled && !account.user && !guest) {
    screen = (
      <Welcome
        code={linkCode}
        onSignIn={() => void account.signIn()}
        onGuest={() => {
          save("arhkaka.guest", "1");
          setGuest(true);
        }}
        onAbout={() => setAboutOpen(true)}
        passwordAuth={<PasswordAuth account={account} />}
      />
    );
  } else if (!session) {
    screen = (
      <Home
        onAbout={() => setAboutOpen(true)}
        extra={
          !account.enabled || linkCode ? null : account.user ? (
            <HomeFriends presence={presence} onOpenFriends={() => setAccountOpen(true)} />
          ) : (
            <GuestNudge onSignIn={() => setAccountOpen(true)} />
          )
        }
        key={account.profile?.name ?? "home"}
        initialName={load("sahra.name") ?? account.profile?.name ?? ""}
        initialCode={linkCode}
        error={homeError}
        onCreate={(name) => start(name, newRoomCode(), true)}
        onJoin={(name, code) => start(name, code, false)}
        onContact={() => setContactOpen(true)}
      />
    );
  } else if (!state) {
    screen = <Joining code={session.code} onBack={leave} />;
  } else if (state.game) {
    screen = <GameScreen state={state} send={send} clockOffset={clockOffset} listen={listen} />;
  } else {
    screen = <Lobby state={state} send={send} signedIn={!!account.user} presence={presence} />;
  }

  return (
    <LangContext.Provider value={{ lang, t }}>
      <div className="app">
        <nav className="topbar">
          {session ? (
            <span className="topbar-start">
              <button type="button" className="btn-link" onClick={leave}>
                {t("leave")}
              </button>
              {state && <ReactionButton send={send} />}
            </span>
          ) : (
            <span />
          )}
          <span className="topbar-end">
            {account.enabled && (
              <button
                type="button"
                className={`account-button${account.profile || session ? "" : " is-signed-out"}`}
                onClick={() => setAccountOpen(true)}
                aria-label={account.profile ? t("accTitle") : t("homeSignIn")}
                title={account.profile ? t("accTitle") : t("homeSignIn")}
              >
                {account.profile ? (
                  <Avatar player={{ id: account.profile.id, name: account.profile.name, avatar: account.avatar }} size={30} />
                ) : (
                  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                    <circle cx="12" cy="8" r="4" fill="currentColor" />
                    <path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7z" fill="currentColor" />
                  </svg>
                )}
                {!account.profile && !session && <span className="account-label">{t("homeSignIn")}</span>}
              </button>
            )}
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
            <button type="button" className="theme-toggle" onClick={() => setThemeOpen(true)} aria-label={t("themeButton")} title={t("themeButton")}>
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                <path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.7-.8 1.7-1.6 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-.9.8-1.6 1.7-1.6H16a5 5 0 0 0 5-5c0-4-4-7.4-9-7.4z" fill="none" stroke="currentColor" strokeWidth="1.8" />
                <circle cx="7.5" cy="11" r="1.5" fill="currentColor" />
                <circle cx="10.5" cy="7" r="1.5" fill="currentColor" />
                <circle cx="15" cy="7.5" r="1.5" fill="currentColor" />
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
        {session && state && (
          <ErrorBoundary
            fallback={(e, reset) => (
              <p className="voice-error voice-crash" role="alert">
                {t("voiceCrashed")} <span dir="ltr">({e.message})</span>{" "}
                <button type="button" className="btn-link" onClick={reset}>
                  {t("voiceTryAgain")}
                </button>
              </p>
            )}
          >
            <VoiceBar state={state} voice={voice} />
          </ErrorBoundary>
        )}
        {screen}
        {session && state && <ReactionLayer state={state} listen={listen} />}
        <Toast message={toast} onDone={() => setToast(null)} />
        {themeOpen && <ThemeSheet theme={theme} onPick={setTheme} onClose={() => setThemeOpen(false)} />}
        {aboutOpen && <AboutSheet onClose={() => setAboutOpen(false)} />}
        {contactOpen && <ContactSheet state={session ? state : null} onClose={closeContact} />}
        {accountOpen && <AccountSheet account={account} state={session ? state : null} presence={presence} onClose={closeAccount} />}
        {invites
          .filter((i) => i.kind === "ask" || i.room !== state?.code)
          .filter((i) => !(i.kind === "ask" && state?.players.some((p) => p.userId === i.from_user && p.connected)))
          .slice(0, 1)
          .map((i) => (
            <div key={i.id} className="invite-banner" role="alert">
              <Avatar player={{ id: i.from_user, name: i.name, avatar: i.avatar_url ?? undefined }} size={36} />
              {i.kind === "ask" ? (
                <>
                  <p className="invite-text">{t(session && state ? "askFrom" : "askFromNoRoom", { name: i.name })}</p>
                  {session && state && (
                    <button
                      type="button"
                      className="btn btn-primary btn-small"
                      onClick={() => void api.inviteFriend(i.from_user, state.code).then(() => dismissInvite(i.id))}
                    >
                      {t("accInvite")}
                    </button>
                  )}
                </>
              ) : (
                <>
                  <p className="invite-text">{t("accInviteFrom", { name: i.name, code: i.room ?? "" })}</p>
                  <button type="button" className="btn btn-primary btn-small" onClick={() => i.room && joinInvite(i.room, i.id)}>
                    {t("join")}
                  </button>
                </>
              )}
              <button type="button" className="btn-link" aria-label={t("contactClose")} onClick={() => void dismissInvite(i.id)}>
                ✕
              </button>
            </div>
          ))}
        <Confetti />
      </div>
    </LangContext.Provider>
  );
}

/** While the room connects: a spinner, the code, and a way back if it takes too long. */
function Joining({ code, onBack }: { code: string; onBack: () => void }) {
  const { t } = useT();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(id);
  }, []);
  return (
    <main className="screen center joining" aria-busy="true">
      <span className="spinner" aria-hidden="true" />
      <p className="joining-title">{t("joiningRoom", { code })}</p>
      {slow && (
        <div className="joining-slow" role="status">
          <p>{t("joiningSlow")}</p>
          <button type="button" className="btn btn-quiet" onClick={onBack}>
            {t("joiningBack")}
          </button>
        </div>
      )}
    </main>
  );
}
