# Multiplayer

Approved 2026-12-25. Friends playtest the game together: one person makes a lobby, the others join with a code, and the
match runs on a server.

## Goals

- Join with a 4-letter code or a link such as `tft.jace.mu/ABCD`. No accounts.
- The server decides everything. A browser only asks.
- Free at the scale of a few friends, with no bill if that is ever exceeded.

Left out for now: accounts, match history, chat, matchmaking, spectators, and matches that survive a server restart.
What would make it a failure: fights that look different from what was decided, or controls that feel slower than now.

## Hosting

| | Live matches | Free limits (checked 2026-12-25) |
|---|---|---|
| **Cloudflare, picked** | One Durable Object for each lobby, with the match in memory | 13,000 GB-s a day, about 28 hours of running lobbies. 100,000 requests a day, 20 incoming messages counting as one. Art and outgoing messages are free |
| Vercel | WebSockets close after 300 s on Hobby, and players of one lobby can land on different instances | 100 GB a month |
| Render | An ordinary server that sleeps after 15 idle minutes | 5 GB a month, about 26 downloads of all the art |

- The site goes on Cloudflare Pages as static files, because a Pages subdomain needs only a CNAME at Vercel's DNS. A Worker's
  own domain would mean moving all of `jace.mu`. The match server is a separate Worker that Pages passes `/api/lobby` to.
- `public/set` is not in Git, so deploys upload from this Mac.
- Measured: a whole match of eight bots takes 0.15 to 0.23 s of CPU on this Mac, and no single tick took longer than 2 ms.

## Approaches

1. **The server decides, browsers replay. Picked.** The server sends state as it changes. Of a fight it sends both teams, the
   seed, and any item given while it runs, and each browser plays it with the same code. Little data, smooth animation.
2. The server streams every movement. More data, stutter on a bad connection, and a rewrite of the scene.
3. Every browser runs the whole match and the server passes on what players do. Not server-side: anyone could read every
   shop, and one difference would split the match.

## The lobby

- A name, then **Create lobby** or a code. The name is remembered.
- Codes are 4 consonants, so they never spell a word. A code lives as long as its lobby.
- Up to 8 people. The first in the list who is connected is the host, and only the host starts. Bots take the empty seats,
  so one person can play alone.
- Someone who arrives during a match waits in the lobby for the next one.
- After a match, or once every person in it is out, the host can start another with whoever is there.
- A browser keeps a secret key for its seat. Coming back with it returns the seat, in the lobby and in the match. A second tab
  takes over from the first.
- A match does not wait for anyone. The team of someone who is away keeps fighting.
- A lobby closes 2 minutes after the last person leaves, or after 30 minutes without a match.

## The match

- The server ticks 20 times a second, and answers an action at once.
- Everyone sees all boards, benches, items and fights, as in TFT. Shops, offers, the Lungmen wares, the seed and the pool stay
  on the server, except each player's own.
- Fights are shown a quarter of a second late. An item given during a fight thus reaches every browser before the moment it
  counts from. If it is later still, the browser replays the fight up to now.
- The server's result always stands. Health, gold and the shot wait until the browser's fight has reached its end.
- Moving a unit and walking the Doctor show at once and are corrected if the server disagrees.
- A tab that was hidden catches up without playing what it missed.

## Safety

- Every message is checked for shape before the engine sees it. Anything else is dropped.
- A player acts only for their own seat. Debug actions are not in the protocol. They stay in a local match at `/debug/match`.
- 40 messages a second and 2 KB a message at most.

## Accepted limits

- A deploy or a restart ends running matches, so nothing is deployed while people play.
- The shop's hint that a purchase makes a 2-star assumes that the pool has the copies, since the pool is secret.
