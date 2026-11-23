import type { Lang } from "../shared/types";

/**
 * Cards for the timed team games. Written separately per language.
 *
 * Forbidden words: "Word | banned | banned | banned | banned"
 *   The describer can't say the word or any of the four banned words.
 * Act it out: "Hint: word, word, word" — the hint (animal, job…) is shown with the word.
 * Draw relay: "word" or "word / other accepted answer / another"
 *   Guesses are checked against the word and its other accepted answers.
 */
export interface TurnCard {
  word: string;
  banned?: string[];
  hint?: string;
  accept?: string[];
}

const splitList = (s: string) => s.split(/[,،]/).map((w) => w.trim()).filter(Boolean);
const lines = (text: string) => text.split("\n").map((l) => l.trim()).filter(Boolean);

function taboo(text: string): TurnCard[] {
  return lines(text).map((line) => {
    const [word, ...banned] = line.split("|").map((w) => w.trim());
    return { word, banned };
  });
}

function charades(text: string): TurnCard[] {
  return lines(text).flatMap((line) => {
    const [hint, list] = line.split(/:(.*)/s);
    return splitList(list).map((word) => ({ word, hint: hint.trim() }));
  });
}

function draw(text: string): TurnCard[] {
  return lines(text)
    .flatMap(splitList)
    .map((entry) => {
      const [word, ...accept] = entry.split("/").map((w) => w.trim());
      return accept.length ? { word, accept } : { word };
    });
}

// ---------------------------------------------------------------------------
// Forbidden words
// ---------------------------------------------------------------------------

