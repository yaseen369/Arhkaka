/**
 * The room server. Cloudflare creates one instance of this class (a Durable
 * Object, via PartyServer) per room code, on demand, and shuts it down when
 * everyone has left. There is no server for you to keep running.
 *
 * The default export is the Worker in front of it: /parties/main/<room>
 * goes to the room, everything else is the website (public/).
 *
 * The server is the single source of truth: it keeps the players, scores and
 * game state, and sends each phone only what that player is allowed to see.
 * The games themselves live in `party/games/`.
 */
import { Server, routePartykitRequest, type Connection, type WSMessage } from "partyserver";
import {
  DEFAULT_SETTINGS,
  ESTATES_BOARDS,
  ESTATES_ROUNDS,
  ESTATES_SALARY,
  ESTATES_SPEEDS,
  ESTATES_TARGETS,
  GAME_IDS,
  LIMITS,
  MIN_PLAYERS,
  type CategoriesMode,
  type ClientMsg,
  type ErrorCode,
  type ImposterMode,
  type NightStats,
  type Lang,
  type PublicPlayer,
  type RoomSettings,
  type RoomView,
  type RtcSignal,
  type ServerMsg,
  type TeamId,
  type TeamPoints,
  isTeamGame,
  REACTIONS,
} from "../shared/types";
import { cleanText, type Game, type GameContext } from "./games/game";
import { isGooglePicture } from "../shared/accounts";
import { roundResults, saveResults, verifyToken, type ResultRow } from "./accounts";
import { loadDictionary } from "./games/dictionary";
import { validCash } from "./games/estates";
import { newMemories, startGame, type Memories } from "./games/index";

interface PlayerRecord {
  id: string;
  name: string;
  score: number;
  connected: boolean;
  avatar?: string;
  userId?: string; // set once their sign-in is checked
}

const LANGS: Lang[] = ["en", "ar"];
const IMPOSTER_MODES: ImposterMode[] = ["undercover", "noword"];
const CATEGORIES_MODES: CategoriesMode[] = ["classic", "mixed"];

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(n)));

/** Cloudflare bindings, set in wrangler.jsonc. */
export interface Env {
  Main: DurableObjectNamespace;
  ASSETS: Fetcher;
  /** Supabase secret key (optional): `npx wrangler secret put SUPABASE_SECRET_KEY`. */
  SUPABASE_SECRET_KEY?: string;
  /**
   * A voice relay (TURN) for phones that can't reach each other directly
   * (most mobile networks). Optional; any one of these is enough:
   *  - Metered (free plan, no card): METERED_APP (the "yourapp" in
   *    yourapp.metered.live) and METERED_API_KEY (a TURN credential's API key)
   *  - Any TURN server with a fixed login (e.g. ExpressTURN's free plan):
   *    TURN_URLS (comma-separated, like turn:relay1.expressturn.com:3478),
   *    TURN_USERNAME, TURN_CREDENTIAL
   *  - Cloudflare Realtime TURN: TURN_KEY_ID and TURN_KEY_API_TOKEN
   */
  METERED_APP?: string;
  METERED_API_KEY?: string;
  TURN_URLS?: string;
  TURN_USERNAME?: string;
  TURN_CREDENTIAL?: string;
  TURN_KEY_ID?: string;
  TURN_KEY_API_TOKEN?: string;
}

export class Main extends Server<Env> {
  players = new Map<string, PlayerRecord>(); // Map keeps join order
  hostId: string | null = null;
  settings: RoomSettings = { ...DEFAULT_SETTINGS };
  game: Game | null = null;
  memories: Memories = newMemories();
  teams: Record<string, TeamId> = {};
  teamScores: TeamPoints = [0, 0];
  kicked = new Set<string>();
  locked = false;
  /** When each player last sent a reaction, so nobody floods the room. */
  private lastReaction = new Map<string, number>();
  night: NightStats = { rounds: {}, wins: {}, best: null };
  /** Voice chat: who is in it (by player id), and whether they're muted. */
  voice = new Map<string, { muted: boolean }>();
  /** Voice members whose phone dropped off: removed after VOICE_GRACE_MS unless they come back. */
  private voiceAway = new Map<string, ReturnType<typeof setTimeout>>();
  timer: ReturnType<typeof setTimeout> | null = null;

