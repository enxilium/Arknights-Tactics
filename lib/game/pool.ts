import { POOL_SIZE, SHOP_ODDS } from "./rules.ts";
import type { Rng } from "./rng.ts";
import { UNITS, unitDef, type Cost } from "./set.ts";

/** The one stock of units that all eight players draw from. */
export class Pool {
  private stock = new Map<string, number>();

  constructor() {
    for (const unit of UNITS) this.stock.set(unit.id, POOL_SIZE[unit.cost]);
  }

  left(id: string): number {
    return this.stock.get(id) ?? 0;
  }

  total(): number {
    return [...this.stock.values()].reduce((sum, count) => sum + count, 0);
  }

  take(id: string, count = 1): boolean {
    if (this.left(id) < count) return false;
    this.stock.set(id, this.left(id) - count);
    return true;
  }

  give(id: string, count = 1): void {
    const limit = POOL_SIZE[unitDef(id).cost];
    if (this.left(id) + count > limit)
      throw new Error(`Too many copies of ${id} were returned to the pool`);
    this.stock.set(id, this.left(id) + count);
  }

  /** Takes one random unit of a cost. Plentiful units are likelier. */
  drawCost(cost: Cost, rng: Rng): string | null {
    const units = UNITS.filter((unit) => unit.cost === cost);
    const index = rng.weighted(units.map((unit) => this.left(unit.id)));
    if (index < 0) return null;
    this.take(units[index].id);
    return units[index].id;
  }

  /** Takes one unit using the shop odds for a level. */
  drawForLevel(level: number, rng: Rng): string | null {
    const odds = SHOP_ODDS[level].map((chance, index) =>
      UNITS.some((unit) => unit.cost === index + 1 && this.left(unit.id) > 0) ? chance : 0,
    );
    const index = rng.weighted(odds);
    return index < 0 ? null : this.drawCost((index + 1) as Cost, rng);
  }
}
