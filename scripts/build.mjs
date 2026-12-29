/**
 * Builds the phone app (app/) into public/dist with esbuild.
 *   node scripts/build.mjs          production build (minified)
 *   node scripts/build.mjs --watch  rebuild on every change (used by `npm run dev`)
 *   node scripts/build.mjs --gallery  also build the screen gallery into public/gallery
 *                                     (for the preview site; see app/gallery/gallery.tsx)
 */
import * as esbuild from "esbuild";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const watch = process.argv.includes("--watch");
const gallery = process.argv.includes("--gallery");

/** The screen gallery: every game screen from saved states, for checking the look. */
export const galleryOptions = (dev = false) => ({
  ...options,
  entryPoints: ["app/gallery/gallery.tsx"],
  outdir: "public/gallery",
  minify: !dev,
  sourcemap: false,
  define: { "process.env.NODE_ENV": JSON.stringify(dev ? "development" : "production") },
});

export function writeGalleryPage() {
  mkdirSync("public/gallery", { recursive: true });
  writeFileSync(
    "public/gallery/index.html",
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Sahra screens</title><link rel="stylesheet" href="/gallery/gallery.css"></head><body><div id="app"></div><script type="module" src="/gallery/gallery.js"></script></body></html>`,
  );
}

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
    rmSync("public/gallery", { recursive: true, force: true });
    if (gallery) {
      await esbuild.build(galleryOptions());
      writeGalleryPage();
    }
  }
}