const TABOO_EN = taboo(`
Beach | sand | sea | sun | swim
Coffee | drink | morning | cup | caffeine
Doctor | hospital | sick | medicine | nurse
Pizza | cheese | Italy | slice | delivery
Football | ball | goal | kick | team
Birthday | cake | candles | party | age
Phone | call | mobile | screen | text
Rain | water | cloud | umbrella | wet
Wedding | bride | groom | marriage | ring
Airport | plane | flight | travel | passport
Teacher | school | student | class | lesson
Camel | desert | hump | animal | ride
Chocolate | sweet | brown | cocoa | bar
Moon | night | sky | star | full
Kitchen | cook | food | room | oven
Mirror | reflection | glass | look | face
Shark | fish | sea | teeth | dangerous
Library | books | read | quiet | borrow
Sleep | bed | night | tired | dream
Ice cream | cold | sweet | cone | summer
Hospital | doctor | sick | nurse | emergency
Lion | king | jungle | roar | animal
Snow | white | cold | winter | ice
Money | cash | bank | pay | rich
Television | watch | screen | channel | remote
Dentist | teeth | doctor | mouth | pain
Guitar | music | strings | play | instrument
Bicycle | ride | wheels | pedal | bike
Shopping | buy | mall | money | store
Holiday | vacation | travel | trip | rest
Elephant | big | trunk | grey | animal
Alarm clock | wake | morning | ring | time
Breakfast | morning | eat | meal | eggs
Pyramid | Egypt | triangle | ancient | pharaoh
Train | track | station | rail | travel
Ghost | scary | dead | spirit | haunted
Rainbow | colors | rain | sky | arc
Password | secret | login | computer | letters
Selfie | photo | camera | phone | picture
Wi-Fi | internet | connection | password | wireless
Volcano | lava | mountain | eruption | hot
Tea | drink | cup | leaves | hot
Barber | hair | cut | shave | scissors
Taxi | car | driver | ride | yellow
Pillow | bed | sleep | soft | head
Exam | test | school | study | questions
Ramadan | fasting | month | iftar | moon
Eid | celebration | holiday | gifts | Ramadan
Dates | fruit | palm | sweet | brown
Spider | web | eight | legs | insect
Superhero | powers | cape | save | fly
Clown | circus | funny | nose | red
Map | directions | world | country | find
Island | sea | water | land | beach
Toothbrush | teeth | clean | paste | brush
Umbrella | rain | wet | open | shade
Cinema | movie | film | screen | popcorn
Popcorn | corn | movie | snack | pop
Farm | animals | cow | farmer | crops
Astronaut | space | moon | rocket | stars
Robot | machine | metal | AI | computer
Queen | king | crown | royal | palace
Pirate | ship | treasure | sea | parrot
Diet | food | lose | weight | healthy
Gym | exercise | workout | fit | weights
Swimming pool | water | swim | dive | summer
Picnic | food | park | outside | basket
Fire | hot | burn | flame | smoke
Police | crime | officer | arrest | law
Princess | king | queen | royal | crown
Calendar | date | day | month | year
Restaurant | food | eat | menu | waiter
Homework | school | teacher | study | assignment
Neighbour | next | door | house | live
Lazy | work | tired | sofa | nothing
Wallet | money | cards | pocket | cash
Watch | time | wrist | clock | hour
Key | door | lock | open | car
Laptop | computer | screen | keyboard | work
Social media | Instagram | Facebook | post | likes
Traffic | cars | jam | road | late
Hug | arms | love | hold | friend
Secret | tell | hide | nobody | know
Mosquito | bite | insect | blood | itch
Sunglasses | eyes | sun | dark | wear
Grandmother | old | family | mother | grandfather
Suitcase | travel | pack | clothes | airport
Microwave | heat | food | kitchen | minutes
Fridge | cold | food | kitchen | ice
Chess | king | queen | board | game
Desert | sand | hot | dry | camel
Sandwich | bread | lunch | cheese | eat
Tiger | stripes | cat | orange | jungle
Penguin | bird | ice | cold | black
Bee | honey | sting | insect | buzz
Ladder | climb | steps | up | high
Candle | light | fire | wax | birthday
Thief | steal | rob | police | crime
Magic | trick | magician | rabbit | hat
Zoo | animals | cage | visit | lion
Earthquake | shake | ground | building | disaster
Battery | phone | charge | power | low
Hiccups | breathe | water | stop | sound
Snore | sleep | noise | loud | night
Sneeze | nose | cold | bless | tissue
Tattoo | skin | ink | arm | design
Wheelchair | walk | wheels | sit | legs
Graduation | school | university | cap | degree
Job interview | job | questions | hire | work
Salary | money | job | month | pay
Boss | work | manager | office | employee
Jungle | trees | animals | forest | Tarzan
Moustache | face | hair | lip | beard
Beard | face | hair | chin | shave
Glasses | eyes | see | wear | lenses
Perfume | smell | spray | bottle | nice
Kettle | water | boil | tea | hot
Wind | air | blow | storm | cold
Sunset | evening | sun | orange | sky
Stars | night | sky | shine | twinkle
Doll | toy | girl | play | Barbie
Balloon | air | party | pop | float
Kite | fly | wind | string | sky
Puzzle | pieces | solve | game | jigsaw
Tent | camping | sleep | outside | pole
Fireworks | sky | night | celebration | explode
Goalkeeper | football | save | hands | net
Referee | game | whistle | rules | card
World Cup | football | FIFA | countries | trophy
Olympics | sports | medal | gold | countries
Marathon | run | race | long | kilometres
Ambulance | hospital | sick | siren | emergency
Pharmacy | medicine | doctor | pills | buy
Headache | pain | head | pill | hurt
Nightmare | dream | scary | sleep | bad
Treasure | gold | pirate | chest | hidden
Crown | king | queen | head | gold
Castle | king | stone | tower | old
Dragon | fire | fly | monster | wings
Mermaid | sea | fish | tail | woman
Vampire | blood | bite | night | Dracula
Zombie | dead | walk | brain | scary
Bridge | river | cross | over | road
Elevator | up | down | floor | building
Cactus | desert | plant | spikes | water
Watermelon | fruit | green | red | summer
Lemon | sour | yellow | fruit | juice
Onion | cry | vegetable | cook | layers
Hammer | nail | tool | hit | build
Scissors | cut | paper | sharp | hair
Newspaper | news | read | print | morning
`);

