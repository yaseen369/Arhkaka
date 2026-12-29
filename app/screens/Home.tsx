import { useState, type FormEvent, type ReactNode } from "react";
import { GAME_IDS, MIN_PLAYERS, isTeamGame, type GameId } from "../../shared/types";
import { GameMark } from "../gameMarks";
import { HowToSheet } from "../HowToPlay";
import { useT, type StringKey } from "../i18n";
import { NightCourtyard } from "../scenes";

/** Convert Arabic-Indic digits to 0–9 and keep only digits. */
function cleanCode(raw: string): string {
  return raw
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/\D/g, "")
    .slice(0, 4);
}

export function Home({
  initialName,
  initialCode,
  error,
  onCreate,
  onJoin,
  onContact,
  onAbout,
  extra,
}: {
  initialName: string;
  initialCode: string;
  error: string | null;
  onCreate: (name: string) => void;
  onJoin: (name: string, code: string) => void;
  onContact: () => void;
  onAbout?: () => void;
  /** Shown under the name card: friends online for signed-in players, or a sign-in nudge for guests. */
  extra?: ReactNode;
}) {
  const { t, lang } = useT();
  const [how, setHow] = useState<GameId | null>(null);
  const [name, setName] = useState(initialName);
  const [code, setCode] = useState(initialCode);
  const [nameError, setNameError] = useState(false);

  const needName = () => {
    if (name.trim()) return false;
    setNameError(true);
    document.getElementById("name")?.focus();
    return true;
  };

  const create = () => {
    if (!needName()) onCreate(name.trim());
  };
  const join = (e: FormEvent) => {
    e.preventDefault();
    if (!needName() && code.length === 4) onJoin(name.trim(), code);
  };

  return (
    <main className="screen home">
      <NightCourtyard />
      <header className="home-hero">
        <h1 className="wordmark">{t("appName")}</h1>
        <p className="wordmark-other" lang={lang === "ar" ? "en" : "ar"} aria-hidden="true">
          {lang === "ar" ? "Arhkaka" : "ارحكاكا"}
        </p>
        <p className="tagline">{t("tagline")}</p>
      </header>

      <section className="home-card">
      <div className="field">
        <label htmlFor="name">{t("yourName")}</label>
        <input
          id="name"
          value={name}
          maxLength={16}
          autoComplete="nickname"
          placeholder={t("namePlaceholder")}
          aria-invalid={nameError}
          aria-describedby={nameError ? "name-error" : undefined}
          onChange={(e) => {
            setName(e.target.value);
            setNameError(false);
          }}
        />
        {nameError && (
          <p className="field-error" id="name-error">
            {t("nameNeeded")}
          </p>
        )}
      </div>

      {initialCode ? null : (
        <button type="button" className="btn btn-primary btn-big" onClick={create}>
          {t("create")}
        </button>
      )}

      <form className="join" onSubmit={join}>
        {initialCode ? null : <p className="join-label">{t("orJoin")}</p>}
        <div className="join-row">
          <label className="visually-hidden" htmlFor="code">
            {t("codeLabel")}
          </label>
          <input
            id="code"
            className="code-input"
            inputMode="numeric"
            autoComplete="off"
            placeholder={t("codePlaceholder")}
            value={code}
            dir="ltr"
            onChange={(e) => setCode(cleanCode(e.target.value))}
          />
          <button
            type="submit"
            className={`btn ${initialCode ? "btn-primary" : "btn-quiet"}`}
            disabled={code.length !== 4}
          >
            {t("join")}
          </button>
        </div>
      </form>

      {error && (
        <p className="banner banner-error" role="alert">
          {error}
        </p>
      )}
      </section>

      {extra}

      {!initialCode && (
        <section className="home-games" aria-labelledby="home-games-title">
          <h2 id="home-games-title" className="home-games-title">
            {t("homeGamesTitle", { n: GAME_IDS.length })}
          </h2>
          <ul className="home-game-list">
            {GAME_IDS.map((id) => (
              <li key={id}>
                <button type="button" className={`home-game g-${id}`} onClick={() => setHow(id)}>
                  <GameMark id={id} />
                  <span className="home-game-name">{t(`game_${id}` as StringKey)}</span>
                  <span className="home-game-desc">{t(`desc_${id}` as StringKey)}</span>
                  <span className="home-game-meta">
                    {isTeamGame(id) ? t("homeTeams") : t("minPlayers", { n: MIN_PLAYERS[id] })}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p className="home-steps">{t("homeSteps")}</p>
        </section>
      )}
      {how && <HowToSheet id={how} onClose={() => setHow(null)} />}

      <footer className="home-foot">
        <button type="button" className="btn-link" onClick={onContact}>
          {t("contactHomeLine")}
        </button>
        {onAbout && (
          <button type="button" className="btn-link" onClick={onAbout}>
            {t("aboutLink")}
          </button>
        )}
      </footer>
    </main>
  );
}
