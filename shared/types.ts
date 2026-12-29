/**
 * Types shared by the server (party/) and the browser app (app/).
 * Everything the two sides send each other is described here.
 */

export type Lang = "en" | "ar";

/** Games in the app. */
export type GameId =
  | "imposter"
  | "friends"
  | "bluff"
  | "categories"
  | "bomb"
  | "werewolf"
  | "spies"
  | "wave"
  | "taboo"
  | "charades"
  | "draw"
  | "feud"
  | "estates";

/** Everyone plays for themselves, in the order they appear in the lobby. */
export const SOLO_GAMES: GameId[] = ["imposter", "friends", "bluff", "categories", "bomb", "werewolf", "estates"];
/** Two teams play against each other. */
export const TEAM_GAMES: GameId[] = ["spies", "wave", "taboo", "charades", "draw", "feud"];
export const GAME_IDS: GameId[] = [...SOLO_GAMES, ...TEAM_GAMES];
export const isTeamGame = (id: GameId) => TEAM_GAMES.includes(id);

/** Fewest players each game can start with. Team games also need 2+ online players per team. */
export const MIN_PLAYERS: Record<GameId, number> = {
  imposter: 3,
  friends: 2,
  bluff: 3,
  categories: 2,
  bomb: 2,
  werewolf: 5,
  spies: 4,
  wave: 4,
  taboo: 4,
  charades: 4,
  draw: 4,
  feud: 4,
  estates: 2,
};

/** The two teams: 0 is blue, 1 is orange. */
export type TeamId = 0 | 1;
/** Points per team, indexed by TeamId. */
export type TeamPoints = [number, number];

/** "undercover": imposter gets a similar word and doesn't know they're the imposter.
 *  "noword": imposter gets only the category and knows they're the imposter. */
export type ImposterMode = "undercover" | "noword";

/** "classic": the traditional five categories. "mixed": five picked at random each round. */
export type CategoriesMode = "classic" | "mixed";

export interface RoomSettings {
  lang: Lang; // language of the game content (words, questions, facts)
  game: GameId;
  imposterMode: ImposterMode;
  clueRounds: number; // Imposter: how many times each player gives a clue (1–3)
  categoriesMode: CategoriesMode;
  bombLives: number; // Word bomb: lives per player (1–3)
  // Sudan Estates
  estatesRounds: number; // the game ends after this many rounds (each player one turn per round); 0 = no limit
  estatesTarget: number; // a player wins when their net worth reaches this; 0 = off (also off when it isn't above the starting money)
  estatesCash: number; // money each player starts with
  estatesSalary: number; // paid for passing Start
  estatesSpeed: EstatesSpeed; // how long each step waits before playing itself
  estatesBoard: number; // how many places are on the board: one of ESTATES_BOARDS
}

export type EstatesSpeed = "relaxed" | "normal" | "fast";

export const DEFAULT_SETTINGS: RoomSettings = {
  lang: "en",
  game: "imposter",
  imposterMode: "undercover",
  clueRounds: 2,
  categoriesMode: "classic",
  bombLives: 2,
  estatesRounds: 30,
  estatesTarget: 5000,
  estatesCash: 1500,
  estatesSalary: 200,
  estatesSpeed: "normal",
  estatesBoard: 25,
};

/** Choices the host has for Sudan Estates (as in Bankroll: 30, 50 or no limit, plus two shorter games). 0 means "no limit". */
export const ESTATES_ROUNDS = [10, 20, 30, 50, 0] as const;
/** Winning net worth (as in Bankroll). A goal that isn't above the starting money is off. */
export const ESTATES_TARGETS = [3000, 5000, 7000, 0] as const;
/** Quick picks for the starting money; the host can also type any amount in this range. */
export const ESTATES_CASH = [1000, 1500, 2000, 3000, 5000] as const;
export const ESTATES_CASH_RANGE = { min: 500, max: 20000, step: 50 } as const;
export const ESTATES_SALARY = [100, 200, 300] as const;
/** Board sizes (places on the board); 20 is Bankroll's own board. Same as BOARD_SIZES in content/estates.ts. */
export const ESTATES_BOARDS = [20, 25, 30, 35] as const;
export const ESTATES_SPEEDS: EstatesSpeed[] = ["relaxed", "normal", "fast"];
/** Turn timers are multiplied by this. */
export const ESTATES_SPEED_FACTOR: Record<EstatesSpeed, number> = { relaxed: 1.6, normal: 1, fast: 0.6 };

