// Sticker packs for the card studio: Microsoft Fluent Emoji 3D (MIT), fetched once by scripts/stickers-3d.mjs
// into public/stickers/3d/<key>.png. A key is the emoji's English name in kebab case.
import type { LetterLook, LetterPalette } from "@/core/index.ts";
export type StickerPack = { id: string; fa: string; en: string; items: string[] };

export const STICKER_PACKS: StickerPack[] = [
  { id: "party", fa: "جشن", en: "Party", items: ["party-popper", "confetti-ball", "balloon", "birthday-cake", "wrapped-gift", "partying-face", "sparkler", "trumpet", "bottle-with-popping-cork", "clinking-glasses", "ribbon", "candle", "musical-notes", "pinata", "mirror-ball", "trophy"] },
  { id: "love", fa: "عاشقانه", en: "Love", items: ["red-heart", "two-hearts", "sparkling-heart", "heart-with-ribbon", "revolving-hearts", "heart-with-arrow", "growing-heart", "pink-heart", "heart-on-fire", "love-letter", "kiss-mark", "smiling-face-with-hearts", "face-blowing-a-kiss", "smiling-face-with-heart-eyes", "rose", "ring"] },
  { id: "flowers", fa: "گل‌ها", en: "Flowers", items: ["bouquet", "rose", "tulip", "sunflower", "cherry-blossom", "hibiscus", "blossom", "hyacinth", "lotus", "white-flower", "four-leaf-clover", "potted-plant", "seedling", "herb", "maple-leaf", "rosette"] },
  { id: "faces", fa: "شکلک", en: "Faces", items: ["star-struck", "hugging-face", "face-with-tears-of-joy", "smiling-face-with-sunglasses", "winking-face", "grinning-squinting-face", "rolling-on-the-floor-laughing", "smiling-face-with-halo", "zany-face", "cowboy-hat-face", "face-with-hand-over-mouth", "nerd-face", "pleading-face", "smiling-face-with-tear", "melting-face", "saluting-face"] },
  { id: "animals", fa: "حیوانات", en: "Animals", items: ["teddy-bear", "unicorn", "panda", "cat-face", "dog-face", "rabbit-face", "fox", "koala", "hamster", "penguin", "hatching-chick", "butterfly", "honeybee", "lady-beetle", "dolphin", "owl"] },
  { id: "sweets", fa: "خوراکی", en: "Treats", items: ["shortcake", "cupcake", "doughnut", "cookie", "candy", "lollipop", "chocolate-bar", "soft-ice-cream", "ice-cream", "custard", "strawberry", "cherries", "watermelon", "tropical-drink", "bubble-tea", "hot-beverage"] },
  { id: "shine", fa: "درخشش", en: "Shine", items: ["sparkles", "glowing-star", "star", "shooting-star", "dizzy", "crown", "gem-stone", "1st-place-medal", "sun", "crescent-moon", "rainbow", "high-voltage", "fire", "comet", "ringed-planet", "magic-wand"] },
  { id: "persian", fa: "ایرانی", en: "Persian", items: ["teacup-without-handle", "hot-beverage", "watermelon", "peach", "hyacinth", "candle", "mirror", "tropical-fish", "red-apple", "grapes", "tangerine", "dove", "flatbread", "teapot", "diya-lamp", "red-paper-lantern"] },
];

export const stickerSrc = (key: string) => `/stickers/3d/${key}.png`;

/** Our own lettering stickers (drawn in Lalezar by the card renderer); general wishes that suit anyone. */
export type Wish = { text: string; palette: LetterPalette; look?: LetterLook; size?: number };
export const WISHES: Wish[] = [
  { text: "تولدت مبارک", palette: "gold", look: "foil" },
  { text: "Happy\nBirthday", palette: "pink", look: "neon" },
  { text: "تولدت مبارک", palette: "red", look: "ribbon" },
  { text: "یه سال\nبزرگ‌تر شدی!", palette: "silver", look: "foil" },
  { text: "تولدت\nمبارک", palette: "blue", look: "neon" },
  { text: "امروز روز توئه", palette: "purple", look: "ribbon" },
  { text: "ملکهٔ\nامروز", palette: "rose", look: "foil" },
  { text: "پادشاه\nامروز", palette: "gold", look: "foil" },
  { text: "Party\nTime", palette: "teal", look: "neon" },
  { text: "جشن تولد", palette: "teal", look: "ribbon" },
  { text: "تولدت\nمبارک", palette: "pink" },
  { text: "تولدت مبارک", palette: "gold" },
  { text: "صد سال\nبه این سال‌ها", palette: "red" },
  { text: "هزار سال\nزنده باشی", palette: "blue" },
  { text: "تولد تولد\nتولدت مبارک", palette: "pink" },
  { text: "مبارکه!", palette: "gold", size: 0.4 },
  { text: "عشقمی", palette: "red", size: 0.4 },
  { text: "بهترینی", palette: "purple", size: 0.4 },
  { text: "قربونت برم", palette: "pink" },
  { text: "یه دنیا\nآرزوی خوب", palette: "teal" },
  { text: "رفیق جان\nتولدت مبارک", palette: "blue" },
  { text: "عزیزم\nتولدت مبارک", palette: "rose", look: "foil" },
  { text: "بهترین سالت\nباشه", palette: "purple" },
  { text: "مبارکت باشه", palette: "teal", look: "ribbon" },
  { text: "Love\nYou", palette: "red", look: "neon" },
  { text: "Best\nDay Ever", palette: "gold", look: "neon" },
];
