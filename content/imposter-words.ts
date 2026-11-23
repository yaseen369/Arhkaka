import type { Lang } from "../shared/types";

/**
 * Word pairs for Imposter.
 * Each pair holds two SIMILAR words from the same category.
 * - Normal players get one word, the imposter gets the other ("Undercover" mode)
 *   or no word at all ("No word" mode).
 * - The two words should be close enough that clues overlap, but different
 *   enough that a careful listener can spot the odd one out.
 *
 * Content is written separately per language (not translated), so each list
 * can use words that feel natural in that language. Add as many as you like.
 */
export interface WordPair {
  category: string;
  words: [string, string];
}

const en: WordPair[] = [
  // Food & drink
  { category: "Food & drink", words: ["Coffee", "Tea"] },
  { category: "Food & drink", words: ["Pizza", "Burger"] },
  { category: "Food & drink", words: ["Ice cream", "Cake"] },
  { category: "Food & drink", words: ["Rice", "Pasta"] },
  { category: "Food & drink", words: ["Orange", "Lemon"] },
  { category: "Food & drink", words: ["Honey", "Jam"] },
  { category: "Food & drink", words: ["Pancake", "Waffle"] },
  { category: "Food & drink", words: ["Watermelon", "Melon"] },
  { category: "Food & drink", words: ["Dates", "Figs"] },
  { category: "Food & drink", words: ["Chocolate", "Candy"] },
  { category: "Food & drink", words: ["Juice", "Smoothie"] },
  // Places
  { category: "Places", words: ["Beach", "Desert"] },
  { category: "Places", words: ["Hospital", "Pharmacy"] },
  { category: "Places", words: ["Airport", "Train station"] },
  { category: "Places", words: ["School", "University"] },
  { category: "Places", words: ["Library", "Bookstore"] },
  { category: "Places", words: ["Cinema", "Theater"] },
  { category: "Places", words: ["Mall", "Market"] },
  { category: "Places", words: ["Gym", "Stadium"] },
  { category: "Places", words: ["Restaurant", "Café"] },
  { category: "Places", words: ["Zoo", "Farm"] },
  { category: "Places", words: ["Hotel", "Apartment"] },
  // Animals
  { category: "Animals", words: ["Cat", "Dog"] },
  { category: "Animals", words: ["Lion", "Tiger"] },
  { category: "Animals", words: ["Camel", "Horse"] },
  { category: "Animals", words: ["Eagle", "Falcon"] },
  { category: "Animals", words: ["Shark", "Dolphin"] },
  { category: "Animals", words: ["Chicken", "Duck"] },
  { category: "Animals", words: ["Monkey", "Gorilla"] },
  { category: "Animals", words: ["Snake", "Lizard"] },
  // Jobs
  { category: "Jobs", words: ["Doctor", "Nurse"] },
  { category: "Jobs", words: ["Teacher", "Professor"] },
  { category: "Jobs", words: ["Pilot", "Driver"] },
  { category: "Jobs", words: ["Chef", "Waiter"] },
  { category: "Jobs", words: ["Barber", "Tailor"] },
  { category: "Jobs", words: ["Engineer", "Architect"] },
  { category: "Jobs", words: ["Farmer", "Gardener"] },
  { category: "Jobs", words: ["Firefighter", "Police officer"] },
  // Everyday things
  { category: "Things", words: ["Phone", "Tablet"] },
  { category: "Things", words: ["Pen", "Pencil"] },
  { category: "Things", words: ["Sofa", "Bed"] },
  { category: "Things", words: ["Umbrella", "Raincoat"] },
  { category: "Things", words: ["Watch", "Clock"] },
  { category: "Things", words: ["Glasses", "Sunglasses"] },
  { category: "Things", words: ["Fridge", "Oven"] },
  { category: "Things", words: ["Key", "Lock"] },
  { category: "Things", words: ["Mirror", "Window"] },
  { category: "Things", words: ["Backpack", "Suitcase"] },
  { category: "Things", words: ["Pillow", "Blanket"] },
  // Transport
  { category: "Transport", words: ["Car", "Bus"] },
  { category: "Transport", words: ["Plane", "Helicopter"] },
  { category: "Transport", words: ["Boat", "Ship"] },
  { category: "Transport", words: ["Bicycle", "Motorcycle"] },
  // Sports & fun
  { category: "Sports & fun", words: ["Football", "Basketball"] },
  { category: "Sports & fun", words: ["Swimming", "Diving"] },
  { category: "Sports & fun", words: ["Tennis", "Badminton"] },
  { category: "Sports & fun", words: ["Chess", "Cards"] },
  { category: "Sports & fun", words: ["Wedding", "Birthday party"] },
  // Nature
  { category: "Nature", words: ["Sun", "Moon"] },
  { category: "Nature", words: ["Rain", "Snow"] },
  { category: "Nature", words: ["River", "Sea"] },
  { category: "Nature", words: ["Mountain", "Valley"] },
  { category: "Nature", words: ["Tree", "Flower"] },
];