const TABOO_AR = taboo(`
شاطئ | رمل | بحر | شمس | سباحة
قهوة | مشروب | صباح | فنجان | بن
طبيب | مستشفى | مريض | دواء | ممرض
بيتزا | جبن | إيطاليا | قطعة | توصيل
كرة القدم | كرة | هدف | لاعب | ملعب
عيد ميلاد | كيكة | شموع | حفلة | عمر
جوال | اتصال | شاشة | رسالة | هاتف
مطر | ماء | سحاب | شتاء | مظلة
عرس | عروس | عريس | زواج | فرح
مطار | طائرة | رحلة | سفر | جواز
معلم | مدرسة | طالب | فصل | درس
جمل | صحراء | سنام | حيوان | ركوب
شوكولاتة | حلو | بني | كاكاو | قطعة
قمر | ليل | سماء | نجمة | بدر
مطبخ | طبخ | أكل | فرن | غرفة
مرآة | انعكاس | زجاج | وجه | شكل
قرش | سمكة | بحر | أسنان | خطير
مكتبة | كتب | قراءة | هدوء | استعارة
نوم | سرير | ليل | تعب | حلم
آيس كريم | بارد | حلو | بسكويت | صيف
مستشفى | طبيب | مريض | ممرضة | طوارئ
أسد | ملك | غابة | زئير | حيوان
ثلج | أبيض | بارد | شتاء | جليد
فلوس | نقود | بنك | دفع | غني
تلفزيون | شاشة | قناة | ريموت | مشاهدة
طبيب أسنان | أسنان | فم | ألم | ضرس
عود | موسيقى | أوتار | عزف | آلة
دراجة | عجلات | ركوب | بدال | سيكل
تسوق | شراء | مول | فلوس | محل
إجازة | سفر | عطلة | راحة | رحلة
فيل | كبير | خرطوم | رمادي | حيوان
منبه | صحيان | صباح | رنين | ساعة
فطور | صباح | أكل | وجبة | بيض
هرم | مصر | فرعون | مثلث | قديم
قطار | سكة | محطة | سفر | عربات
شبح | مخيف | ميت | روح | مسكون
قوس قزح | ألوان | مطر | سماء | سبعة
كلمة السر | سري | حساب | دخول | أرقام
سيلفي | صورة | كاميرا | جوال | وجه
واي فاي | إنترنت | اتصال | شبكة | كلمة السر
بركان | حمم | جبل | انفجار | نار
شاي | مشروب | كوب | أوراق | حليب
حلاق | شعر | قص | لحية | مقص
تاكسي | سيارة | سائق | توصيل | أجرة
مخدة | سرير | نوم | ناعمة | رأس
امتحان | اختبار | مدرسة | مذاكرة | أسئلة
رمضان | صيام | شهر | إفطار | سحور
العيد | فرحة | عيدية | ملابس جديدة | صلاة
تمر | نخلة | حلو | فاكهة | رطب
عنكبوت | شبكة | ثمانية | أرجل | حشرة
بطل خارق | قوة | ينقذ | يطير | سوبرمان
مهرج | سيرك | مضحك | أنف | أحمر
خريطة | اتجاهات | عالم | دولة | طريق
جزيرة | بحر | ماء | أرض | شاطئ
فرشاة أسنان | أسنان | معجون | تنظيف | صباح
شمسية | مطر | شمس | ظل | فتح
سينما | فيلم | شاشة | فشار | تذكرة
فشار | ذرة | فيلم | سينما | ملح
مزرعة | حيوانات | بقرة | مزارع | زرع
رائد فضاء | فضاء | قمر | صاروخ | نجوم
روبوت | آلة | حديد | ذكاء | كمبيوتر
ملكة | ملك | تاج | قصر | حكم
قرصان | سفينة | كنز | بحر | ببغاء
رجيم | أكل | وزن | تخسيس | صحي
نادي رياضي | تمارين | أوزان | لياقة | جيم
مسبح | ماء | سباحة | غطس | صيف
رحلة برية | أكل | خارج | خيمة | نار
نار | حار | حريق | دخان | لهب
شرطة | جريمة | شرطي | سجن | قانون
أميرة | ملك | قصر | تاج | جميلة
تقويم | تاريخ | يوم | شهر | سنة
مطعم | أكل | قائمة | نادل | طاولة
واجب مدرسي | مدرسة | معلم | مذاكرة | كراسة
جار | بيت | جنب | سكن | باب
كسلان | شغل | تعب | كنبة | نوم
محفظة | فلوس | جيب | بطاقة | نقود
ساعة يد | وقت | معصم | دقيقة | ساعة
مفتاح | باب | قفل | فتح | سيارة
لابتوب | كمبيوتر | شاشة | كيبورد | شغل
تواصل اجتماعي | انستغرام | فيسبوك | منشور | لايك
زحمة | سيارات | طريق | تأخير | إشارة
حضن | يدين | حب | صديق | شوق
سر | تخبئة | لا أحد | يعرف | قول
بعوضة | قرصة | حشرة | دم | حكة
نظارة شمسية | عيون | شمس | سوداء | لبس
جدة | كبيرة | عائلة | أم | جد
شنطة سفر | سفر | ملابس | مطار | عجلات
مايكرويف | تسخين | أكل | مطبخ | دقيقة
ثلاجة | بارد | أكل | مطبخ | ثلج
شطرنج | ملك | وزير | رقعة | لعبة
صحراء | رمل | حار | جمل | جاف
ساندويتش | خبز | غداء | جبن | أكل
نمر | خطوط | قط | برتقالي | غابة
بطريق | طائر | ثلج | بارد | أسود
نحلة | عسل | لسع | حشرة | زهرة
سلم | صعود | درجات | فوق | عالي
شمعة | ضوء | نار | شمع | كهرباء
حرامي | سرقة | شرطة | جريمة | سجن
سحر | خدعة | ساحر | أرنب | قبعة
حديقة حيوان | حيوانات | قفص | أسد | زيارة
زلزال | هزة | أرض | مبنى | كارثة
بطارية | شحن | جوال | طاقة | فاضية
زغطة | تنفس | ماء | صوت | توقف
شخير | نوم | صوت | عالي | ليل
عطسة | أنف | زكام | يرحمك الله | منديل
كرسي متحرك | مشي | عجلات | جلوس | رجلين
تخرج | جامعة | شهادة | حفلة | طالب
مقابلة عمل | وظيفة | أسئلة | شركة | سيرة ذاتية
راتب | فلوس | شغل | شهر | دفع
مدير | شغل | موظف | مكتب | شركة
غابة | أشجار | حيوانات | خضراء | طرزان
شنب | وجه | شعر | شفة | لحية
لحية | وجه | شعر | ذقن | حلاقة
نظارة | عيون | نظر | عدسات | لبس
عطر | ريحة | رش | زجاجة | حلو
غلاية | ماء | غلي | شاي | كهرباء
رياح | هواء | عاصفة | بارد | ريح
غروب | مساء | شمس | برتقالي | سماء
نجوم | ليل | سماء | لمعان | قمر
دمية | لعبة | بنت | باربي | أطفال
بالون | هواء | حفلة | ينفجر | ألوان
طائرة ورقية | ريح | خيط | سماء | تطير
بازل | قطع | حل | لعبة | صورة
خيمة | تخييم | نوم | برّ | عمود
ألعاب نارية | سماء | ليل | احتفال | انفجار
حارس مرمى | كرة | يصد | مرمى | قفاز
حكم مباراة | مباراة | صفارة | بطاقة | قانون
كأس العالم | كرة القدم | منتخبات | فيفا | بطولة
الأولمبياد | رياضة | ميدالية | ذهب | دول
ماراثون | جري | سباق | طويل | كيلو
إسعاف | مستشفى | صفارة | مريض | طوارئ
صيدلية | دواء | حبوب | طبيب | شراء
صداع | ألم | رأس | حبة | وجع
كابوس | حلم | مخيف | نوم | سيء
كنز | ذهب | قرصان | صندوق | مخفي
تاج | ملك | ملكة | رأس | ذهب
قلعة | ملك | حجر | برج | قديمة
تنين | نار | يطير | وحش | أجنحة
حورية البحر | بحر | سمكة | ذيل | بنت
مصاص دماء | دم | عض | ليل | دراكولا
جسر | نهر | عبور | فوق | طريق
مصعد | فوق | تحت | دور | مبنى
صبار | صحراء | نبات | شوك | ماء
بطيخ | فاكهة | أخضر | أحمر | صيف
ليمون | حامض | أصفر | عصير | فاكهة
بصل | بكاء | خضار | طبخ | طبقات
مطرقة | مسمار | أداة | ضرب | نجار
مقص | قص | ورق | حاد | شعر
جريدة | أخبار | قراءة | ورق | صباح
فول | فطور | صحن | خبز | زيت
ملوخية | خضراء | طبخ | أكلة | شوربة
حنة | عروس | يد | نقش | رسم
جلابية | لبس | أبيض | رجال | طويل
`);

