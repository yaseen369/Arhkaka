/**
 * Voice chat controls: a button in the top bar (how many people are in the
 * voice chat, lights up when someone talks), a quick mute button while you're
 * in, and a sheet with everyone in the chat.
 */
import { useState } from "react";
import type { RoomView } from "../shared/types";
import { Avatar } from "./components";
import { useT, type StringKey } from "./i18n";
import type { Voice } from "./voice";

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

/** Top-bar buttons: open the voice chat, and (while in it) mute yourself. */
export function VoiceButtons({ state, voice }: { state: RoomView; voice: Voice }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const count = state.voice.length;
  const talking = voice.joined && voice.speaking.size > 0;
  return (
    <>
      <span className="voice-buttons">
        <button
          type="button"
          className={`voice-open${voice.joined ? " is-in" : ""}${talking ? " is-talking" : ""}${voice.joined && (voice.needsTap || Object.values(voice.links).includes("failed")) ? " has-trouble" : ""}`}
          onClick={() => setOpen(true)}
          aria-label={t("voiceTitle")}
          title={t("voiceTitle")}
        >
          <HeadsetIcon />
          {count > 0 && <span className="voice-count">{count}</span>}
        </button>
        {voice.joined && (
          <button
            type="button"
            className={`voice-mic${voice.muted ? " is-muted" : ""}${voice.speaking.has(state.you) ? " is-talking" : ""}`}
            onClick={voice.toggleMute}
            aria-pressed={voice.muted}
            aria-label={voice.muted ? t("voiceUnmute") : t("voiceMute")}
            title={voice.muted ? t("voiceUnmute") : t("voiceMute")}
          >
            <MicIcon off={voice.muted} />
          </button>
        )}
      </span>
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
                      {!m.away && !isMe && voice.joined && link && link !== "connected" && (
                        <span className={`voice-tag is-${link}`}>{t(link === "failed" ? "voiceFailed" : "voiceConnecting")}</span>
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

        {voice.joined && (voice.needsTap || Object.values(voice.links).includes("failed")) && (
          <div className="voice-trouble" role="status">
            <p>{voice.needsTap ? t("voiceNeedsTap") : voice.relay ? t("voiceFailedHelp") : t("voiceNoRelayHelp")}</p>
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
        {voice.joined && <p className="hint-line voice-tip">{t("voiceTip")}</p>}
      </section>
    </div>
  );
}
