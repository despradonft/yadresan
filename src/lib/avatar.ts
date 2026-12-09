// Illustrated avatar from gender and approximate age, so every contact has a face without a photo.
// Deterministic per seed (contact id). Style: Micah by Micah Lanier, CC BY 4.0 (credited in settings).
import { createAvatar } from "@dicebear/core";
import * as micah from "@dicebear/micah";

export type AvatarGender = "male" | "female" | "other" | "unspecified";
export type AgeGroup = "baby" | "child" | "teen" | "adult" | "middle" | "senior";

export function ageGroup(age: number | null | undefined): AgeGroup {
  if (age == null) return "adult";
  if (age < 3) return "baby";
  if (age < 13) return "child";
  if (age < 20) return "teen";
  if (age < 40) return "adult";
  if (age < 60) return "middle";
  return "senior";
}

type Opts = micah.Options;
type Hair = NonNullable<Opts["hair"]>;

// Muted paper-toned backgrounds that sit on the app's warm theme.
const BG = ["e9dfcf", "d8e3dc", "e4d5d0", "d6dde6", "e8e0c4", "dcd3e3", "f0e2d0", "d9e6e4", "ecd9d9", "e2e6d3"];
const SKIN = ["f9c9b6", "f3bfa5", "e8ac8c", "d99a78", "c4835f", "ac6651"];
const HAIR_DARK = ["000000", "2c1b18", "3b2620", "4a312c", "5d4037"];
const HAIR_WARM = ["6a4e42", "8d5a3b", "a55728"]; // brown and henna tones, mostly on women
const HAIR_GRAY = ["9e9e9e", "c9c9c9", "e6e6e6"];
const SHIRT = ["9287ff", "6bd9e9", "f4d150", "fc909f", "77311d", "2f4f8a", "5f7f3a", "c08a1e", "9b2c2c", "456dff", "e0ddff", "d2eff3", "3d3d3d"];

const HAIR: Record<"female" | "male" | "neutral", Partial<Record<AgeGroup, Hair>>> = {
  female: { baby: ["pixie"], child: ["pixie", "full"], adult: ["full", "pixie"], senior: ["pixie", "full"] },
  male: {
    baby: ["dougFunny"], child: ["dougFunny", "dannyPhantom", "fonze"], teen: ["dannyPhantom", "fonze", "dougFunny", "mrT"],
    adult: ["fonze", "dougFunny", "dannyPhantom"], middle: ["fonze", "dougFunny", "mrClean"], senior: ["mrClean", "fonze", "dougFunny"],
  },
  neutral: { adult: ["dannyPhantom", "pixie", "dougFunny", "full"] },
};

/** SVG markup for the contact's avatar. */
export function avatarSvg(opts: { gender: AvatarGender; age?: number | null; seed: string }): string {
  const group = ageGroup(opts.age);
  const kind = opts.gender === "female" ? "female" : opts.gender === "male" ? "male" : "neutral";
  const young = group === "baby" || group === "child" || group === "teen";
  const female = kind === "female";
  const grown = !young && group !== "adult";
  return createAvatar(micah, {
    seed: opts.seed,
    backgroundColor: BG,
    baseColor: SKIN,
    hair: HAIR[kind][group] ?? HAIR[kind].adult ?? HAIR.neutral.adult,
    hairColor: group === "senior" ? HAIR_GRAY : group === "middle" ? [...HAIR_DARK, ...HAIR_GRAY.slice(0, 1)] : female ? [...HAIR_DARK, ...HAIR_WARM] : HAIR_DARK,
    eyebrowsColor: group === "senior" ? ["9e9e9e"] : ["2c1b18"],
    facialHairColor: group === "senior" ? ["9e9e9e"] : ["2c1b18"],
    eyebrows: female ? ["eyelashesUp", "eyelashesDown"] : ["up", "down"],
    eyes: young ? ["smiling", "round", "eyes"] : female ? ["eyes", "smiling", "eyesShadow", "smilingShadow"] : ["eyes", "smiling", "round"],
    eyeShadowColor: ["e0ddff", "ffedef", "d2eff3"],
    mouth: young ? ["laughing", "smile", "smirk"] : ["smile", "laughing", "smirk", "pucker"],
    shirt: young ? ["crew", "open"] : ["crew", "collared", "open"],
    shirtColor: SHIRT,
    earrings: ["hoop", "stud"],
    earringsProbability: female && group !== "baby" ? (young ? 30 : 60) : 0,
    earringColor: ["f4d150", "c9c9c9"],
    glasses: ["round", "square"],
    glassesProbability: group === "senior" ? 80 : grown ? 35 : young ? 5 : 15,
    glassesColor: ["000000", "77311d", "3d3d3d"],
    facialHair: ["beard", "scruff"],
    facialHairProbability: kind === "male" && !young ? (group === "adult" ? 40 : 60) : 0,
  }).toString();
}
