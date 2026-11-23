import type { Lang } from "../shared/types";

/**
 * Questions for Group feud. Everyone answers privately first; then teams
 * try to guess what the group said. Good questions have a few obvious
 * answers plus room for surprises. Written separately per language.
 */
const lines = (text: string) => text.split("\n").map((l) => l.trim()).filter(Boolean);

const en = lines(`
Something you take to the beach
A food you eat with your hands
Something people do when they can't sleep
A reason to be late
Something you always find in a fridge
An animal you'd never want as a pet
Something that's always in your bag
A job that needs a uniform
Something people lose all the time
A country you'd love to visit
Something you do every morning
A sound that annoys you
Something sweet
A word you say when you're surprised
Something you see at a wedding
A drink you have with breakfast
Something you'd find in a classroom
A famous city
Something cold
Something people collect
An excuse for not doing homework
A place to go at the weekend
Something with wheels
A sport people watch on TV
Something you do on your phone
Something with a screen
A fruit
A vegetable kids hate
A colour for a car
Something that flies
A gift for a mother
Something you buy every week
Something you do at the airport
A reason to call someone
Something round
A superpower you'd want
Something at a birthday party
Something you wear in winter
Something you'd save from a fire
A breakfast food
Something people are afraid of
Something you do before bed
Something in a first aid kit
Something with lots of buttons
A famous footballer
A dessert
Something hot
A pizza topping
Something you see in the sky
Something that breaks easily
A reason to cry
A hobby
Something in a toolbox
A board game or card game
Something people do on holiday
A smell you love
Something you find in a garden
A type of shoe
Something you put sugar in
A place where you have to be quiet
Something you'd find in a hospital
Something you do when you're bored
A household chore
Something yellow
Something with stripes
A reason to go to the mall
Something you plug in
A sea animal
An insect
Something you do at a party
Something soft
Something you find in the desert
Something you need for a picnic
A school subject
A famous singer
Something people do when they're nervous
A type of bread
Something in the bathroom
Something you'd take to a desert island
Something you shouldn't say to your boss
Something sticky
A reason to celebrate
An animal with a tail
A spice
Something people do in Ramadan
Something people eat at Eid
A way to travel
Something in a wallet
A dangerous job
A cartoon show
Something you share with friends
Something you find in a car
Something tall
A reason to wake up early
Something you'd hate to hear on a plane
A street food
Something every family has at home
A word people say all the time
Something that's always too expensive
`);

const ar = lines(`
شيء تأخذه معك إلى الشاطئ
أكلة تُؤكل باليد
شيء يفعله الناس عندما لا يستطيعون النوم
سبب للتأخير
شيء تجده دائماً في الثلاجة
حيوان لا تريده أبداً كحيوان أليف
شيء موجود دائماً في الشنطة
وظيفة تحتاج زياً خاصاً
شيء يضيعه الناس دائماً
دولة تتمنى زيارتها
شيء تفعله كل صباح
صوت يزعجك
شيء حلو
كلمة تقولها عندما تتفاجأ
شيء تراه في العرس
مشروب مع الفطور
شيء تجده في الفصل
مدينة مشهورة
شيء بارد
شيء يجمعه الناس
عذر لعدم حل الواجب
مكان تذهب إليه في الإجازة
شيء له عجلات
رياضة يشاهدها الناس في التلفزيون
شيء تفعله على الجوال
شيء له شاشة
فاكهة
خضار يكرهها الأطفال
لون سيارة
شيء يطير
هدية للأم
شيء تشتريه كل أسبوع
شيء تفعله في المطار
سبب للاتصال بأحد
شيء دائري
قوة خارقة تتمناها
شيء في حفلة عيد الميلاد
شيء تلبسه في الشتاء
شيء تنقذه من حريق
أكلة فطور
شيء يخاف منه الناس
شيء تفعله قبل النوم
شيء في شنطة الإسعافات
شيء فيه أزرار كثيرة
لاعب كرة مشهور
حلويات
شيء حار
إضافة على البيتزا
شيء تراه في السماء
شيء ينكسر بسهولة
سبب للبكاء
هواية
شيء في صندوق العدة
لعبة ورق أو لعبة لوحية
شيء يفعله الناس في الإجازة
ريحة تحبها
شيء تجده في الحديقة
نوع حذاء
شيء تضع فيه سكر
مكان لازم تكون فيه هادئاً
شيء تجده في المستشفى
شيء تفعله عندما تزهق
عمل من أعمال البيت
شيء لونه أصفر
شيء فيه خطوط
سبب للذهاب إلى المول
شيء يشتغل بالكهرباء
حيوان بحري
حشرة
شيء تفعله في الحفلة
شيء ناعم
شيء تجده في الصحراء
شيء تحتاجه في الرحلة البرية
مادة دراسية
مغني مشهور
شيء يفعله الناس عندما يتوترون
نوع خبز
شيء في الحمام
شيء تأخذه معك إلى جزيرة مهجورة
شيء لا تقوله لمديرك
شيء لزج
سبب للاحتفال
حيوان له ذيل
بهار
شيء يفعله الناس في رمضان
أكلة العيد
وسيلة مواصلات
شيء في المحفظة
وظيفة خطيرة
مسلسل كرتون
شيء تتقاسمه مع أصحابك
شيء تجده في السيارة
شيء طويل
سبب للصحيان بدري
شيء تكره أن تسمعه في الطائرة
أكلة شارع
شيء موجود في كل بيت عربي
كلمة يقولها الناس كثيراً
شيء دائماً غالي
`);

export const FEUD_QUESTIONS: Record<Lang, string[]> = { en, ar };
