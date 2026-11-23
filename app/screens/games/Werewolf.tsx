import type { WerewolfView, WolfRole } from "../../../shared/types";
import { Avatar, SecretCard, nameOf } from "../../components";
import { GameHeader, PlayerStrip, RoundFooter, Scoreboard, WatchingBanner, playersIn, useAct, type GameProps } from "../../gameUi";
import { useT, type StringKey } from "../../i18n";

const ROLE_NAME: Record<WolfRole, StringKey> = {
  wolf: "roleWolf",
  seer: "roleSeer",
  doctor: "roleDoctor",
  villager: "roleVillager",
};
const ROLE_HOW: Record<WolfRole, StringKey> = {
  wolf: "roleWolfHow",
  seer: "roleSeerHow",
  doctor: "roleDoctorHow",
  villager: "roleVillagerHow",
};
const NIGHT_ASK: Record<WolfRole, StringKey> = {
  wolf: "nightWolf",
  seer: "nightSeer",
  doctor: "nightDoctor",
  villager: "nightVillager",
};

export function WerewolfScreen({ state, send, clockOffset }: GameProps) {
  const { t, lang } = useT();
  const g = state.game as WerewolfView;
  const act = useAct(send);
  const role = g.yourRole;
  const amAlive = g.alive.includes(state.you);
  const name = (id: string | null) => nameOf(state.players, id);
  const sep = lang === "ar" ? "، " : ", ";
  const results = g.results;

  // Who can be picked at night: the living, minus yourself (the doctor may pick themself), minus wolves for wolves.
  const nightChoices = g.alive.filter(
    (id) => (role === "doctor" || id !== state.you) && !(role === "wolf" && g.pack.includes(id)),
  );

  const pickList = (ids: string[], votes: Record<string, string>, withSkip: boolean) => (
    <ul className="vote-list">
      {[...ids, ...(withSkip ? ["skip"] : [])].map((id) => {
        const voters = Object.entries(votes)
          .filter(([, target]) => target === id)
          .map(([voter]) => voter);
        const chosen = g.yourTarget === id;
        return (
          <li key={id}>
            <button
              type="button"
              className={`vote-option${chosen ? " is-chosen" : ""}`}
              aria-pressed={chosen}
              disabled={!g.playing || !amAlive}
              onClick={() => act({ type: "target", target: id })}
            >
              {id === "skip" ? (
                <span className="vote-who">
                  <span className="vote-name">{t("wolfSkipVote")}</span>
                </span>
              ) : (
                <>
                  <Avatar player={{ id, name: name(id) }} size={40} />
                  <span className="vote-who">
                    <span className="vote-name">{name(id)}</span>
                  </span>
                </>
              )}
              {voters.length > 0 && (
                <span className="tally-voters">
                  {voters.map((v) => (
                    <Avatar key={v} player={{ id: v, name: name(v) }} size={22} />
                  ))}
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );

  return (
    <main className={`screen game werewolf phase-${g.phase}`}>
      <GameHeader
        state={state}
        send={send}
        round={g.round}
        label={g.phase === "night" ? t("nightN", { n: g.day }) : g.phase === "day" ? t("dayN", { n: g.day }) : t("game_werewolf")}
        deadline={g.deadline}
        clockOffset={clockOffset}
      />
      <WatchingBanner playing={g.playing} finished={!!results} />

      {g.phase === "roles" && role && (
        <>
          <SecretCard
            tone={role === "wolf" ? "imposter" : "word"}
            hint={t("holdToSeeRole")}
            front={
              <>
                <span className="card-label">{t("yourRole")}</span>
                <span className="card-word">{t(ROLE_NAME[role])}</span>
                <span className="card-note">{t(ROLE_HOW[role])}</span>
                {role === "wolf" && g.pack.length > 1 && (
                  <span className="card-note">
                    {t("yourPack", { names: g.pack.filter((id) => id !== state.you).map(name).join(sep) })}
                  </span>
                )}
              </>
            }
          />
          <footer className="action-bar">
            <PlayerStrip players={playersIn(state, g.order)} highlight={g.readyIds} />
            <p className="action-note">{t("readyCount", { n: g.readyIds.length, m: g.order.length })}</p>
            <button
              type="button"
              className="btn btn-primary btn-big"
              disabled={g.readyIds.includes(state.you)}
              onClick={() => act({ type: "wready" })}
            >
              {t("readyBtn")}
            </button>
          </footer>
        </>
      )}

      {g.phase === "night" && (
        <>
          <section className="night-sky" aria-hidden="true" />
          {g.playing && amAlive && role ? (
            <>
              <section className="block centered">
                <h2 className="vote-title">{t(NIGHT_ASK[role])}</h2>
                <p className="hint-line">{t("nightHint")}</p>
              </section>
              {pickList(nightChoices, role === "wolf" ? g.packVotes : {}, false)}
            </>
          ) : (
            <p className="hint-line">{amAlive ? t("watching") : t("wolfYouAreOut")}</p>
          )}
          {role === "seer" && g.seerChecks.length > 0 && <SeerNotes g={g} name={name} />}
          <footer className="action-bar">
            <p className="action-note">{t("nightDone", { n: g.doneIds.length, m: g.alive.length })}</p>
          </footer>
        </>
      )}

      {g.phase === "day" && (
        <>
          <section className="verdict">
            {g.lastNight?.victim ? (
              <>
                <Avatar player={{ id: g.lastNight.victim, name: name(g.lastNight.victim) }} size={64} />
                <h2 className="verdict-title">{t("wolfKilled", { name: name(g.lastNight.victim) })}</h2>
              </>
            ) : (
              <h2 className="verdict-title">{t("wolfNobodyDied")}</h2>
            )}
            <p className="verdict-line">{t("dayHint")}</p>
          </section>
          {role === "seer" && g.seerChecks.length > 0 && <SeerNotes g={g} name={name} />}
          {amAlive ? pickList(g.alive.filter((id) => id !== state.you), g.votes, true) : <p className="hint-line">{t("wolfYouAreOut")}</p>}
          <footer className="action-bar">
            <p className="action-note">{t("votedCount", { n: Object.keys(g.votes).length, m: g.alive.length })}</p>
          </footer>
        </>
      )}

      {g.lastExiled && g.phase === "night" && (
        <p className="banner">
          {g.lastExiled.id
            ? t("wolfExiled", { name: name(g.lastExiled.id), role: t(ROLE_NAME[g.lastExiled.role!]) })
            : t("wolfNoExile")}
        </p>
      )}

      {results && (
        <>
          <section className="verdict">
            <h2 className={`verdict-title${results.winner === "wolves" ? " is-wolves" : ""}`}>
              {results.winner === "wolves" ? t("wolvesWin") : t("villageWins")}
            </h2>
            {g.lastExiled?.id && (
              <p className="verdict-line">
                {t("wolfExiled", { name: name(g.lastExiled.id), role: t(ROLE_NAME[g.lastExiled.role!]) })}
              </p>
            )}
          </section>
          <section className="block">
            <h2 className="block-title">{t("wolfRoles")}</h2>
            <ul className="tally">
              {g.order.map((id) => (
                <li key={id} className={results.roles[id] === "wolf" ? "is-imposter" : ""}>
                  <Avatar player={{ id, name: name(id) }} size={32} />
                  <span className="tally-name">{name(id)}</span>
                  <span className="role-tag">{t(ROLE_NAME[results.roles[id]])}</span>
                  {!g.alive.includes(id) && <span className="tag">{t("wolfDead")}</span>}
                </li>
              ))}
            </ul>
          </section>
          <Scoreboard state={state} points={results.points} />
          <RoundFooter state={state} send={send} />
        </>
      )}
    </main>
  );
}

function SeerNotes({ g, name }: { g: WerewolfView; name: (id: string) => string }) {
  const { t } = useT();
  return (
    <section className="block seer-notes">
      <h2 className="block-title">{t("seerNotes")}</h2>
      <ul className="tally">
        {g.seerChecks.map((c, i) => (
          <li key={i} className={c.isWolf ? "is-imposter" : ""}>
            <Avatar player={{ id: c.target, name: name(c.target) }} size={28} />
            <span className="tally-name">{name(c.target)}</span>
            <span className="role-tag">{c.isWolf ? t("roleWolf") : t("seerNotWolf")}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
