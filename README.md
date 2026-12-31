# Arknights Tactics

> **Unofficial fan work derived from Arknights. Commercial use is prohibited.** This project is not made, endorsed or supported by Hypergryph or Yostar. Arknights and its artwork belong to their owners. See Yostar's [terms for fan works](https://www.arknights.global/fankit/guidelines).

A TFT-style auto battler with Arknights operators. The game is at `/`, and a local asset workshop is at `/data`.

## Run

Requires Node.js 22.18 or newer and npm.

```sh
npm install
npm run assets
npm run dev
npm run server
```

`npm run assets` downloads the sprites, backgrounds, portraits and icons to `public/set/`, which Git ignores. It fetches about 330 MB, mostly full illustrations that it cuts down to portraits, and keeps about 100 MB. It can be rerun safely and only fetches what is missing. Without it, units appear as lettered tokens on a plain board.

`npm run effects` adds the original attack and skill effects of every unit and enemy, the beast that nine Sui units wake, and the client's mouse cursor. It copies them from your own Arknights install to `public/set/`, which Git also ignores, and changes nothing in the game's folder. Add the path to the game's `Arknights_Data` folder if it is not in the usual place. Without the import, units use simple built-in effects and the cursor is your system's.

`npm run server` runs the match server, which the game needs in a second terminal. It is Cloudflare's own runtime on this machine and needs no account.

Talulah is not in the English game yet. `npm run effects:unreleased` downloads the ten files she needs from the publisher's update server to `.cache/unreleased/`, which Git ignores. Run it before `npm run effects`.

## The game

