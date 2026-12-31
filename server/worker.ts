// The match server on Cloudflare: one Durable Object for each lobby gives its Room connections and a clock.
import { DurableObject } from "cloudflare:workers";
import { newCode, readCode, type Refusal } from "../lib/net/protocol.ts";
import { Room, type Pipe } from "../lib/net/room.ts";

type Env = {
  LOBBIES: { getByName(name: string): Pick<LobbyRoom, "open" | "fetch"> };
  /** Makes time run faster, to test whole matches. */
  SPEED?: string;
};

const TICK = 50;
/** The most time that passes at once, in seconds, so that a pause does not swallow a fight. */
const LONGEST = 1;

/** From 0 up to 1, and nobody can guess it. */
const luck = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

export class LobbyRoom extends DurableObject<Env> {
  private room: Room | null = null;
  private timer: ReturnType<typeof setInterval> | undefined;
  private last = 0;

  /** Opens a lobby here. False if there already is one. */
  open(code: string): boolean {
    if (this.room) return false;
    this.room = new Room(code, { seed: () => Math.floor(luck() * 2 ** 31), speed: Number(this.env.SPEED ?? 1) });
    this.last = Date.now();
    this.timer = setInterval(() => this.tick(), TICK);
    return true;
  }

  private tick(): void {
    const now = Date.now();
    this.room!.tick(Math.min(LONGEST, (now - this.last) / 1000));
    this.last = now;
    if (!this.room!.closed) return;
    clearInterval(this.timer);
    this.room = null;
  }

  async fetch(): Promise<Response> {
    const { 0: theirs, 1: socket } = new WebSocketPair();
    socket.accept();
    const pipe: Pipe = {
      send: (text) => socket.send(text),
      close: (why) => socket.close(1000, why),
    };
    if (this.room) {
      const line = this.room.connect(pipe);
      socket.addEventListener("message", ({ data }) => typeof data === "string" && line.receive(data));
      socket.addEventListener("close", line.gone);
      socket.addEventListener("error", line.gone);
    } else {
      const why: Refusal = "missing";
      pipe.send(JSON.stringify({ t: "refused", why }));
      pipe.close(why);
    }
    return new Response(null, { status: 101, webSocket: theirs });
  }
}

const OPEN = { "access-control-allow-origin": "*" };

const server = {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === "/api/lobby" && request.method === "POST") {
      for (let tries = 0; tries < 5; tries++) {
        const code = newCode(luck);
        if (await env.LOBBIES.getByName(code).open(code)) return Response.json({ code }, { headers: OPEN });
      }
      return Response.json({ error: "No free code" }, { status: 503, headers: OPEN });
    }
    const code = pathname.startsWith("/api/lobby/") ? readCode(pathname.slice("/api/lobby/".length)) : null;
    if (!code) return new Response("Not found", { status: 404 });
    if (request.headers.get("upgrade") !== "websocket") return new Response("This needs a WebSocket", { status: 426 });
    return (env.LOBBIES.getByName(code) as unknown as { fetch(request: Request): Promise<Response> }).fetch(request);
  },
};
export default server;