  /** What games can ask of the room (named so it doesn't clash with Cloudflare's own `ctx`). */
  private gameCtx: GameContext = {
    isConnected: (id) => this.players.get(id)?.connected ?? false,
    addPoints: (id, n) => {
      const p = this.players.get(id);
      if (p) p.score += n;
    },
    addTeamPoints: (team, n) => {
      this.teamScores[team] += n;
    },
    nameOf: (id) => this.players.get(id)?.name ?? "?",
    now: () => Date.now(),
    send: (to, msg, except) => {
      const data = JSON.stringify(msg);
      for (const c of this.openSockets()) {
        if ((to === null || c.id === to) && c.id !== except) c.send(data);
      }
    },
  };

  // ---------- Connections ----------

  /**
   * Open sockets, tracked here rather than with PartyServer's getConnections():
   * that list is keyed by connection id (= player id), so when a phone
   * reconnects before its old socket has finished closing, the old socket's
   * close event removes the NEW socket from it and the player stops getting
   * updates. Each socket here is its own entry.
   */
  private sockets = new Set<Connection>();

  private openSockets(): Connection[] {
    return [...this.sockets].filter((c) => c.readyState === 1);
  }

  onConnect(conn: Connection) {
    // The browser sends a "join" message right after connecting.
    this.sockets.add(conn);
  }

  onError(conn: Connection) {
    this.onClose(conn);
  }

  onClose(conn: Connection) {
    if (!this.sockets.delete(conn)) return; // already handled
    const player = this.players.get(conn.id);
    if (!player) return;
    // The same player may still be connected: another tab, or the new socket of a reconnect.
    const stillHere = this.openSockets().some((c) => c.id === conn.id);
    if (stillHere) return;

    player.connected = false;
    // Keep their place in the voice chat for a moment: phones drop the room
    // connection when they switch apps or lose signal, but the call itself
    // goes phone to phone and often survives.
    if (this.voice.has(conn.id)) this.keepVoiceSeat(conn.id);
    if (this.hostId === conn.id) this.hostId = this.firstConnectedId() ?? this.hostId;
    this.game?.onPresenceChange();
    this.update();
  }

  private keepVoiceSeat(id: string) {
    clearTimeout(this.voiceAway.get(id) ?? null);
    this.voiceAway.set(
      id,
      setTimeout(() => {
        this.voiceAway.delete(id);
        if (this.players.get(id)?.connected) return;
        this.voice.delete(id);
        this.update();
      }, VOICE_GRACE_MS),
    );
  }

