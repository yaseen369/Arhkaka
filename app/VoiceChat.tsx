/**
 * Voice chat controls: a bar under the top bar in every room screen, and a
 * sheet with everyone in the chat.
 */
import { useState } from "react";
import { load, save } from "./useRoom";
import type { RoomView } from "../shared/types";
import { Avatar } from "./components";
import { useT, type StringKey } from "./i18n";
import type { Voice } from "./voice";

/** Brave's Shields can block the voice connections. */
const isBrave = typeof navigator !== "undefined" && "brave" in navigator;

function MicIcon({ off = false }: { off?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
      <path d="M6 11a6 6 0 0 0 12 0M12 17v4M8.5 21h7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      {off && <path d="M4 4l16 16" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />}
    </svg>
  );
}

function HeadsetIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path d="M4 14v-2a8 8 0 0 1 16 0v2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <rect x="3" y="13" width="5" height="7" rx="2" fill="currentColor" />
      <rect x="16" y="13" width="5" height="7" rx="2" fill="currentColor" />
    </svg>
  );
}

function SpeakerIcon({ off = false }: { off?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
      {off ? (
        <path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      ) : (
        <path d="M16 8.5a5 5 0 0 1 0 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      )}
    </svg>
  );
}

/**
 * The voice bar: a clear strip under the top bar in every room screen. Before
 * you join it says who is talking and has a big "Join voice" button; once
 * you're in it shows everyone in the voice chat (lit up while they talk), with
 * Mute and Leave right there. Tapping the faces opens the full voice sheet.
 */
export function VoiceBar({ state, voice, initialOpen = false }: { state: RoomView; voice: Voice; initialOpen?: boolean }) {
  const { t } = useT();
  const [open, setOpen] = useState(initialOpen);
  const [hint, setHint] = useState(() => load("arhkaka.voiceHint") !== "1");
  const closeHint = () => {
    save("arhkaka.voiceHint", "1");
    setHint(false);
  };
  const members = state.voice;
  const person = (id: string) => state.players.find((p) => p.id === id) ?? { id, name: "?" };
  const trouble = voice.joined && (voice.needsTap || Object.values(voice.links).includes("failed"));
  const inGame = !!state.game;
  const label = members.length
    ? t("voiceBarIn", { n: members.length })
    : t("voiceBarEmpty");
  return (
    <>
      <section
        className={`voice-bar${voice.joined ? " is-in" : ""}${voice.speaking.size ? " is-live" : ""}${trouble ? " has-trouble" : ""}${inGame ? " is-compact" : ""}`}
        aria-label={t("voiceTitle")}
      >
        <button
          type="button"
          className="voice-bar-main"
          onClick={() => {
            if (voice.needsTap) voice.retry();
            setOpen(true);
          }}
        >
          <span className="voice-bar-icon" aria-hidden="true">
            <HeadsetIcon />
          </span>
          <span className="voice-bar-text">
            <span className="voice-bar-title">{t("voiceTitle")}</span>
            <span className="voice-bar-sub">{trouble ? t("voiceBarTrouble") : voice.joined ? t(voice.muted ? "voiceBarYouMuted" : "voiceBarYouLive") : label}</span>
          </span>
          {members.length > 0 && (
            <span className="voice-bar-faces" aria-hidden="true">
              {members.slice(0, 4).map((m) => (
                <span
                  key={m.id}
                  className={`voice-face${voice.speaking.has(m.id) ? " is-talking" : ""}${m.muted ? " is-muted" : ""}${
                    voice.joined && m.id !== state.you && voice.links[m.id] !== "connected" ? ` is-${voice.links[m.id] === "failed" ? "failed" : "linking"}` : ""
                  }`}
                >
                  <Avatar player={person(m.id)} size={26} />
                </span>
              ))}
              {members.length > 4 && <span className="voice-face voice-more">+{members.length - 4}</span>}
            </span>
          )}
        </button>
        {voice.joined ? (
          <span className="voice-bar-actions">
            <button
              type="button"
              className={`voice-bar-mic${voice.muted ? " is-muted" : ""}${voice.speaking.has(state.you) ? " is-talking" : ""}`}
              onClick={voice.toggleMute}
              aria-pressed={voice.muted}
            >
              <MicIcon off={voice.muted} />
              <span>{voice.muted ? t("voiceBarUnmute") : t("voiceBarMute")}</span>
            </button>
            <button type="button" className="voice-bar-leave" onClick={voice.leave} aria-label={t("voiceLeave")} title={t("voiceLeave")}>
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
              </svg>
            </button>
          </span>
        ) : (
          <button
            type="button"
            className="voice-bar-join"
            disabled={voice.joining}
            onClick={() => {
              closeHint();
              void voice.join();
            }}
          >
            <MicIcon />
            <span>{voice.joining ? t("voiceJoining") : t("voiceBarJoin")}</span>
          </button>
        )}
      </section>
      {hint && !voice.joined && !inGame && (
        <p className="voice-hint" role="note">
          <span>{t("voiceBarHint")}</span>
          <button type="button" className="btn-link" onClick={closeHint}>
            {t("voiceBarHintOk")}
          </button>
        </p>
      )}
      {open && <VoiceSheet state={state} voice={voice} onClose={() => setOpen(false)} />}
    </>
  );
}

function VoiceSheet({ state, voice, onClose }: { state: RoomView; voice: Voice; onClose: () => void }) {
  const { t } = useT();
  const members = [...state.voice].sort((a, b) => (a.id === state.you ? -1 : b.id === state.you ? 1 : 0));
  const person = (id: string) => state.players.find((p) => p.id === id) ?? { id, name: "?" };
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <section className="sheet voice-sheet" role="dialog" aria-modal="true" aria-labelledby="voice-title" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2 id="voice-title" className="sheet-title">
            <HeadsetIcon /> {t("voiceTitle")}
          </h2>
        </div>
        {!voice.joined && <p className="sheet-intro hint-line">{t("voiceIntro")}</p>}

        {members.length === 0 ? (
          <p className="empty-note">{t("voiceNobody")}</p>
        ) : (
          <ul className="voice-list">
            {members.map((m) => {
              const isMe = m.id === state.you;
              const link = voice.links[m.id];
              const silenced = voice.silenced.has(m.id);
              return (
                <li key={m.id} className={voice.speaking.has(m.id) ? "is-talking" : ""}>
                  <span className="voice-pic">
                    <Avatar player={person(m.id)} size={40} />
                  </span>
                  <span className="voice-who">
                    <span className="voice-name">
                      {person(m.id).name}
                      {isMe && <span className="you-tag">{t("you")}</span>}
                    </span>
                    <span className="voice-sub">
                      {m.muted && (
                        <span className="voice-tag is-muted">
                          <MicIcon off /> {t("voiceMutedTag")}
                        </span>
                      )}
                      {m.away && <span className="voice-tag is-away">{t("voiceAway")}</span>}
                      {!m.away && !isMe && voice.joined && (
                        <span className={`voice-tag is-${link ?? "connecting"}`}>
                          {t(link === "failed" ? "voiceFailed" : link === "connected" ? "voiceConnected" : "voiceConnecting")}
                        </span>
                      )}
                    </span>
                  </span>
                  {!isMe && voice.joined && (
                    <button
                      type="button"
                      className={`voice-silence${silenced ? " is-on" : ""}`}
                      onClick={() => voice.toggleSilence(m.id)}
                      aria-pressed={silenced}
                      aria-label={silenced ? t("voiceUnsilence") : t("voiceSilence")}
                      title={silenced ? t("voiceUnsilence") : t("voiceSilence")}
                    >
                      <SpeakerIcon off={silenced} />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {voice.error && <p className="voice-error">{t(`voiceErr_${voice.error}` as StringKey)}</p>}
        {voice.problems.length > 0 && (
          <details className="voice-details">
            <summary>{t("voiceDetails")}</summary>
            <pre dir="ltr">{voice.problems.join("\n")}</pre>
          </details>
        )}

        {voice.joined && (voice.needsTap || Object.values(voice.links).includes("failed")) && (
          <div className="voice-trouble" role="status">
            <p>{voice.needsTap ? t("voiceNeedsTap") : voice.relay ? t("voiceFailedHelp") : t("voiceNoRelayHelp")}</p>
            {!voice.needsTap && isBrave && <p>{t("voiceBraveHelp")}</p>}
            <button type="button" className="btn btn-primary" onClick={voice.retry}>
              {voice.needsTap ? t("voiceTapToHear") : t("voiceTryAgain")}
            </button>
          </div>
        )}

        {voice.joined ? (
          <div className="btn-row">
            <button type="button" className="btn btn-quiet" onClick={voice.leave}>
              {t("voiceLeave")}
            </button>
            <button type="button" className={`btn btn-big ${voice.muted ? "btn-primary" : "btn-quiet"}`} onClick={voice.toggleMute}>
              <MicIcon off={!voice.muted} /> {voice.muted ? t("voiceUnmute") : t("voiceMute")}
            </button>
          </div>
        ) : (
          <button type="button" className="btn btn-primary btn-big" disabled={voice.joining} onClick={() => void voice.join()}>
            <MicIcon /> {voice.joining ? t("voiceJoining") : t("voiceJoin")}
          </button>
        )}
        {voice.joined && (
          <p className="hint-line voice-tip">
            {t("voiceTip")}{" "}
            <button type="button" className="btn-link" onClick={voice.testSound}>
              {t("voiceTestSound")}
            </button>
          </p>
        )}
      </section>
    </div>
  );
}
