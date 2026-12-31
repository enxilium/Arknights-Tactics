// What the dearest units do at three stars in place of their skill, by the code of that skill. Each is meant to end the
// fight a few seconds after it begins, and to be worth watching until then.
import type { Fighter } from "../combat.ts";
import { BOARD_SIZE, COLS, ROWS } from "../hex.ts";
import { TIME } from "../rules.ts";
import type { SkillClips } from "../timing.ts";
import { ARTS, attack, beside, count, glory, percent, power, seconds, share, TILES, type Field, type Finale, type Spot } from "./kit.ts";

/** How often what goes on for good does its part, in seconds. */
const BEAT = 0.5;
/** Stands for the rest of the fight. */
const LASTING = Infinity;

/** Does something again and again, until its user falls or the fight ends. */
function forever(f: Field, every: number, run: () => void): void {
  f.after(every, () => {
    run();
    forever(f, every, run);
  });
}
/** Its user has done all it needs to, and gains no more SP. */
const once = (f: Field) => f.buff(f.self, "endless", { sated: true }, LASTING);
const weakest = (foes: Fighter[]) => [...foes].sort((a, b) => a.hp + a.shield - (b.hp + b.shield))[0];

/** Seconds in which nothing happens yet, before many cuts in a row. */
const STILL = 1;
/** Where Gladiia's whirlpool opens. */
const MIDDLE: Spot = { hex: { col: 3, row: 3 } };
/** Bullets and drones there may be at once. */
const SWARM = 20;
/** Seconds a bullet takes to split. */
const SPLIT = 0.15;
/** Stones laid at a time, and the seconds until the next. */
const STONES = { each: 2, pause: 0.15 };
const LAYING = (BOARD_SIZE / STONES.each) * STONES.pause;

/** Longer than any fight goes on. */
const ALWAYS = TIME.combat + TIME.overtime;
/** The column that both halves of the battlefield share, and how far from it each has its middle. */
const [CENTRE, ASIDE] = [(COLS - 1) / 2, 2];

/** Seconds from one row that Amiya shatters to the next. */
const ROW_PAUSE = 0.3;
/** Amiya in the black shell of her last form. */
const SHELL: SkillClips = {
  open: { name: "B_Skill_Begin", duration: 2, hits: [] },
  hold: { name: "B_Skill_Loop", duration: 2, hits: [] },
  attack: { name: "B_Attack", duration: 3, hits: [1.5] },
  idle: { name: "B_Idle", duration: 2.667, hits: [] },
};

/** Which way each Mon3tr last swiped: -1 is left. */
const swiped = new WeakMap<Fighter, number>();

