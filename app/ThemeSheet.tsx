/** Pick the app's colours. Opened from the top bar. */
import { useT, type StringKey } from "./i18n";
import { THEMES, THEME_SWATCH, saveTheme, type Theme } from "./theme";

export function ThemeSheet({ theme, onPick, onClose }: { theme: Theme; onPick: (t: Theme) => void; onClose: () => void }) {
  const { t } = useT();
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <section className="sheet theme-sheet" role="dialog" aria-modal="true" aria-labelledby="theme-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="theme-title" className="sheet-title">
          {t("themeTitle")}
        </h2>
        <ul className="theme-list" role="radiogroup" aria-labelledby="theme-title">
          {THEMES.map((id) => {
            const s = THEME_SWATCH[id];
            return (
              <li key={id}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={theme === id}
                  className={`theme-pick${theme === id ? " is-on" : ""}`}
                  onClick={() => {
                    saveTheme(id);
                    onPick(id);
                  }}
                >
                  <span className="theme-swatch" style={{ background: s.bg }} aria-hidden="true">
                    <span style={{ background: s.accent }} />
                    <span style={{ background: s.ink }} />
                  </span>
                  <span className="theme-name">{t(`theme_${id}` as StringKey)}</span>
                  {theme === id && <span className="theme-check" aria-hidden="true">✓</span>}
                </button>
              </li>
            );
          })}
        </ul>
        <button type="button" className="btn btn-primary btn-big" onClick={onClose}>
          {t("close")}
        </button>
      </section>
    </div>
  );
}
