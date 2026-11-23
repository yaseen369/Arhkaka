import { sameAnswer, containsWord, normalizeAnswer } from "../shared/normalize.ts";
const cases: [string, string, boolean][] = [
  ["أحمد", "احمد", true],
  ["إحمد", "احمد", true],
  ["مَدْرَسَة", "مدرسه", true],
  ["مستشفى", "مستشفي", true],
  ["جـــمل", "جمل", true],
  ["البحر", "بحر", true],
  ["شاطئ", "شاطي", true],
  ["The Beach", "beach", true],
  ["Café", "cafe", true],
  ["Restaurant", "resturant", true],   // one typo, long word
  ["Cat", "Car", false],               // short words must match exactly
  ["قطة", "كلب", false],
  ["Lion", "Tiger", false],
  ["ساعة يد", "ساعة  يد", true],
];
let fail = 0;
for (const [a, b, want] of cases) {
  const got = sameAnswer(a, b);
  if (got !== want) { fail++; console.log("FAIL sameAnswer", a, b, got, normalizeAnswer(a), normalizeAnswer(b)); }
}
const c: [string, string, boolean][] = [
  ["it's a hot beach!", "Beach", true],
  ["الشاطئ", "شاطئ", true],
  ["رمل", "شاطئ", false],
  ["sand", "Beach", false],
];
for (const [t, w, want] of c) {
  const got = containsWord(t, w);
  if (got !== want) { fail++; console.log("FAIL containsWord", t, w, got); }
}
console.log(fail ? `${fail} failures` : "all normalization tests passed");
process.exit(fail ? 1 : 0);
