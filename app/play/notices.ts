// Notices what the others achieve, so that the player list can say it beside their name: a new level, or a unit
// that starred up. Each of them has one notice at a time.
import type { Player } from "../../lib/game/game.ts";
import { holdingsOf, raised, type Holdings } from "./haul.ts";

type Watched = Pick<Player, "id" | "alive" | "level" | "board" | "bench" | "items">;
export type Notice = { kind: "level"; level: number } | { kind: "star"; uid: number; id: string; star: number };
/** `until` is unset while it waits. */
type Entry = { notice: Notice; key: number; until?: number };

/** Everyone reaches the levels below this one in the same rounds, without paying. */
const TELLING = 4;
/** Seconds a notice stays. */
const STAYS = { level: 3, 2: 3.5, 3: 6 };
const weigh = (notice: Notice): number => (notice.kind === "level" ? 1 : notice.star);
const staysOf = (notice: Notice): number => (weigh(notice) >= 3 ? STAYS[3] : notice.kind === "level" ? STAYS.level : STAYS[2]);
/** Whether one makes the other out of date. */
const same = (a: Notice, b: Notice): boolean => (a.kind === "star" && b.kind === "star" ? a.uid === b.uid : a.kind === b.kind);

export class Notices {
  private known = new Map<number, { level: number; held: Holdings }>();
  private lines = new Map<number, Entry[]>();
  private made = 0;

  /** Compares players with how they last were. Whoever is new here only counts from now on. */
  watch(players: readonly Watched[], now: number): void {
    for (const player of players) {
      const { id, level, alive } = player;
      const before = this.known.get(id);
      this.known.set(id, { level, held: holdingsOf(player) });
      if (!alive) this.lines.delete(id);
      if (!before || !alive) continue;
      const units = [...player.board, ...player.bench];
      for (const { uid, star } of raised(before.held, player)) {
        const unit = units.find((one) => one?.uid === uid);
        if (unit && star > 1) this.add(id, { kind: "star", uid, id: unit.id, star });
      }
      if (level > before.level && level >= TELLING) this.add(id, { kind: "level", level });
    }
    this.turn(now);
  }

  private add(id: number, notice: Notice): void {
    const line = (this.lines.get(id) ?? []).filter((entry) => !same(entry.notice, notice));
    const [shown, waiting] = [line.filter(({ until }) => until), line.filter(({ until }) => !until)];
    waiting.push({ notice, key: ++this.made });
    this.lines.set(id, [...shown, ...waiting.sort((a, b) => weigh(b.notice) - weigh(a.notice))]);
  }

  /** Takes away what has been up long enough. Whether anything else is to be seen now. */
  turn(now: number): boolean {
    let turned = false;
    for (const [id, line] of this.lines) {
      while (line[0]?.until && line[0].until <= now) {
        line.shift();
        turned = true;
      }
      if (line[0] && !line[0].until) {
        line[0].until = now + staysOf(line[0].notice);
        turned = true;
      }
      if (!line.length) this.lines.delete(id);
    }
    return turned;
  }

  /** What there is to say of a player now. The key is another one for each notice. */
  of(id: number, now?: number): (Notice & { key: number }) | null {
    if (now !== undefined) this.turn(now);
    const [entry] = this.lines.get(id) ?? [];
    return entry ? { ...entry.notice, key: entry.key } : null;
  }
}