export interface PublicPlayer {
  id: string;
  name: string;
  score: number;
  connected: boolean;
  avatar?: string; // Google profile picture, for signed-in players
  userId?: string; // account id, for signed-in players (to add them as a friend)
}

/** Points each player gained in the round that just ended. */
export type Points = Record<string, number>;

// ===================================================================
// Imposter
// ===================================================================

export type ImposterPhase = "reveal" | "clues" | "vote" | "guess" | "results";

export interface Clue {
  playerId: string;
  text: string; // empty string = skipped (ran out of time)
  round: number;
}

export interface ImposterResults {
  imposterId: string;
  word: string; // the normal players' word
  imposterWord: string | null; // undercover: the imposter's word; noword: null
  votes: Record<string, string>; // voterId -> votedForId
  caught: boolean;
  guess: string | null;
  guessCorrect: boolean | null;
  points: Points;
}

/** What ONE player is allowed to see. Built separately for every player, so
 *  secrets (who the imposter is, the other word) never reach the wrong phone. */
export interface ImposterView {
  id: "imposter";
  round: number;
  phase: ImposterPhase;
  mode: ImposterMode;
  category: string;
  yourWord: string | null; // null = you are the imposter in "noword" mode, or you are watching
  youKnowYouAreImposter: boolean; // only ever true in "noword" mode
  playing: boolean; // false if you joined mid-round (watching)
  order: string[]; // turn order (player ids)
  turn: string | null; // whose turn it is to give a clue
  clueRound: number;
  clueRounds: number;
  clues: Clue[];
  deadline: number | null; // server time (ms) when the current step ends
  readyIds: string[];
  votedIds: string[]; // who has voted (not who they voted for)
  yourVote: string | null;
  guesserId: string | null; // set during "guess" phase
  results: ImposterResults | null;
}

// ===================================================================
// Know your friends
// ===================================================================

export type FriendsPhase = "answer" | "results";

export interface FriendsView {
  id: "friends";
  round: number;
  phase: FriendsPhase;
  playing: boolean;
  order: string[];
  deadline: number | null;
  spotlightId: string; // the player the question is about
  question: string; // already filled in with the spotlight player's name
  options: string[];
  answeredIds: string[]; // who has picked (not what they picked)
  yourPick: number | null;
  results: {
    answer: number | null; // the spotlight player's real answer (null = didn't answer)
    picks: Record<string, number>; // playerId -> option index
    points: Points;
  } | null;
}

// ===================================================================
// Bluff trivia
// ===================================================================

export type BluffPhase = "write" | "pick" | "results";

export interface BluffChoice {
  id: string;
  text: string;
}

export interface BluffResultChoice extends BluffChoice {
  isTruth: boolean;
  authors: string[]; // who wrote this fake answer
  pickedBy: string[];
}

export interface BluffView {
  id: "bluff";
  round: number;
  phase: BluffPhase;
  playing: boolean;
  order: string[];
  deadline: number | null;
  fact: string; // contains "___" where the answer goes
  wroteIds: string[];
  yourLie: string | null;
  choices: BluffChoice[] | null; // "pick" phase: every answer except your own fake
  pickedIds: string[];
  yourPick: string | null;
  results: { truth: string; choices: BluffResultChoice[]; points: Points } | null;
}

// ===================================================================
// Categories race
// ===================================================================

export type CategoriesPhase = "write" | "review" | "results";

/** How one answer was judged. */
export type AnswerStatus = "unique" | "shared" | "rejected" | "wrong_letter" | "empty";

export interface CategoriesRow {
  playerId: string;
  answers: string[]; // one per category
  wrongLetter: boolean[]; // answers that don't start with the letter (checked automatically)
}

export interface CategoriesView {
  id: "categories";
  round: number;
  phase: CategoriesPhase;
  playing: boolean;
  order: string[];
  deadline: number | null;
  letter: string; // as shown to players
  categories: string[];
  yourAnswers: string[];
  stoppedBy: string | null; // who pressed stop
  rows: CategoriesRow[] | null; // everyone's answers, from the review phase on
  rejects: Record<string, string[]>; // "playerId:categoryIndex" -> who rejected it
  doneIds: string[]; // who finished reviewing
  results: {
    status: Record<string, AnswerStatus[]>; // playerId -> status per category
    points: Points;
  } | null;
}

