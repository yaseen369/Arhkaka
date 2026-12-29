/**
 * Sudan Estates, laid out like Plato's Bankroll: a square board with prices
 * on the squares, the players with their cash and net worth above and below
 * it, and whatever is happening (the die, a place for sale, a card) in the
 * middle of the board. Your own places, with Build and Sell, are under it.
 */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { EstatesEvent, EstatesView, Lang, PublicPlayer } from "../../../shared/types";
import {
  CARDS,
  COURT_BONUS,
  DEBT_LIMIT,
  JAIL_FINE,
  JAIL_TURNS,
  MAX_BUILDINGS,
  STATION_RENT,
  getBoard,
  type Board,
  type EstateSquare,
  type StationIcon,
} from "../../../content/estates";
import { Avatar } from "../../components";
import { GameHeader, RoundFooter, Scoreboard, WatchingBanner, useAct, type GameProps } from "../../gameUi";
import { useT, type StringKey, type T } from "../../i18n";
import { DieFace, RollingDie, useCashChanges, useEstatesSounds, useFreshSquares, useHops } from "./estatesFx";

/** Each player's token colour, by their place in the turn order. */
export const TOKENS = ["#ffc94a", "#4fa8ff", "#ff6b8b", "#5fe3b5", "#c59bff", "#ff9f5a", "#f4eeff", "#2fd1c5"];

type Act = ReturnType<typeof useAct>;

/**
 * The board of the game on screen (20, 25, 30 or 35 places). Set at the top
 * of EstatesScreen on every render; only one game is ever on screen.
 */
let B: Board = getBoard(25);
const groupSquares = (g: number) => B.groupSquares(g);
const isOwnable = (i: number) => B.isOwnable(i);
const priceOf = (i: number) => B.priceOf(i);
const buildCost = (i: number) => B.buildCost(i);
const sellValue = (i: number, b: number) => B.sellValue(i, b);
const cellOf = (i: number) => B.cellOf(i);
const groupColor = (g: number) => B.groupColor(g);

function cardText(card: number, lang: Lang, salary: number): string {
  return CARDS[card].text[lang].split("{start}").join(String(salary));
}

export function placeName(i: number, lang: Lang, t: T, short = false): string {
  const s = B.squares[i];
  if ("name" in s) return (short ? s.short : s.name)[lang];
  return t(`${short ? "sqs" : "sq"}_${s.kind}` as StringKey);
}

/** Letters in the longest unbreakable piece of a label (soft hyphens and spaces may break). */
function longestPart(label: string): number {
  return Math.max(3, ...label.split(/[\s­]+/).map((w) => Array.from(w).length));
}

function ownsGroup(g: EstatesView, id: string, group: number): boolean {
  return groupSquares(group).every((i) => g.owners[i] === id);
}

/** Rent someone pays when they land here now. */
function rentNow(g: EstatesView, i: number): number {
  const s = B.squares[i];
  const owner = g.owners[i];
  if (!owner) return 0;
  if (s.kind === "prop") {
    const b = g.buildings[i];
    return b > 0 ? s.rent[b] : s.rent[0] * (ownsGroup(g, owner, s.group) ? 2 : 1);
  }
  if (s.kind === "station") return STATION_RENT * B.squares.filter((q, k) => q.kind === "station" && g.owners[k] === owner).length;
  return 0;
}

function groupBare(g: EstatesView, i: number): boolean {
  const s = B.squares[i];
  return s.kind !== "prop" || groupSquares(s.group).every((k) => !g.buildings[k]);
}

function tradablePlaces(g: EstatesView, id: string): number[] {
  return g.owners.flatMap((o, i) => (o === id && groupBare(g, i) ? [i] : []));
}

// ---------------------------------------------------------------------------
// Little pictures

