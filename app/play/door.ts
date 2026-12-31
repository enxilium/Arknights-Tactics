// The way into a lobby: who this browser is, and the lobby it is in.
import { Link, openLobby } from "@/lib/net/link";
import { readCode, type Refusal } from "@/lib/net/protocol";

const SERVER = process.env.NEXT_PUBLIC_MATCH_SERVER ?? (process.env.NODE_ENV === "development" ? "http://127.0.0.1:8787" : window.location.origin);
const STORED = { key: "tactics-key", name: "tactics-name" };

const REFUSED: Record<Refusal, (code: string) => string> = {
  missing: (code) => `There is no lobby ${code}. It may have closed.`,
  full: (code) => `Lobby ${code} is full.`,
  elsewhere: () => "This lobby is open in another tab.",
  closed: (code) => `Lobby ${code} has closed.`,
};

class Door {
  link: Link | null = null;
  /** Whether a lobby is being made. */
  opening = false;
  problem: string | null = null;
  name = localStorage.getItem(STORED.name) ?? "";
  /** The lobby this browser was invited to or was last in. */
  code = readCode(window.location.pathname.slice(1)) ?? "";
  private listeners = new Set<() => void>();
  private revision = 0;

  constructor() {
    // A reload comes back to the same seat.
    if (this.code && this.name) this.enter(this.code, this.name);
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  snapshot = () => this.revision;

  async create(name: string): Promise<void> {
    this.opening = true;
    this.problem = null;
    this.notify();
    try {
      this.enter(await openLobby(SERVER), name);
    } catch {
      this.problem = "The match server cannot be reached.";
    }
    this.opening = false;
    this.notify();
  }

  enter(code: string, name: string): void {
    this.link?.close();
    this.code = code;
    this.name = name;
    this.problem = null;
    localStorage.setItem(STORED.name, name);
    window.history.replaceState(null, "", `/${code}`);
    const link = new Link({ server: SERVER, code, name, key: this.key() });
    this.link = link;
    link.subscribe(() => {
      if (link !== this.link) return;
      if (link.refused) {
        this.problem = REFUSED[link.refused](code);
        this.link = null;
      }
      this.notify();
    });
    this.notify();
  }

  leave(): void {
    this.link?.close();
    this.link = null;
    this.code = "";
    window.history.replaceState(null, "", "/");
    this.notify();
  }

  /** What proves that a seat is this browser's. */
  private key(): string {
    const known = localStorage.getItem(STORED.key);
    if (known) return known;
    // Older browsers and plain http have no randomUUID.
    const key = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(STORED.key, key);
    return key;
  }

  private notify(): void {
    this.revision++;
    for (const listener of this.listeners) listener();
  }
}

export const door = new Door();