// ---------------------------------------------------------------------------
// Act it out
// ---------------------------------------------------------------------------

const CHARADES_EN = charades(`
Animal: Monkey, Elephant, Snake, Kangaroo, Penguin, Chicken, Crab, Cat, Dog, Frog, Horse, Fish, Camel, Bird, Lion, Bear, Duck, Rabbit, Gorilla, Butterfly
Action: Swimming, Brushing teeth, Cooking, Driving, Fishing, Sleeping, Dancing, Painting, Taking a selfie, Playing guitar, Crying, Laughing, Sneezing, Shaving, Typing, Climbing, Surfing, Skiing, Boxing, Juggling
Job: Doctor, Pilot, Chef, Barber, Police officer, Firefighter, Teacher, Photographer, Waiter, Farmer, Builder, Dentist, Magician, Singer, Football player, Astronaut, Taxi driver, Tailor, Mechanic, Lifeguard
Sport: Football, Basketball, Tennis, Golf, Bowling, Volleyball, Weightlifting, Running, Karate, Table tennis, Horse riding, Cycling, Archery, Diving, Wrestling
Situation: Waiting for a bus, Losing your keys, Eating spicy food, Stepping on a toy, Phone battery dying, Stuck in traffic, Opening a present, Waking up late, Getting a haircut, Walking a dog, Carrying heavy shopping, Watching a scary movie, Blowing out candles, Changing a nappy, Getting an injection
Object: Umbrella, Telephone, Scissors, Camera, Toothbrush, Hairdryer, Vacuum cleaner, Washing machine, Kite, Ladder, Remote control, Hammer, Book, Mirror, Alarm clock
Character: Superhero, Pirate, Zombie, Robot, Vampire, Ghost, Mummy, King, Cowboy, Ninja, Mermaid, Wizard, Alien, Princess, Clown
Feeling: Angry, Scared, Surprised, Bored, In love, Tired, Proud, Embarrassed, Nervous, Excited
Place: Beach, Gym, Cinema, Airport, Hospital, Library, Wedding, Restaurant, Zoo, Desert
Food: Spaghetti, Ice cream, Watermelon, Corn on the cob, Popcorn, Soup, Banana, Lemon, Hot coffee, Burger
`);

