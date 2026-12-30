# Arhkaka · ارحكاكا

Party games on everyone's phones, in Arabic and English. One person makes a room, friends join with a 4-digit code, and everyone plays on their own phone — in the same room or over a voice call.

Play it at https://arhkaka.yaseen369.workers.dev/

**What's in it:** 13 games (7 everyone-for-themselves, 6 team games), rooms joined by code, link or QR, a settings step for each game before it starts, voice chat in every room, optional accounts (Google, or a username and password) with friends, invites, stats and leaderboards, six colour themes, and every screen in Arabic (right to left) and English.

**Built with:** React 19 and TypeScript, Cloudflare Workers with a Durable Object per room (PartyServer), WebSockets, WebRTC voice with a TURN relay (Metered), Supabase (auth and Postgres with row-level security), esbuild, and GitHub Actions for checks and deploys.

Made by Yaseen Abdelrhman · [yaseen369.github.io](https://yaseen369.github.io)

## Screenshots

![Home page: make a room or join one, and the 13 games](docs/screenshots/home.jpg)

| Lobby: room code, voice chat, players and game picker | Sudan Estates: the board of Sudanese cities |
|---|---|
| ![Lobby](docs/screenshots/lobby.jpg) | ![Sudan Estates](docs/screenshots/sudan-estates.jpg) |
| **Spymasters: team panels and the game log** | **Welcome: sign in or play as a guest** |
| ![Spymasters](docs/screenshots/spymasters.jpg) | ![Welcome](docs/screenshots/welcome.jpg) |

**On a phone** (Arabic home, Sudan Estates in Arabic, game settings, Spymasters):

![Four phone screens](docs/screenshots/phones.jpg)

**Colour themes** (Sand and clay is the default; shown here: Nile green and gold, Midnight and copper, Henna red and gold, Black and yellow):

![Four colour themes](docs/screenshots/themes.jpg)

## The games

The host picks a game in the lobby, then taps **Next: game settings** to set that game's options before starting. Individual scores and team scores both add up across games in the same room.

### Everyone for themselves

| Game | Players | How it works | Points |
|---|---|---|---|
| **Imposter** (الدخيل) | 3+ | Everyone gets the same secret word except one player. Take turns giving clues, then vote. *Similar word* mode: the imposter gets a close word and doesn't know. *No word* mode: the imposter knows, sees only the category, and gets one guess if caught. | +1 for voting for the imposter. Imposter: +3 for escaping, +2 for guessing the word. |
| **Know your friends** (كم تعرف أصحابك؟) | 2+ | A question about one player with four options. They pick their real answer; everyone else guesses it. 150 questions per language. | +1 for a right guess. The spotlight player gets +1 per friend who guessed right. |
| **Bluff trivia** (معلومة ولا كذبة؟) | 3+ | A true fact with a blank. Everyone writes a fake answer, then picks the one they think is real. | +2 for finding the truth, +1 for each player who falls for your fake. |
| **Categories race** (حيوان نبات جماد) | 2+ | A letter and five categories. The first to fill all five presses stop. Then everyone checks the answers. | +2 for an answer nobody else gave, +1 for a shared one. |
| **Word bomb** (قنبلة الكلمات) | 2+ | Type a word containing the letters shown, then the bomb passes on. The fuse time is secret. | Winner +3, runner-up +1. |
| **Werewolf** (الذئاب) | 5+ | Secret roles: wolves (1–3), a seer, a doctor, villagers. At night everyone picks someone on their phone (wolves attack, the seer checks, the doctor protects); by day everyone votes to send someone away. The app is the narrator. | +3 for everyone on the winning side. |
| **Sudan Estates** (عقارات السودان) | 2–8 | A property-trading board game played with the rules of Plato's **Bankroll**, on a board of Sudanese places. The host picks the board: **20 cities** (Bankroll's own 28-square board), **25, 30 or 35 cities** for bigger groups (always a square board with equal squares, like Bankroll's: 8 × 8 up to 14 × 14). Cities come in colour groups of 2 and 3, and every group of 3 has a station inside it (Railway, River ferry, Bus terminal, Sea port, Merowe Dam, Roseires Dam, Airport), so its three cities are never side by side. The bottom row always starts, left to right from Start: Al-Zakyab, Shambat, Khartoum, Airport, Bahri, Omdurman. Four corners: Start, Luck, the police station, The Court. Roll **one die** (a 6 rolls again); buy places; rent doubles on a whole colour set; build up to 3 buildings per place, at the start of your turn (before rolling); there's no End turn button, the turn passes on by itself once the move is done; station rent is 50 × the stations the owner has. Sell any place back to the bank for 80% on your turn; no mortgages. Police station: 3 turns, or pay 150. Cash can go negative: below −500 you must sell places; out at net worth 0 (places go back to the bank). Trading only happens at **The Court (المحكمة)**: put up a place, the others each offer one, pick one; both traders get 100. Later players start with a little more (+25 per seat). The board looks like Bankroll's: prices on the squares (rent in the owner's colour once bought), players around the board with cash and net worth in green, the die and what's happening in the middle. Host options: board size (20, 25, 30 or 35 cities), rounds (10, 20, 30, 50 or no limit), net worth to win (3000, 5000, 7000 or off), starting money (presets or any amount from 500 to 20000), money for passing Start, turn speed. | 1st +5, 2nd +3, 3rd +1. |

