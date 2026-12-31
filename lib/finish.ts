// Which parts of a sprite take the silver or gold finish of a two or three
// star unit. Sprites name their parts, though spelling and language vary.

/** `gear` turns to metal, `cloth` only in its black, grey and white areas, `body` never. */
export type PartKind = "gear" | "cloth" | "body";

const EFFECT =
  /^(fx|fire|lights?|highlight|shadow|shaodw|slash|dizzy|stun|tears?|sweat|bg|water|ice|hit|skill|emotion|cx|signal)$/;
const BODY =
  /^(.*hai?r[a-z]?|hiar|toufa|ah[ao]ge|aho|bangs?|braid|pigtail|eye.*|.*brow|e?lash|lid|sclera|mouth.*|teeth|tongue|nose|cheek|temples?|white|face|smile|happy|sad|cry|anger|laugh|sleep|shy|head|neck|ears?|tail|hands?|hamd|.*fingers?|fist|palm|thumb|hron|horns?|antler|skin|dragon|bird|fur|feather|plumage|wings?|fins?|flower)$/;
const GEAR =
  /^(weapon.*|guns?|pistol|smallarms|knife|sword|crystswrd|blade|hammer|guandao|shizijia|bow|wand|stick|arrow|quiver|shield|armou?r|cuirass|tiejia.*|tiequan|helmet|mask|goggles|bullet|magazine|silencer|trigger|butt|scabbard|holster|grenade|drone|airscrew|propeller|lantern|lamp|disc|battery|device|controller|antenna|chain|buckle|hook.*|.*rings?|earphone|headset|headwear|necklace|pendant|badge|brooch|medal|ornament|annex|deco|decoration|accessory|knee(cap|pad|p)|clip|handle|handhold|tube|jar|dun)$/;
/** These end in "ring" too, but hold cloth or cables. */
const NOT_GEAR = /^(string|spring)$/;

export function partKind(name: string): PartKind {
  const words = name
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z]+/);
  const has = (pattern: RegExp) => words.some((word) => pattern.test(word));
  if (has(EFFECT)) return "body";
  if (words.some((word) => GEAR.test(word) && !NOT_GEAR.test(word))) return "gear";
  return has(BODY) ? "body" : "cloth";
}
