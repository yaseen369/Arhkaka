import { useEffect, useRef, useState } from "react";
import type { RoomView } from "../shared/types";
import { Segmented } from "./components";
import { CONTACT } from "./contact";
import { useT, type StringKey } from "./i18n";

type Kind = "suggestion" | "problem" | "other";

/**
 * "Contact the developer": write a suggestion or report a problem, then send
 * it by email or WhatsApp. The message includes the room and game, so reports
 * are easy to follow up.
 */
export function ContactSheet({ state, onClose }: { state: RoomView | null; onClose: () => void }) {
  const { t, lang } = useT();
  const [kind, setKind] = useState<Kind>("suggestion");
  const [text, setText] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const kindLabel = t(`contactKind_${kind}` as StringKey);
  const subject = `${t("appName")}: ${kindLabel}`;
  const details = [
    state ? `Room: ${state.code}` : null,
    state?.game ? `Game: ${state.game.id}` : state ? `Game: ${state.settings.game} (lobby)` : null,
    `Language: ${lang}`,
    kind === "problem" ? `Device: ${navigator.userAgent}` : null,
  ]
    .filter(Boolean)
    .join("\n");
  const body = `${text.trim()}\n\n---\n${details}`;
  const ready = text.trim().length > 0;

  const mailto = `mailto:${CONTACT.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  const whatsapp = `https://wa.me/${CONTACT.whatsapp}?text=${encodeURIComponent(`${subject}\n\n${body}`)}`;

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <section
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="contact-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-head">
          <h2 id="contact-title" className="block-title">
            {t("contactTitle")}
          </h2>
          <button type="button" className="btn-link" onClick={onClose}>
            {t("contactClose")}
          </button>
        </div>
        <p className="hint-line sheet-intro">{t("contactIntro")}</p>
        <Segmented
          label={t("contactTitle")}
          value={kind}
          onChange={setKind}
          options={(["suggestion", "problem", "other"] as Kind[]).map((k) => ({
            value: k,
            label: t(`contactKind_${k}` as StringKey),
          }))}
        />
        <label className="visually-hidden" htmlFor="contact-text">
          {t("contactPlaceholder")}
        </label>
        <textarea
          id="contact-text"
          ref={box}
          className="contact-text"
          rows={5}
          maxLength={1500}
          dir="auto"
          placeholder={t(kind === "problem" ? "contactPlaceholderProblem" : "contactPlaceholder")}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <div className="contact-send">
          <a className={`btn btn-primary${ready ? "" : " is-disabled"}`} href={ready ? mailto : undefined} aria-disabled={!ready}>
            {t("contactEmail")}
          </a>
          {CONTACT.whatsapp && (
            <a
              className={`btn btn-whatsapp${ready ? "" : " is-disabled"}`}
              href={ready ? whatsapp : undefined}
              target="_blank"
              rel="noopener noreferrer"
              aria-disabled={!ready}
            >
              {t("contactWhatsApp")}
            </a>
          )}
        </div>
        <p className="setting-hint">{t(CONTACT.whatsapp ? "contactNote" : "contactNoteEmail")}</p>
      </section>
    </div>
  );
}