// ===================================================================
// Word bomb
// ===================================================================

export type BombPhase = "play" | "results";

export type BombReject = "not_a_word" | "used" | "missing_letters";

export interface BombView {
  id: "bomb";
  round: number;
  phase: BombPhase;
  playing: boolean;
  order: string[];
  deadline: null; // the fuse is secret, so there's no visible timer
  lives: Record<string, number>;
  maxLives: number;
  turn: string | null; // who's holding the bomb
  prompt: string; // letters the word must contain
  typing: string; // what the bomb holder is typing right now
  lastWord: { playerId: string; word: string } | null;
  lastReject: { playerId: string; word: string; reason: BombReject; at: number } | null;
  explosion: { playerId: string; at: number } | null; // the last time the bomb went off
  wordsPlayed: number;
  results: { winnerId: string | null; points: Points } | null;
}

// ===================================================================
// Werewolf
// ===================================================================

export type WolfRole = "wolf" | "seer" | "doctor" | "villager";
export type WerewolfPhase = "roles" | "night" | "day" | "results";

export interface WerewolfView {
  id: "werewolf";
  round: number;
  phase: WerewolfPhase;
  playing: boolean;
  order: string[];
  deadline: number | null;
  day: number; // 1 = first night/day
  yourRole: WolfRole | null;
  pack: string[]; // other wolves: only sent to wolves
  alive: string[];
  readyIds: string[]; // roles phase
  doneIds: string[]; // night: who has made their night choice (everyone picks, so phones look alike)
  yourTarget: string | null; // your night choice or day vote
  packVotes: Record<string, string>; // night, wolves only: who each wolf wants
  seerChecks: { target: string; isWolf: boolean }[]; // seer only
  lastNight: { victim: string | null } | null; // what happened during the last night
  votes: Record<string, string>; // day votes (public): voter -> target or "skip"
  lastExiled: { id: string | null; role: WolfRole | null } | null;
  results: { winner: "wolves" | "village"; roles: Record<string, WolfRole>; points: Points } | null;
}

// ===================================================================
// Spymasters
// ===================================================================

export type SpyColor = "team0" | "team1" | "neutral" | "assassin";
export type SpiesPhase = "clue" | "guess" | "results";

export interface SpyCard {
  word: string;
  revealed: boolean;
  color: SpyColor | null; // known once revealed, or always to spymasters
}

/** A clue in the game log, and the cards the team opened for it. */
export interface SpyLogEntry {
  team: TeamId;
  by?: string; // the spymaster who gave it
  word: string;
  count: number; // 0–9, or SPY_UNLIMITED
  picks: { card: number; by: string; color: SpyColor }[];
}

/** The clue number meaning "unlimited" (∞). 0 also gives unlimited guesses. */
export const SPY_UNLIMITED = 10;

export interface SpiesView {
  id: "spies";
  round: number;
  phase: SpiesPhase;
  playing: boolean;
  order: string[];
  deadline: number | null;
  spymasters: [string, string]; // by team
  turn: TeamId;
  cards: SpyCard[];
  clue: { word: string; count: number } | null;
  guessesLeft: number;
  marks: Record<number, string[]>; // card index -> players on the guessing team who tapped it
  log: SpyLogEntry[]; // every clue, with the cards opened for it
  left: TeamPoints; // cards each team still has to find
  results: { winner: TeamId; reason: "found_all" | "assassin"; points: TeamPoints } | null;
}

// ===================================================================
// Same wavelength
// ===================================================================

export type WavePhase = "clue" | "dial" | "bet" | "results";

export interface WaveView {
  id: "wave";
  round: number;
  phase: WavePhase;
  playing: boolean;
  order: string[];
  deadline: number | null;
  team: TeamId; // the team guessing this round
  psychicId: string;
  left: string; // the two ends of the scale
  right: string;
  target: number | null; // 0–100: only the psychic sees it before the results
  clue: string | null;
  dial: number; // 0–100, moved live by the guessing team
  dialBy: string | null;
  bet: "left" | "right" | null;
  results: { target: number; dial: number; zone: 0 | 2 | 3 | 4; betRight: boolean | null; points: TeamPoints } | null;
}

// ===================================================================
// Forbidden words, Act it out and Draw relay (timed team turns)
// ===================================================================