const ar: WordPair[] = [
  // أكل وشرب
  { category: "أكل وشرب", words: ["قهوة", "شاي"] },
  { category: "أكل وشرب", words: ["بيتزا", "برجر"] },
  { category: "أكل وشرب", words: ["آيس كريم", "كيك"] },
  { category: "أكل وشرب", words: ["رز", "معكرونة"] },
  { category: "أكل وشرب", words: ["برتقال", "ليمون"] },
  { category: "أكل وشرب", words: ["عسل", "مربى"] },
  { category: "أكل وشرب", words: ["بطيخ", "شمام"] },
  { category: "أكل وشرب", words: ["تمر", "تين"] },
  { category: "أكل وشرب", words: ["شوكولاتة", "حلاوة"] },
  { category: "أكل وشرب", words: ["فول", "عدس"] },
  { category: "أكل وشرب", words: ["عصير", "حليب"] },
  { category: "أكل وشرب", words: ["خبز", "كعك"] },
  // أماكن
  { category: "أماكن", words: ["شاطئ", "صحراء"] },
  { category: "أماكن", words: ["مستشفى", "صيدلية"] },
  { category: "أماكن", words: ["مطار", "محطة قطار"] },
  { category: "أماكن", words: ["مدرسة", "جامعة"] },
  { category: "أماكن", words: ["سينما", "مسرح"] },
  { category: "أماكن", words: ["مول", "سوق"] },
  { category: "أماكن", words: ["نادي رياضي", "ملعب"] },
  { category: "أماكن", words: ["مطعم", "مقهى"] },
  { category: "أماكن", words: ["حديقة حيوان", "مزرعة"] },
  { category: "أماكن", words: ["فندق", "شقة"] },
  { category: "أماكن", words: ["مخبز", "بقالة"] },
  // حيوانات
  { category: "حيوانات", words: ["قطة", "كلب"] },
  { category: "حيوانات", words: ["أسد", "نمر"] },
  { category: "حيوانات", words: ["جمل", "حصان"] },
  { category: "حيوانات", words: ["نسر", "صقر"] },
  { category: "حيوانات", words: ["قرش", "دلفين"] },
  { category: "حيوانات", words: ["دجاجة", "بطة"] },
  { category: "حيوانات", words: ["قرد", "غوريلا"] },
  { category: "حيوانات", words: ["ثعبان", "سحلية"] },
  { category: "حيوانات", words: ["خروف", "ماعز"] },
  // مهن
  { category: "مهن", words: ["طبيب", "ممرض"] },
  { category: "مهن", words: ["معلم", "أستاذ جامعة"] },
  { category: "مهن", words: ["طيار", "سائق"] },
  { category: "مهن", words: ["طباخ", "نادل"] },
  { category: "مهن", words: ["حلاق", "خياط"] },
  { category: "مهن", words: ["مهندس", "مقاول"] },
  { category: "مهن", words: ["مزارع", "بستاني"] },
  { category: "مهن", words: ["رجل إطفاء", "شرطي"] },
  // أشياء
  { category: "أشياء", words: ["جوال", "تابلت"] },
  { category: "أشياء", words: ["قلم حبر", "قلم رصاص"] },
  { category: "أشياء", words: ["كنبة", "سرير"] },
  { category: "أشياء", words: ["شمسية", "معطف"] },
  { category: "أشياء", words: ["ساعة يد", "ساعة حائط"] },
  { category: "أشياء", words: ["نظارة", "نظارة شمسية"] },
  { category: "أشياء", words: ["ثلاجة", "فرن"] },
  { category: "أشياء", words: ["مفتاح", "قفل"] },
  { category: "أشياء", words: ["مرآة", "شباك"] },
  { category: "أشياء", words: ["شنطة ظهر", "شنطة سفر"] },
  { category: "أشياء", words: ["مخدة", "بطانية"] },
  // مواصلات
  { category: "مواصلات", words: ["سيارة", "باص"] },
  { category: "مواصلات", words: ["طائرة", "هليكوبتر"] },
  { category: "مواصلات", words: ["قارب", "سفينة"] },
  { category: "مواصلات", words: ["دراجة", "موتر"] },
  // رياضة وترفيه
  { category: "رياضة وترفيه", words: ["كرة قدم", "كرة سلة"] },
  { category: "رياضة وترفيه", words: ["سباحة", "غوص"] },
  { category: "رياضة وترفيه", words: ["تنس", "تنس طاولة"] },
  { category: "رياضة وترفيه", words: ["شطرنج", "ورق كوتشينة"] },
  { category: "رياضة وترفيه", words: ["عرس", "عيد ميلاد"] },
  // طبيعة
  { category: "طبيعة", words: ["شمس", "قمر"] },
  { category: "طبيعة", words: ["مطر", "ثلج"] },
  { category: "طبيعة", words: ["نهر", "بحر"] },
  { category: "طبيعة", words: ["جبل", "وادي"] },
  { category: "طبيعة", words: ["شجرة", "وردة"] },
];

export const IMPOSTER_WORDS: Record<Lang, WordPair[]> = { en, ar };
