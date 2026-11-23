/**
 * Word lists for Word bomb, loaded on demand from the static files in
 * public/words/ and kept in memory for every room on the same server.
 * Words are stored normalised (see shared/normalize.ts), one per line.
 */
import type { Lang } from "../../shared/types";

type Fetcher = (path: string) => Promise<Response | null>;

const loaded: Partial<Record<Lang, Set<string>>> = {};
const loading: Partial<Record<Lang, Promise<Set<string> | null>>> = {};

/** Load a language's word list once. Resolves to null if it can't be loaded. */
export function loadDictionary(lang: Lang, fetchAsset: Fetcher): Promise<Set<string> | null> {
  if (loaded[lang]) return Promise.resolve(loaded[lang]!);
  loading[lang] ??= (async () => {
    try {
      const res = await fetchAsset(`/words/${lang}.txt`);
      if (!res || !res.ok) throw new Error(`HTTP ${res?.status ?? "no response"}`);
      const words = new Set((await res.text()).split("\n").filter(Boolean));
      loaded[lang] = words;
      return words;
    } catch (e) {
      console.error(`Couldn't load the ${lang} word list:`, e);
      delete loading[lang]; // try again next time
      return null;
    }
  })();
  return loading[lang]!;
}

/** The word list if it's already loaded, otherwise null. */
export function getDictionary(lang: Lang): Set<string> | null {
  return loaded[lang] ?? null;
}