  async onMessage(sender: Connection, raw: WSMessage) {
    if (typeof raw !== "string") return;
    let msg: ClientMsg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (!msg || typeof msg !== "object" || typeof msg.type !== "string") return;

    if (msg.type === "join") return this.join(sender, msg);

    const player = this.players.get(sender.id);
    if (!player) return; // must join first
    const isHost = sender.id === this.hostId;

    switch (msg.type) {
      case "voice": {
        clearTimeout(this.voiceAway.get(sender.id) ?? null);
        this.voiceAway.delete(sender.id);
        if (msg.on !== true) this.voice.delete(sender.id);
        else this.voice.set(sender.id, { muted: msg.muted === true });
        this.update();
        return;
      }

      case "rtc": {
        // Only between two phones that are both in the voice chat; the server just passes it on.
        const to = String(msg.to);
        if (!this.voice.has(sender.id) || !this.voice.has(to) || to === sender.id) return;
        const signal = validSignal(msg.signal);
        if (!signal) return;
        const out: ServerMsg = { type: "rtc", from: sender.id, signal };
        const data = JSON.stringify(out);
        for (const c of this.openSockets()) if (c.id === to) c.send(data);
        return;
      }

      case "settings":
        if (!isHost) return this.sendError(sender, "not_host");
        if (this.game && !this.game.finished) return; // settings change between rounds only
        this.applySettings(msg.settings);
        break;

      case "start":
      case "next": {
        if (!isHost) return this.sendError(sender, "not_host");
        if (this.game && !this.game.finished) return;
        if (this.connectedIds().length < MIN_PLAYERS[this.settings.game]) {
          return this.sendError(sender, "need_players");
        }
        if (isTeamGame(this.settings.game) && !this.teamsReady()) {
          return this.sendError(sender, "need_teams");
        }
        if (this.settings.game === "bomb") {
          // Word bomb needs its dictionary; the first round on this server loads it.
          await loadDictionary(this.settings.lang, (path) => this.env.ASSETS.fetch(new Request(`https://assets.local${path}`)));
          if (this.game && !this.game.finished) return; // started meanwhile by a double tap
        }
        const game = startGame(
          this.settings.game,
          { ctx: this.gameCtx, players: this.connectedIds(), teams: { ...this.teams }, settings: { ...this.settings } },
          this.memories,
        );
        if (!game) return;
        this.game = game;
        break;
      }

      case "lobby":
        if (!isHost) return this.sendError(sender, "not_host");
        this.game = null;
        break;

      case "teams": {
        if (!isHost) return this.sendError(sender, "not_host");
        if (this.game && !this.game.finished) return; // teams change between rounds only
        if (msg.shuffle) this.shuffleTeams();
        else if (typeof msg.move === "string" && this.teams[msg.move] !== undefined) {
          this.teams[msg.move] = this.teams[msg.move] === 0 ? 1 : 0;
        } else return;
        break;
      }

      case "kick": {
        if (!isHost || msg.target === sender.id || !this.players.has(msg.target)) return;
        this.players.delete(msg.target);
        delete this.teams[msg.target];
        this.kicked.add(msg.target);
        this.voice.delete(msg.target);
        for (const c of this.openSockets()) {
          if (c.id === msg.target) {
            this.sendError(c, "kicked");
            c.close();
          }
        }
        this.game?.onPresenceChange();
        break;
      }

      case "host": {
        if (!isHost || msg.target === sender.id || !this.gameCtx.isConnected(String(msg.target))) return;
        this.hostId = String(msg.target);
        break;
      }

      case "lock": {
        if (!isHost) return this.sendError(sender, "not_host");
        this.locked = msg.on === true;
        break;
      }

      case "react": {
        if (!(REACTIONS as readonly string[]).includes(msg.emoji)) return;
        const now = Date.now();
        if (now - (this.lastReaction.get(sender.id) ?? 0) < 600) return;
        this.lastReaction.set(sender.id, now);
        const out: ServerMsg = { type: "react", from: sender.id, emoji: msg.emoji };
        const data = JSON.stringify(out);
        for (const c of this.openSockets()) if (this.players.has(c.id)) c.send(data);
        return;
      }

      case "game": {
        if (!this.game || !msg.action || typeof msg.action !== "object") return;
        if (msg.action.type === "finishnow" && !isHost) return this.sendError(sender, "not_host");
        const result = this.game.handle(sender.id, msg.action);
        if (result.error) this.sendError(sender, result.error);
        if (!result.changed) return;
        break;
      }

      default:
        return;
    }
    this.update();
  }

  // ---------- Joining ----------

  private join(conn: Connection, msg: Extract<ClientMsg, { type: "join" }>) {
    if (this.kicked.has(conn.id)) return this.sendError(conn, "kicked");

    const name = cleanText(msg.name, LIMITS.nameLength);
    const existing = this.players.get(conn.id);

    // Coming back (refresh, lost signal, phone was locked): same seat, same score.
    if (existing) {
      existing.connected = true;
      clearTimeout(this.voiceAway.get(conn.id) ?? null);
      this.voiceAway.delete(conn.id);
      this.teams[conn.id] ??= this.smallerTeam();
      if (name) existing.name = name;
      this.signIn(existing, msg);
      if (!this.hostId || !this.gameCtx.isConnected(this.hostId)) this.hostId = conn.id;
      this.game?.onPresenceChange();
      return this.update();
    }

    const anyoneHere = this.connectedIds().length > 0;
    if (msg.create) {
      // Code collision with a live room: the browser will pick a new code.
      if (anyoneHere) return this.sendError(conn, "room_taken");
      this.reset();
    } else if (this.players.size === 0) {
      return this.sendError(conn, "room_not_found");
    }
    if (this.locked && !msg.create) return this.sendError(conn, "room_locked");
    if (this.connectedIds().length >= LIMITS.maxPlayers) return this.sendError(conn, "room_full");

    if (this.players.size === 0 && LANGS.includes(msg.lang)) this.settings.lang = msg.lang;
    const record: PlayerRecord = {
      id: conn.id,
      name: name || `Player ${this.players.size + 1}`,
      score: 0,
      connected: true,
    };
    this.players.set(conn.id, record);
    this.signIn(record, msg);
    this.teams[conn.id] = this.smallerTeam();
    if (!this.hostId || !this.gameCtx.isConnected(this.hostId)) this.hostId = conn.id;
    this.update();
  }