const CHARADES_AR = charades(`
حيوان: قرد، فيل، ثعبان، كنغر، بطريق، دجاجة، سلطعون، قطة، كلب، ضفدع، حصان، سمكة، جمل، عصفور، أسد، دب، بطة، أرنب، غوريلا، فراشة
تصرّف: سباحة، تفريش الأسنان، طبخ، سواقة، صيد سمك، نوم، رقص، رسم، تصوير سيلفي، عزف على العود، بكاء، ضحك، عطس، حلاقة، كتابة على الكمبيوتر، تسلق، ركوب الموج، تزلج، ملاكمة، شرب شاي ساخن
مهنة: طبيب، طيار، طباخ، حلاق، شرطي، رجل إطفاء، معلم، مصور، نادل، مزارع، بنّاء، طبيب أسنان، ساحر، مغني، لاعب كرة، رائد فضاء، سائق تاكسي، خياط، ميكانيكي، منقذ سباحة
رياضة: كرة القدم، كرة السلة، تنس، غولف، بولينغ، كرة الطائرة، رفع أثقال، جري، كاراتيه، تنس طاولة، ركوب الخيل، دراجات، رماية بالسهم، غطس، مصارعة
موقف: انتظار الباص، ضياع المفاتيح، أكل شطة حارة، الدوس على لعبة صغيرة، الجوال فصل شحن، زحمة سير، فتح هدية، الصحيان متأخر، قص الشعر، تمشية الكلب، شيل أكياس ثقيلة، مشاهدة فيلم رعب، إطفاء شموع الكيكة، تغيير حفاض طفل، أخذ إبرة
شيء: شمسية، هاتف، مقص، كاميرا، فرشاة أسنان، سشوار، مكنسة كهربائية، غسالة، طائرة ورقية، سلم، ريموت، مطرقة، كتاب، مرآة، منبه
شخصية: بطل خارق، قرصان، زومبي، روبوت، مصاص دماء، شبح، مومياء، ملك، كاوبوي، نينجا، حورية بحر، ساحر عجوز، كائن فضائي، أميرة، مهرج
شعور: غضب، خوف، مفاجأة، ملل، حب، تعب، فخر، إحراج، توتر، حماس
مكان: شاطئ، نادي رياضي، سينما، مطار، مستشفى، مكتبة، عرس، مطعم، حديقة حيوان، صحراء
أكل: معكرونة، آيس كريم، بطيخ، ذرة مشوية، فشار، شوربة، موز، ليمون، قهوة ساخنة، برجر
`);

