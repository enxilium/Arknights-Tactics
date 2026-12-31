import type { Player } from "@/lib/game/game";
import { chestAt, CHESTS } from "@/lib/game/ursus";
import { Money } from "./card";
import { goodsOf } from "./rewards";

/** Every chest that Infamy opens, with the next one picked out. Not list elements, which the trait list around it styles. */
export function Chests({ player }: { player: Player }) {
  const { chests } = player;
  // Past the last chest, the one still ahead takes the place of the last.
  const first = Math.max(0, chests - CHESTS.length + 1);
  return (
    <div className="chests" role="list" aria-label="Infamy chests">
      {CHESTS.map((_, index) => {
        const chest = chestAt(first + index);
        return (
          <div key={chest.need} role="listitem" data-open={first + index < chests || undefined} aria-current={first + index === chests || undefined}>
            <b>{chest.need}</b>
            <Money amount={chest.gold} />
            <span>{goodsOf(chest).map(({ text }) => text).join(", ")}</span>
          </div>
        );
      })}
    </div>
  );
}
