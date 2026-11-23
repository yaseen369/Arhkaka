import type { Lang } from "../shared/types";

/**
 * Words for the Spymasters grid (25 per game). Single words that can link
 * to each other in several ways make the best games (e.g. "Bat" fits both
 * animals and sport). Written separately per language.
 */
const en = `
Apple Bank Bat Battery Beach Bear Bell Belt Berry Bike Bird Blade Board Boat Bomb Bone Book Boot
Bottle Bow Box Bread Bridge Brush Bubble Bucket Button Cake Camel Camera Candle Cap Card Carpet
Castle Cat Cave Chain Chair Charge Cheese Chest Chicken Circle Clock Cloud Coach Coat Code Coin
Comet Cook Copper Cotton Court Cover Crane Crown Cup Dance Date Desert Diamond Doctor Dog Door
Dragon Dream Dress Drill Drum Duck Eagle Earth Egg Engine Eye Face Fair Fall Fan Farm Feather
Fence Field Fire Fish Flag Flute Fly Fog Foot Fork Fox Frog Game Garden Gas Ghost Giant Glass
Glove Gold Grass Ground Guitar Hand Hat Heart Hole Honey Hook Horn Horse Hospital Ice Iron Island
Jacket Jam Jet Key King Kite Knife Knight Lab Ladder Lamp Leaf Lemon Letter Light Line Lion Lock
Map Market Mask Match Medal Milk Mint Mirror Model Moon Mouse Mouth Mud Nail Needle Net Night Note
Nurse Ocean Oil Orange Palm Pan Paper Park Party Pen Pepper Piano Pilot Pin Pipe Pirate Pitch
Plane Plant Plate Pocket Point Pole Pool Port Post Pot Prince Queen Rain Ring River Robot Rock
Rocket Roll Root Rope Rose Ruler Sail Salt Sand Saturn School Scale Screen Sea Seal Shadow Shark
Sheep Shell Ship Shoe Shop Silver Sink Skirt Sky Snake Snow Soap Sock Soldier Space Spider Spoon
Spring Square Stamp Star Station Stick Stone Storm Straw String Sugar Suit Sun Swing Table Tail
Tea Teacher Tent Thread Throne Ticket Tiger Tire Tooth Torch Tower Track Train Tree Truck Trunk
Umbrella Van Wall Watch Water Wave Web Whale Wheel Whip Wind Window Wing Wolf Wool Yard
`;

const ar = `
تفاح بنك خفاش بطارية شاطئ دب جرس حزام دراجة طائر شفرة لوح قارب قنبلة عظم كتاب حذاء زجاجة
قوس صندوق خبز جسر فرشاة فقاعة دلو زر كيك جمل كاميرا شمعة قبعة بطاقة سجادة قلعة قطة كهف
سلسلة كرسي جبن دجاجة دائرة ساعة سحابة مدرب معطف رمز عملة نحاس قطن محكمة غطاء رافعة تاج
كوب رقص تمر صحراء ألماس طبيب كلب باب تنين حلم فستان طبل بطة نسر أرض بيض محرك عين وجه خريف
مروحة مزرعة ريشة سور حقل نار سمكة علم ناي ذبابة ضباب قدم شوكة ثعلب ضفدع لعبة حديقة غاز شبح
عملاق زجاج قفاز ذهب عشب جيتار يد قلب حفرة عسل صنارة قرن حصان مستشفى ثلج حديد جزيرة مربى
طائرة مفتاح ملك سكين فارس مختبر سلم مصباح ورقة ليمون رسالة ضوء خط أسد قفل خريطة سوق قناع
كبريت ميدالية حليب نعناع مرآة قمر فأر فم طين مسمار إبرة شبكة ليل ممرضة محيط زيت برتقال نخلة
مقلاة حفلة قلم فلفل بيانو طيار دبوس أنبوب قرصان ملعب نبتة صحن جيب نقطة عمود مسبح ميناء بريد
قدر أمير ملكة مطر خاتم نهر روبوت صخرة صاروخ جذر حبل وردة مسطرة شراع ملح رمل زحل مدرسة ميزان
شاشة بحر ختم ظل قرش خروف صدفة سفينة فضة مغسلة تنورة سماء ثعبان صابون جورب جندي فضاء عنكبوت
ملعقة ربيع مربع طابع نجمة محطة عصا حجر عاصفة مصاصة خيط سكر بدلة شمس أرجوحة طاولة ذيل شاي
معلم خيمة عرش تذكرة نمر إطار سن شعلة برج قطار شجرة شاحنة جذع مظلة جدار ماء موجة حوت عجلة رياح
نافذة جناح ذئب صوف فول قهوة فنجان بخور عطر حناء عمامة نيل هرم فيل زرافة تمساح غزال صقر حمامة
بومة نحلة نملة فراشة كنز سيف درع مطرقة منشار بوصلة كمبيوتر هاتف راديو تلفزيون ثلاجة فرن مكنسة
وسادة بطانية سرير مطبخ سطح درج بركان زلزال قوس_قزح كرة هدف حكم صفارة
`;

const words = (text: string) =>
  [...new Set(text.split(/\s+/).filter(Boolean).map((w) => w.replace(/_/g, " ")))];

export const SPY_WORDS: Record<Lang, string[]> = { en: words(en), ar: words(ar) };