export type TurnPhase = "ready" | "play" | "summary" | "results";
export type CardResult = "got" | "skip" | "buzz";

export interface TurnResults {
  turns: { team: TeamId; playerId: string; points: number }[];
  points: TeamPoints;
}

interface TurnViewBase {
  round: number;
  phase: TurnPhase;
  playing: boolean;
  order: string[];
  deadline: number | null;
  turnIndex: number; // 0-based
  turnsTotal: number;
  team: TeamId; // the team playing this turn
  playerId: string; // who describes, acts or draws
  done: { word: string; result: CardResult }[]; // cards finished this turn
  turnPoints: number;
  results: TurnResults | null;
}

export interface TabooView extends TurnViewBase {
  id: "taboo";
  card: { word: string; banned: string[] } | null; // describer and the other team only
}

export interface CharadesView extends TurnViewBase {
  id: "charades";
  card: { word: string; hint: string } | null; // actor and the other team only
}

/** One piece of a drawing: a line through points (x, y pairs from 0 to 1000). */
export interface Stroke {
  c: number; // colour index
  w: number; // width index
  p: number[];
}

export interface DrawView extends TurnViewBase {
  id: "draw";
  card: { word: string } | null; // drawer and the other team only
  drawingId: number; // changes when the canvas is cleared or a new word starts
  strokeCount: number; // strokes so far; strokes themselves arrive as separate messages
  guesses: { playerId: string; text: string; right: boolean }[]; // the latest guesses this turn
}

// ===================================================================
// Group feud
// ===================================================================

export type FeudPhase = "answer" | "guess" | "results";

export interface FeudTile {
  text: string | null; // null until someone guesses it
  count: number | null; // how many players said it (shown once revealed)
  team: TeamId | null; // who found it
}

export interface FeudView {
  id: "feud";
  round: number;
  phase: FeudPhase;
  playing: boolean;
  order: string[];
  deadline: number | null;
  question: string;
  answeredIds: string[];
  yourAnswer: string | null;
  board: FeudTile[] | null; // from the guess phase on, most common answers first
  turn: TeamId;
  guessesLeft: TeamPoints;
  lastGuess: { team: TeamId; playerId: string; text: string; hit: boolean } | null;
  results: { points: TeamPoints } | null;
}

// ===================================================================
// Sudan Estates (property-trading board game)
// ===================================================================

export type EstatesPhase = "roll" | "buy" | "court" | "debt" | "results";

/**
 * The Court (المحكمة): the only place to trade. The player who lands there
 *   choose -> picks one of their places to trade, or skips
 *   offers -> every other player offers one of their places, or passes
 *   pick   -> the player picks one offer, or skips
 * A trade swaps the two places and pays both players a bonus.
 */
export interface EstatesCourt {
  step: "choose" | "offers" | "pick";
  trader: string;
  give: number | null; // the place on offer (from "offers" on)
  offers: Record<string, number | null>; // player -> the place they offer, or null if they passed
}

export interface EstatesPlayer {
  cash: number; // may be negative, down to DEBT_LIMIT
  pos: number; // square on the board
  jail: number; // turns left at the police station; 0 = free
  out: boolean; // bankrupt
}

/** Something that happened, so every phone can describe it in its own language. */
export type EstatesEvent = { seq: number } & (
  | { t: "roll"; p: string; n: number }
  | { t: "start"; p: string; n: number } // passed or landed on Start
  | { t: "buy"; p: string; sq: number; n: number }
  | { t: "rent"; p: string; to: string; sq: number; n: number }
  | { t: "card"; p: string; card: number }
  | { t: "jail"; p: string }
  | { t: "jailwait"; p: string; n: number } // stayed at the police station; n turns left
  | { t: "leave"; p: string; how: "paid" | "served" }
  | { t: "build"; p: string; sq: number; n: number }
  | { t: "sellplace"; p: string; sq: number; n: number } // sold a place (and its buildings) to the bank
  | { t: "pay"; p: string; to: string | null; n: number } // card payments between players or to the bank
  | { t: "debt"; p: string } // cash fell below the limit: must sell places
  | { t: "court"; p: string; to: string; give: number; get: number; n: number } // traded at The Court
  | { t: "courtskip"; p: string } // landed on The Court and didn't trade
  | { t: "bankrupt"; p: string }
);

