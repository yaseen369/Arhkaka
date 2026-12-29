/** About Arhkaka and the person who made it, with a few quick answers. */
import { useEffect } from "react";
import { useT, type StringKey } from "./i18n";

const PORTFOLIO = "https://yaseen369.github.io/";
const FAQ = ["account", "free", "players", "voice", "data"] as const;
const POLICIES = ["privacy", "terms"] as const;

export function AboutSheet({ onClose, onContact }: { onClose: () => void; onContact: () => void }) {
  const { t } = useT();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <section className="sheet about-sheet" role="dialog" aria-modal="true" aria-labelledby="about-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="about-title" className="sheet-title">
          {t("aboutTitle")}
        </h2>
        <p>{t("aboutApp")}</p>

        <section className="about-dev">
          <h3 className="game-group-title">{t("aboutDevTitle")}</h3>
          <div className="about-dev-card">
            <span className="about-dev-mark" aria-hidden="true">
              YA
            </span>
            <div>
              <p className="about-dev-name">{t("aboutDevName")}</p>
              <p className="about-dev-role">{t("aboutDevRole")}</p>
            </div>
          </div>
          <p>{t("aboutDevText")}</p>
          <div className="about-actions">
            <a className="btn btn-primary" href={PORTFOLIO} target="_blank" rel="noopener">
              {t("aboutPortfolio")}
            </a>
            <button
              type="button"
              className="btn btn-quiet"
              onClick={() => {
                onClose();
                onContact();
              }}
            >
              {t("aboutContact")}
            </button>
          </div>
        </section>

        <section className="about-faq">
          <h3 className="game-group-title">{t("aboutFaqTitle")}</h3>
          {FAQ.map((q) => (
            <details key={q}>
              <summary>{t(`faq_${q}_q` as StringKey)}</summary>
              <p>{t(`faq_${q}_a` as StringKey)}</p>
            </details>
          ))}
        </section>

        <section className="about-faq">
          <h3 className="game-group-title">{t("aboutPolicyTitle")}</h3>
          {POLICIES.map((q) => (
            <details key={q}>
              <summary>{t(`policy_${q}_title` as StringKey)}</summary>
              <p>{t(`policy_${q}` as StringKey)}</p>
            </details>
          ))}
        </section>

        <button type="button" className="btn btn-quiet btn-big" onClick={onClose}>
          {t("close")}
        </button>
      </section>
    </div>
  );
}
