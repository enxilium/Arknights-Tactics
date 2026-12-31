import { useEffect, useRef, useState } from "react";
import { Scene } from "@/app/play/scene";
import type { Side } from "@/lib/game/combat";
import { Rehearsal } from "./rehearsal";

/** The view stays as it was chosen while going from unit to unit. */
let kept = false;

/** The unit using its skill, over and over, as the game draws it. */
export function Stage({ id, name }: { id: string; name: string }) {
  const host = useRef<HTMLDivElement>(null);
  const ground = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const show = useRef<Rehearsal>(null);
  const [side, setSide] = useState<Side>(0);
  const [whole, setWhole] = useState(kept);
  const [problem, setProblem] = useState("");

  useEffect(() => {
    // A canvas keeps its first WebGL context for life, so each scene gets a new one.
    const canvas = document.createElement("canvas");
    ground.current!.after(canvas);
    let scene: Scene | null = null;
    const fail = (text: string) => setProblem(text);
    try {
      show.current = new Rehearsal(id, side, fail);
      scene = new Scene(show.current, host.current!, { ground: ground.current!, units: canvas, overlay: overlay.current! });
    } catch (error) {
      queueMicrotask(() => fail((error as Error).message));
    }
    return () => {
      scene?.dispose();
      canvas.remove();
    };
  }, [id, side]);

  // The view changes without starting the fight again.
  useEffect(() => {
    kept = whole;
    if (show.current) show.current.whole = whole;
  }, [id, side, whole]);

  return (
    <div className="rehearsal" ref={host} role="img" aria-label={`${name} using the skill`}>
      <canvas ref={ground} />
      <canvas ref={overlay} />
      {problem ? <p role="alert">{problem}</p> : null}
      <div className="seen">
        <div role="group" aria-label="View">
          <button aria-pressed={!whole} onClick={() => setWhole(false)}>Close-up</button>
          <button aria-pressed={whole} onClick={() => setWhole(true)}>Whole board</button>
        </div>
        <div role="group" aria-label="Seen by">
          <button aria-pressed={side === 0} onClick={() => setSide(0)}>Yours</button>
          <button aria-pressed={side === 1} onClick={() => setSide(1)}>Enemy</button>
        </div>
      </div>
    </div>
  );
}