Open [the game](http://127.0.0.1:3000/). Give a name and press **Create lobby**, then send the link or the four letters to up to seven others. Whoever made the lobby starts the match, and bots that choose random legal actions take the empty places. If you lose your connection or reload, you come back to your seat. A new tab takes the seat over from the old one. To try two players on one machine, open the second at [localhost](http://localhost:3000/) or in a private window.

- Drag units between the bench and the board, or click one to pick it up and click again to place it. **Esc** puts it back. Drop a unit on the shop to sell it, and drag an item onto a unit to equip it.
- Click a unit in the shop to buy it, or drag it out to the place you want it. If it can't go there, it goes to a free bench slot.
- Items are modules. Drag one Mark I onto another, on a unit or in the item list, to make a Mark II. The enemies of 4-7 and 6-7 drop a Fusion Core for everyone: drag it onto a Mark I in the item list to charge it, then drag that onto a Mark II made of two others to fuse a Mark III. A unit holds one Mark III. A Mark II made of the same Mark I twice never fuses.
- From stage 2, each stage starts with one **item remover**, a bottle of solvent at the top of the item list. Drag it onto a unit to take all of its items back. It works on benched units at any time, and on fielded ones while planning.
- **D** rerolls, **F** buys XP, **E** sells the unit under the pointer, **T** opens the **team planner**.
- The planner holds up to ten units and shows the traits they make. Planned units have a blue frame and bookmark in the shop, a card that would complete a star level has a silver or gold one, and now and then a soft gloss passes over units you already own. The plan stays in your browser for the next match.
- Point at a trait to see every unit that has it. Those on the board you are watching are lit.
- Under the players, a tracker ranks the watched team by damage, healing and damage blocked during a fight, and keeps the result until the next one. Blocked is what armor, resistance and shields stopped.
- Click a player to watch their board or fight, and yourself to come back to your shop. Their augments stand on the left of the board, and during a fight the opponent's stand on the right. Point at one to see what it does. Right-click the floor to walk your Doctor there, and right-click a unit to see its details. Point at the role near the bottom of them to see where it stands best and which items suit it. The coins on the left of a board show how many tens of gold its player has, and during a fight those on the right show the opponent's. Loot opens when the Doctor reaches it, and on the carousel they take the first unit they touch. Its item goes to your item list.
- During a fight you can still shop, level, use the bench, give items to your fighting units and answer any question. The shop rests only on the carousel. A choice, such as a Mark I module or a Hunter's Tool, takes the place of the shop until you make it.
- At 2-1, 3-2 and 4-2 you choose one of three **augments**, out of 92. Some are only offered while you field two units of an origin. Each card can be rerolled once, and **View board** folds the offer into its place at the bottom left. If you never choose, you get the first one when the round ends.
- Six 5-costs have a trait that no one else has. **Wang** brings two stones, which you drag like units, also onto the enemy's half: allies next to the white one deal more damage and take less, and enemies next to the black one deal less and take more. The outline shows how far each reaches.
- Three augments make a **hero** of a unit: Exusiai, Zima or Skadi gets another ability and role, on every copy you own or buy. You can have one hero. **W** needs no augment: at 3 stars and with 15 takedowns she becomes Wiš'adel, a 5-cost with 2 stars.
- Each fight settles as it ends: the winner's Doctor shoots the loser's, health and gold change at once, and the round goes on when every fight is over.
- Your arena follows your strongest active faction, and a fight takes place in the home player's arena. Without an active faction you stand on Rhodes Island's deck.
- Your units face you while planning and turn their backs to you to fight. Eight units have no back sprites and fight side-on.
- **Amiya** has three forms: Caster, Swiftstriker and Supporter, each with its own sprite, trait and skill. Choose one when you first field her, and change it in her panel. A change during a fight counts from the next one.

[A local match](http://127.0.0.1:3000/debug/match) runs in your browser alone, against seven bots and without the match server. It exists only under `npm run dev`. **Debug** at its top left opens buttons to skip to the next stage, round or phase, add gold or an augment, open the Lungmen shop with a Yan team and 50 LMD, raise the selected unit to 2 or 3 stars, or stop losing health.

## Multiplayer

The match server runs the whole match, and a browser only asks for things. It tells each player what they may know: another player's shop, offers and wares stay hidden. Fights are not sent. The server sends both teams and a seed, and each browser works out the same fight, a quarter of a second behind. If a browser ever got a different result, the server's would count.

A lobby lives in the server's memory. Restarting the server or putting a new version online ends every match. A lobby closes after two minutes with nobody connected, or half an hour without a match.

`npm run server:fast` runs matches 30 times as fast, and `npm run play:online` then plays a whole one through it with three players who act at random and drop out now and then. It compares every fight with the server's result and should report `0 different`. Set `NEXT_PUBLIC_MATCH_SERVER` to use a match server at another address.

## Putting it online

The game runs on Cloudflare's free plan: the site as plain files on Pages, and the match server as a Worker that only the site can reach. The artwork is not in Git, so deploys go from this computer.

`npm run site` builds the site in `out/`, without the pages and routes whose names end in `.local`, which are tools for this computer. `npm run site:preview`, with `npm run server` beside it, serves the result at [port 8789](http://127.0.0.1:8789/) as Cloudflare would.

Once:

1. Create a free account at [Cloudflare](https://dash.cloudflare.com/sign-up) and open **Workers & Pages** there.
2. `npx wrangler login` connects this computer to it.
3. `npx wrangler pages project create tactics-playtest --production-branch main` makes the site's project and prints its address, which ends in `.pages.dev`.
4. `npm run deploy` puts everything online at that address.
5. For `tft.jace.mu`, open the project under **Workers & Pages**, then **Custom domains**, and add it. Do this before the next step, or the address shows an error.
6. In Vercel, under the DNS records of `jace.mu`, add a `CNAME` named `tft` with the `.pages.dev` address as its value.

After that, `npm run deploy` puts a new version online. It ends every match that is being played.

The free plan allows about 28 hours of running lobbies and 100,000 requests a day. Beyond that the game stops until midnight UTC, and nothing is billed. Search engines are asked not to list the site.

## The set editor

[The editor](http://127.0.0.1:3000/debug/set) changes the set the game plays. It writes `lib/game/set.json` when you press **Save set** or ⌘S, so reload the game to see a change. ⌘Z undoes. The page only exists under `npm run dev`.

- **Units** has each unit's cost, traits, role, stats and skill, with the skill playing on its sprite. Pick any of the character's own skills from the list beside it: the animation, effects, name, text and what it does in a fight change together. Click the description to rewrite it, with each number as its name in braces, such as `{Damage}`. **Whole board** shows the skill from as far away as a match does. What the unit lacks is listed under "Not available".
- **Traits** is a grid of units against traits. Pick a trait to change its breakpoints, texts, icon and effect. A number that grows with stars has three fields.
- **Splashes** changes the painting on a unit's card. Up and down change the unit, left and right change the painting, and **S** saves. Drag the frame to move it, and scroll or drag its corner to resize it. These save at once, to `lib/portraits.json`.
- **Add unit** searches every operator and enemy, then downloads the sprite and paintings and copies the effects from your Arknights install. The new unit borrows a plain skill and suggested effects.

### Card colors

[Card colors](http://127.0.0.1:3000/debug/looks) makes the cards of an origin look like a set. Each origin has three directions, and every card is recolored part by part in each: backdrop, hair, clothes and so on. Click a card to pick it for that unit, or **Use for all**. **Adjust** opens one card beside its original, with the color, strength and brightness of each part, and a light you can drag. **Save** or ⌘S writes `lib/looks.json` and paints the cards the game shows. The original paintings are kept, so **As painted** always brings them back.

Opening it for the first time takes a Mac with Xcode's command line tools, which find the figure in each painting.

A unit with forms, like Amiya, is one unit in the shop and one entry for each form in the set, joined by `formOf`. In the editor, changing the unit's cost or traits, or removing it, does the same to its forms. A form with `takenBy` is not chosen: a hero comes with its augment, and Wiš'adel with W's takedowns. To add a hero, add such a form to the set, its ability to `lib/game/skills/heroes.ts`, and its augment to `HERO_AUGMENTS` in `lib/game/augments/versions.ts` and to `lib/game/augments/list.ts`.

Skills are code, and the editor changes only their numbers and descriptions. Each unit's choices are listed in `lib/game/choices.ts`. To write another, add it under `lib/game/skills/`, then list it there with its clips and in `lib/effects/recipes.ts` with its look. Its text, numbers and test go beside the others.

## Files

| File | Holds |
|---|---|
| `lib/game/set.json` | Units and traits, written by the editor |
| `lib/game/set.ts` | Reading the set, and the enemies |
| `lib/game/check-set.ts` | What makes a set valid |
| `lib/game/skills.ts`, `lib/game/skills/` | What each skill does |
| `lib/game/choices.ts` | The skills each unit can pick from |
| `lib/game/trait-code.ts`, `lib/game/origins.ts` | What classes and origins do in fights. What origins do between fights is in `game.ts` |
| `lib/game/five-costs.ts` | The traits that only one 5-cost has |
| `lib/game/command.ts`, `lib/game/skills/command.ts` | What Kal'tsit and Mon3tr do for each other, and their abilities |
| `lib/game/stones.ts`, `app/play/stones.ts` | Wang's stones: where they lie, what they do, and how they look |
| `lib/game/roles.ts` | What each role gains SP from, and what it is good at |
| `lib/game/blacksteel.ts` | Blacksteel's power armor |
| `lib/game/echoes.ts` | The notes Ebenholz stores of his allies' abilities |
| `lib/game/rules.ts` | Every tunable number and the round schedule |
| `lib/game/rounds.ts` | NPC line-ups and loot |
| `lib/game/items.ts` | Mark I modules, what makes what, and what items add to a unit |
| `lib/game/modules.ts` | The 36 Mark II and 14 Mark III: their recipes, texts, numbers and holders |
| `lib/game/module-code.ts` | What modules do in fights beyond bonuses that are always on |
| `app/play/tiles.ts` | How module tiles are drawn |
| `lib/game/heroes.ts` | Which hero a new copy is, and how W becomes Wiš'adel |
| `lib/game/augments/list.ts` | The augments: their texts and numbers |
| `lib/game/augments/` | How they are offered, and what they do between and during fights |
| `lib/game/combat.ts` | Fights |
| `lib/game/bot.ts` | How bots choose |
| `lib/net/protocol.ts` | What browsers and the match server say to each other |
| `lib/net/room.ts` | A lobby and its match, on the server |
| `lib/net/view.ts` | What each player is told |
| `lib/net/mirror.ts` | A browser's copy of the match |
| `lib/net/link.ts` | A browser's connection, and finding the way back |
| `server/` | The match server for Cloudflare |
| `server/site/` | How Cloudflare serves the site: caching, and the way to the match server |
| `scripts/build-site.ts` | Building the site for hosting |
| `lib/effects/recipes.ts` | Which effects each unit's attack and ability show. Added units keep theirs in the set file |
| `lib/add-unit.ts`, `lib/effects/suggest.ts` | Adding a unit, and guessing its clips and effects |
| `lib/catalog.ts` | Every operator and enemy that can be added |
| `lib/effects/builtin.ts` | The built-in effects of each role |
| `lib/effects/simulate.ts` | How effects move over time |
| `lib/unity/`, `lib/effects/convert.ts` | Reading effects out of the game's files |
| `lib/arenas.ts` | Each arena's background, floor, colours and faction |
| `lib/art.ts` | Which picture stands for each thing in the game |
| `lib/prop-art.ts` | The objects that stand on the board for Ursus, Karlan and Kazimierz, posed from game sprites |
| `lib/art-files.ts` | Every image the game downloads, and where it comes from |
| `lib/portraits.json` | The painting and frame on each unit's card, set in the editor |
| `lib/looks.json`, `lib/looks.ts` | The colors each origin's cards could share, and the ones picked |
| `lib/grade.ts` | Recoloring a painting part by part |
| `lib/cards.ts`, `scripts/figure.swift` | Painting the cards the game shows, and finding the figure in each |
| `lib/splashes.json` | Every painting a unit could use, with a suggested frame |
| `lib/png.ts` | Cutting portraits out of full illustrations |
| `app/play/stage.ts`, `camera.ts` | The arena and the view of the board |
| `app/play/scene.ts` | Units, bars, and when effects play |
| `app/play/effects.ts` | Drawing effects |
| `app/play/hud.tsx`, `play.css` | Interface |
| `app/play/door.ts`, `lobby.tsx`, `lobby.css` | The front page and the lobby |
| `app/playground/`, `lib/playground.ts` | The playground: its page, and its teams and simulated fights |
| `lib/comps.ts` | Teams saved in the playground |
| `app/debug/set/` | The set editor |
| `app/debug/looks/` | Card colors |

[The playground](http://127.0.0.1:3000/playground) is for testing balance by hand, and it is part of the site too, at `/playground`. Click a unit to add it to the chosen side or drag it to any tile, set its stars, and give it any items. Augments that change fights can be added to either side. **Fight** (Space) shows one fight, at up to four times the speed, and **Replay** shows the same one again. **Simulate 500** gives the win rate, its margin, and what each unit did on average. After a change, the next simulation shows the old rate beside the new one. A team whose origin gathers something, such as Ursus with Infamy, has buttons under that count that show what happens on the board at each step. Point at a trait to read what each level does and who has it. **Save** keeps a team under a name, and the **Saved** tab puts it on either side again. Saved teams stay in the browser they were saved in. Both teams are in the address, so **Copy link** shares them. ⌘Z undoes, 1 to 3 set the selected unit's stars, and ⌫ removes it.

`npm run balance` measures how much every Mark II is worth on the units it is meant for and on others, and `npm run balance -- three` compares each Mark III with the modules it is made of. Add a trial number, such as `npm run balance -- twin-blades.attack=0.3`, to test it without editing anything. `npm run balance -- jobs` ranks the items for each role a unit can have, which is where the recommended ones in its panel come from. `npm run balance:costs` shows how units of every cost and star compare, without modules and with three, and `npm run balance:costs -- --boards` has rerolls, fast 8 and level 9 boards meet; both only report. `npm run balance:units` compares each unit with others of its cost, and `npm run balance:units -- --picks` does so for every skill it could have. `npm run balance:heroes` compares heroes and Wiš'adel with the units they should match, and `npm run balance:heroes -- --takedowns` tells how soon W turns. `npm run balance:roles` counts how often units of each role fall before they ever use their ability, and how long fights last. `npm run balance:traits` measures what each trait is worth at every breakpoint, as the extra health and damage a team without it needs to keep up. `npm run balance:augments` measures the combat augments the same way. To try numbers for a trait, give one for each breakpoint: `npm run balance:traits -- yan.each=5,8,12`.

The rules never touch the screen, so tests play whole matches in milliseconds. Sprites and artwork come from [Aceship](https://github.com/Aceship/Arknight-Images), [ArknightsResource](https://github.com/fexli/ArknightsResource) and [Ark-Models](https://github.com/isHarryh/Ark-Models), pinned to exact commits in `lib/repository.ts`. Older sprites are converted while loading so one Spine 3.8 runtime draws everything.

## Asset workshop

Open [the workshop](http://127.0.0.1:3000/data). Select an operator and outfit, then click **Download & preview**. All available front, back, and base sprite views and the operator's skill icons are downloaded. Click a skill icon to play its full animation sequence, or use the dropdown for full skills and individual clips. Change views, pause, restart, mirror, adjust speed, or zoom in the player.

Files are saved to:

```text
public/operators/<operator-id>/<outfit-id>/
  manifest.json
  front/  # original .skel, .atlas, and all referenced .png textures
  back/   # when available
  build/  # when available
  skills/ # original skill icon PNGs
```

`manifest.json` records the operator, outfit, source revision, local file paths, sizes, source hashes, and skill metadata. Repeat downloads verify and reuse the saved bundle. Earlier imports automatically gain skill icons and an updated manifest without downloading their sprite files again. The icon source revision is recorded separately as `skillRevision`. Changed or incomplete saved bundles are preserved and reported; move their folder out of `public/operators/` to import a fresh copy. Downloaded assets and the source catalog cache are ignored by Git.

## Source of availability

The app reads [Aceship's sprite repository](https://github.com/Aceship/Arknight-Images/tree/main/spineassets/character), including its actual outfit filenames. A bundle is listed only if it has a skeleton, atlas, and primary PNG texture. Operator names, outfit names, skill names, and icon aliases come from the English character, patch, skin, and skill tables hosted by [Aceship's Toolbox](https://aceship.github.io/AN-EN-Tags/akhrchars.html). Metadata entries without sprite bundles are excluded. Unknown outfit names fall back to the actual asset identifier. Skill icons are checked against the repository's actual `skills/` inventory and downloaded with source hash verification.

Catalogs are cached in `.cache/aceship/catalog.json` for one hour. **Refresh from Aceship** requests a fresh inventory. If upstream is unavailable and a saved inventory exists, the app labels the fallback. The first fetch requires internet access; no GitHub token is needed, but GitHub's public API limits apply.

Imports use the exact Git commit recorded by the inventory, verify each file against its Git blob hash, and publish the completed folder atomically. Referenced atlas pages are checked against the inventory before download. Selections are validated on the server; the browser cannot supply arbitrary remote URLs or disk paths. Concurrent imports of the same outfit are locked. If a process is forcibly terminated mid-import, stop the server and remove that outfit's stale lock directory in `.cache/aceship/locks/` before retrying.

## Playback and scope

The preview uses our own WebGL player, isolated in an iframe, and selects a local runtime from the skeleton's export version. Spine 3.5/3.6 use Aceship's legacy runtime core and binary decoder; 3.7/3.8 use matching official Spine runtimes and native binary decoding. These are the original skeletal animations and texture atlases, **not baked frame-by-frame sprite sheets**. No runtime CDN or asset conversion is required. Skadi's Sublimation outfit (3.8.99) and Ch'en the Holungday's default outfit (3.5.51) have been checked with the player. Unsupported families, including 4.x, show an explicit error and retain the saved originals. Some historical patch formats, such as 3.8.75, are rejected by the official runtime; support for a family does not guarantee every patch or skeleton variation has been visually verified.

Skill descriptions, activation types, lifetimes, and blackboard values are imported at maximum skill level (M3 where available). Description placeholders are resolved to numbers, source formatting tags are removed, and the result is rendered as plain text. Earlier imports upgrade their metadata without downloading existing sprite files or icons again.

Full skills follow Aceship's explicit `animlist.json` mappings when available. Otherwise, like Aceship, numbered skill animation groups map to the last N operator skills. Clip suffixes are not universal skill numbers. For Ch'en the Holungday, `Skill_Loop` maps to S1, `Skill_1_Loop` to S2, and `Skill_2_Loop` to S3.

Skill lifetime comes from gameplay metadata, independently of animation length. Timed skills run opening → one continuously looping active entry → ending → idle, with a decreasing duration bar. Instant skills play their action once without a timed bar; an instant activation can still have a multi-second animation. Indefinite skills loop until **End skill** is pressed. Passive skills have descriptions without an activation preview.

Ammo takes precedence over numeric duration, since ammo skills can have a source duration of 0 or -1. Ch'en the Holungday's three skills are all ammo-based. The preview shows remaining ammo instead of seconds and spends the documented number per animation cycle; it does not simulate target conditions, charged variants, ammunition-saving talents, or combat effects. Descriptions retain those conditions. Unknown ammo counts require manual ending rather than an invented time limit.

Phases are queued on one Spine track with short crossfades, using animation time rather than wall-clock timers. The active entry stays looped for its lifetime, without inserting a skill-idle pause or resetting the skeleton on each cycle. The bar reads the same track time, so pause and speed changes affect it together with the animation. **End skill** finishes the current cycle before the ending animation. Clicking another skill or selecting a raw clip cancels the previous queue. **Restart** replays the current selection. Skills without distinct matching clips are labelled; their icons still open their descriptions. Original phase clips remain under **Individual clips** in the dropdown.

This workshop imports the selected outfit's sprite bundle. Separate combat effects, projectiles, summons, audio, splash art, and live illustrations are outside this first version.

New files are served through `/api/data/files/...` so previews also work when files are imported after a production build; Next.js does not reliably discover runtime additions to `public/` in production.

The workshop is a local developer tool that writes to its project directory, and it is left out of the hosted site. Both start commands bind to loopback. Keep it local; public hosting would require authentication, storage limits, and durable writable storage. Serverless hosting with a read-only project directory will not support imports.

Arknights assets retain their original owners' rights. Check artwork permissions and the applicable Spine runtime terms before distributing the app or assets. Runtime source provenance and original licenses are documented in `public/vendor/aceship/README.md` and `public/vendor/spine/README.md`.

## Checks

```sh
npm test
npm run lint
npm run typecheck
npm run build
npm start
```

The tests cover complete bot-only matches with an exact count of the shared pool, the economy, combining, combat, every sprite the game uses, inventory filtering, outfit mapping, path validation, multiple atlas pages, integrity failures, atomic imports, cleanup, preservation of changed bundles, additive icon upgrades, official skill mappings, version detection, native JSON decoding, and skill playback with pause, speed, ammo, and manual ending using each vendored Spine animation runtime.
