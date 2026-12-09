// What each wall occasion looks like: the 3D sticker on the friends' page and the card used when none was chosen.
import type { WallOccasion } from "@/types/domain";

export const OCCASION_LOOK: Record<WallOccasion, { sticker: string; emoji: string; card: string }> = {
  birthday: { sticker: "birthday-cake", emoji: "🎂", card: "" }, // birthday cards are picked per person (month, tone)
  wedding: { sticker: "ring", emoji: "💍", card: "gol-o-morgh.png" },
  graduation: { sticker: "trophy", emoji: "🎓", card: "gold.png" },
  farewell: { sticker: "dove", emoji: "✈️", card: "envelope.png" },
  baby: { sticker: "teddy-bear", emoji: "👶", card: "balloons.png" },
  get_well: { sticker: "bouquet", emoji: "💐", card: "kashi.png" },
  congrats: { sticker: "1st-place-medal", emoji: "🏆", card: "fireworks.png" },
  other: { sticker: "love-letter", emoji: "💌", card: "shamseh.png" },
};