// ---------------------------------------------------------------------------
// Draw relay
// ---------------------------------------------------------------------------

const DRAW_EN = draw(`
House, Cat, Dog, Sun, Tree, Car, Fish, Flower, Apple, Banana, Boat / ship, Plane / airplane / aeroplane, Train, Bicycle / bike
Clock, Key, Book, Phone / mobile / telephone, Chair, Table, Bed, Door, Window, Ladder, Umbrella, Glasses, Hat, Shoe, Sock
Shirt / t-shirt, Cake, Pizza, Ice cream, Egg, Cup / mug, Spoon, Fork, Knife, Bottle, Candle, Star, Moon, Cloud, Rain
Snowman, Rainbow, Mountain, River, Island, Volcano, Camel, Elephant, Giraffe, Snake, Spider, Bird, Butterfly, Bee, Turtle / tortoise
Rabbit / bunny, Lion, Horse, Cow, Pig, Duck, Penguin, Whale, Shark, Octopus, Crab, Frog, Owl, Mouse, Monkey
Bear, Pyramid, Castle, Tent, Bridge, Lighthouse, Rocket, Robot, Ghost, Crown, Sword, Guitar, Drum, Piano, Ball
Kite, Balloon, Gift / present, Heart, Lamp, Television / TV, Computer / laptop, Camera, Scissors, Hammer, Pencil / pen, Envelope / letter, Map, Anchor, Football / soccer ball
Basketball, Trophy / cup, Medal, Fire, Tooth, Eye, Hand, Foot, Nose, Ear, Tie, Dress, Backpack / bag, Toothbrush, Bath / bathtub
Fridge / refrigerator, Teapot, Burger / hamburger, Carrot, Mushroom, Cactus, Palm tree, Leaf, Snail, Worm, Dinosaur, Dragon, Mermaid, Alien, Treasure
Bomb, Magnet, Battery, Light bulb / bulb, Watch, Ring, Necklace, Diamond, Skateboard, Helicopter, Submarine, Bus, Truck / lorry, Traffic light, Ladybug / ladybird
Snowflake, Sunflower, Lollipop, Doughnut / donut, Igloo, Windmill, Ferris wheel, Hourglass, Feather, Bone, Skeleton, Sandcastle, Campfire, Treehouse, Parachute
`);

