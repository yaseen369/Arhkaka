# Sahra · سهرة

Party games on everyone's phones, in Arabic and English. One person makes a room, friends join with a 4-digit code, and everyone plays on their own phone — in the same room or over a voice call.

## The games

The host picks a game in the lobby. Individual scores and team scores both add up across games in the same room.

### Everyone for themselves

| Game | Players | How it works | Points |
|---|---|---|---|
| **Imposter** (الدخيل) | 3+ | Everyone gets the same secret word except one player. Take turns giving clues, then vote. *Similar word* mode: the imposter gets a close word and doesn't know. *No word* mode: the imposter knows, sees only the category, and gets one guess if caught. | +1 for voting for the imposter. Imposter: +3 for escaping, +2 for guessing the word. |
| **Know your friends** (كم تعرف أصحابك؟) | 2+ | A question about one player with four options. They pick their real answer; everyone else guesses it. 150 questions per language. | +1 for a right guess. The spotlight player gets +1 per friend who guessed right. |
| **Bluff trivia** (معلومة ولا كذبة؟) | 3+ | A true fact with a blank. Everyone writes a fake answer, then picks the one they think is real. | +2 for finding the truth, +1 for each player who falls for your fake. |
| **Categories race** (حيوان نبات جماد) | 2+ | A letter and five categories. The first to fill all five presses stop. Then everyone checks the answers. | +2 for an answer nobody else gave, +1 for a shared one. |
| **Word bomb** (قنبلة الكلمات) | 2+ | Type a word containing the letters shown, then the bomb passes on. The fuse time is secret. | Winner +3, runner-up +1. |
| **Werewolf** (الذئاب) | 5+ | Secret roles: wolves (1–3), a seer, a doctor, villagers. At night everyone picks someone on their phone (wolves attack, the seer checks, the doctor protects); by day everyone votes to send someone away. The app is the narrator. | +3 for everyone on the winning side. |
| **Sudan Estates** (عقارات السودان) | 2–8 | A property-trading board game on a board of Sudanese places, from Wadi Halfa through Omdurman, Khartoum and Bahri to Al-Zakyab and Shambat. Roll, buy places, collect rent, build houses and hotels on whole colour sets, and mortgage. Trading only happens at **The Court (المحكمة)**: the player who lands there puts up one of their places (or skips), everyone else offers one of theirs (or passes), and the player picks one offer (or skips); both traders get 100. Luck and Neighbourhood (الحلة) cards; the Arabic cards are in Sudanese Arabic. Host options: rounds (10, 20, 30 or no limit), winning net worth (starting money + 1000, 2000 or 3500, or off), starting money (presets or any amount from 500 to 20000), money for passing Start, turn speed, and a tea break jackpot. The host can also finish at any time (richest wins). Each phone shows place names in its own language. | 1st +5, 2nd +3, 3rd +1. |

### Team games (blue vs orange, 4+ players, at least 2 per team)

In the lobby the host can shuffle the teams or tap a player to move them.

| Game | How it works | Points (to the team) |
|---|---|---|
| **Spymasters** (الجواسيس) | 25 words. Each team's spymaster sees which words are theirs and gives one-word clues with a number. The team taps a word to suggest it and taps again to open it. Avoid the assassin. | +3 for the winning team. |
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

You'll get an address like `https://sahra.YOUR-SUBDOMAIN.workers.dev`. Share it with friends. Change `"name"` in `wrangler.jsonc` to change the first part of that address; you can also connect your own domain in the Cloudflare dashboard.

(Sahra used to run on PartyKit's hosted platform, which shut down on 23 October 2026.)

---

## How the project is organised

```
party/
  server.ts            The room server: players, host, scores, reconnects, timers
  games/game.ts        What every game looks like to the server, plus helpers
  games/index.ts       The list of games
  games/<game>.ts      Rules for each game (turns.ts runs Forbidden words, Act it out and Draw relay)
  games/dictionary.ts  Loads the Word bomb word lists
shared/
  types.ts             Messages and data shared by server and app; timers and limits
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
  i18n.ts              All interface text in English and Arabic
  screens/             Home, Lobby, and games/ with one screen per game
  gameUi.tsx           Pieces every game screen shares (header, scores, next round)
  components.tsx       Avatar, countdown, the hold-to-see secret card
  styles.css           All styling (phone first, right-to-left ready)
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