  private reset() {
    this.players.clear();
    this.hostId = null;
    this.game = null;
    this.memories = newMemories();
    this.teams = {};
    this.teamScores = [0, 0];
    this.kicked.clear();
    this.locked = false;
    this.night = { rounds: {}, wins: {}, best: null };
    this.settings = { ...DEFAULT_SETTINGS };
  }

  // ---------- Settings ----------

  private applySettings(s: Partial<RoomSettings> | undefined) {
    if (!s || typeof s !== "object") return;
    if (s.lang && LANGS.includes(s.lang)) this.settings.lang = s.lang;
    if (s.game && GAME_IDS.includes(s.game)) this.settings.game = s.game;
    if (s.imposterMode && IMPOSTER_MODES.includes(s.imposterMode)) this.settings.imposterMode = s.imposterMode;
    if (typeof s.clueRounds === "number") this.settings.clueRounds = clamp(s.clueRounds, 1, 3);
    if (s.categoriesMode && CATEGORIES_MODES.includes(s.categoriesMode)) {
      this.settings.categoriesMode = s.categoriesMode;
    }
    if (typeof s.bombLives === "number") this.settings.bombLives = clamp(s.bombLives, 1, 3);
    const oneOf = (v: unknown, allowed: readonly number[]) => typeof v === "number" && allowed.includes(v);
    if (oneOf(s.estatesRounds, ESTATES_ROUNDS)) this.settings.estatesRounds = s.estatesRounds!;
    if (oneOf(s.estatesTarget, ESTATES_TARGETS)) this.settings.estatesTarget = s.estatesTarget!;
    if (validCash(s.estatesCash)) this.settings.estatesCash = s.estatesCash;
    if (oneOf(s.estatesSalary, ESTATES_SALARY)) this.settings.estatesSalary = s.estatesSalary!;
    if (s.estatesSpeed && ESTATES_SPEEDS.includes(s.estatesSpeed)) this.settings.estatesSpeed = s.estatesSpeed;
    if (oneOf(s.estatesBoard, ESTATES_BOARDS)) this.settings.estatesBoard = s.estatesBoard!;
  }

  // ---------- Teams ----------

  /** The team with fewer players (blue on a tie). */
  private smallerTeam(): TeamId {
    const ids = Object.keys(this.teams);
    const blue = ids.filter((id) => this.teams[id] === 0).length;
    return blue <= ids.length - blue ? 0 : 1;
  }

  /** Split everyone into two random teams of (nearly) equal size. */
  private shuffleTeams() {
    const ids = [...this.players.keys()];
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    // Online players first, so both teams get a fair share of people actually here.
    ids.sort((a, b) => Number(this.gameCtx.isConnected(b)) - Number(this.gameCtx.isConnected(a)));
    this.teams = {};
    ids.forEach((id, i) => (this.teams[id] = (i % 2) as TeamId));
  }

  /** Both teams have at least two players online. */
  private teamsReady(): boolean {
    const online = this.connectedIds();
    return ([0, 1] as TeamId[]).every((t) => online.filter((id) => this.teams[id] === t).length >= 2);
  }

  // ---------- Timers ----------

