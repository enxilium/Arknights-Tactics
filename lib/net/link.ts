// A browser's connection to its lobby. It comes back by itself when the network drops.
import { Mirror } from "./mirror.ts";
import type { Lobby, Refusal, ToClient, ToServer } from "./protocol.ts";

/** Milliseconds. */
const RETRY = { first: 500, longest: 5000 };
const PING = 20_000;

type Socket = Pick<WebSocket, "send" | "close" | "readyState"> & {
  onopen: (() => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: (() => void) | null;
};
export type LinkOptions = {
  /** Where the match server is, such as `http://127.0.0.1:8787`. */
  server: string;
  code: string;
  name: string;
  key: string;
  /** This browser's clock, in seconds. */
  now?: () => number;
  socket?: (url: string) => Socket;
};

export class Link {
  /** Null until the lobby has answered. */
  lobby: Lobby | null = null;
  /** The match this browser plays in, also once it is over. */
  mirror: Mirror | null = null;
  /** Whether the connection is there now. */
  live = false;
  /** Whether the last try to connect failed. */
  dropped = false;
  /** Which match of the lobby `mirror` is. */
  game = -1;
  /** Why the lobby is closed to this browser. It does not try again then. */
  refused: Refusal | null = null;
  private options: LinkOptions;
  private socket: Socket | null = null;
  private wait = RETRY.first;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private pings: ReturnType<typeof setInterval>;
  private listeners = new Set<() => void>();
  private revision = 0;

  constructor(options: LinkOptions) {
    this.options = options;
    this.pings = setInterval(() => this.say({ t: "ping" }), PING);
    this.open();
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  snapshot = () => this.revision;

  start(): void {
    this.say({ t: "start" });
  }

  close(): void {
    clearTimeout(this.retry);
    clearInterval(this.pings);
    const { socket } = this;
    this.socket = null;
    this.live = false;
    socket?.close(1000);
  }

  private notify(): void {
    this.revision++;
    for (const listener of this.listeners) listener();
  }

  private say(message: ToServer): void {
    if (this.socket?.readyState === 1) this.socket.send(JSON.stringify(message));
  }

  private open(): void {
    const { server, code, name, key, socket: make = (url) => new WebSocket(url) as Socket } = this.options;
    const socket = make(`${server.replace(/^http/, "ws")}/api/lobby/${code}`);
    this.socket = socket;
    socket.onopen = () => this.say({ t: "join", name, key });
    socket.onmessage = ({ data }) => {
      if (socket === this.socket) this.hear(JSON.parse(String(data)));
    };
    socket.onclose = () => {
      if (socket !== this.socket) return;
      this.socket = null;
      this.live = false;
      this.dropped = true;
      if (!this.refused) {
        this.retry = setTimeout(() => this.open(), this.wait);
        this.wait = Math.min(RETRY.longest, this.wait * 2);
      }
      this.notify();
    };
  }

  private hear(message: ToClient): void {
    if (message.t === "match") {
      if (message.game !== undefined && message.game !== this.game) {
        this.game = message.game;
        this.mirror = new Mirror((act) => this.say({ t: "act", act }), this.options.now ?? (() => performance.now() / 1000));
        this.mirror.hear(message);
        this.notify();
      } else this.mirror?.hear(message);
      return;
    }
    if (message.t === "refused") {
      this.refused = message.why;
      clearInterval(this.pings);
    } else {
      this.lobby = message;
      this.live = true;
      this.dropped = false;
      this.wait = RETRY.first;
    }
    this.notify();
  }
}

/** Opens a lobby and gives its code. */
export async function openLobby(server: string): Promise<string> {
  const response = await fetch(`${server}/api/lobby`, { method: "POST" });
  if (!response.ok) throw new Error(`The match server answered ${response.status}`);
  return ((await response.json()) as { code: string }).code;
}
