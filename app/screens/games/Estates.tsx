import { useEffect, useState } from "react";
import type { EstatesEvent, EstatesView, Lang } from "../../../shared/types";
import {
  BOARD,
  CARDS,
  GROUP_COLORS,
  HOTEL,
  JAIL_FINE,
  groupSquares,
  isOwnable,
  mortgageValue,
  priceOf,
  unmortgageCost,
  type EstateSquare,
} from "../../../content/estates";
import { Avatar, nameOf } from "../../components";
import { GameHeader, RoundFooter, Scoreboard, WatchingBanner, useAct, type GameProps } from "../../gameUi";
import { useT, type StringKey, type T } from "../../i18n";
import { RollingDice, useCashChanges, useEstatesSounds, useFreshSquares, useHops } from "./estatesFx";

/** Each player's token colour, by their place in the turn order. */
const TOKENS = ["#ffc94a", "#ff6b8b", "#5fe3b5", "#7cc4ff", "#c59bff", "#ff9f5a", "#f4eeff", "#2fd1c5"];

/** Grid cell (row, column) of each square on an 11 × 11 board. Start is the bottom corner. */
function cellOf(i: number): [number, number] {
  if (i <= 10) return [11, 11 - i];
  if (i < 20) return [21 - i, 1];
  if (i <= 30) return [1, i - 19];
  return [i - 29, 11];
}

const SPECIAL: Partial<Record<EstateSquare["kind"], string>> = {
  start: "start",
  jail: "jail",
  rest: "rest",
  gotojail: "gotojail",
  luck: "luck",
  hood: "hood",
  court: "court",
};

/** Letters in the longest unbreakable piece of a label (soft hyphens and spaces may break). */
function longestPart(label: string): number {
  return Math.max(3, ...label.split(/[\s\u00ad]+/).map((w, k, all) => Array.from(w).length + (k < all.length - 1 ? 1 : 0)));
}

/** A card's text, with the room's Start money filled in. */
function cardText(deck: "luck" | "hood", card: number, lang: Lang, salary: number): string {
  return CARDS[deck][card].text[lang].split("{start}").join(String(salary));
}

function placeName(i: number, lang: Lang, t: T, short = false): string {
  const s = BOARD[i];
  if ("name" in s) return (short ? s.short : s.name)[lang];
  return t(`${short ? "sqs" : "sq"}_${SPECIAL[s.kind]}` as StringKey);
}