  /** One timer per room, always pointing at the current step's deadline. */
  private syncTimer() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const deadline = this.game?.deadline;
    if (!deadline) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      if (this.game?.onTimeout()) this.update();
      else this.syncTimer();
    }, Math.max(0, deadline - Date.now()) + 50);
  }

  // ---------- Sending state ----------

  /** Re-arm the timer and send every player their own view of the room. */
  // ---------- Accounts ----------

  /** The finished round we already saved, so each round is saved once. */
  private savedRound: Game | null = null;

  /** A signed-in player sends their login with "join": check it, then link the seat to the account. */
  private signIn(record: PlayerRecord, msg: Extract<ClientMsg, { type: "join" }>) {
    if (isGooglePicture(msg.avatar)) record.avatar = msg.avatar;
    if (typeof msg.token !== "string" || !msg.token) return;
    void verifyToken(msg.token).then((userId) => {
      if (!userId || this.players.get(record.id) !== record) return;
      record.userId = userId;
      this.update();
    });
  }

  /** Save a finished round to the accounts of everyone signed in. */
  private saveRound() {
    const game = this.game;
    if (!game?.finished || this.savedRound === game) return;
    this.savedRound = game;
    const anyoneHere = [...this.players.keys()][0];
    if (anyoneHere) {
      this.night.rounds[game.id] = (this.night.rounds[game.id] ?? 0) + 1;
      for (const r of roundResults(game.view(anyoneHere), this.teams)) {
        if (r.won) this.night.wins[r.playerId] = (this.night.wins[r.playerId] ?? 0) + 1;
        if (!isTeamGame(game.id) && r.points > (this.night.best?.points ?? 0)) this.night.best = { id: r.playerId, game: game.id, points: r.points };
      }
    }
    const secret = this.env.SUPABASE_SECRET_KEY;
    if (!secret) return;
    const anyone = [...this.players.keys()][0];
    if (!anyone) return;
    const playedAt = new Date().toISOString();
    const rows: ResultRow[] = roundResults(game.view(anyone), this.teams).flatMap((r) => {
      const userId = this.players.get(r.playerId)?.userId;
      return userId
        ? [{ user_id: userId, game: game.id, points: r.points, won: r.won, room: this.name, played_at: playedAt }]
        : [];
    });
    if (rows.length) this.ctx.waitUntil(saveResults(rows, secret));
  }

  private update() {
    this.saveRound();
    this.syncTimer();
    for (const conn of this.openSockets()) {
      if (!this.players.has(conn.id)) continue;
      const msg: ServerMsg = { type: "state", state: this.viewFor(conn.id) };
      conn.send(JSON.stringify(msg));
    }
  }

  private viewFor(playerId: string): RoomView {
    const players: PublicPlayer[] = [...this.players.values()].map((p) => ({
      id: p.id,
      name: p.name,
      score: p.score,
      connected: p.connected,
      ...(p.avatar ? { avatar: p.avatar } : {}),
      ...(p.userId ? { userId: p.userId } : {}),
    }));
    return {
      code: this.name,
      you: playerId,
      hostId: this.hostId,
      players,
      teams: this.teams,
      teamScores: this.teamScores,
      settings: this.settings,
      serverNow: Date.now(),
      game: this.game ? this.game.view(playerId) : null,
      night: this.night,
      locked: this.locked,
      voice: [...this.voice].map(([id, v]) => ({ id, muted: v.muted, ...(this.players.get(id)?.connected ? {} : { away: true }) })),
    };
  }

  private sendError(conn: Connection, code: ErrorCode) {
    const msg: ServerMsg = { type: "error", code };
    conn.send(JSON.stringify(msg));
  }

  // ---------- Helpers ----------

  private connectedIds(): string[] {
    return [...this.players.values()].filter((p) => p.connected).map((p) => p.id);
  }

  private firstConnectedId(): string | null {
    return this.connectedIds()[0] ?? null;
  }
}

/** The Worker: game rooms on /parties/main/<code>, the website for everything else. */
/** A voice set-up message, checked before it's passed on (right shape, sensible size). */
function validSignal(s: unknown): RtcSignal | null {
  if (!s || typeof s !== "object") return null;
  const x = s as Record<string, unknown>;
  if ((x.kind === "offer" || x.kind === "answer") && typeof x.sdp === "string" && x.sdp.length < 20000) {
    return { kind: x.kind, sdp: x.sdp };
  }
  if (x.kind === "retry") return { kind: "retry" };
  if (x.kind === "ice" && typeof x.candidate === "string" && x.candidate.length < 1000) {
    return {
      kind: "ice",
      candidate: x.candidate,
      sdpMid: typeof x.sdpMid === "string" ? x.sdpMid.slice(0, 64) : null,
      sdpMLineIndex: typeof x.sdpMLineIndex === "number" ? x.sdpMLineIndex : null,
    };
  }
  return null;
}