export function StationGlyph({ icon }: { icon: StationIcon }) {
  const common = { viewBox: "0 0 24 24", className: "sq-icon", "aria-hidden": true } as const;
  switch (icon) {
    case "train":
      return (
        <svg {...common}>
          <rect x="5" y="3" width="14" height="14" rx="3" fill="#ff6b5a" />
          <rect x="7" y="5.5" width="10" height="5" rx="1" fill="#dff3ff" />
          <circle cx="8.5" cy="14" r="1.3" fill="#fff" />
          <circle cx="15.5" cy="14" r="1.3" fill="#fff" />
          <path d="M7 20l2-3M17 20l-2-3" stroke="#8a8fa8" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case "ferry":
      return (
        <svg {...common}>
          <path d="M3 14h18l-3 5H6z" fill="#4fa8ff" />
          <rect x="7" y="8" width="9" height="6" rx="1" fill="#fff" />
          <rect x="9" y="4.5" width="3" height="4" fill="#ff6b5a" />
          <path d="M2 21c2 0 2-1 4-1s2 1 4 1 2-1 4-1 2 1 4 1 2-1 4-1" stroke="#7cc4ff" strokeWidth="1.4" fill="none" />
        </svg>
      );
    case "power":
      return (
        <svg {...common}>
          <path d="M12 2.5a6.5 6.5 0 0 0-3.8 11.8c.7.5 1.1 1.3 1.1 2.1V17h5.4v-.6c0-.8.4-1.6 1.1-2.1A6.5 6.5 0 0 0 12 2.5z" fill="#ffd84a" />
          <rect x="9.3" y="18" width="5.4" height="2" rx="0.8" fill="#b9bfd6" />
          <rect x="10" y="20.6" width="4" height="1.6" rx="0.8" fill="#8a8fa8" />
          <path d="M12.8 6.5l-2.4 4h2.2l-1.4 3.5" stroke="#ff9f43" strokeWidth="1.4" fill="none" strokeLinejoin="round" />
        </svg>
      );
    case "bus":
      return (
        <svg {...common}>
          <rect x="4" y="4" width="16" height="14" rx="3" fill="#2fbf9b" />
          <rect x="6" y="6.5" width="12" height="5" rx="1" fill="#dff7ef" />
          <circle cx="8" cy="18.5" r="1.8" fill="#4d5675" />
          <circle cx="16" cy="18.5" r="1.8" fill="#4d5675" />
          <rect x="7" y="13.5" width="3" height="1.6" rx="0.8" fill="#fff" />
          <rect x="14" y="13.5" width="3" height="1.6" rx="0.8" fill="#fff" />
        </svg>
      );
    case "plane":
      return (
        <svg {...common}>
          <path
            d="M21 11.2c.6.3.6 1.3 0 1.6l-6.6 2.6-3 5.4c-.2.4-.6.6-1 .6H9.6l1.3-5.5-4.6 1.4-1.6 2H3.4l.9-3.3-.9-3.3h1.3l1.6 2 4.6 1.4-1.3-5.5h.8c.4 0 .8.2 1 .6l3 5.4z"
            fill="#ff7a59"
            transform="rotate(-45 12 12)"
          />
        </svg>
      );
  }
}

function CornerGlyph({ kind }: { kind: EstateSquare["kind"] }) {
  const common = { viewBox: "0 0 32 32", className: "sq-corner-icon", "aria-hidden": true } as const;
  switch (kind) {
    case "start":
      return (
        <svg {...common}>
          <path d="M16 4l9 10h-5.5v12h-7V14H7z" fill="#5fe3b5" />
        </svg>
      );
    case "luck":
      return (
        <svg {...common}>
          <rect x="5" y="7" width="15" height="20" rx="2.5" fill="#c5cbe3" transform="rotate(-10 12 17)" />
          <rect x="11" y="5" width="15" height="20" rx="2.5" fill="#fff" />
          <text x="18.5" y="20.5" textAnchor="middle" fontSize="13" fontWeight="800" fill="#7a5cff">
            ?
          </text>
        </svg>
      );
    case "jail":
      return (
        <svg {...common}>
          <path d="M4 13L16 6l12 7z" fill="#7cc4ff" />
          <rect x="6" y="13" width="20" height="13" fill="#e8ecfb" />
          <path d="M10 15v9M14 15v9M18 15v9M22 15v9" stroke="#4d5675" strokeWidth="2" />
          <rect x="4" y="26" width="24" height="3" rx="1" fill="#9aa3c2" />
        </svg>
      );
    case "court":
      return (
        <svg {...common}>
          <rect x="11" y="4" width="16" height="8" rx="2" fill="#c98a4b" transform="rotate(35 19 8)" />
          <path d="M15 13L6 25" stroke="#8a5a2e" strokeWidth="3.5" strokeLinecap="round" />
          <rect x="15" y="25" width="14" height="4" rx="1.5" fill="#e0b07a" />
        </svg>
      );
    default:
      return null;
  }
}

/** Small house shapes for the buildings on a place. */
function Buildings({ n }: { n: number }) {
  if (!n) return null;
  return (
    <span className="sq-buildings" aria-label={`${n}`}>
      {Array.from({ length: n }, (_, k) => (
        <svg key={k} viewBox="0 0 10 10" aria-hidden="true">
          <path d="M5 1l4 3.6V9H1V4.6z" />
        </svg>
      ))}
    </span>
  );
}

// ---------------------------------------------------------------------------

export function EstatesScreen({ state, send, clockOffset }: GameProps) {
  const { t, lang } = useT();
  const g = state.game as EstatesView;
  B = getBoard(g.board);
  const act = useAct(send);
  const you = state.you;
  const me = g.players[you];
  const playing = g.playing && !!me && !me.out;
  const isTurn = playing && g.turn === you;
  const player = (id: string): Pick<PublicPlayer, "id" | "name" | "avatar"> =>
    state.players.find((p) => p.id === id) ?? { id, name: "?" };
  const name = (id: string | null) => (id ? player(id).name : t("estBank"));
  const money = (n: number) => t("money", { n: n < 0 ? `−${(-n).toLocaleString("en")}` : n.toLocaleString("en") });
  const token = (id: string) => TOKENS[g.order.indexOf(id) % TOKENS.length];
  const results = g.results;
  const isHost = you === state.hostId;

  const [info, setInfo] = useState<number | null>(null);
  const lastRoll = [...g.log].reverse().find((e) => e.t === "roll")?.seq ?? 0;
  useEffect(() => setInfo(null), [g.turn, lastRoll]);

  const evText = (e: EstatesEvent) => describe(e, t, lang, name, money, g.salary);
  const recent = g.log.slice(-3);
  const card = g.lastCard && recent.some((e) => e.seq === g.lastCard!.seq) ? g.lastCard : null;

  // Motion and sound (see estatesFx.tsx).
  const hops = useHops(g);
  const cashChanges = useCashChanges(g);
  const fresh = useFreshSquares(g);
  useEstatesSounds(g, you);
  const pieces = g.order.filter((id) => !g.players[id].out);
  const half = Math.ceil(g.order.length / 2);

  const seat = (id: string) => (
    <PlayerSeat
      key={id}
      g={g}
      id={id}
      you={you}
      player={player(id)}
      color={token(id)}
      money={money}
      change={cashChanges[id]}
    />
  );

  return (
    <main className={`screen game estates phase-${g.phase}`}>
      <GameHeader
        state={state}
        send={send}
        round={g.lap}
        label={g.laps ? t("estLapOf", { n: g.lap, m: g.laps }) : t("estNoLimit")}
        deadline={g.deadline}
        clockOffset={clockOffset}
      />
      <WatchingBanner playing={g.playing} finished={!!results} />

      {!results && (
        <p className="est-goal">
          {g.target > 0 ? (
            <>
              {t("estGoalPre")} <strong>{money(g.target)}</strong>
            </>
          ) : (
            t("estGoalNone")
          )}
        </p>
      )}

      <div className="est-seats">{g.order.slice(0, half).map(seat)}</div>

      {/* The board looks the same in every language (not mirrored for Arabic), so players can point at the same squares. */}
      <section
        className={`est-board size-${B.size}`}
        dir="ltr"
        aria-label={t("game_estates")}
        style={{ "--rows": B.rows, "--cols": B.cols } as CSSProperties}
      >
        {B.squares.map((sq, i) => {
          const [row, col] = cellOf(i);
          const owner = g.owners[i];
          const corner = i === 0 || i === B.side + 1 || i === B.jail || i === B.court;
          const full = sq.kind === "prop" && !!owner && ownsGroup(g, owner, sq.group);
          const label = placeName(i, lang, t, true);
          return (
            <button
              key={i}
              type="button"
              className={[
                "sq",
                `sq-${sq.kind}`,
                corner ? "is-corner" : "",
                row === B.rows ? "side-bottom" : row === 1 ? "side-top" : col === 1 ? "side-left" : "side-right",
                owner ? "is-owned" : "",
                full ? "is-set" : "",
                fresh.has(i) ? "is-fresh" : "",
                g.pending === i ? "is-offer" : "",
                info === i ? "is-picked" : "",
              ].join(" ")}
              style={
                {
                  gridRow: row,
                  gridColumn: col,
                  ...(sq.kind === "prop" ? { "--g": groupColor(sq.group) } : {}),
                  ...(owner ? { "--owner": token(owner) } : {}),
                } as CSSProperties
              }
              onClick={() => setInfo(i)}
              aria-label={placeName(i, lang, t)}
            >
              {isOwnable(i) && (
                <span className={`sq-tag${owner ? " is-rent" : ""}`} dir="ltr">
                  {owner ? rentNow(g, i) : priceOf(i)}
                </span>
              )}
              {(corner || sq.kind === "luck") && <CornerGlyph kind={sq.kind} />}
              {sq.kind === "station" && <StationGlyph icon={sq.icon} />}
              <span className="sq-name" style={{ "--chars": longestPart(label), "--lines": label.split(/[\s\u00ad]+/).length > 1 ? 2 : 1 } as CSSProperties}>
                {label}
              </span>
              <Buildings n={g.buildings[i]} />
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
            const spread = together.length > 1 ? (B.cols > 10 ? 4 : 6) : 0;
            return (
              <span
                key={id}
                className={`piece${hops.moving.has(id) ? " is-moving" : ""}${id === g.turn ? " is-turn" : ""}`}
                style={{
                  left: `${((col - 0.5) / B.cols) * 100}%`,
                  top: `${((row - 0.56) / B.rows) * 100}%`,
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
          <Stage
            walking={hops.moving.size > 0}
            walker={[...hops.moving][0] ?? null}
            g={g}
            you={you}
            isTurn={isTurn}
            card={card}
            lastRoll={lastRoll}
            name={name}
            money={money}
            onAct={act}
            say={recent.length ? evText(recent[recent.length - 1]) : ""}
          />
        </div>
      </section>

      <div className="est-seats">{g.order.slice(half).map(seat)}</div>

      {g.court && !results && <CourtPanel g={g} you={you} playing={playing} name={name} player={player} onAct={act} />}

      {playing && !results && (
        <MyPlaces g={g} you={you} money={money} onAct={act} onInfo={setInfo} />
      )}

      {!results && g.log.length > 0 && (
        <section className="block">
          <h2 className="block-title">{t("estLog")}</h2>
          <ol className="est-log">
            {[...g.log]
              .reverse()
              .slice(0, 8)
              .map((e) => (
                <li key={e.seq}>
                  <span className="token" style={{ background: token(e.p) }} />
                  <span>{evText(e)}</span>
                </li>
              ))}
          </ol>
          {isHost && (
            <button type="button" className="btn-link est-finish" onClick={() => act({ type: "finishnow" })}>
              {t("estFinishNow")}
            </button>
          )}
        </section>
      )}

      {info !== null && (
        <SquareSheet g={g} sq={info} you={you} name={name} money={money} token={token} onClose={() => setInfo(null)} />
      )}

      {results ? (
        <>
          <section className="verdict">
            <Avatar player={player(results.ranking[0].id)} size={64} />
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
                  <Avatar player={player(r.id)} size={32} />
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
        <ActionBar g={g} you={you} isTurn={isTurn} name={name} money={money} onAct={act} walking={hops.moving.size > 0} walker={[...hops.moving][0] ?? null} />
      )}
    </main>
  );
}

// ---------------------------------------------------------------------------

function PlayerSeat({
  g,
  id,
  you,
  player,
  color,
  money,
  change,
}: {
  g: EstatesView;
  id: string;
  you: string;
  player: Pick<PublicPlayer, "id" | "name" | "avatar">;
  color: string;
  money: (n: number) => string;
  change?: { n: number; key: number };
}) {
  const { t } = useT();
  const pl = g.players[id];
  const turn = id === g.turn && !g.results;
  return (
    <div
      className={`est-seat${turn ? " is-turn" : ""}${pl.out ? " is-out" : ""}${id === you ? " is-me" : ""}`}
      style={{ "--token": color } as CSSProperties}
    >
      <span className="est-seat-pic">
        <Avatar player={player} size={38} />
        <span className="est-seat-token" />
      </span>
      <span className="est-seat-main">
        <span className="est-seat-name">
          {player.name}
          {id === you && <span className="you-tag">{t("you")}</span>}
        </span>
        {pl.out ? (
          <span className="est-seat-out">{t("estOut")}</span>
        ) : (
          <span className="est-seat-money" dir="ltr">
            <span className={`est-seat-cash${pl.cash < 0 ? " is-neg" : ""}`}>{money(pl.cash)}</span>
            <span className="est-seat-worth">({money(g.worth[id] ?? 0)})</span>
          </span>
        )}
        {pl.jail > 0 && !pl.out && <span className="est-seat-jail">{t("estJailTag", { n: pl.jail })}</span>}
      </span>
      {change && !pl.out && (
        <span key={change.key} className={`est-delta${change.n > 0 ? " is-gain" : " is-loss"}`} dir="ltr">
          {change.n > 0 ? `+${change.n}` : `−${-change.n}`}
        </span>
      )}
    </div>
  );
}

/** The middle of the board: the die and what's happening right now. */
function Stage({
  g,
  you,
  isTurn,
  card,
  lastRoll,
  name,
  money,
  onAct,
  say,
  walking = false,
  walker = null,
}: {
  walker?: string | null;
  g: EstatesView;
  you: string;
  isTurn: boolean;
  /** The player whose turn it is is still walking to their square: hold the next step until they arrive. */
  walking?: boolean;
  card: EstatesView["lastCard"];
  lastRoll: number;
  name: (id: string | null) => string;
  money: (n: number) => string;
  onAct: Act;
  say: string;
}) {
  const { t, lang } = useT();
  if (g.results) {
    return <p className="est-bubble">{t("estWinner", { name: name(g.results.ranking[0].id) })}</p>;
  }
  const me = g.players[you];
  const canRoll = isTurn && g.phase === "roll" && !me?.jail && !walking;

  // Still walking: show the die and the roll, nothing else yet.
  if (walking && g.die) {
    return (
      <div className="est-stage">
        <RollingDie n={g.die} rollSeq={lastRoll} />
        <p className="est-bubble is-small is-walking">{t("estMoving", { name: name(walker ?? g.turn), n: g.die })}</p>
      </div>
    );
  }

  // A place for sale: show its card.
  if (g.phase === "buy" && g.pending !== null) {
    return (
      <div className="est-stage">
        <DeedCard g={g} sq={g.pending} money={money} compact />
        <p className="est-bubble is-small">
          {isTurn ? t("estBuyQ", { place: placeName(g.pending, lang, t), price: money(priceOf(g.pending)) }) : t("estWaitBuy", { name: name(g.turn), place: placeName(g.pending, lang, t) })}
        </p>
      </div>
    );
  }

  if (card) {
    return (
      <div className="est-stage">
        <div key={card.seq} className="est-card">
          <span className="est-card-title">{t("estCardLuck")}</span>
          <span className="est-card-text">{cardText(card.card, lang, g.salary)}</span>
        </div>
      </div>
    );
  }

  const prompt =
    g.phase === "debt" && g.debtor
      ? g.debtor === you
        ? t("estDebtYouShort")
        : t("estDebtOther", { name: name(g.debtor) })
      : g.phase === "court"
        ? t("estAtCourt", { name: name(g.court?.trader ?? g.turn) })
        : g.phase === "roll"
          ? isTurn
            ? me?.jail
              ? t("estJailYou", { n: me.jail })
              : g.rollAgain
                ? t("estSixAgain")
                : t("estTapDie")
            : t("estTurnOf", { name: name(g.turn) })
          : say;

  return (
    <div className="est-stage">
      {canRoll ? (
        <button type="button" className="est-die-button" onClick={() => onAct({ type: "roll" })} aria-label={t("estRoll")}>
          {g.die ? <RollingDie n={g.die} rollSeq={lastRoll} /> : <div className="dice"><DieFace n={5} /></div>}
        </button>
      ) : g.die ? (
        <RollingDie n={g.die} rollSeq={lastRoll} />
      ) : null}
      {/* Turns pass on by themselves, so say what just happened before whose turn it is. */}
      {g.phase === "roll" && say && <p className="est-bubble is-small is-news">{say}</p>}
      {prompt && <p className={`est-bubble${canRoll ? " is-go" : ""}`}>{prompt}</p>}
    </div>
  );
}

/** A place's card: price, rent table, building cost. */
function DeedCard({ g, sq, money, compact = false }: { g: EstatesView; sq: number; money: (n: number) => string; compact?: boolean }) {
  const { t, lang } = useT();
  const s = B.squares[sq];
  if (s.kind === "prop") {
    const b = g.buildings[sq];
    const owner = g.owners[sq];
    const full = !!owner && ownsGroup(g, owner, s.group);
    const rows: [string, number, boolean][] = [
      [t("estRentBare"), s.rent[0], !!owner && !b && !full],
      [t("estRentSet"), s.rent[0] * 2, !!owner && !b && full],
      [t("estRentB1"), s.rent[1], b === 1],
      [t("estRentB2"), s.rent[2], b === 2],
      [t("estRentB3"), s.rent[3], b === 3],
    ];
    return (
      <div className={`est-deed${compact ? " is-compact" : ""}`} style={{ "--g": groupColor(s.group) } as CSSProperties}>
        <div className="est-deed-band">{s.name[lang]}</div>
        <div className="est-deed-price">
          {t("estPrice")} <strong>{money(s.price)}</strong>
        </div>
        <table className="est-deed-rent">
          <tbody>
            {rows.map(([label, n, on]) => (
              <tr key={label} className={on ? "is-now" : ""}>
                <td>{label}</td>
                <td dir="ltr">{money(n)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!compact && <p className="est-deed-note">{t("estBuildCost", { n: money(s.build) })}</p>}
      </div>
    );
  }
  if (s.kind === "station") {
    return (
      <div className={`est-deed is-station${compact ? " is-compact" : ""}`}>
        <div className="est-deed-band">
          <StationGlyph icon={s.icon} /> {s.name[lang]}
        </div>
        <div className="est-deed-price">
          {t("estPrice")} <strong>{money(s.price)}</strong>
        </div>
        <table className="est-deed-rent">
          <tbody>
            {Array.from({ length: compact ? Math.min(4, B.stations) : B.stations }, (_, k) => k + 1).map((n) => (
              <tr key={n}>
                <td>{t("estStationsN", { n })}</td>
                <td dir="ltr">{money(STATION_RENT * n)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  return null;
}

/** Tap any square: what it is, who owns it, what it costs. */
function SquareSheet({
  g,
  sq,
  you,
  name,
  money,
  token,
  onClose,
}: {
  g: EstatesView;
  sq: number;
  you: string;
  name: (id: string | null) => string;
  money: (n: number) => string;
  token: (id: string) => string;
  onClose: () => void;
}) {
  const { t, lang } = useT();
  const s = B.squares[sq];
  const owner = g.owners[sq];
  let body: ReactNode;
  switch (s.kind) {
    case "start":
      body = <p>{t("estStartInfo", { n: money(g.salary) })}</p>;
      break;
    case "luck":
      body = <p>{t("estLuckInfo")}</p>;
      break;
    case "jail":
      body = <p>{t("estJailInfo", { n: JAIL_TURNS, fine: money(JAIL_FINE) })}</p>;
      break;
    case "court":
      body = <p>{t("estCourtInfo", { n: money(COURT_BONUS) })}</p>;
      break;
    default:
      body = (
        <>
          <DeedCard g={g} sq={sq} money={money} />
          <p className="est-owner-line">
            {owner ? (
              <>
                <span className="token" style={{ background: token(owner) }} />
                {owner === you ? t("estOwnerYou") : t("estOwner", { name: name(owner) })}
                {" · "}
                {t("estRentNow", { n: money(rentNow(g, sq)) })}
              </>
            ) : (
              t("estForSale")
            )}
          </p>
        </>
      );
  }
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <section className="sheet est-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={placeName(sq, lang, t)}>
        <h2 className="sheet-title">{placeName(sq, lang, t)}</h2>
        {body}
        <button type="button" className="btn btn-quiet btn-big" onClick={onClose}>
          {t("close")}
        </button>
      </section>
    </div>
  );
}

/** Your places, with Build and Sell right there (on your turn). */
function MyPlaces({
  g,
  you,
  money,
  onAct,
  onInfo,
}: {
  g: EstatesView;
  you: string;
  money: (n: number) => string;
  onAct: Act;
  onInfo: (i: number) => void;
}) {
  const { t, lang } = useT();
  const mine = g.owners.flatMap((o, i) => (o === you ? [i] : []));
  const me = g.players[you];
  const myMoment = g.turn === you && g.phase === "roll";
  const inDebt = g.phase === "debt" && g.debtor === you;
  const onTable = (i: number) => !!g.court && (g.court.give === i || Object.values(g.court.offers).includes(i));
  return (
    <section className={`block est-mine${inDebt ? " is-debt" : ""}`}>
      <h2 className="block-title">
        {t("estYourPlaces")}
        <span className="block-aside">{myMoment ? t("estMineHint") : inDebt ? t("estDebtSellHint") : t("estMineWait")}</span>
      </h2>
      {mine.length === 0 ? (
        <p className="empty-note">{t("estNoPlaces")}</p>
      ) : (
        <ul className="est-mine-list">
          {mine.map((i) => {
            const s = B.squares[i];
            const b = g.buildings[i];
            const canBuild = myMoment && s.kind === "prop" && b < MAX_BUILDINGS && ownsGroup(g, you, s.group);
            const cost = buildCost(i);
            return (
              <li key={i} style={(s.kind === "prop" ? { "--g": groupColor(s.group) } : {}) as CSSProperties}>
                <button type="button" className="est-mine-name" onClick={() => onInfo(i)}>
                  {s.kind === "station" ? <StationGlyph icon={s.icon} /> : <span className="est-mine-swatch" />}
                  <span className="est-mine-text">
                    <span>{placeName(i, lang, t)}</span>
                    <span className="est-mine-sub">
                      {t("estRentNow", { n: money(rentNow(g, i)) })}
                      {s.kind === "prop" && (
                        <span className="est-mine-b" aria-label={t("estBuildingsN", { n: b })}>
                          {Array.from({ length: MAX_BUILDINGS }, (_, k) => (
                            <span key={k} className={k < b ? "is-on" : ""} />
                          ))}
                        </span>
                      )}
                    </span>
                  </span>
                </button>
                {canBuild && (
                  <button
                    type="button"
                    className="btn-small btn-build"
                    disabled={me.cash < cost}
                    onClick={() => onAct({ type: "build", square: i })}
                  >
                    {t("estBuild", { n: money(cost) })}
                  </button>
                )}
                {(myMoment || inDebt) && !onTable(i) && (
                  <button type="button" className="btn-small btn-sell" onClick={() => onAct({ type: "sellplace", square: i })}>
                    {t("estSell", { n: money(sellValue(i, b)) })}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {myMoment && mine.some((i) => B.squares[i].kind === "prop") && !mine.some((i) => {
        const s = B.squares[i];
        return s.kind === "prop" && ownsGroup(g, you, s.group);
      }) && <p className="est-mine-tip">{t("estBuildNeedsSet")}</p>}
    </section>
  );
}

function PlaceChip({ g, sq, onClick, on = false }: { g: EstatesView; sq: number; onClick?: () => void; on?: boolean }) {
  const { t, lang } = useT();
  const s = B.squares[sq];
  const style = (s.kind === "prop" ? { "--g": groupColor(s.group) } : {}) as CSSProperties;
  const inner = (
    <>
      {s.kind === "station" ? <StationGlyph icon={s.icon} /> : <span className="chip-swatch" />}
      <span>{placeName(sq, lang, t)}</span>
      <span className="chip-price" dir="ltr">
        {priceOf(sq)}
      </span>
    </>
  );
  return onClick ? (
    <button type="button" className={`place-chip${on ? " is-on" : ""}`} style={style} onClick={onClick}>
      {inner}
    </button>
  ) : (
    <span className="place-chip" style={style}>
      {inner}
    </span>
  );
}

/** The Court (المحكمة): choose a place, collect offers, pick one. */
function CourtPanel({
  g,
  you,
  playing,
  name,
  player,
  onAct,
}: {
  g: EstatesView;
  you: string;
  playing: boolean;
  name: (id: string | null) => string;
  player: (id: string) => Pick<PublicPlayer, "id" | "name" | "avatar">;
  onAct: Act;
}) {
  const { t } = useT();
  const c = g.court!;
  const amTrader = c.trader === you;
  const trader = name(c.trader);
  const mine = tradablePlaces(g, you);
  const others = g.order.filter((id) => id !== c.trader && !g.players[id].out && tradablePlaces(g, id).length > 0);
  const myAnswer = c.offers[you];
  const bonus = t("money", { n: COURT_BONUS });
  // When it's your move at The Court, bring it into view (it sits under the board).
  const box = useRef<HTMLElement>(null);
  const myMove = (amTrader && c.step !== "offers") || (c.step === "offers" && !amTrader && playing && others.includes(you));
  useEffect(() => {
    if (myMove) box.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [myMove, c.step]);

  return (
    <section ref={box} className={`est-court step-${c.step}`} aria-live="polite">
      <h2 className="est-court-title">
        <CornerGlyph kind="court" />
        {t("courtTitle")}
      </h2>
      <ol className="est-court-steps">
        {(["choose", "offers", "pick"] as const).map((step, k) => (
          <li key={step} className={c.step === step ? "is-now" : (["choose", "offers", "pick"].indexOf(c.step) > k ? "is-done" : "")}>
            {t(`courtStep_${step}` as StringKey)}
          </li>
        ))}
      </ol>

      {c.step === "choose" &&
        (amTrader ? (
          <>
            <p className="est-info-text">{t("courtChooseYou", { n: bonus })}</p>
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
          <p className="est-info-text">{t("courtOfferYou", { name: trader, n: bonus })}</p>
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
                    <Avatar player={player(id)} size={28} />
                    <span className="est-court-who">{name(id)}</span>
                    <PlaceChip g={g} sq={sq!} />
                    <span className="est-court-take">{t("courtTake")}</span>
                  </button>
                ) : (
                  <div className={`est-court-row${!answered ? " is-waiting" : ""}`}>
                    <Avatar player={player(id)} size={28} />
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
        <p className="est-info-text">{amTrader ? t("courtPickYou", { n: bonus }) : t("courtPickOther", { name: trader })}</p>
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
  walking = false,
  walker = null,
}: {
  walking?: boolean;
  walker?: string | null;
  g: EstatesView;
  you: string;
  isTurn: boolean;
  name: (id: string | null) => string;
  money: (n: number) => string;
  onAct: Act;
}) {
  const { t, lang } = useT();
  const me = g.players[you];

  if (g.phase === "debt" && g.debtor) {
    if (g.debtor === you) {
      return (
        <footer className="action-bar">
          <p className="action-note is-strong">{t("estDebtYou", { n: money(DEBT_LIMIT), cash: money(me.cash) })}</p>
          <button type="button" className="btn btn-quiet" onClick={() => onAct({ type: "giveup" })}>
            {t("estGiveUp")}
          </button>
        </footer>
      );
    }
    return (
      <footer className="action-bar">
        <p className="action-note">{t("estDebtOther", { name: name(g.debtor) })}</p>
      </footer>
    );
  }

  if (g.phase === "court" && g.court) {
    const c = g.court;
    const amTrader = c.trader === you;
    const canAnswer = !amTrader && c.step === "offers" && !!me && !me.out && tradablePlaces(g, you).length > 0;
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

  if (walking && (g.phase === "buy" || g.phase === "roll")) {
    return (
      <footer className="action-bar">
        <p className="action-note">{t("estMoving", { name: name(walker ?? g.turn), n: g.die ?? 0 })}</p>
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
          <p className="action-note is-strong">{t("estJailNote", { n: me.jail, fine: money(JAIL_FINE) })}</p>
          <div className="btn-row">
            <button type="button" className="btn btn-quiet" onClick={() => onAct({ type: "jailwait" })}>
              {t("estJailWait")}
            </button>
            <button type="button" className="btn btn-primary btn-big" disabled={me.cash < JAIL_FINE} onClick={() => onAct({ type: "jailpay" })}>
              {t("estJailPay", { n: money(JAIL_FINE) })}
            </button>
          </div>
        </footer>
      );
    }
    return (
      <footer className="action-bar">
        <button type="button" className="btn btn-primary btn-big" onClick={() => onAct({ type: "roll" })}>
          {g.rollAgain ? t("estRollAgain") : t("estRoll")}
        </button>
      </footer>
    );
  }

  if (g.phase === "buy" && g.pending !== null) {
    const price = priceOf(g.pending);
    return (
      <footer className="action-bar">
        <p className="action-note">
          {me.cash < price ? t("estCantAfford", { n: money(price - me.cash) }) : t("estAfterBuy", { n: money(me.cash - price) })}
        </p>
        <div className="btn-row">
          <button type="button" className="btn btn-quiet" onClick={() => onAct({ type: "nobuy" })}>
            {t("estNoBuy")}
          </button>
          <button type="button" className="btn btn-primary btn-big" disabled={me.cash < price} onClick={() => onAct({ type: "buy" })}>
            {t("estBuyFor", { n: money(price) })}
          </button>
        </div>
      </footer>
    );
  }

  return null;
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
      return t("ev_roll", { name: who, n: e.n });
    case "start":
      return t("ev_start", { name: who, n: money(e.n) });
    case "buy":
      return t("ev_buy", { name: who, place: placeName(e.sq, lang, t), n: money(e.n) });
    case "rent":
      return t("ev_rent", { name: who, to: name(e.to), place: placeName(e.sq, lang, t), n: money(e.n) });
    case "card":
      return `${t("ev_card", { name: who })} ${cardText(e.card, lang, salary)}`;
    case "jail":
      return t("ev_jail", { name: who, n: JAIL_TURNS });
    case "jailwait":
      return t("ev_jailwait", { name: who, n: e.n });
    case "leave":
      return t(e.how === "paid" ? "ev_leave_paid" : "ev_leave_served", { name: who, n: money(JAIL_FINE) });
    case "build":
      return t("ev_build", { name: who, place: placeName(e.sq, lang, t), n: e.n });
    case "sellplace":
      return t("ev_sellplace", { name: who, place: placeName(e.sq, lang, t), n: money(e.n) });
    case "pay":
      return t("ev_pay", { name: who, to: name(e.to), n: money(e.n) });
    case "debt":
      return t("ev_debt", { name: who, n: money(DEBT_LIMIT) });
    case "court":
      return t("ev_court", { name: who, to: name(e.to), give: placeName(e.give, lang, t), get: placeName(e.get, lang, t), n: money(e.n) });
    case "courtskip":
      return t("ev_courtskip", { name: who });
    case "bankrupt":
      return t("ev_bankrupt", { name: who });
  }
}
