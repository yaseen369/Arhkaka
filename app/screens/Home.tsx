import { useState, type FormEvent } from "react";
import { useT } from "../i18n";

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
}: {
  initialName: string;
  initialCode: string;
  error: string | null;
  onCreate: (name: string) => void;
  onJoin: (name: string, code: string) => void;
  onContact: () => void;
}) {
  const { t } = useT();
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
      <header className="home-hero">
        <h1 className="wordmark">{t("appName")}</h1>
        <p className="tagline">{t("tagline")}</p>
      </header>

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

      <footer className="home-foot">
        <button type="button" className="btn-link" onClick={onContact}>
          {t("contactHomeLine")}
        </button>
      </footer>
    </main>
  );
}
