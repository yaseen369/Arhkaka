/**
 * Text normalization for comparing player answers in Arabic and English.
 *
 * Players type the same word in many ways, especially in Arabic:
 *   أحمد / احمد / إحمد      (different hamza forms on alef)
 *   مدرسة / مدرسه           (ta marbuta vs ha)
 *   مستشفى / مستشفي         (alef maqsura vs ya)
 *   مَدْرَسَة / مدرسة          (tashkeel vowel marks)
 *   جـــمل / جمل            (tatweel stretching)
 * In English: "The Beach" / "beach", "Café" / "cafe".
 *
 * normalizeAnswer() maps all of these to one form so we compare meaning, not typing.
 */

const ARABIC_INDIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

export function normalizeArabic(input: string): string {
  return (
    input
      // Presentation forms (e.g. ﻻ) back to base letters
      .normalize("NFKC")
      // Tashkeel, Quranic marks and superscript alef
      .replace(/[ؐ-ًؚ-ٰٟۖ-ۭ]/g, "")
      // Tatweel
      .replace(/ـ/g, "")
      // Alef with hamza / madda / wasla -> bare alef
      .replace(/[أإآٱ]/g, "ا")
      // Ta marbuta -> ha
      .replace(/ة/g, "ه")
      // Alef maqsura -> ya
      .replace(/ى/g, "ي")
      // Hamza on waw / ya -> the bare letter
      .replace(/ؤ/g, "و")
      .replace(/ئ/g, "ي")
      // Persian/Urdu letter variants people sometimes type
      .replace(/ک/g, "ك")
      .replace(/ی/g, "ي")
      // Digits
      .replace(/[٠-٩]/g, (d) => String(ARABIC_INDIC_DIGITS.indexOf(d)))
      .replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)))
  );
}

/** Lowercase, strip accents and punctuation, collapse spaces. Works for both languages. */
export function normalizeAnswer(input: string): string {
  return normalizeArabic(input)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // Latin accents (é -> e)
    .normalize("NFC")
    .replace(/[\p{P}\p{S}]/gu, " ") // punctuation and symbols
    .replace(/\s+/g, " ")
    .trim();
}

/** Drop a leading article: "the", "a", "an", or Arabic "ال". */
export function stripArticle(normalized: string): string {
  return normalized
    .split(" ")
    .map((w) => w.replace(/^ال(?=\S{2,})/, ""))
    .join(" ")
    .replace(/^(the|a|an) /, "");
}

/** Levenshtein distance, capped for speed on short game answers. */
function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prev = cur;
  }
  return prev[b.length];
}

/**
 * Are two answers "the same word"? Ignores spelling variants, articles,
 * and allows one typo for words of 5+ letters.
 */
export function sameAnswer(a: string, b: string): boolean {
  const x = stripArticle(normalizeAnswer(a)).replace(/ /g, "");
  const y = stripArticle(normalizeAnswer(b)).replace(/ /g, "");
  if (!x || !y) return false;
  if (x === y) return true;
  return Math.min(x.length, y.length) >= 5 && editDistance(x, y) <= 1;
}

/** Does `text` contain `word` (after normalization)? Used to stop clues that give the word away. */
export function containsWord(text: string, word: string): boolean {
  const t = stripArticle(normalizeAnswer(text)).replace(/ /g, "");
  const w = stripArticle(normalizeAnswer(word)).replace(/ /g, "");
  return w.length > 0 && t.includes(w);
}
