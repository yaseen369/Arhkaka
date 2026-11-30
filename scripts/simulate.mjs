/**
 * Plays every game with fake players against a running dev server.
 *   1. npm run dev        (in one terminal)
 *   2. npm run simulate   (in another)
 * Run one game only: npm run simulate -- friends
 */
import { stats } from "./sim/lib.mjs";

const ALL = ["reconnect", "voice", "imposter", "friends", "bluff", "categories", "bomb", "teams", "wave", "spies", "turns", "feud", "werewolf", "estates"];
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

console.log(stats.failures ? `\n${stats.failures} check(s) failed, ${stats.passed} passed` : `\nAll ${stats.passed} checks passed`);
process.exit(stats.failures ? 1 : 0);