const DRAW_AR = draw(`
بيت / منزل، قطة / بسة / قط، كلب، شمس، شجرة، سيارة، سمكة، وردة / زهرة، تفاحة، موزة / موز، قارب / سفينة، طائرة / طيارة، قطار، دراجة / عجلة
ساعة، مفتاح، كتاب، جوال / هاتف / تلفون، كرسي، طاولة، سرير، باب، شباك / نافذة، سلم، شمسية / مظلة، نظارة، قبعة / طاقية، حذاء / جزمة، جورب / شراب
قميص / تيشيرت، كيكة / كعكة، بيتزا، آيس كريم / ايسكريم، بيضة، كوب / كاس، ملعقة، شوكة، سكين، زجاجة / قارورة، شمعة، نجمة، قمر، سحابة / غيمة، مطر
رجل ثلج، قوس قزح، جبل، نهر، جزيرة، بركان، جمل، فيل، زرافة، ثعبان / حية، عنكبوت، عصفور / طائر، فراشة، نحلة، سلحفاة
أرنب، أسد، حصان، بقرة، بطة، بطريق، حوت، قرش، أخطبوط، سلطعون / كابوريا، ضفدع، بومة، فأر، قرد، دب
هرم، قلعة، خيمة، جسر، منارة، صاروخ، روبوت، شبح، تاج، سيف، جيتار، طبل / طبلة، بيانو، كرة
طائرة ورقية، بالون، هدية، قلب، مصباح / لمبة، تلفزيون / تلفاز، كمبيوتر / لابتوب، كاميرا، مقص، مطرقة / شاكوش، قلم، ظرف / رسالة، خريطة، مرساة، كرة قدم
كرة سلة، كأس، ميدالية، نار، سن / ضرس، عين، يد، قدم / رجل، أنف، أذن، ربطة عنق / كرافتة، فستان، شنطة ظهر / حقيبة، فرشاة أسنان، بانيو
ثلاجة، إبريق شاي، برجر / همبرجر، جزرة، فطر / مشروم، صبار، نخلة، ورقة شجر / ورقة، حلزون، دودة، ديناصور، تنين، حورية بحر، كائن فضائي، كنز
قنبلة، مغناطيس، بطارية، خاتم، عقد، ألماس، هليكوبتر، غواصة، باص / حافلة، شاحنة / لوري، إشارة مرور، دعسوقة
ندفة ثلج، دوار الشمس، مصاصة، دونات، كوخ ثلجي، طاحونة هواء، دولاب الهواء، ساعة رملية، ريشة، عظمة، هيكل عظمي، قلعة رمل، دلة قهوة، فنجان، فانوس
`);

export const TABOO_CARDS: Record<Lang, TurnCard[]> = { en: TABOO_EN, ar: TABOO_AR };
export const CHARADES: Record<Lang, TurnCard[]> = { en: CHARADES_EN, ar: CHARADES_AR };
export const DRAW_WORDS: Record<Lang, TurnCard[]> = { en: DRAW_EN, ar: DRAW_AR };