### Team games (blue vs orange, 4+ players, at least 2 per team)

In the lobby the host can shuffle the teams or tap a player to move them.

Every game has its own colour and badge, and a **?** button in its header (and a "How to play" link in the lobby) that shows its rules step by step, in both languages.

| Game | How it works | Points (to the team) |
|---|---|---|
| **Spymasters** (الجواسيس) | 25 words, laid out like the Codenames board: each team's panel (cards left, operatives, spymaster), a game log with the turn's clock, each clue with its spymaster and number, every card opened (who opened it, right or wrong) and how many words of each clue were never found, and the clue bar (YOUR CLUE, − n +, send). The number can be 0–9 or ∞; 0 and ∞ allow any number of guesses. Each team's spymaster sees which words are theirs and gives one-word clues with a number. The team taps a word to suggest it and taps again to open it. Avoid the assassin. | +3 for the winning team. |
| **Same wavelength** (على نفس الموجة) | A scale like "Cold ↔ Hot". The psychic sees a hidden spot and gives a clue; their team turns a shared dial; the other team bets left or right. | 4, 3 or 2 by distance; +1 to the other team for a right bet. |
| **Forbidden words** (الكلمة الممنوعة) | 60-second turns. Describe the word without saying it or its four banned words. The other team sees the card and can buzz. | +1 per word, −1 per buzz. |
| **Act it out** (مثّلها) | 60-second turns of acting words out without speaking. | +1 per word. |
| **Draw relay** (ارسم وخمّن) | 80-second turns. The drawing appears live on teammates' phones and they type guesses. | +1 per word guessed. |
| **Group feud** (ماذا قالت المجموعة؟) | Everyone answers a question privately; then teams take turns guessing what the group said. | 1 point per player who gave the answer you find. |

---

## Run it on your computer

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
npm install
npm run dev
```

Open **http://localhost:1999**. To play from several phones, connect them to the same Wi‑Fi as your computer and open `http://YOUR-COMPUTER-IP:1999` (the dev server prints the address). You can also open several browser windows on your computer to play against yourself.

## Put it online