export interface EstatesView {
  id: "estates";
  round: number;
  board: number; // board size (places): the phones build the same board from it
  phase: EstatesPhase;
  playing: boolean;
  order: string[]; // turn order; also decides each player's token colour
  deadline: number | null;
  turn: string; // whose turn it is
  lap: number; // 1-based: how many times the turn has gone round the table
  laps: number; // the game ends after this many; 0 = no limit
  target: number; // net worth that wins; 0 = off
  salary: number; // paid for passing Start
  worth: Record<string, number>; // each player's net worth now
  players: Record<string, EstatesPlayer>;
  owners: (string | null)[]; // by square
  buildings: number[]; // by square: 0–3
  die: number | null; // the last roll
  rollAgain: boolean; // rolled a 6: the same player rolls again
  pending: number | null; // "buy": the square on offer
  debtor: string | null; // "debt": who must sell places to get back above the limit
  lastCard: { card: number; p: string; seq: number } | null;
  log: EstatesEvent[]; // latest last
  court: EstatesCourt | null; // while someone is at The Court
  results: {
    reason: "last" | "laps" | "target" | "host";
    ranking: { id: string; worth: number }[];
    points: Points;
  } | null;
}

export type GameView =
  | ImposterView
  | FriendsView
  | BluffView
  | CategoriesView
  | BombView
  | WerewolfView
  | SpiesView
  | WaveView
  | TabooView
  | CharadesView
  | DrawView
  | FeudView
  | EstatesView;

/** The evening so far in this room: rounds per game, round wins, the best single round. */
export interface NightStats {
  rounds: Partial<Record<GameId, number>>;
  wins: Record<string, number>;
  best: { id: string; game: GameId; points: number } | null;
}

export interface RoomView {
  code: string;
  you: string;
  hostId: string | null;
  players: PublicPlayer[];
  /** Which team each player is on (used by team games). */
  teams: Record<string, TeamId>;
  /** Team totals for this room, from all team games played. */
  teamScores: TeamPoints;
  settings: RoomSettings;
  serverNow: number;
  game: GameView | null; // null while in the lobby
  /** Who is in the room's voice chat, and whether they muted themselves. */
  voice: VoiceMember[];
  night: NightStats;
  /** The host locked the room: nobody new can join (players already in can come back). */
  locked: boolean;
}

export interface VoiceMember {
  id: string;
  muted: boolean;
  /** Their phone lost the room connection a moment ago; the call is kept for a little while. */
  away?: boolean;
}

/** WebRTC set-up passed between two phones in the voice chat (the server only relays it). */
export type RtcSignal =
  | { kind: "offer" | "answer"; sdp: string }
  | { kind: "ice"; candidate: string; sdpMid: string | null; sdpMLineIndex: number | null }
  /** "Please call me again": the answering side asks the calling side to start over. */
  | { kind: "retry" };

// ===================================================================
// Messages
// ===================================================================

/** Moves a player can make inside a game. Each game ignores the ones it doesn't use. */
export type GameAction =
  // Imposter
  | { type: "ready" }
  | { type: "clue"; text: string }
  | { type: "vote"; target: string }
  | { type: "guess"; text: string }
  // Know your friends
  | { type: "pick"; option: number }
  // Bluff trivia
  | { type: "lie"; text: string }
  | { type: "choose"; choice: string }
  // Categories race
  | { type: "answers"; answers: string[] }
  | { type: "stop" }
  | { type: "reject"; target: string; category: number; on: boolean }
  | { type: "done" }
  // Word bomb
  | { type: "typing"; text: string }
  | { type: "word"; text: string }
  // Werewolf
  | { type: "wready" }
  | { type: "target"; target: string }
  // Spymasters
  | { type: "spyclue"; word: string; count: number }
  | { type: "tap"; card: number }
  | { type: "endturn" }
  // Same wavelength
  | { type: "waveclue"; text: string }
  | { type: "dial"; value: number }
  | { type: "lock" }
  | { type: "bet"; side: "left" | "right" }
  // Timed team turns (Forbidden words, Act it out, Draw relay)
  | { type: "begin" }
  | { type: "got" }
  | { type: "skip" }
  | { type: "buzz" }
  | { type: "stroke"; stroke: Stroke }
  | { type: "clear" }
  | { type: "strokesync"; from: number }
  | { type: "drawguess"; text: string }
  // Group feud
  | { type: "feudanswer"; text: string }
  | { type: "feudguess"; text: string }
  // Sudan Estates (endturn is shared with Spymasters)
  | { type: "roll" }
  | { type: "buy" }
  | { type: "nobuy" }
  | { type: "build"; square: number }
  | { type: "sellplace"; square: number } // sell a place (and its buildings) back to the bank
  | { type: "jailpay" } // pay to leave the police station, then roll
  | { type: "jailwait" } // stay at the police station this turn
  | { type: "giveup" }
  | { type: "courtgive"; square: number } // at The Court: the place you put up for trade
  | { type: "courtoffer"; square: number } // another player's offer
  | { type: "courtpass" } // another player offers nothing
  | { type: "courtpick"; from: string } // take this player's offer
  | { type: "courtskip" } // the player at The Court doesn't trade
  | { type: "finishnow" }; // host only: end now and rank by net worth

