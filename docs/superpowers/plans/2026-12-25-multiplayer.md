# Multiplayer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Friends join a lobby by code and play one match that runs on a server.

**Architecture:** `Room` holds a lobby and its `Game` and knows nothing about sockets. A Durable Object gives it connections and
a clock. In the browser `Mirror` extends `Game`: state comes from the server, actions go to it, and fights are replayed locally,
so the screens keep using a `Game`.

**Tech Stack:** TypeScript, Next.js 16, Cloudflare Workers and Durable Objects, `wrangler` as a development dependency.

**Spec:** `docs/superpowers/specs/2026-12-25-multiplayer-design.md`

## Global Constraints

- `lib/net` imports nothing from Cloudflare, React or the DOM, so that all of it is tested with `node --test`.
- `wrangler` is the only new dependency. The browser gets none.
- Codes: 4 letters from `BCDFGHJKLMNPQRSTVWXZ`. Names: 1 to 16 characters. 8 people. 20 ticks a second.
- Fights are shown 0.25 s late. A lobby closes after 2 minutes empty or 30 minutes without a match.
- At most 40 messages a second and 2048 characters a message from one connection.
- Nothing is committed or deployed without being asked.

## Review Focus

1. A refresh in the middle of a fight gives back the same seat and the same fight.
2. An item given during a fight, arriving late, ends in the same result everywhere.
3. A tab that was hidden for a minute shows the present when it returns.
4. Malformed, oversized or unknown messages change nothing and do not stop the server.
5. The host leaves the lobby: the next person can start.

---

### Task 1: Messages

**Files:** Create `lib/net/protocol.ts`. Test `tests/net-protocol.test.ts`.

**Produces:** `ToServer`, `ToClient`, `Act`, `readMessage(text: string): ToServer | null`, `cleanName(name: string): string`,
`newCode(random: () => number): string`, `readCode(text: string): string | null`, `LAG = 0.25`.

- [x] Test that each valid action survives `readMessage`, and that `["sell", {area:"items",index:0}]`, `["move", …, {index:1.5}]`,
  `["steer", {x:null,y:1}]`, `["skipRound"]`, `"{"` and a text of 2049 characters all give `null`. Names lose control characters
  and extra spaces, and an empty one becomes `Doctor`. `readCode(" abcd ")` is `null` and `readCode("bcdf")` is `BCDF`.
- [x] Run `node --test tests/net-protocol.test.ts`, see it fail, write it, see it pass.

### Task 2: Lobby

**Files:** Create `lib/net/room.ts`. Test `tests/room.test.ts`.

**Consumes:** Task 1. **Produces:** `new Room(code, { seed?: () => number })`, `room.connect(pipe: { send(text): void; close(why): void }): Line`,
`line.receive(text)`, `line.gone()`, `room.tick(seconds)`, `room.closed: boolean`, `room.game: Game | null`.

- [x] Test joining, the host passing on when the first leaves (Review Focus 5), a ninth person refused as `full`, the same key
  taking its place back and closing the older line as `elsewhere`, only the host starting, and closing after 120 s and 1800 s.
- [x] Fail, write, pass.

### Task 3: State

**Files:** Create `lib/net/view.ts`. Modify `lib/net/room.ts`, `lib/game/combat.ts` (`readonly setup: FightSetup`, what a fight was
made from). Test `tests/room.test.ts`.

**Produces:** `class Teller { full(seat): Patch; changes(): Map<seat, Patch | null> }`, `Patch` in `protocol.ts`.

- [x] Test that nothing sent to seat 0 holds another player's `shop`, `offers`, `market` or `seen`, nor the seed, over a whole
  bot match, and that junk leaves the match untouched (Review Focus 4).
- [x] Fail, write, pass.

### Task 4: The browser's copy

**Files:** Create `lib/net/mirror.ts`. Test `tests/mirror.test.ts`.

**Consumes:** `Patch`, `Fight.regear`. **Produces:** `class Mirror extends Game { seat; constructor(send: (act: Act) => void, now: () => number);
hear(patch: Patch): void; tick(seconds: number): void }`.

- [x] Test whole matches through JSON with delays of 20 to 400 ms: every fight's result, and every public field in planning, equal
  the server's. Then with items given in fights (Review Focus 2), a new `Mirror` in the middle of a fight (1), and a minute
  without `tick` (3).
- [x] Fail, write, pass.

### Task 5: Cloudflare

**Files:** Create `server/worker.ts`, `server/cloudflare.d.ts`, `server/wrangler.jsonc`, `scripts/play-online.ts`. Modify
`package.json`, `.gitignore` (`.wrangler/`).

**Produces:** `POST /api/lobby` gives `{ code }`. `GET /api/lobby/<code>` upgrades to a WebSocket. `npm run server` serves both on 8787.

- [x] `scripts/play-online.ts` joins two people, starts, plays a whole match with random actions, and compares every fight.
- [x] Run it against `npm run server`. Expected: `0 different`.

### Task 6: Connection

**Files:** Create `lib/net/link.ts`. Test `tests/link.test.ts`.

**Produces:** `class Link { state: "joining" | "lobby" | "lost" | "refused"; lobby; mirror; subscribe; snapshot; start(); close() }`.
It reconnects after 0.5 s, doubling to 5 s, and pings every 20 s.

- [x] Test reconnecting with the same key, and stopping after `refused`. Fail, write, pass.

### Task 7: Screens

**Files:** Modify `app/play/session.ts`, `app/play/table.tsx`, `app/play/hud.tsx`, `app/play/play.tsx`, `app/page.tsx`. Create the lobby
screen in `app/play/lobby.tsx` and `app/debug/match/page.tsx`.

- [x] `Session` takes a `Game` and a seat. Everything that assumed player 0 uses the seat. Debug tools show only in a local match.
- [x] Home: name, **Create lobby**, code. Lobby: code, copy link, people, **Start**. Match end: back to the lobby.
- [x] Play in two browser tabs: join, start, buy, fight, refresh, finish.

### Task 8: Docs and checks

- [x] README: how to run the server and what each file does. `npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run build`.

Putting it online needs the owner's Cloudflare account and DNS record, so it is a step of its own after this.
