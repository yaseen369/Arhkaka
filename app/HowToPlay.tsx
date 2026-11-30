/**
 * "How to play": the steps of a game, in a sheet. Opened from every game's
 * header and from the lobby, so nobody has to explain the rules out loud.
 */
import type { GameId } from "../shared/types";
import { GameMark } from "./gameMarks";
import { useT, type StringKey } from "./i18n";

export function HowToSheet({ id, onClose }: { id: GameId; onClose: () => void }) {
  const { t } = useT();
  const steps = t(`how_${id}` as StringKey).split("\n");
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <section className={`sheet how-sheet game-${id}`} role="dialog" aria-modal="true" aria-labelledby="how-title" onClick={(e) => e.stopPropagation()}>
        <div className="how-head">
          <GameMark id={id} />
          <div>
            <p className="how-kicker">{t("howTitle")}</p>
            <h2 id="how-title" className="sheet-title">
              {t(`game_${id}` as StringKey)}
            </h2>
          </div>
        </div>
        <ol className="how-steps">
          {steps.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>
        <button type="button" className="btn btn-primary btn-big" onClick={onClose}>
          {t("close")}
        </button>
      </section>
    </div>
  );
}