export function EstatesScreen({ state, send, clockOffset }: GameProps) {
  const { t, lang } = useT();
  const g = state.game as EstatesView;
  const act = useAct(send);
  const you = state.you;
  const me = g.players[you];
  const playing = g.playing && !!me && !me.out;
  const isTurn = playing && g.turn === you;
  const name = (id: string | null) => (id ? nameOf(state.players, id) : t("estBank"));
  const money = (n: number) => t("money", { n });
  const token = (id: string) => TOKENS[g.order.indexOf(id) % TOKENS.length];
  const results = g.results;

  const [picked, setPicked] = useState<number | null>(null);
  // A new turn or a new roll shows where the action is again.
  const lastRoll = [...g.log].reverse().find((e) => e.t === "roll")?.seq ?? 0;
  useEffect(() => setPicked(null), [g.turn, lastRoll]);
  const shown = picked ?? (g.phase === "buy" && g.pending !== null ? g.pending : g.players[g.turn]?.pos ?? 0);

  const evText = (e: EstatesEvent) => describe(e, t, lang, name, money, g.salary);
  const isHost = state.you === state.hostId;
  const recent = g.log.slice(-3);
  const card = g.lastCard && recent.some((e) => e.seq === g.lastCard!.seq) ? g.lastCard : null;

  // Motion and sound (see estatesFx.tsx).
  const hops = useHops(g);
  const cashChanges = useCashChanges(g);
  const fresh = useFreshSquares(g);
  useEstatesSounds(g, you);
  const pieces = g.order.filter((id) => !g.players[id].out);

  return (
    <main className={`screen game estates phase-${g.phase}`}>
      <GameHeader
        state={state}
        send={send}
        round={g.lap}
        label={g.laps ? t("estLaps", { n: g.laps }) : t("estNoLimit")}
        deadline={g.deadline}
        clockOffset={clockOffset}
      />
      <WatchingBanner playing={g.playing} finished={!!results} />

      {/* The board looks the same in every language (not mirrored for Arabic), so players can point at the same squares. */}
      <section className="est-board" dir="ltr" aria-label={t("game_estates")}>
        {BOARD.map((sq, i) => {
          const [row, col] = cellOf(i);
          const owner = g.owners[i];
          const h = g.houses[i];
          const full = sq.kind === "prop" && setOwner(g, sq.group) !== null;
          return (
            <button
              key={i}
              type="button"
              className={[
                "sq",
                `sq-${sq.kind}`,
                shown === i ? "is-shown" : "",
                g.mortgaged[i] ? "is-mortgaged" : "",
                i % 10 === 0 ? "is-corner" : "",
                full ? "is-set" : "",
                fresh.has(i) ? "is-fresh" : "",
              ].join(" ")}
              style={
                {
                  gridRow: row,
                  gridColumn: col,
                  ...(sq.kind === "prop" ? { "--g": GROUP_COLORS[sq.group] } : {}),
                  ...(owner ? { borderColor: token(owner) } : {}),
                } as React.CSSProperties
              }
              onClick={() => setPicked(i)}
              aria-label={placeName(i, lang, t)}
            >
              {sq.kind === "prop" && <span className="sq-band" />}
              <span className="sq-name" style={{ "--chars": longestPart(placeName(i, lang, t, true)) } as React.CSSProperties}>
                {placeName(i, lang, t, true)}
              </span>
              {(isOwnable(i) || sq.kind === "tax") && (
                <span className="sq-price" dir="ltr">
                  {sq.kind === "tax" ? sq.amount : priceOf(i)}
                </span>
              )}
              {sq.kind === "start" && (
                <span className="sq-arrow" aria-hidden="true">
                  ←
                </span>
              )}
              {h > 0 && (
                <span key={h} className={`sq-houses${h === HOTEL ? " is-hotel" : ""}`}>
                  {h === HOTEL ? "" : h}
                </span>
              )}
              {sq.kind === "rest" && !!g.pot && <span className="sq-pot">{g.pot}</span>}
            </button>
          );
        })}
        {/* Tokens live on their own layer so they can hop from square to square. */}
        <div className="est-pieces" aria-hidden="true">
          {pieces.map((id) => {
            const sq = hops.at[id] ?? g.players[id].pos;
            const [row, col] = cellOf(sq);
            const together = pieces.filter((x) => (hops.at[x] ?? g.players[x].pos) === sq);
            const k = together.indexOf(id);
            const spread = together.length > 1 ? 5 : 0;
            return (
              <span
                key={id}
                className={`piece${hops.moving.has(id) ? " is-moving" : ""}${id === g.turn ? " is-turn" : ""}`}
                style={{
                  left: `${((col - 0.5) / 11) * 100}%`,
                  top: `${((row - 0.5) / 11) * 100}%`,
                  marginLeft: `${((k % 2) * 2 - 1) * spread}px`,
                  marginTop: `${(Math.floor(k / 2) * 2 - (together.length > 2 ? 1 : 0)) * spread}px`,
                }}
              >
                <span className="piece-body" style={{ background: token(id) }} />
              </span>
            );
          })}
        </div>
        <div className="est-center" dir={lang === "ar" ? "rtl" : "ltr"}>
          {g.dice && <RollingDice dice={g.dice} rollSeq={lastRoll} />}
          {!results && (
            <p key={g.turn} className={`est-turn${g.turn === you ? " is-me" : ""}`}>
              <span className="token" style={{ background: token(g.turn) }} />
              <span className="est-turn-name">{g.turn === you ? t("estYourTurn") : t("estTurnOf", { name: name(g.turn) })}</span>
            </p>
          )}
          {!results && (g.target > 0 || g.pot !== null) && (
            <p className="est-goals">
              {g.target > 0 && <span>{t("estGoalLine", { n: money(g.target) })}</span>}
              {g.pot !== null && <span>{t("estPotNow", { n: money(g.pot) })}</span>}
            </p>
          )}
          {card ? (
            <div key={card.seq} className={`est-card deck-${card.deck}`}>
              <span className="est-card-title">{t(card.deck === "luck" ? "estCardLuck" : "estCardHood")}</span>
              <span className="est-card-text">{cardText(card.deck, card.card, lang, g.salary)}</span>
            </div>
          ) : (
            <ul className="est-recent">
              {recent.slice(-2).map((e) => (
                <li key={e.seq}>{evText(e)}</li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {g.court && !results && <CourtPanel g={g} you={you} playing={playing} name={name} money={money} onAct={act} />}

      <SquareInfo
        g={g}
        sq={shown}
        you={you}
        playing={playing}
        name={name}
        money={money}
        token={token}
        onAct={act}
      />

      {!results && (
        <section className="block">
          <h2 className="block-title">{t("estPlayers")}</h2>
          <ul className="est-players">
            {g.order.map((id) => {
              const pl = g.players[id];
              const count = g.owners.filter((o) => o === id).length;
              return (
                <li key={id} className={`${pl.out ? "is-out" : ""}${id === g.turn ? " is-turn" : ""}`}>
                  <span className="token" style={{ background: token(id) }} />
                  <Avatar player={{ id, name: name(id) }} size={30} />
                  <span className="est-player-main">
                    <span className="player-name">{name(id)}</span>
                    <span className="est-player-sub">
                      {pl.out ? t("estOut") : t("estPlacesN", { n: count })}
                      {pl.jail > 0 && <span className="tag">{t("estInJail")}</span>}
                      {pl.freeCards > 0 && <span className="tag">{t("estFreeCards", { n: pl.freeCards })}</span>}
                    </span>
                  </span>
                  <span className="est-money">
                    {cashChanges[id] && !pl.out && (
                      <span key={cashChanges[id].key} className={`est-delta${cashChanges[id].n > 0 ? " is-gain" : " is-loss"}`} dir="ltr">
                        {cashChanges[id].n > 0 ? `+${cashChanges[id].n}` : `−${-cashChanges[id].n}`}
                      </span>
                    )}
                    <span className="est-cash">{pl.out ? "" : money(pl.cash)}</span>
                    {!pl.out && <span className="est-worth">{t("estWorthN", { n: money(g.worth[id] ?? 0) })}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
          {isHost && (
            <button type="button" className="btn-link est-finish" onClick={() => act({ type: "finishnow" })}>
              {t("estFinishNow")}
            </button>
          )}
        </section>
      )}

      {playing && !results && (
        <section className="block">
          <h2 className="block-title">{t("estYourPlaces")}</h2>
          <MyPlaces g={g} you={you} onPick={(i) => setPicked(i)} />
        </section>
      )}

      {!results && g.log.length > 0 && (
        <section className="block">
          <h2 className="block-title">{t("estLog")}</h2>
          <ol className="est-log">
            {[...g.log]
              .reverse()
              .slice(0, 10)
              .map((e) => (
                <li key={e.seq}>
                  <span className="token" style={{ background: token(e.p) }} />
                  <span>{evText(e)}</span>
                </li>
              ))}
          </ol>
        </section>
      )}

      {results ? (
        <>
          <section className="verdict">
            <Avatar player={{ id: results.ranking[0].id, name: name(results.ranking[0].id) }} size={64} />
            <h2 className="verdict-title">{t("estWinner", { name: name(results.ranking[0].id) })}</h2>
            <p className="verdict-line">
              {results.reason === "last"
                ? t("estEndLast")
                : results.reason === "target"
                  ? t("estEndTarget", { name: name(results.ranking[0].id), n: money(g.target) })
                  : results.reason === "host"
                    ? t("estEndHost")
                    : t("estEndLaps", { n: g.laps })}
            </p>
          </section>
          <section className="block">
            <h2 className="block-title">
              {t("estRanking")}
              <span className="block-aside">{t("estWorthHint")}</span>
            </h2>
            <ol className="tally">
              {results.ranking.map((r) => (
                <li key={r.id}>
                  <span className="token" style={{ background: token(r.id) }} />
                  <Avatar player={{ id: r.id, name: name(r.id) }} size={32} />
                  <span className="tally-name">{name(r.id)}</span>
                  <span className="est-cash">{g.players[r.id].out ? t("estOut") : money(r.worth)}</span>
                </li>
              ))}
            </ol>
          </section>
          <Scoreboard state={state} points={results.points} />
          <RoundFooter state={state} send={send} />
        </>
      ) : (
        <ActionBar g={g} you={you} isTurn={isTurn} name={name} money={money} onAct={act} />
      )}
    </main>
  );
}

function describe(
  e: EstatesEvent,
  t: T,
  lang: Lang,
  name: (id: string | null) => string,
  money: (n: number) => string,
  salary: number,
): string {
  const who = name(e.p);
  switch (e.t) {
    case "roll":
      return t("ev_roll", { name: who, a: e.dice[0], b: e.dice[1] });
    case "start":
      return t("ev_start", { name: who, n: e.n });
    case "buy":
      return t("ev_buy", { name: who, place: placeName(e.sq, lang, t), n: money(e.n) });
    case "rent":
      return t("ev_rent", { name: who, to: name(e.to), place: placeName(e.sq, lang, t), n: money(e.n) });
    case "tax":
      return t("ev_tax", { name: who, place: placeName(e.sq, lang, t), n: money(e.n) });
    case "card":
      return `${t("ev_card", { name: who })} ${cardText(e.deck, e.card, lang, salary)}`;
    case "pot":
      return t("ev_pot", { name: who, n: money(e.n) });
    case "jail":
      return t("ev_jail", { name: who });
    case "leave":
      return t(`ev_leave_${e.how}` as StringKey, { name: who });
    case "build":
    case "sell":
    case "mortgage":
    case "unmortgage":
      return t(`ev_${e.t}` as StringKey, { name: who, place: placeName(e.sq, lang, t) });
    case "pay":
      return t("ev_pay", { name: who, to: name(e.to), n: money(e.n) });
    case "court":
      return t("ev_court", { name: who, to: name(e.to), give: placeName(e.give, lang, t), get: placeName(e.get, lang, t), n: e.n });
    case "courtskip":
      return t("ev_courtskip", { name: who });
    case "bankrupt":
      return t("ev_bankrupt", { name: who });
  }
}

// ---------------------------------------------------------------------------

type Act = ReturnType<typeof useAct>;

/** The player who owns every place of a colour group, if anyone does. */
function setOwner(g: EstatesView, group: number): string | null {
  const squares = groupSquares(group);
  const owner = g.owners[squares[0]];
  return owner && squares.every((i) => g.owners[i] === owner) ? owner : null;
}

function canBuildOn(g: EstatesView, you: string, i: number): boolean {
  const s = BOARD[i];
  if (s.kind !== "prop" || g.owners[i] !== you || g.houses[i] >= HOTEL) return false;
  const group = groupSquares(s.group);
  if (!group.every((k) => g.owners[k] === you && !g.mortgaged[k])) return false;
  return g.houses[i] <= Math.min(...group.map((k) => g.houses[k]));
}

function canSellOn(g: EstatesView, you: string, i: number): boolean {
  const s = BOARD[i];
  if (s.kind !== "prop" || g.owners[i] !== you || !g.houses[i]) return false;
  return g.houses[i] >= Math.max(...groupSquares(s.group).map((k) => g.houses[k]));
}

function groupBare(i: number, g: EstatesView): boolean {
  const s = BOARD[i];
  return s.kind !== "prop" || groupSquares(s.group).every((k) => !g.houses[k]);
}

function SquareInfo({
  g,
  sq,
  you,
  playing,
  name,
  money,
  token,
  onAct,
}: {
  g: EstatesView;
  sq: number;
  you: string;
  playing: boolean;
  name: (id: string | null) => string;
  money: (n: number) => string;
  token: (id: string) => string;
  onAct: Act;
}) {
  const { t, lang } = useT();
  const s = BOARD[sq];
  const owner = g.owners[sq];
  const mine = playing && owner === you && !g.results;
  const cash = g.players[you]?.cash ?? 0;
  const rentRows: [StringKey, number][] =
    s.kind === "prop"
      ? [
          ["estRentBare", s.rent[0]],
          ["estRentFull", s.rent[0] * 2],
          ["estH1", s.rent[1]],
          ["estH2", s.rent[2]],
          ["estH3", s.rent[3]],
          ["estH4", s.rent[4]],
          ["estHotel", s.rent[5]],
        ]
      : [];
  const info =
    s.kind === "station"
      ? t("estStationRent")
      : s.kind === "utility"
        ? t("estUtilityRent")
        : s.kind === "tax"
          ? t("estTaxInfo", { n: money(s.amount) })
          : s.kind === "start"
            ? t("estStartInfo", { n: money(g.salary) })
            : s.kind === "jail"
              ? t("estJailInfo")
              : s.kind === "rest"
                ? g.pot !== null
                  ? `${t("estPotHint")} ${t("estPotNow", { n: money(g.pot) })}`
                  : t("estRestInfo")
                : s.kind === "gotojail"
                  ? t("estGoJailInfo")
                  : s.kind === "luck" || s.kind === "hood"
                    ? t("estCardInfo")
                    : s.kind === "court"
                      ? t("estCourtInfo", { n: money(100) })
                    : null;

  return (
    <section className="est-info" style={s.kind === "prop" ? { borderTopColor: GROUP_COLORS[s.group] } : undefined}>
      <div className="est-info-head">
        <h2 className="est-info-name">{placeName(sq, lang, t)}</h2>
        {isOwnable(sq) && <span className="est-info-price">{money(priceOf(sq))}</span>}
      </div>
      {isOwnable(sq) && (
        <p className="est-info-owner">
          {owner ? (
            <>
              <span className="token" style={{ background: token(owner) }} />
              {t("estOwner", { name: name(owner) })}
            </>
          ) : (
            t("estForSale")
          )}
          {g.mortgaged[sq] && <span className="tag">{t("estMortgaged")}</span>}
        </p>
      )}
      {info && <p className="est-info-text">{info}</p>}
      {s.kind === "prop" && setOwner(g, s.group) && (
        <p className="est-set-note" style={{ "--g": GROUP_COLORS[s.group] } as React.CSSProperties}>
          {t("estSetOwned", { name: name(setOwner(g, s.group)) })}
        </p>
      )}
      {rentRows.length > 0 && (
        <>
          <dl className="est-rents">
            {rentRows.map(([key, n], k) => {
              const h = g.houses[sq];
              const fullSet = s.kind === "prop" && !!owner && groupSquares(s.group).every((i) => g.owners[i] === owner);
              const active = !!owner && !g.mortgaged[sq] && (k === 0 ? h === 0 && !fullSet : k === 1 ? h === 0 && fullSet : h === k - 1);
              return (
                <div key={key} className={active ? "is-active" : ""}>
                  <dt>{t(key)}</dt>
                  <dd>{money(n)}</dd>
                </div>
              );
            })}
          </dl>
          {s.kind === "prop" && <p className="est-info-text">{t("estHouseCost", { n: money(s.house) })}</p>}
        </>
      )}
      {mine && (
        <div className="est-info-actions">
          {s.kind === "prop" && canBuildOn(g, you, sq) && (
            <button type="button" className="btn btn-quiet" disabled={cash < s.house} onClick={() => onAct({ type: "build", square: sq })}>
              {t(g.houses[sq] === HOTEL - 1 ? "estBuildHotel" : "estBuild", { n: s.house })}
            </button>
          )}
          {s.kind === "prop" && canSellOn(g, you, sq) && (
            <button type="button" className="btn btn-quiet" onClick={() => onAct({ type: "sellhouse", square: sq })}>
              {t("estSell", { n: Math.floor(s.house / 2) })}
            </button>
          )}
          {!g.mortgaged[sq] && groupBare(sq, g) && (
            <button type="button" className="btn btn-quiet" onClick={() => onAct({ type: "mortgage", square: sq })}>
              {t("estMortgage", { n: mortgageValue(sq) })}
            </button>
          )}
          {g.mortgaged[sq] && (
            <button
              type="button"
              className="btn btn-quiet"
              disabled={cash < unmortgageCost(sq)}
              onClick={() => onAct({ type: "unmortgage", square: sq })}
            >
              {t("estUnmortgage", { n: unmortgageCost(sq) })}
            </button>
          )}
          {s.kind === "prop" && !canBuildOn(g, you, sq) && g.houses[sq] < HOTEL && !groupSquares(s.group).every((k) => g.owners[k] === you) && (
            <p className="est-info-text">{t("estBuildNeedsSet")}</p>
          )}
        </div>
      )}
    </section>
  );
}

/** Your places as coloured chips; tap one to see it and act on it. */
function MyPlaces({ g, you, onPick }: { g: EstatesView; you: string; onPick: (i: number) => void }) {
  const { t, lang } = useT();
  const mine = g.owners.flatMap((o, i) => (o === you ? [i] : []));
  if (!mine.length) return <p className="hint-line">{t("estNoPlaces")}</p>;
  return (
    <ul className="est-chips">
      {mine.map((i) => {
        const s = BOARD[i];
        return (
          <li key={i}>
            <button
              type="button"
              className={`est-chip${g.mortgaged[i] ? " is-mortgaged" : ""}${s.kind === "prop" && setOwner(g, s.group) === you ? " is-set" : ""}`}
              style={s.kind === "prop" ? ({ borderInlineStartColor: GROUP_COLORS[s.group], "--g": GROUP_COLORS[s.group] } as React.CSSProperties) : undefined}
              onClick={() => {
                onPick(i);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            >
              {placeName(i, lang, t)}
              {g.houses[i] > 0 && <span className="est-chip-houses">{g.houses[i] === HOTEL ? "H" : `×${g.houses[i]}`}</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** A place as a coloured chip with its price. */
function PlaceChip({ g, sq, onClick, on = false }: { g: EstatesView; sq: number; onClick?: () => void; on?: boolean }) {
  const { t, lang } = useT();
  const s = BOARD[sq];
  const style = s.kind === "prop" ? ({ borderInlineStartColor: GROUP_COLORS[s.group], "--g": GROUP_COLORS[s.group] } as React.CSSProperties) : undefined;
  const body = (
    <>
      {placeName(sq, lang, t)}
      <span className="est-chip-price" dir="ltr">
        {priceOf(sq)}
      </span>
    </>
  );
  return onClick ? (
    <button type="button" aria-pressed={on} className={`est-chip${on ? " is-on" : ""}${g.mortgaged[sq] ? " is-mortgaged" : ""}`} style={style} onClick={onClick}>
      {body}
    </button>
  ) : (
    <span className={`est-chip${g.mortgaged[sq] ? " is-mortgaged" : ""}`} style={style}>
      {body}
    </span>
  );
}

/** Places a player can put up at The Court (none whose colour group has houses). */
function tradablePlaces(g: EstatesView, id: string): number[] {
  return g.owners.flatMap((o, i) => (o === id && groupBare(i, g) ? [i] : []));
}

/** The Court (المحكمة): choose a place, collect offers, pick one. */
function CourtPanel({
  g,
  you,
  playing,
  name,
  money,
  onAct,
}: {
  g: EstatesView;
  you: string;
  playing: boolean;
  name: (id: string | null) => string;
  money: (n: number) => string;
  onAct: Act;
}) {
  const { t } = useT();
  const c = g.court!;
  const amTrader = c.trader === you;
  const trader = name(c.trader);
  const mine = tradablePlaces(g, you);
  const others = g.order.filter((id) => id !== c.trader && !g.players[id].out && tradablePlaces(g, id).length > 0);
  const myAnswer = c.offers[you];

  return (
    <section className={`est-court step-${c.step}`} aria-live="polite">
      <h2 className="est-court-title">
        <svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true" className="gavel">
          <rect x="9" y="4" width="16" height="8" rx="2" transform="rotate(35 17 8)" fill="currentColor" />
          <path d="M13 13l-8 11" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
          <rect x="15" y="25" width="13" height="4" rx="1.5" fill="currentColor" opacity="0.6" />
        </svg>
        {t("courtTitle")}
      </h2>

      {c.step === "choose" &&
        (amTrader ? (
          <>
            <p className="est-info-text">{t("courtChooseYou", { n: money(100) })}</p>
            <ul className="est-chips">
              {mine.map((sq) => (
                <li key={sq}>
                  <PlaceChip g={g} sq={sq} onClick={() => onAct({ type: "courtgive", square: sq })} />
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="est-info-text">{t("courtChooseOther", { name: trader })}</p>
        ))}

      {c.step !== "choose" && c.give !== null && (
        <div className="est-court-give">
          <span className="est-court-label">{t("courtOnOffer", { name: trader })}</span>
          <PlaceChip g={g} sq={c.give} />
        </div>
      )}

      {c.step === "offers" && !amTrader && playing && others.includes(you) && (
        <>
          <p className="est-info-text">{t("courtOfferYou", { name: trader, n: money(100) })}</p>
          <ul className="est-chips">
            {mine.map((sq) => (
              <li key={sq}>
                <PlaceChip g={g} sq={sq} on={myAnswer === sq} onClick={() => onAct({ type: "courtoffer", square: sq })} />
              </li>
            ))}
          </ul>
          {myAnswer === null && <p className="est-info-text">{t("courtYouPassed")}</p>}
        </>
      )}

      {c.step === "offers" && !amTrader && playing && !others.includes(you) && <p className="est-info-text">{t("courtNoPlaces")}</p>}

      {c.step !== "choose" && (
        <ul className="est-court-offers">
          {others.map((id) => {
            const sq = c.offers[id];
            const answered = id in c.offers;
            const canPick = amTrader && c.step === "pick" && sq !== null && sq !== undefined;
            return (
              <li key={id}>
                {canPick ? (
                  <button type="button" className="est-court-pick" onClick={() => onAct({ type: "courtpick", from: id })}>
                    <Avatar player={{ id, name: name(id) }} size={28} />
                    <span className="est-court-who">{name(id)}</span>
                    <PlaceChip g={g} sq={sq!} />
                  </button>
                ) : (
                  <div className={`est-court-row${!answered ? " is-waiting" : ""}`}>
                    <Avatar player={{ id, name: name(id) }} size={28} />
                    <span className="est-court-who">{name(id)}</span>
                    {sq !== null && sq !== undefined ? (
                      <PlaceChip g={g} sq={sq} />
                    ) : (
                      <span className="est-court-status">{answered ? t("courtPassed") : t("courtThinking")}</span>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {c.step === "pick" && (
        <p className="est-info-text">{amTrader ? t("courtPickYou", { n: money(100) }) : t("courtPickOther", { name: trader })}</p>
      )}
    </section>
  );
}

function ActionBar({
  g,
  you,
  isTurn,
  name,
  money,
  onAct,
}: {
  g: EstatesView;
  you: string;
  isTurn: boolean;
  name: (id: string | null) => string;
  money: (n: number) => string;
  onAct: Act;
}) {
  const { t, lang } = useT();
  const me = g.players[you];

  if (g.phase === "debt" && g.debt) {
    if (g.debt.from === you) {
      return (
        <footer className="action-bar">
          <p className="action-note is-strong">{t("estDebtYou", { n: money(g.debt.amount), to: name(g.debt.to) })}</p>
          <div className="btn-row">
            <button type="button" className="btn btn-quiet" onClick={() => onAct({ type: "giveup" })}>
              {t("estGiveUp")}
            </button>
            <button
              type="button"
              className="btn btn-primary btn-big"
              disabled={me.cash < g.debt.amount}
              onClick={() => onAct({ type: "paydebt" })}
            >
              {t("estPayDebt", { n: money(g.debt.amount) })}
            </button>
          </div>
        </footer>
      );
    }
    return (
      <footer className="action-bar">
        <p className="action-note">{t("estDebtOther", { name: name(g.debt.from), n: money(g.debt.amount) })}</p>
      </footer>
    );
  }

  if (g.phase === "court" && g.court) {
    const c = g.court;
    const amTrader = c.trader === you;
    const canAnswer = !amTrader && c.step === "offers" && !!me && !me.out && g.owners.some((o, i) => o === you && groupBare(i, g));
    if (amTrader && c.step !== "offers") {
      return (
        <footer className="action-bar">
          <button type="button" className="btn btn-quiet btn-big" onClick={() => onAct({ type: "courtskip" })}>
            {t("courtSkip")}
          </button>
        </footer>
      );
    }
    if (canAnswer && c.offers[you] === undefined) {
      return (
        <footer className="action-bar">
          <button type="button" className="btn btn-quiet btn-big" onClick={() => onAct({ type: "courtpass" })}>
            {t("courtPass")}
          </button>
        </footer>
      );
    }
    return (
      <footer className="action-bar">
        <p className="action-note">{c.step === "offers" ? t("courtWaitingOffers") : t("courtPickOther", { name: name(c.trader) })}</p>
      </footer>
    );
  }

  if (!isTurn) {
    return (
      <footer className="action-bar">
        <p className="action-note">
          {g.phase === "buy" && g.pending !== null
            ? t("estWaitBuy", { name: name(g.turn), place: placeName(g.pending, lang, t) })
            : t("estWaitTurn", { name: name(g.turn) })}
        </p>
      </footer>
    );
  }

  if (g.phase === "roll") {
    if (me.jail) {
      return (
        <footer className="action-bar">
          <p className="action-note is-strong">{t("estJailNote", { n: me.jail })}</p>
          <div className="btn-row">
            {me.freeCards > 0 ? (
              <button type="button" className="btn btn-quiet" onClick={() => onAct({ type: "jailcard" })}>
                {t("estUseCard")}
              </button>
            ) : (
              <button type="button" className="btn btn-quiet" disabled={me.cash < JAIL_FINE} onClick={() => onAct({ type: "jailpay" })}>
                {t("estPayFine")}
              </button>
            )}
            <button type="button" className="btn btn-primary btn-big" onClick={() => onAct({ type: "roll" })}>
              {t("estTryDoubles")}
            </button>
          </div>
        </footer>
      );
    }
    return (
      <footer className="action-bar">
        <button type="button" className="btn btn-primary btn-big" onClick={() => onAct({ type: "roll" })}>
          {t("estRoll")}
        </button>
      </footer>
    );
  }

  if (g.phase === "buy" && g.pending !== null) {
    const price = priceOf(g.pending);
    return (
      <footer className="action-bar">
        <p className="action-note is-strong">{t("estBuyQ", { place: placeName(g.pending, lang, t), price: money(price) })}</p>
        {me.cash < price && <p className="action-note">{t("estCantAfford", { n: money(price - me.cash) })}</p>}
        <div className="btn-row">
          <button type="button" className="btn btn-quiet" onClick={() => onAct({ type: "nobuy" })}>
            {t("estNoBuy")}
          </button>
          <button type="button" className="btn btn-primary btn-big" disabled={me.cash < price} onClick={() => onAct({ type: "buy" })}>
            {t("estBuy")}
          </button>
        </div>
      </footer>
    );
  }

  if (g.phase === "end") {
    const again = g.rollAgain && !me.jail;
    return (
      <footer className="action-bar">
        <button
          type="button"
          className="btn btn-primary btn-big"
          onClick={() => {
            onAct({ type: "endturn" });
            if (again) onAct({ type: "roll" });
          }}
        >
          {again ? t("estRollAgain") : t("estEndTurn")}
        </button>
      </footer>
    );
  }
  return null;
}
