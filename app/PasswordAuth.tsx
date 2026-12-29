/**
 * Log in, or make an account, with a username and password: the other way in
 * besides Google. Used on the Welcome screen and in the account sheet.
 */
import { useState, type FormEvent } from "react";
import { USERNAME_RE, cleanUsername, type Account, type AuthError } from "./account";
import { Segmented } from "./components";
import { useT, type StringKey } from "./i18n";

type Mode = "login" | "signup";

export function PasswordAuth({ account, startOpen = false, initialMode = "login" }: { account: Account; startOpen?: boolean; initialMode?: Mode }) {
  const { t } = useT();
  const [open, setOpen] = useState(startOpen);
  const [mode, setMode] = useState<Mode>(initialMode);
  const [who, setWho] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AuthError | "mismatch" | null>(null);

  if (!open) {
    return (
      <button type="button" className="btn btn-quiet btn-big pw-open" onClick={() => setOpen(true)}>
        <UserIcon />
        {t("pwOpen")}
      </button>
    );
  }

  const nameOk = mode === "login" || USERNAME_RE.test(cleanUsername(who));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (mode === "signup" && password !== again) {
      setError("mismatch");
      return;
    }
    setBusy(true);
    setError(null);
    const problem = mode === "login" ? await account.logIn(who, password) : await account.signUp(who, password);
    setBusy(false);
    setError(problem);
  };

  return (
    <form className="pw-auth" onSubmit={submit} noValidate>
      <Segmented
        label={t("pwOpen")}
        value={mode}
        onChange={(m) => {
          setMode(m);
          setError(null);
        }}
        options={[
          { value: "login", label: t("pwLogin") },
          { value: "signup", label: t("pwSignup") },
        ]}
      />
      <div className="field">
        <label htmlFor="pw-user">{t("pwUsername")}</label>
        <input
          id="pw-user"
          value={who}
          maxLength={mode === "login" ? 80 : 16}
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          dir="ltr"
          placeholder={t("pwUsernamePh")}
          onChange={(e) => {
            setWho(mode === "signup" ? e.target.value.toLowerCase().replace(/\s/g, "") : e.target.value);
            setError(null);
          }}
        />
        {mode === "signup" && <p className={`setting-hint${who && !nameOk ? " is-bad" : ""}`}>{t("pwUsernameRule")}</p>}
      </div>
      <div className="field">
        <label htmlFor="pw-pass">{t("pwPassword")}</label>
        <div className="pw-row">
          <input
            id="pw-pass"
            type={show ? "text" : "password"}
            value={password}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            dir="ltr"
            onChange={(e) => {
              setPassword(e.target.value);
              setError(null);
            }}
          />
          <button type="button" className="btn-link pw-show" onClick={() => setShow((v) => !v)} aria-pressed={show}>
            {show ? t("pwHide") : t("pwShow")}
          </button>
        </div>
        {mode === "signup" && <p className="setting-hint">{t("pwPasswordRule")}</p>}
      </div>
      {mode === "signup" && (
        <div className="field">
          <label htmlFor="pw-again">{t("pwAgain")}</label>
          <input
            id="pw-again"
            type={show ? "text" : "password"}
            value={again}
            autoComplete="new-password"
            dir="ltr"
            onChange={(e) => {
              setAgain(e.target.value);
              setError(null);
            }}
          />
        </div>
      )}
      {error && (
        <p className="field-error" role="alert">
          {t(`pwErr_${error}` as StringKey)}
        </p>
      )}
      <button
        type="submit"
        className="btn btn-primary btn-big"
        disabled={busy || !who.trim() || !password || (mode === "signup" && (!nameOk || password.length < 6 || !again))}
      >
        {busy ? t("connecting") : mode === "login" ? t("pwLogin") : t("pwSignupGo")}
      </button>
      {mode === "signup" && <p className="setting-hint">{t("pwNoReset")}</p>}
    </form>
  );
}

function UserIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <circle cx="12" cy="8" r="4" fill="currentColor" />
      <path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" fill="currentColor" />
    </svg>
  );
}
