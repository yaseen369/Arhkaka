/**
 * `npm run dev`: builds the app (and rebuilds it when you save), then runs the
 * room server and website locally at http://localhost:1999 with wrangler.
 */
import { spawn } from "node:child_process";
import * as esbuild from "esbuild";
import { options } from "./build.mjs";

const ctx = await esbuild.context({ ...options, minify: false, define: { "process.env.NODE_ENV": '"development"' } });
await ctx.rebuild();
await ctx.watch();

const wrangler = spawn("npx", ["wrangler", "dev", "--port", "1999", "--ip", "0.0.0.0"], {
  stdio: "inherit",
  shell: process.platform === "win32",
});
const stop = () => {
  wrangler.kill();
  ctx.dispose().then(() => process.exit(0));
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
wrangler.on("exit", (code) => {
  ctx.dispose().then(() => process.exit(code ?? 0));
});
