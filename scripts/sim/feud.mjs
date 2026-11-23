/**
 * Group feud: private answers, grouping the same answer typed differently,
 * hidden board, teams alternate, points per player who said it.
 */
import { byTeam, check, closeAll, game, makeRoom, startGame, waitFor } from "./lib.mjs";

export async function run() {
  const { host, all } = await makeRoom(["A", "B", "C", "D", "E", "F"], { prefix: "fd" });
  await startGame(host, all, "feud", { lang: "en" });
  const answers = ["Towel", "towel!", "Sunscreen", "towels", "Ball", "Sunscreen"];
  all.forEach((p, i) => p.act({ type: "feudanswer", text: answers[i] }));
  await waitFor(() => game(host).phase === "guess", "guess phase");
  check(!host.raw.slice(-1)[0].includes("Sunscreen") || game(host).board.every((t) => t.text === null), "answers stay hidden on the board");
  const board = game(host).board;
  check(board.length === 3 && board.map((t) => t.count).join(",") === ",,", "3 hidden answers (Towel ×3, Sunscreen ×2, Ball)");
  check(game(all[0]).yourAnswer === "Towel", "you see your own answer");

  const teams = byTeam(host, all);
  let t = game(host).turn;
  teams[1 - t][0].act({ type: "feudguess", text: "Towel" }); // not their turn
  teams[t][0].act({ type: "feudguess", text: "TOWEL" });
  await waitFor(() => game(host).board.some((x) => x.text), "revealed");
  let g = game(host);
  check(g.board[0].text === "Towel" && g.board[0].count === 3 && g.board[0].team === t, "the turn team found Towel (said by 3)");
  check(host.state.teamScores[t] === 3, "+3 points");
  check(g.turn === 1 - t, "turns alternate");

  t = g.turn;
  teams[t][0].act({ type: "feudguess", text: "Hat" });
  await waitFor(() => game(host).lastGuess?.text === "Hat", "miss");
  check(game(host).lastGuess.hit === false && game(host).guessesLeft[t] === 2, "a miss uses a guess");
  t = game(host).turn;
  teams[t][0].act({ type: "feudguess", text: "sunscreen" });
  await waitFor(() => game(host).board[1].text, "second");
  t = game(host).turn;
  teams[t][0].act({ type: "feudguess", text: "ball" });
  await waitFor(() => game(host).phase === "results", "results");
  const r = game(host);
  check(r.board.every((x) => x.text) && r.results.points[0] + r.results.points[1] === 6, "all found: 6 points shared out");
  closeAll(all);
}
