import type { FriendsView } from "../../../shared/types";
import { Avatar, nameOf } from "../../components";
import { GameHeader, PlayerStrip, RoundFooter, Scoreboard, WatchingBanner, playerOf, playersIn, useAct, type GameProps } from "../../gameUi";
import { useT } from "../../i18n";

export function FriendsScreen({ state, send, clockOffset }: GameProps) {
  const { t } = useT();
  const g = state.game as FriendsView;
  const act = useAct(send);
  const spotlight = playerOf(state, g.spotlightId);
  const isSpotlight = g.spotlightId === state.you;
  const results = g.phase === "results" ? g.results : null;
  const inRound = playersIn(state, g.order);
  const guessers = g.order.filter((id) => id !== g.spotlightId);

  // Who picked each option (results only).
  const pickers = (option: number) =>
    results ? Object.entries(results.picks).filter(([id, pick]) => pick === option && id !== g.spotlightId).map(([id]) => id) : [];

  const correct = results && results.answer !== null ? pickers(results.answer).length : 0;

  return (
    <main className={`screen game friends phase-${g.phase}`}>
      <GameHeader
        state={state}
        send={send}
        round={g.round}
        label={spotlight.name}
        deadline={g.deadline}
        clockOffset={clockOffset}
      />
      <WatchingBanner playing={g.playing} finished={!!results} />

      <section className="spotlight">
        <Avatar player={spotlight} size={64} />
        <p className="spotlight-about">
          {isSpotlight ? t("friendsAboutYou") : t("friendsAbout", { name: spotlight.name })}
        </p>
        <h2 className="spotlight-question">{g.question}</h2>
        {!results && (
          <p className="hint-line">
            {isSpotlight ? t("friendsPickYours") : t("friendsGuess", { name: spotlight.name })}
          </p>
        )}
      </section>

      <ul className="options">
        {g.options.map((text, i) => {
          const chosen = g.yourPick === i;
          const isAnswer = results?.answer === i;
          const who = pickers(i);
          return (
            <li key={i}>
              <button
                type="button"
                className={[
                  "option",
                  chosen ? "is-chosen" : "",
                  isAnswer ? "is-answer" : "",
                  results && !isAnswer ? "is-dim" : "",
                ].join(" ")}
                aria-pressed={chosen}
                disabled={!!results || !g.playing}
                onClick={() => act({ type: "pick", option: i })}
              >
                <span className="option-text">{text}</span>
                {results && who.length > 0 && (
                  <span className="option-pickers">
                    {who.map((id) => (
                      <Avatar key={id} player={{ id, name: nameOf(state.players, id) }} size={24} />
                    ))}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>

      {results ? (
        <>
          <p className="verdict-line friends-verdict">
            {results.answer === null
              ? t("friendsNoAnswer", { name: spotlight.name })
              : correct === 0
                ? t("friendsNobody")
                : correct === guessers.length
                  ? t("friendsEveryone")
                  : t("friendsKnew", { n: correct, m: guessers.length })}
          </p>
          <Scoreboard state={state} points={results.points} />
          <RoundFooter state={state} send={send} />
        </>
      ) : (
        <footer className="action-bar">
          <PlayerStrip players={inRound} highlight={g.answeredIds} current={g.spotlightId} />
          <p className="action-note">{t("answeredCount", { n: g.answeredIds.length, m: g.order.length })}</p>
        </footer>
      )}
    </main>
  );
}