// Browser -> server
export type ClientMsg =
  | { type: "join"; name: string; lang: Lang; create: boolean; token?: string; avatar?: string }
  | { type: "settings"; settings: Partial<RoomSettings> }
  | { type: "start" }
  | { type: "next" }
  | { type: "lobby" }
  | { type: "kick"; target: string }
  | { type: "host"; target: string } // the host hands the host role to someone else
  | { type: "lock"; on: boolean } // the host stops (or lets) new players join
  | { type: "react"; emoji: string }
  | { type: "voice"; on: boolean; muted?: boolean } // join or leave the voice chat, or mute yourself
  | { type: "rtc"; to: string; signal: RtcSignal } // voice set-up for one other phone
  | { type: "teams"; shuffle?: boolean; move?: string }
  | { type: "game"; action: GameAction };

export type ErrorCode =
  | "room_not_found"
  | "room_taken"
  | "room_full"
  | "not_host"
  | "need_players"
  | "clue_has_word"
  | "lie_is_truth"
  | "fill_all"
  | "need_teams"
  | "clue_on_board"
  | "no_money"
  | "bad_trade"
  | "kicked"
  | "room_locked";

/** The quick reactions anyone in a room can send; they float up on every screen. */
export const REACTIONS = ["😂", "🔥", "👏", "😮", "😡", "❤️", "🤔", "🎉"] as const;

// Server -> browser
export type ServerMsg =
  | { type: "state"; state: RoomView }
  | { type: "error"; code: ErrorCode }
  /** Draw relay: new strokes, sent apart from the state so drawing stays fast. */
  | { type: "strokes"; drawingId: number; from: number; strokes: Stroke[] }
  /** Voice chat: set-up from another phone. */
  | { type: "rtc"; from: string; signal: RtcSignal }
  | { type: "react"; from: string; emoji: string };

export const LIMITS = {
  maxPlayers: 12,
  nameLength: 16,
  clueLength: 30,
  guessLength: 30,
  lieLength: 40,
  answerLength: 24,
  wordLength: 30,
  waveClueLength: 40,
  maxStrokePoints: 400,
  estatesPlayers: 8, // more than this watch
} as const;

/** Seconds for each timed step. Change these to tune the pace of the games. */
export const TIMERS = {
  // Imposter
  reveal: 25,
  clue: 40,
  vote: 90,
  guess: 30,
  // Know your friends
  friendsAnswer: 30,
  // Bluff trivia
  bluffWrite: 50,
  bluffPick: 30,
  // Categories race
  categoriesWrite: 120,
  categoriesStopGrace: 3,
  categoriesReview: 60,
  // Word bomb: the fuse burns for a random time in this range, and every
  // player gets at least `bombMinTurn` seconds when the bomb reaches them.
  bombFuseMin: 12,
  bombFuseMax: 28,
  bombMinTurn: 5,
  // Werewolf
  wolfRoles: 30,
  wolfNight: 45,
  wolfDay: 150,
  // Spymasters
  spyClue: 120,
  spyGuess: 150,
  // Same wavelength
  waveClue: 75,
  waveDial: 90,
  waveBet: 40,
  // Forbidden words, Act it out, Draw relay
  turnReady: 30,
  turnPlay: 60,
  drawPlay: 80,
  turnSummary: 7,
  // Group feud
  feudAnswer: 40,
  feudGuess: 30,
  // Sudan Estates
  estRoll: 30,
  estBuy: 30,
  estDebt: 60,
  estCourt: 35, // each step at The Court
  estOffline: 2, // a player who left plays their turn automatically, quickly
} as const;
