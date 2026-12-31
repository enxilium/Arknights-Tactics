// Kazdel's Soul Furnace: one tile of the board takes whoever stands on it as the fight
// begins, and lends its strength to every Kazdel unit.
import type { Fighter } from "./combat.ts";
import type { Game, Player } from "./game.ts";
import { COLS } from "./hex.ts";
import { traitsOf } from "./items.ts";
import { FURNACE_THERESA, unitDef } from "./set.ts";
import { percent } from "./skills/kit.ts";
import type { TraitCode } from "./trait-kit.ts";

/** The tile in the middle of a player's half: the third row, clear of the front line. */
export const FURNACE = 2 * COLS + 3;

export const KAZDEL: TraitCode = {
  name: "Kazdel",
  text: "Whoever stands on the Soul Furnace as the fight begins is sacrificed. Kazdel units split {sacrifice} of its [health], [attack] and [power], and gain {atk} [attack] and [power].",
  numbers: {
    atk: percent("Attack and power", 10),
    sacrifice: percent("Share of the sacrifice, split between Kazdel units", 100),
    multiplier: percent("Theresa's share of the sacrifice", 0),
  },
  // Every other trait should find the sacrifice gone.
  turn: "first",
  apply(unit, member, n) {
    if (!member) return;
    unit.base.attackBonus += n.atk / 100;
    unit.base.powerBonus += n.atk / 100;
  },
  begin(f, n) {
    const allies = f.allies().filter(({ npc }) => !npc);
    const given = allies.find(({ tile }) => tile === FURNACE);
    // Someone has to be left to fight.
    if (!given || allies.length < 2) return {};
    f.sacrifice(given);
    const heirs = f.members.filter((one) => one !== given);
    for (const one of heirs) inherit(one, given, n.sacrifice / 100 / heirs.length);
    const share = n.multiplier / 100;
    if (share)
      f.join(FURNACE_THERESA.id, { hp: given.maxHp * share, attack: given.attack * share, armor: given.armor, resist: given.resist }, FURNACE);
    return {};
  },
};

function inherit(one: Fighter, given: Fighter, share: number): void {
  const more = Math.round(given.maxHp * share);
  one.maxHp += more;
  one.hp += more;
  // What it leaves is not raised again by what its heirs have.
  one.base.attack += (given.attack * share) / (1 + one.base.attackBonus);
  one.base.power += (given.power * share) / (1 + one.base.powerBonus);
}

/** A bot gives the Furnace its best unit from elsewhere while more comes back than is lost, and keeps clear of it otherwise. */
export function tendFurnace(game: Game, player: Player): void {
  const trait = game.trait(player, "kazdel");
  if (!trait) return;
  const fielded = player.board.flatMap((unit, index) => (unit ? [{ unit, index }] : []));
  const kin = ({ unit }: (typeof fielded)[number]) => traitsOf(unit.id, unit.items).includes("kazdel");
  const strength = ({ unit }: (typeof fielded)[number]) => unitDef(unit.id).cost * 3 ** (unit.star - 1);
  const spot = (index: number) => ({ area: "board", index }) as const;
  const others = fielded.filter((one) => !kin(one)).sort((a, b) => strength(b) - strength(a));
  const [best] = others;
  if (best && trait.numbers.sacrifice + trait.numbers.multiplier > 100) {
    if (best.index !== FURNACE) game.move(player, spot(best.index), spot(FURNACE));
  } else if (player.board[FURNACE]) {
    const free = [FURNACE - 1, FURNACE + 1, FURNACE - 2, FURNACE + 2, FURNACE - 3, FURNACE + 3].find((index) => !player.board[index]);
    if (free !== undefined) game.move(player, spot(FURNACE), spot(free));
  }
}