export const FINALES: Record<string, Finale> = {
  corona: {
    name: "The Unsetting Corona",
    text: "Sets three colossal dragons loose. They sweep back and forth across the whole battlefield until the fight ends, dealing {damage} arts damage to every enemy on each pass. Whatever they touch burns for {burn} arts damage each second, for good.",
    numbers: { damage: power("Damage of each pass", 190), burn: power("Burn each second", 60) },
    clips: ({ open, hold }) => ({ open, hold }),
    hold: () => 1.2,
    open(f, n) {
      once(f);
      f.glow(f.self, 1.6);
      const burning = new Set<Fighter>();
      if (f.target)
        f.wave(f.target, (foe) => {
          f.blow(foe, f.pow(n.damage), { type: "arts" });
          burning.add(foe);
        }, { rows: [1, 4, 6.5], width: 3, scale: 4.6, speed: 4.5, endless: true });
      forever(f, BEAT, () => {
        for (const foe of burning) if (foe.alive) f.blow(foe, f.pow(n.burn) * BEAT, { type: "arts", quiet: true });
      });
    },
  },
  shadowless: {
    name: "Chi Xiao - Severed Time",
    text: "Time stops for every enemy. She cuts through all of them, and as time moves again, every wound opens at once for {damage}.",
    numbers: { damage: attack("Damage", 4200) },
    // A moment of stillness before the first cut.
    hold: () => STILL,
    hits: 10,
    open(f) {
      for (const foe of f.foes()) f.freeze(foe, STILL + 1);
    },
    hit(f, n, index, last) {
      const foes = f.foes();
      if (last) {
        f.dash(null);
        f.quake();
        for (const foe of foes) f.blow(foe, f.atk(n.damage), { burst: true });
        return;
      }
      for (const foe of foes) f.freeze(foe, 0.8);
      const foe = foes[index % foes.length];
      if (!foe) return;
      f.dash(foe);
      f.show(foe);
    },
  },
  unbrilliantglory: {
    name: "Unbrilliant Dawn",
    text: "Walks towards the enemy for {time}, untouchable, gathering light. Then a single swing crosses the whole battlefield, dealing {damage} arts damage and {pure} true damage to every enemy.",
    numbers: { time: seconds("Walk", 2), damage: power("Damage", 1944), pure: glory(power("True damage", 324), 81, 648) },
    clips: ({ open, attack: strike }) => ({ open, strike }),
    hold: (n) => n.time,
    every: () => 0.4,
    open(f, n) {
      f.glow(f.self, n.time + 1);
      f.buff(f.self, "untouchable", { immune: true }, n.time + 1.6);
    },
    tick(f) {
      f.stride();
    },
    hit(f, n) {
      f.quake();
      if (f.target)
        f.wave(f.target, (foe) => {
          f.blow(foe, f.pow(n.damage), { type: "arts", crit: true });
          f.blow(foe, f.pow(n.pure), { type: "true", quiet: true });
        }, { rows: [3.5], width: 9, scale: 1, speed: 9, blade: true });
    },
  },
  calamity: {
    name: "The Board Is Full",
    text: "Lays go stones over the enemy's half of the battlefield, one tile after another. Once every tile is taken, the whole board detonates for {damage} arts damage to every enemy.",
    numbers: { damage: attack("Damage", 4200) },
    hold: () => LAYING,
    every: () => STONES.pause,
    tick(f, _, index) {
      // From the far row to the near one, each row from its two ends inwards.
      for (let one = 0; one < STONES.each; one++) {
        const turn = index * STONES.each + one;
        f.stone(BOARD_SIZE - 1 - turn, LAYING + 0.5 - index * STONES.pause);
      }
    },
    hit(f, n) {
      f.quake();
      for (const foe of f.foes()) f.blow(foe, f.atk(n.damage), { type: "arts" });
    },
  },
  maelstrom: {
    name: "Where All Waters End",
    text: "Opens a colossal whirlpool in the middle of the battlefield, which never closes. It drags every enemy in and deals {damage} arts damage to each of them every second.",
    numbers: { damage: attack("Damage each second", 330) },
    hold: () => 1.3,
    open(f, n) {
      once(f);
      f.whirl(MIDDLE, 3);
      forever(f, BEAT, () => {
        // The nearest first, so that they make room for those behind them.
        for (const foe of f.foes(Infinity, MIDDLE)) {
          f.pull(foe, MIDDLE, 1);
          f.blow(foe, f.atk(n.damage) * BEAT, { type: "arts" });
        }
      });
    },
  },
  bouncing: {
    name: "Ricochet Without End",
    text: "Fires a bullet for {damage} that never stops. Every time it hits, it splits in two and grows {gain} stronger.",
    numbers: { damage: attack("Damage", 120), gain: percent("Gain with each hit", 15) },
    open: once,
    hit(f, n) {
      let flying = 0;
      const fire = (from: Fighter, strength: number) => {
        if (flying >= SWARM || !f.self.alive) return;
        const near = f.foes(Infinity, from).filter((foe) => foe !== from);
        // With no one else left, it comes from his gun again.
        const foe = f.pick(near.slice(0, 3)) ?? f.foes()[0];
        if (!foe) return;
        flying++;
        f.blow(foe, f.atk(n.damage) * strength, {
          shot: true, from: foe === from ? f.self : from,
          then: () => {
            flying--;
            f.after(SPLIT, () => {
              for (let half = 0; half < 2; half++) fire(foe, strength * (1 + share(n.gain)));
            });
          },
        });
      };
      fire(f.self, 1);
    },
  },
  ashestoashes: {
    name: "Dust Without End",
    text: "Holds {rounds} rounds and fires one with each attack. His attack speed never changes: whatever he gains becomes [attack] instead. Once the rounds are spent, he scans the battlefield for {scan} and fires at every enemy for {damage}, again and again, until no one is left.",
    numbers: { rounds: count("Rounds", 5), scan: seconds("Scan", 1.2), damage: attack("Damage", 290) },
    rounds: (n) => n.rounds,
    evenPace: true,
    open(f, n) {
      once(f);
      for (const foe of f.foes()) f.glow(foe, n.scan + 0.8);
    },
    hold: (n) => n.scan,
    hit(f, n) {
      const volley = () => {
        for (const foe of f.foes()) f.blow(foe, f.atk(n.damage), { shot: true });
      };
      volley();
      forever(f, 1, volley);
    },
  },
  finalecatastrofe: {
    name: "Finale: Nessun Superstite",
    text: "Lets loose a drone for every enemy. Each frightens its prey for {fear} and deals {damage} arts damage to it each second. Every kill releases {more} more, and they hunt until no one is left.",
    numbers: { fear: seconds("Fear", 1), damage: power("Damage each second", 80), more: count("Drones for a kill", 2) },
    clips: ({ strike }) => ({ strike }),
    open: once,
    hit(f, n) {
      const met = new Set<Fighter>();
      let drones = 0;
      const release = (first: Fighter, from: Fighter) => {
        if (drones >= SWARM) return;
        drones++;
        let [prey, last] = [first, from];
        const bite = () => {
          if (!prey.alive) prey = f.foes(Infinity, prey)[0] ?? prey;
          if (!prey.alive) return;
          // It leaps from one prey to the next.
          const leaps = prey !== last;
          if (leaps) f.glow(prey, LASTING);
          f.blow(prey, f.pow(n.damage) * BEAT, {
            type: "arts", ...(leaps ? { shot: true, from: last } : {}),
            struck: (hit) => {
              if (!met.has(hit)) {
                met.add(hit);
                f.stun(hit, n.fear);
              }
              if (hit.alive) return;
              for (let one = 0; one < n.more; one++) {
                const next = f.foes(Infinity, hit)[one] ?? f.foes(Infinity, hit)[0];
                if (next) release(next, hit);
              }
            },
          });
          last = prey;
        };
        // Each in its own time, so that they do not all bite at once.
        f.after((drones % 5) * 0.1, () => {
          bite();
          forever(f, BEAT, bite);
        });
      };
      for (const foe of f.foes()) release(foe, f.self);
    },
  },
  emberoflife: {
    name: "The Fields Aflame",
    text: "Sets every enemy alight for good, for {burn} arts damage each second. Anyone who falls explodes for {blast} arts damage to everyone within {reach}, and the blasts set off one another.",
    numbers: { burn: power("Burn each second", 85), blast: power("Explosion", 300), reach: count("Reach of the explosion", 2, TILES) },
    clips: ({ open }) => ({ open }),
    hold: () => 0.6,
    open(f, n) {
      once(f);
      f.glow(f.self, 1.5);
      const alight = new Set<Fighter>();
      const look = () => {
        for (const foe of f.foes()) {
          if (alight.has(foe)) continue;
          alight.add(foe);
          f.glow(foe, LASTING);
        }
        for (const foe of alight) {
          if (foe.alive) continue;
          alight.delete(foe);
          f.show(foe, true);
          for (const near of f.foes(n.reach, foe)) f.blow(near, f.pow(n.blast), { type: "arts" });
        }
      };
      // Someone who falls goes off soon after, whoever felled them.
      forever(f, 0.15, look);
      forever(f, BEAT, () => {
        for (const foe of f.foes()) f.blow(foe, f.pow(n.burn) * BEAT, { type: "arts", quiet: true });
      });
    },
  },
  premonition: {
    name: "Eternal Existence",
    text: "Closes herself in a shell. The whole battlefield shatters row by row, from the edge on her side to the far one, and never mends. Every enemy on broken ground is erased by {damage} true damage.",
    numbers: { damage: power("Damage", 9000) },
    // Her second form, which she keeps until the fight ends.
    clips: () => SHELL,
    hold: () => ROWS * ROW_PAUSE,
    every: () => ROW_PAUSE,
    open(f) {
      once(f);
      f.glow(f.self, LASTING);
    },
    tick(f, n, row) {
      const erase = () => {
        for (const foe of f.on(row)) f.blow(foe, f.pow(n.damage), { type: "true" });
      };
      f.quake();
      f.shatter(row, LASTING);
      erase();
      forever(f, BEAT, erase);
    },
    stance: () => ({ time: LASTING }),
  },
  yingxiao: {
    name: "Ying Xiao - Last Light",
    text: "Vanishes, and nothing can reach her. She executes the enemies one after another, the weakest first, for {damage} true damage each, and only appears again when it is over.",
    numbers: { damage: attack("Damage to each", 9000) },
    hold: () => STILL,
    hits: 10,
    open(f) {
      f.buff(f.self, "unseen", { hidden: true, immune: true, gone: true }, STILL + 1);
    },
    hit(f, n, _, last) {
      if (!last) f.buff(f.self, "unseen", { hidden: true, immune: true, gone: true }, 0.8);
      const foe = weakest(f.foes());
      f.dash(foe ?? null);
      if (foe) f.blow(foe, f.atk(n.damage), { type: "true", burst: true });
      if (last) f.after(0.3, () => f.dash(null));
    },
  },
  stratagemmeltdown: {
    name: "Total Meltdown",
    text: "Meltdown never ends. She towers over the battlefield, and every {every} her claws tear across half of it, left and right in turn, for {damage} true damage to every enemy there.",
    numbers: { every: seconds("Between two swipes", 0.8), damage: attack("Damage", 600) },
    clips: ({ open, attack: swing }) => ({ open, hold: swing }),
    paced: true,
    hold: () => ALWAYS,
    every: (n) => n.every,
    open(f) {
      once(f);
      f.glow(f.self, LASTING);
      swiped.set(f.self, 1);
    },
    tick(f, n) {
      const half = (way: number) => f.foes().filter(({ hex }) => (hex.col - CENTRE) * way >= 0);
      const turn = -swiped.get(f.self)!;
      // It is not worth a swipe when no one stands there.
      const way = half(turn).length ? turn : -turn;
      const struck = half(way);
      if (!struck.length) return;
      swiped.set(f.self, way);
      const row = Math.round(struck.reduce((sum, { hex }) => sum + hex.row, 0) / struck.length);
      f.swipe({ hex: { col: CENTRE + ASIDE * way, row } });
      f.quake();
      for (const foe of struck) f.blow(foe, f.atk(n.damage), { type: "true" });
    },
  },
  visionofmercy: {
    name: "No One Left Behind",
    text: "For the rest of the fight, every fallen ally stands up again at full health, and enemies within {reach} cannot attack. Her attacks reach anyone, and strike {targets} enemies at once for {shot} true damage each.",
    numbers: { reach: count("Reach", 3, TILES), targets: count("Enemies", 5), shot: power("Attack damage", 350) },
    open: once,
    hit(f, n) {
      f.glow(f.self, LASTING);
      f.field(n.reach);
      const raise = () => {
        for (const ally of f.fallen()) {
          f.raise(ally);
          f.glow(ally, 1.5);
        }
      };
      const calm = () => {
        for (const foe of f.foes(n.reach)) f.buff(foe, "mercy", { disarmed: true }, 0.4);
      };
      raise();
      calm();
      forever(f, 1, raise);
      forever(f, 0.25, calm);
    },
    stance: () => ({ time: LASTING, mods: { range: 12 } }),
    attack(f, n, target) {
      for (const foe of beside(f, target).slice(0, n.targets)) f.blow(foe, f.pow(n.shot), { ...ARTS, type: "true" });
    },
  },
};