/** How long a phone that lost the room connection keeps its place in the voice chat. */
const VOICE_GRACE_MS = 15_000;

/** Free STUN servers: enough when phones can reach each other directly. */
const STUN_ONLY = { iceServers: [{ urls: ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"] }] };
let turnCache: { at: number; body: string } | null = null;

type IceServer = { urls: string | string[]; username?: string; credential?: string };

/** Browsers block port 53: leave those addresses out. */
const usable = (servers: IceServer[]) =>
  servers
    .map((x) => ({ ...x, urls: (Array.isArray(x.urls) ? x.urls : [x.urls]).filter((u) => typeof u === "string" && !/:53(\?|$)/.test(u)) }))
    .filter((x) => x.urls.length > 0);

/** Relay servers from whichever provider is set up (see Env). */
async function relayServers(env: Env): Promise<IceServer[]> {
  const out: IceServer[] = [];
  if (env.TURN_URLS && env.TURN_USERNAME && env.TURN_CREDENTIAL) {
    const urls = env.TURN_URLS.split(",").map((u) => u.trim()).filter(Boolean);
    if (urls.length) out.push({ urls, username: env.TURN_USERNAME, credential: env.TURN_CREDENTIAL });
  }
  if (env.METERED_APP && env.METERED_API_KEY) {
    try {
      const app = env.METERED_APP.replace(/^https?:\/\//, "").replace(/\.metered\.live.*$/, "");
      if (/^[a-z0-9-]+$/i.test(app)) {
        const r = await fetch(`https://${app}.metered.live/api/v1/turn/credentials?apiKey=${encodeURIComponent(env.METERED_API_KEY)}`);
        if (r.ok) out.push(...((await r.json()) as IceServer[]).filter((x) => x.username));
      }
    } catch {
      /* try the others */
    }
  }
  if (env.TURN_KEY_ID && env.TURN_KEY_API_TOKEN) {
    try {
      const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`, {
        method: "POST",
        headers: { authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`, "content-type": "application/json" },
        body: JSON.stringify({ ttl: 86400 }),
      });
      if (r.ok) out.push(...((await r.json()) as { iceServers: IceServer[] }).iceServers.filter((x) => x.username));
    } catch {
      /* try the others */
    }
  }
  return usable(out);
}

/**
 * ICE servers for the voice chat: free STUN, plus a relay when one is set up
 * (see Env). Relay logins last a day or more; hand out the same ones for an
 * hour to keep the providers' API calls down.
 */
async function iceServers(env: Env): Promise<Response> {
  const headers = { "content-type": "application/json", "cache-control": "no-store" };
  if (turnCache && Date.now() - turnCache.at < 3600_000) return new Response(turnCache.body, { headers });
  const relays = await relayServers(env);
  const body = JSON.stringify({ iceServers: [...STUN_ONLY.iceServers, ...relays] });
  if (relays.length) turnCache = { at: Date.now(), body };
  return new Response(body, { headers });
}

/**
 * Link previews (WhatsApp, iMessage...) need full addresses, and a shared room
 * link reads better with its code: fill those in on the way out.
 */
function withLinkPreview(res: Response, url: URL): Response {
  const code = /^\d{4}$/.test(url.searchParams.get("room") ?? "") ? url.searchParams.get("room") : null;
  const rewriter = new HTMLRewriter()
    .on('meta[property="og:image"]', {
      element: (e) => {
        e.setAttribute("content", `${url.origin}/og.png`);
      },
    })
    .on("head", {
      element: (e) => {
        e.append(`<meta property="og:url" content="${url.origin}${code ? `/?room=${code}` : "/"}" />`, { html: true });
      },
    });
  if (code) {
    rewriter.on('meta[property="og:title"]', {
      element: (e) => {
        e.setAttribute("content", `Join my Arhkaka room: ${code} · انضم لغرفتي في ارحكاكا`);
      },
    });
  }
  return rewriter.transform(res);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/api/turn") return iceServers(env);
    const room = await routePartykitRequest(request, env);
    if (room) return room;
    const res = await env.ASSETS.fetch(request);
    return res.headers.get("content-type")?.includes("text/html") ? withLinkPreview(res, url) : res;
  },
} satisfies ExportedHandler<Env>;
