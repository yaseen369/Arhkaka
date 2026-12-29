/**
 * Plays every game with fake players against a running dev server.
 *   1. npm run dev        (in one terminal)
 *   2. npm run simulate   (in another)
 * Run one game only: npm run simulate -- friends
 */
import { writeFileSync } from "node:fs";
import { captured, stats } from "./sim/lib.mjs";

const ALL = ["reconnect", "rooms", "voice", "imposter", "friends", "bluff", "categories", "bomb", "teams", "wave", "spies", "turns", "feud", "werewolf", "estates"];
const only = process.argv[2];
const games = only ? [only] : ALL;

for (const name of games) {
  let mod;
  try {
    mod = await import(`./sim/${name}.mjs`);
  } catch (e) {
    if (e.code === "ERR_MODULE_NOT_FOUND") continue; // game not built yet
    throw e;
  }
  console.log(`\n=== ${name} ===`);
  await mod.run();
}

if (process.env.CAPTURE) {
  const out = {};
  for (const [key, byPlayer] of captured) out[key] = [...byPlayer.values()];
  writeFileSync(process.env.CAPTURE === "1" ? "scripts/gallery-states.json" : process.env.CAPTURE, JSON.stringify(out));
  console.log(`\nSaved ${captured.size} screens for the gallery`);
}

console.log(stats.failures ? `\n${stats.failures} check(s) failed, ${stats.passed} passed` : `\nAll ${stats.passed} checks passed`);
process.exit(stats.failures ? 1 : 0);
