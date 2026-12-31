// Asks the worker for images that go to the graphics chip.
import type { Found, Wanted } from "./images.worker";

type Waiting = { done: (image: ImageBitmap) => void; fail: (error: Error) => void };

let worker: Worker | null = null;
let count = 0;
const waiting = new Map<number, Waiting>();

function start(): Worker {
  const made = new Worker(new URL("./images.worker.ts", import.meta.url), { type: "module" });
  made.onmessage = ({ data }: MessageEvent<Found>) => {
    const asked = waiting.get(data.id);
    waiting.delete(data.id);
    if ("image" in data) asked?.done(data.image);
    else asked?.fail(new Error(data.problem));
  };
  made.onerror = () => {
    for (const { fail } of waiting.values()) fail(new Error("Images could not be read"));
    waiting.clear();
  };
  return made;
}

/** Loads an image: a sprite's as it is best drawn, or an effect's with its bottom row first. */
export function loadImage(url: string, kind: Wanted["kind"]): Promise<ImageBitmap> {
  worker ??= start();
  return new Promise((done, fail) => {
    const id = ++count;
    waiting.set(id, { done, fail });
    worker!.postMessage({ id, url: new URL(url, location.href).href, kind } satisfies Wanted);
  });
}
