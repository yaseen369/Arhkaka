import type { Lang } from "../shared/types";

/**
 * Content for Categories race (حيوان نبات جماد).
 * - CLASSIC: the five traditional categories, always in this order.
 * - MIXED: "Mixed" mode picks five of these at random each round.
 * - LETTERS: letters a round can use. Letters that very few words start with
 *   are left out. `show` is what players see; `match` is the normalised
 *   letter answers are checked against (see shared/normalize.ts).
 */
export interface Letter {
  show: string;
  match: string;
}

export const CLASSIC: Record<Lang, string[]> = {
  en: ["Name", "Animal", "Plant", "Object", "Country"],
  ar: ["اسم", "حيوان", "نبات", "جماد", "بلاد"],
};

export const MIXED: Record<Lang, string[]> = {
  en: [
    "Boy's name",
    "Girl's name",
    "Animal",
    "Fruit or vegetable",
    "Food",
    "Drink",
    "Country",
    "City",
    "Job",
    "Sport",
    "Color",
    "Body part",
    "Something in a kitchen",
    "Something in a bathroom",
    "Something in a school",
    "Something in the sea",
    "Something that flies",
    "Something round",
    "Something hot",
    "Something cold",
    "Clothing",
    "Furniture",
    "Musical instrument",
    "Car brand",
    "Brand",
    "App or website",
    "Famous person",
    "Movie or TV show",
    "Cartoon character",
    "Hobby",
    "Insect",
    "Bird",
    "Dessert",
    "Language",
    "School subject",
    "Tool",
    "Something you can buy",
    "Something in a fridge",
    "Something green",
    "Excuse for being late",
    "Gift idea",
    "Reason to call someone",
  ],
  ar: [
    "اسم ولد",
    "اسم بنت",
    "حيوان",
    "فاكهة أو خضار",
    "أكلة",
    "مشروب",
    "دولة",
    "مدينة",
    "مهنة",
    "رياضة",
    "لون",
    "عضو في الجسم",
    "شيء في المطبخ",
    "شيء في الحمّام",
    "شيء في المدرسة",
    "شيء في البحر",
    "شيء يطير",
    "شيء دائري",
    "شيء ساخن",
    "شيء بارد",
    "ملابس",
    "أثاث",
    "آلة موسيقية",
    "ماركة سيارات",
    "ماركة",
    "تطبيق أو موقع",
    "شخص مشهور",
    "فيلم أو مسلسل",
    "شخصية كرتونية",
    "هواية",
    "حشرة",
    "طائر",
    "حلويات",
    "لغة",
    "مادة دراسية",
    "أداة",
    "شيء يُشترى",
    "شيء في الثلاجة",
    "شيء أخضر",
    "عذر للتأخير",
    "فكرة هدية",
    "سبب للاتصال بأحد",
  ],
};

const l = (show: string, match = show): Letter => ({ show, match });

export const LETTERS: Record<Lang, Letter[]> = {
  en: "ABCDEFGHIJKLMNOPRSTW".split("").map((c) => l(c, c.toLowerCase())),
  ar: [
    l("أ", "ا"),
    l("ب"),
    l("ت"),
    l("ج"),
    l("ح"),
    l("خ"),
    l("د"),
    l("ر"),
    l("ز"),
    l("س"),
    l("ش"),
    l("ص"),
    l("ط"),
    l("ع"),
    l("غ"),
    l("ف"),
    l("ق"),
    l("ك"),
    l("ل"),
    l("م"),
    l("ن"),
    l("هـ", "ه"),
    l("و"),
    l("ي"),
  ],
};
