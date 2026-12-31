// The rules are tested on a copy of the set that never changes, so that editing the
// real one cannot break them. Tests of the set itself read the real one.
import { registerHooks } from "node:module";
import { basename } from "node:path";

const RULES = ["traits.test.ts", "origins.test.ts", "game.test.ts", "items.test.ts", "abilities.test.ts", "arenas.test.ts",
  "sui.test.ts", "ursus.test.ts", "kazdel.test.ts", "yan.test.ts", "kazimierz.test.ts", "siracusa.test.ts", "forms.test.ts",
  "emblems.test.ts", "offers.test.ts", "augment-match.test.ts", "augment-fight.test.ts", "modules.test.ts", "fusing.test.ts", "module-fight.test.ts"];

if (RULES.includes(basename(process.argv[1] ?? "")))
  registerHooks({
    resolve: (specifier, context, next) =>
      specifier === "./set.json" ? next(new URL("./set.json", import.meta.url).href, context) : next(specifier, context),
  });