Cloudflare hosts both the website and the game rooms, on its free plan. It runs as one Worker plus a Durable Object per room (with [PartyServer](https://github.com/cloudflare/partykit/tree/main/packages/partyserver)). There's no server for you to keep running: each room starts when someone creates it and shuts down when everyone leaves.

```bash
npx wrangler login     # sign in to Cloudflare (free account), once
npm run deploy         # builds the app and uploads everything
```

You'll get an address like `https://arhkaka.YOUR-SUBDOMAIN.workers.dev`. Share it with friends. Change `"name"` in `wrangler.jsonc` to change the first part of that address; you can also connect your own domain in the Cloudflare dashboard.

(Arhkaka, first called Sahra, used to run on PartyKit's hosted platform, which shut down on 23 October 2026.)

## Voice chat

Anyone in a room can tap the headset button at the top to join the room's voice chat, then mute themselves with the mic button, turn someone else down on their own phone, or leave. Speaking lights show who is talking, and it keeps going while you play.

Audio goes straight from phone to phone (WebRTC); the room server only passes the set-up messages along and keeps the list of who is in the voice chat. It needs https (the deployed site) or localhost; phones testing over Wi‑Fi at `http://192.168…` can't use the microphone.

Phones on mobile networks often can't reach each other directly and need a relay (TURN). Set up any one of these (no card needed for the first two):

- **Metered** (free plan): sign up at metered.ca, create a TURN credential, then set `METERED_APP` (the `yourapp` part of `yourapp.metered.live`) and `METERED_API_KEY` (that credential's API key).
- **Any TURN server with a fixed login**, like ExpressTURN's free plan: set `TURN_URLS` (comma-separated, for example `turn:relay1.expressturn.com:3478`), `TURN_USERNAME` and `TURN_CREDENTIAL`.
- **Cloudflare Realtime TURN**: set `TURN_KEY_ID` and `TURN_KEY_API_TOKEN`.

Add them as repository secrets on GitHub (the deploy passes them on), or with `npx wrangler secret put NAME`. Several can be set at once; phones use whichever works.

Without these, voice still works when the phones can reach each other (same Wi‑Fi, most home internet), using free STUN servers.

## Player accounts (optional)

Players can sign in with Google, or make an account with a username and password, to get a profile, a friend code, friends, invites to rooms, their stats and weekly and all-time leaderboards. Signing in is optional: guests play exactly as before, and their games aren't recorded. Accounts use [Supabase](https://supabase.com) (free plan). Until `shared/accounts.ts` is filled in, the account button doesn't appear and nothing loads.

To turn accounts on:

1. Create a Supabase project. In **SQL Editor**, run all of `supabase/schema.sql` (it's safe to run again after changes).
2. In Google Cloud Console, create an OAuth client (type *Web application*) with this authorised redirect URI: `https://YOUR-PROJECT-REF.supabase.co/auth/v1/callback`. In Supabase, go to **Authentication → Sign In / Providers → Google**, turn it on and paste the client ID and secret.
   For username accounts, also turn on **Email** in the same list and turn off **Confirm email** (the app makes an internal address from the username; nobody receives mail).
3. In Supabase **Authentication → URL Configuration**, set the Site URL to your site (for example `https://arhkaka.yaseen369.workers.dev`) and add redirect URLs for it and for `http://localhost:1999`.
4. Put the Project URL and the **publishable** key (`sb_publishable_…`) in `shared/accounts.ts`. These are meant to be public.
5. Give the room server the **secret** key (`sb_secret_…`) so it can record results: `npx wrangler secret put SUPABASE_SECRET_KEY`. For `npm run dev`, put `SUPABASE_SECRET_KEY=…` in a `.dev.vars` file instead (it's git-ignored). Never put the secret key in the code.
6. `npm run deploy`.

How it works: the phone sends its sign-in token when it joins a room; the room server checks it with Supabase, and when a game finishes it records each signed-in player's points and whether they won. Players can't write results themselves; the database only accepts them from the server. Friends, invites, stats and leaderboards are database functions in `schema.sql`, protected by row-level security.

---

## How the project is organised

```
party/
  server.ts            The room server: players, host, scores, reconnects, timers
  games/game.ts        What every game looks like to the server, plus helpers
  games/index.ts       The list of games
  games/<game>.ts      Rules for each game (turns.ts runs Forbidden words, Act it out and Draw relay)
  games/dictionary.ts  Loads the Word bomb word lists
  accounts.ts          Checks sign-in tokens and records finished games in Supabase
shared/
  types.ts             Messages and data shared by server and app; timers and limits
  accounts.ts          Supabase address and publishable key (empty = accounts off)
  normalize.ts         Compares answers in Arabic and English (see below)
content/
  imposter-words.ts    Imposter word pairs
  friends-questions.ts Know your friends questions (150 per language)
  bluff-facts.ts       Bluff trivia facts (must all be true)
  categories.ts        Categories race: categories and letters
  bomb-prompts.ts      Word bomb letter groups (generated, see below)
  spy-words.ts         Spymasters words
  wave-scales.ts       Same wavelength scales
  team-cards.ts        Forbidden words cards, Act it out words, Draw relay words
  feud-questions.ts    Group feud questions
  estates.ts           Sudan Estates board, prices, rents and cards (both languages; used by server and app)
app/
  App.tsx              Switches between home, lobby and game; language and RTL
  useRoom.ts           Connects the phone to its room and keeps the latest state
  voice.ts             Voice chat: the phone-to-phone audio connections, mute, speaking lights
  VoiceChat.tsx        The voice chat buttons and sheet
  HowToPlay.tsx        The "How to play" sheet for every game
  account.ts           Google and username sign-in, profile, friends, invites, stats, leaderboard calls
  PasswordAuth.tsx     The username and password log in / create account form
  ErrorBoundary.tsx    Shows a friendly "Something went wrong" instead of a blank page
  AccountSheet.tsx     The account sheet: profile, leaderboard, stats, friends
  i18n.ts              All interface text in English and Arabic
  screens/             Home, Lobby, and games/ with one screen per game
  gameUi.tsx           Pieces every game screen shares (header, scores, next round)
  components.tsx       Avatar, countdown, the hold-to-see secret card
  styles.css           All styling (phone first, right-to-left ready)
supabase/
  schema.sql           Database tables, security rules and functions for accounts
public/                index.html and the icon; the build goes in public/dist
  words/               Word bomb dictionaries (en.txt, ar.txt) and their licenses
scripts/
  simulate.mjs         Plays every game with fake players to test the server
  sim/                 One test file per game
  test-normalize.ts    Tests for Arabic/English answer matching
  build-words.ts       Rebuilds the Word bomb dictionaries
```

### Things that are already handled

- **The server runs the game.** Each phone only receives what that player is allowed to see: the other side's word in Imposter, the spotlight player's pick, other players' fakes and the real answer in Bluff, other players' answers while writing in Categories, the bomb's fuse time, everyone's role in Werewolf, the Spymasters key, the Same wavelength target, and the card in team turns (hidden from the guessing team). `npm run simulate` checks this.
- **End a game early.** The host has an "End game" link in every game's header.
- **Reconnects.** Each phone keeps a player id, so if it locks, loses signal or refreshes, it rejoins the same seat with the same score. If it's someone's turn and they drop, the game skips them.
- **Host leaves.** The host role passes to the next player.
- **Arabic and English.** Every player picks their own interface language (top-right button). The host picks which language the *words* are in. Arabic flips the whole layout right-to-left, and names or clues in the other language keep their correct shape.
- **Arabic spelling.** Answers are compared after normalising: أ/إ/آ/ا, ة/ه, ى/ي, ؤ/و, ئ/ي, tashkeel, tatweel, Arabic digits, a leading "ال" or "the". So "المعطف" matches "معطف". One typo is allowed for words of 5+ letters.
- **Giveaway clues.** A clue that contains your own word is refused, and so is a Bluff "fake" that is really the true answer.

## Common changes

- **Add content:** each game's words, questions or facts are in `content/`. Write each language's list in that language rather than translating, so it feels natural. Bluff facts must be true: check anything you add.
- **Change timers or player limits:** `TIMERS` and `LIMITS` in `shared/types.ts`.
- **Change text:** `app/i18n.ts`. Arabic and English have the same keys.
- **Change colours or fonts:** the variables at the top of `app/styles.css`.
- **Sound and motion:** sounds are made in the browser (`app/fx.ts`, no sound files) and players can mute from the top bar. Shared animations are at the end of `app/styles.css`; confetti is `app/Confetti.tsx`; turn, step and results effects for every game are in `app/useGameFx.ts`; Sudan Estates' dice, hopping tokens and money effects are in `app/screens/games/estatesFx.tsx`. Phones set to "reduce motion" get a calm version.
- **Change where suggestions and reports go:** `app/contact.ts` (your email, and your WhatsApp number in international format, digits only). The "Contact" button opens the player's email or WhatsApp with the message, room and game filled in; nothing is stored on the server.

## Adding another game

The room, lobby, players, scores and reconnects are shared by every game. To add one:

1. Add its id to `GameId`, `GAME_IDS` and `MIN_PLAYERS` in `shared/types.ts`, plus a `...View` type for what each player sees and any new moves in `GameAction`.
2. Write the rules in `party/games/<game>.ts`, following `friends.ts` (the simplest): a class with `handle()`, `onTimeout()`, `onPresenceChange()` and `view(playerId)`.
3. Register it in `party/games/index.ts`.
4. Add a screen in `app/screens/games/` and list it in `app/screens/games/index.tsx`.
5. Add its name, description and text to `app/i18n.ts` in both languages, and a badge in `app/gameMarks.tsx`.
6. Add a test file in `scripts/sim/`.

## Word bomb dictionaries

`public/words/en.txt` and `ar.txt` hold every accepted word, normalised. They're built by `scripts/build-words.ts` from:

- English: SCOWL word lists (levels up to 60, about 79,000 words), via the npm package `wordlist-english`. License: `public/words/LICENSE-en.txt`.
- Arabic: FrequencyWords by Hermit Dave, built from film subtitles (about 155,000 words and word forms). License CC BY-SA 4.0: `public/words/LICENSE-ar.txt`.

The Arabic list comes from everyday speech, so it accepts common spoken forms and words with و/ب/ل/ال attached. It also contains some misspellings. If players report a missing or wrong word, add or remove the line in `ar.txt` (written in normalised form: ا for أ/إ/آ, ه for ة, ي for ى).

## Checks

```bash
npm run typecheck     # TypeScript
npm test              # Arabic/English answer matching
npm run simulate      # full games with fake players (needs `npm run dev` running)
```
