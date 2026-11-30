/**
 * Builds the phone app (app/) into public/dist with esbuild.
 *   node scripts/build.mjs          production build (minified)
 *   node scripts/build.mjs --watch  rebuild on every change (used by `npm run dev`)
 */
import * as esbuild from "esbuild";
import { rmSync } from "node:fs";
import { pathToFileURL } from "node:url";

const watch = process.argv.includes("--watch");

export const options = {
  entryPoints: ["app/client.tsx"],
  outdir: "public/dist",
  bundle: true,
  format: "esm",
  splitting: true, // code loaded on demand (the Supabase library) goes in its own file
  chunkNames: "chunks/[name]-[hash]",
  target: "es2020",
  jsx: "automatic",
  minify: !watch,
  sourcemap: watch, // debugging maps only while developing
  loader: { ".woff2": "file", ".woff": "file" },
  define: { "process.env.NODE_ENV": JSON.stringify(watch ? "development" : "production") },
  logLevel: "info",
};

// Only build when run directly (dev.mjs imports `options` from here).
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (watch) {
    const ctx = await esbuild.context(options);
    await ctx.watch();
  } else {
    // Start clean so files from a dev build (like source maps) don't get uploaded.
    rmSync("public/dist", { recursive: true, force: true });
    await esbuild.build(options);
  }
}
