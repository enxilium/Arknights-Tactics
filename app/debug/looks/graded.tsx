// A card drawn in a look.
import { useEffect, useRef, useState } from "react";
import type { Anatomy, Look } from "@/lib/grade";
import type { Painted, Wanted } from "./painter.worker";

type Waiting = { done: (image: ImageBitmap) => void; fail: (error: Error) => void };

const waiting = new Map<number, Waiting>();
let count = 0;

function hire(): Worker {
  const worker = new Worker(new URL("./painter.worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = ({ data }: MessageEvent<Painted>) => {
    const asked = waiting.get(data.id);
    waiting.delete(data.id);
    if ("image" in data) asked?.done(data.image);
    else asked?.fail(new Error(data.problem));
  };
  return worker;
}
const workers: Worker[] = [];
/** A unit's looks are all painted by the worker that has taken its card apart. */
const benches = new Map<string, number>();

/** Looks are never changed in place, so each only needs painting once while it is in use. */
const finished = new WeakMap<Look, Map<string, Promise<ImageBitmap>>>();

function paint(unit: string, anatomy: Anatomy, look: Look, show?: string): Promise<ImageBitmap> {
  const own = finished.get(look) ?? new Map<string, Promise<ImageBitmap>>();
  finished.set(look, own);
  const key = `${unit}/${show ?? ""}`;
  const image = own.get(key) ?? ask(unit, anatomy, look, show);
  own.set(key, image);
  image.catch(() => own.delete(key));
  return image;
}

function ask(unit: string, anatomy: Anatomy, look: Look, show?: string): Promise<ImageBitmap> {
  if (!benches.has(unit)) benches.set(unit, benches.size % 4);
  const bench = benches.get(unit)!;
  return new Promise((done, fail) => {
    const id = ++count;
    waiting.set(id, { done, fail });
    (workers[bench] ??= hire()).postMessage({ id, unit, anatomy, look, show } satisfies Wanted);
  });
}

/** While one picture is being painted only the newest wish waits, so a slider never falls behind. */
export function Graded({ unit, anatomy, look, show, onDrawn }: { unit: string; anatomy: Anatomy; look: Look; show?: string; onDrawn?: (canvas: HTMLCanvasElement) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const work = useRef<{ busy: boolean; next: (() => Promise<void>) | null }>({ busy: false, next: null });
  const drawn = useRef(onDrawn);
  const [problem, setProblem] = useState("");
  const [size, setSize] = useState(0); // Only to draw again when it changes.
  useEffect(() => {
    const watcher = new ResizeObserver(([{ contentRect }]) => setSize(contentRect.width));
    watcher.observe(canvas.current!);
    return () => watcher.disconnect();
  }, []);
  useEffect(() => {
    drawn.current = onDrawn;
  });
  useEffect(() => {
    const queue = work.current;
    let stale = false;
    queue.next = async () => {
      try {
        const image = await paint(unit, anatomy, look, show);
        const board = canvas.current;
        if (stale && queue.next === null) return;
        if (!board) return;
        // The browser shrinks a canvas roughly, so it is drawn at the size it is shown.
        const width = Math.min(image.width, Math.round(board.clientWidth * devicePixelRatio));
        const height = Math.round((width * image.height) / image.width);
        if (!width) return;
        if (board.width !== width) [board.width, board.height] = [width, height];
        const context = board.getContext("2d")!;
        context.imageSmoothingQuality = "high";
        context.drawImage(image, 0, 0, width, height);
        setProblem("");
        drawn.current?.(board);
      } catch (error) {
        setProblem((error as Error).message);
      }
    };
    const run = async () => {
      if (queue.busy) return;
      queue.busy = true;
      while (queue.next) {
        const job = queue.next;
        queue.next = null;
        await job();
      }
      queue.busy = false;
    };
    void run();
    return () => {
      stale = true;
    };
  }, [unit, anatomy, look, show, size]);
  return (
    <>
      <canvas ref={canvas} aria-hidden="true" />
      {problem ? <em role="alert">{problem}</em> : null}
    </>
  );
}
