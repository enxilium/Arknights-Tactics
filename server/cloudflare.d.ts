// The few parts of Cloudflare's runtime that the match server uses. Their own types clash with the browser's.
declare module "cloudflare:workers" {
  export class DurableObject<Env> {
    protected env: Env;
    constructor(state: unknown, env: Env);
  }
}

interface ServerSocket {
  accept(): void;
  send(text: string): void;
  close(code: number, reason: string): void;
  addEventListener(type: "message", listener: (event: { data: string | ArrayBuffer }) => void): void;
  addEventListener(type: "close" | "error", listener: () => void): void;
}

declare const WebSocketPair: new () => { 0: ServerSocket; 1: ServerSocket };

interface ResponseInit {
  webSocket?: ServerSocket;
}
