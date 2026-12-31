"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type MouseEvent, type PointerEvent } from "react";
import { unitDef } from "@/lib/game/set";
import { COMPS_KEY } from "@/lib/comps";
import { seatOn } from "@/lib/playground";
import { Portrait, tint } from "../play/card";
import { FanNotice } from "../play/hud";
import { ItemTile } from "../play/items";
import { COST_COLOR } from "../play/palette";
import { PropCard } from "../play/prop-card";
import { Scene } from "../play/scene";
import { typeClass } from "../play/type";
import { Library, type Grip, type Tab } from "./library";
import { Panel } from "./panel";
import { MOST_DOCTORS, Sandbox, SPEEDS, type Taken } from "./sandbox";
import "../play/play.css";
import "./playground.css";

/** Fights that one press works out. */
const FIGHTS = 500;
/** Pixels until a press on something in the library is a drag. */
const SLACK = 5;

export default function Playground() {
  const [box] = useState(() => {
    const asked = new URLSearchParams(location.search);
    const made = new Sandbox(location.hash.slice(1), (link) => history.replaceState(null, "", `#${link}`), undefined, undefined, (poses) => {
      const url = new URL(location.href);
      if (poses) url.searchParams.set("show", poses);
      else url.searchParams.delete("show");
      history.replaceState(null, "", url);
    });
    made.invite(Number(asked.get("doctors")) || 0);
    made.strike(asked.get("show"));
    return made;
  });
  useSyncExternalStore(box.subscribe, box.snapshot);
  const [tab, setTab] = useState<Tab>("units");
  const [query, setQuery] = useState("");
  const host = useRef<HTMLDivElement>(null);
  const ground = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const scene = useRef<Scene | null>(null);

  useEffect(() => {
    // A canvas keeps its first WebGL context for life, so each scene gets a new one.
    const canvas = document.createElement("canvas");
    ground.current!.after(canvas);
    let made: Scene | null = null;
    try {
      made = new Scene(box, host.current!, { ground: ground.current!, units: canvas, overlay: overlay.current! });
    } catch (error) {
      box.fail((error as Error).message);
    }
    scene.current = made;
    return () => {
      made?.dispose();
      canvas.remove();
      scene.current = null;
    };
  }, [box]);

  useEffect(() => {
    // Someone else's link, opened in the same tab.
    const onHash = () => box.open(location.hash.slice(1));
    // A team saved in another tab. No key means that everything was cleared.
    const onStorage = ({ key }: StorageEvent) => {
      if (key === COMPS_KEY || key === null) box.reread();
    };
    window.addEventListener("hashchange", onHash);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("storage", onStorage);
    };
  }, [box]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const { key, target } = event;
      if (event.repeat || (target instanceof HTMLElement && target.matches("input"))) return;
      if ((event.metaKey || event.ctrlKey) && key.toLowerCase() === "z" && !event.shiftKey) {
        event.preventDefault();
        return box.undo();
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const uid = box.selected;
      if (key === "Escape") {
        if (box.drag) box.letGo();
        else box.select(null);
      } else if (key === " ") {
        // On a button reached by keyboard, it presses that button. A clicked one lets go of the focus, see below.
        if (target instanceof HTMLElement && target.matches("button")) return;
        event.preventDefault();
        if (box.game.phase === "combat") box.togglePause();
        else box.begin();
      } else if (uid !== null && ["1", "2", "3"].includes(key)) box.edit((field) => field.raise(uid, Number(key)));
      else if (uid !== null && (key === "Backspace" || key === "Delete")) box.edit((field) => field.remove(uid));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [box]);

  /** Where the pointer is in the arena, and whether it is over it at all. */
  const local = useCallback(({ clientX, clientY }: PointerEvent) => {
    const { left, top, width, height } = host.current!.getBoundingClientRect();
    const [x, y] = [clientX - left, clientY - top];
    return { x, y, inside: x >= 0 && y >= 0 && x < width && y < height };
  }, []);

  const carry = useCallback((event: PointerEvent) => {
    const { x, y, inside } = local(event);
    box.carry(x, y, inside);
  }, [box, local]);

  const drop = useCallback((event: PointerEvent) => {
    carry(event);
    const { x, y, inside } = local(event);
    const hex = inside ? scene.current?.hexUnder(x, y) : null;
    box.drop({ seat: hex && seatOn(hex), uid: inside ? scene.current?.wearerAt(x, y) : null });
  }, [box, carry, local]);

  /** What the button went down on in the library. */
  const pressed = useRef<{ what: Taken; x: number; y: number } | null>(null);
  /** Until the click that may follow a drag has passed. */
  const dragged = useRef(false);
  const grip = useMemo((): Grip => ({
    onPointerDown(event, what) {
      if (event.button === 0) pressed.current = { what, x: event.clientX, y: event.clientY };
    },
    onPointerMove(event) {
      const from = pressed.current;
      if (!from) return;
      if (!box.drag) {
        if (Math.hypot(event.clientX - from.x, event.clientY - from.y) < SLACK) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        dragged.current = true;
        const { x, y } = local(event);
        box.hold(from.what, x, y);
      }
      carry(event);
    },
    onPointerUp(event) {
      pressed.current = null;
      if (box.drag) drop(event);
      setTimeout(() => (dragged.current = false));
    },
    onPointerCancel() {
      pressed.current = null;
      dragged.current = false;
      box.letGo();
    },
    click(run) {
      if (!dragged.current) run();
    },
  }), [box, carry, drop, local]);

  // React listens to the wheel without a way to keep the page from zooming too.
  useEffect(() => {
    const board = host.current!;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const { left, top, width, height } = board.getBoundingClientRect();
      // A pinch arrives as a wheel with the control key, in much smaller steps.
      const step = Math.max(-60, Math.min(60, event.deltaY * (event.deltaMode ? 16 : 1)));
      box.zoom(Math.exp(-step * (event.ctrlKey ? 0.012 : 0.004)), { x: event.clientX - left, y: event.clientY - top }, { width, height });
    };
    board.addEventListener("wheel", onWheel, { passive: false });
    return () => board.removeEventListener("wheel", onWheel);
  }, [box]);

  /** Where the pointer last was while it moves the picture. */
  const panned = useRef<{ x: number; y: number } | null>(null);
  const onMove = (event: PointerEvent) => {
    if (box.drag) return carry(event);
    const from = panned.current;
    if (!from) return;
    box.pan(event.clientX - from.x, event.clientY - from.y, host.current!.getBoundingClientRect());
    panned.current = { x: event.clientX, y: event.clientY };
  };
  const onUp = (event: PointerEvent) => {
    panned.current = null;
    if (box.drag) drop(event);
  };

  const onDown = (event: PointerEvent) => {
    if (event.button !== 0 && event.button !== 2) return;
    const { x, y } = local(event);
    const uid = scene.current?.pieceAt(x, y)?.uid;
    const unit = uid !== undefined && box.plan.unit(uid);
    if (uid === undefined || (!unit && !box.plan.stone(uid))) {
      const prop = event.button === 2 && scene.current?.propAt(x, y);
      if (prop) return box.inspect(prop);
      if (box.closeup && event.button === 0) {
        panned.current = { x: event.clientX, y: event.clientY };
        host.current!.setPointerCapture(event.pointerId);
      }
      return box.select(null);
    }
    if (event.button === 2) return unit ? box.select(uid) : undefined;
    box.lift(uid, x, y);
    if (box.drag) host.current!.setPointerCapture(event.pointerId);
  };

  const look = useCallback((name: string) => {
    setTab("units");
    setQuery(name);
  }, []);

  return (
    <main className={`game playground ${typeClass}`} data-carrying={box.drag !== null || undefined} onContextMenu={(event) => event.preventDefault()}
      onClick={({ detail, target }) => {
        if (detail && target instanceof Element) target.closest("button")?.blur();
      }}
    >
      <div className="shelves">
        <Library box={box} tab={tab} onTab={setTab} query={query} onQuery={setQuery} grip={grip} side={box.side} taken={box.plan.teams[box.side].augments.map(({ id }) => id).join()} comps={box.comps} dropped={box.dropped} loaded={box.savedAs(box.side)} />
        <FanNotice />
      </div>
      <div className="middle">
        <div ref={host} className="board" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp}
          onPointerCancel={() => {
            panned.current = null;
            box.letGo();
          }}
        >
          <canvas ref={ground} />
          <canvas ref={overlay} />
          <PropCard selection={box.selection} landmarks={box.landmarks} onGone={box.ignore} />
          <Doctors box={box} />
          <Zoom box={box} />
          {box.problem ? <p className="trouble" role="alert">{box.problem}</p> : null}
        </div>
        <Controls box={box} />
      </div>
      <Panel box={box} onTrait={look} />
      <Carried box={box} />
    </main>
  );
}

/** How many Doctors look at the blue team. The address keeps it, so that a link shows the same. */
function Doctors({ box }: { box: Sandbox }) {
  const { length } = box.doctors;
  const ask = (count: number) => () => {
    box.invite(count);
    const url = new URL(location.href);
    if (count) url.searchParams.set("doctors", `${count}`);
    else url.searchParams.delete("doctors");
    history.replaceState(null, "", url);
  };
  return (
    <div className="zoom crowd" role="group" aria-label="Visiting Doctors" onPointerDown={(event) => event.stopPropagation()}>
      <button aria-label="One Doctor fewer" disabled={!length} onClick={ask(length - 1)}>−</button>
      <span>{length} {length === 1 ? "Doctor" : "Doctors"}</span>
      <button aria-label="One Doctor more" disabled={length === MOST_DOCTORS} onClick={ask(length + 1)}>+</button>
    </div>
  );
}

/** Enlarges the middle of the arena, for a look at details. */
function Zoom({ box }: { box: Sandbox }) {
  const by = box.closeup?.by ?? 1;
  const step = (factor: number) => (event: MouseEvent) => {
    const { width, height } = event.currentTarget.closest(".board")!.getBoundingClientRect();
    box.zoom(factor, { x: width / 2, y: height / 2 }, { width, height });
  };
  return (
    <div className="zoom" role="group" aria-label="Zoom" onPointerDown={(event) => event.stopPropagation()}>
      <button aria-label="Zoom out" disabled={by === 1} onClick={step(1 / 1.5)}>−</button>
      <button aria-label="Show everything" disabled={by === 1} onClick={() => box.unzoom()}>{Math.round(by * 100)}%</button>
      <button aria-label="Zoom in" onClick={step(1.5)}>+</button>
    </div>
  );
}

function Controls({ box }: { box: Sandbox }) {
  const [copied, setCopied] = useState(false);
  const { phase } = box.game;
  const share = async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      box.fail("The browser did not allow copying. The link is in the address bar.");
    }
  };
  return (
    <footer className="controls">
      <div>
        {phase === "combat" ? (
          <button className="main" onClick={() => box.togglePause()}>{box.paused ? "Go on" : "Pause"}<kbd>Space</kbd></button>
        ) : (
          <button className="main" disabled={!box.ready} onClick={() => box.begin()}>{phase === "aftermath" ? "Fight again" : "Fight"}<kbd>Space</kbd></button>
        )}
        {phase === "aftermath" ? <button onClick={() => box.replay()}>Replay</button> : null}
        {phase === "planning" ? (
          <button disabled={!box.ready || box.left > 0} onClick={() => box.simulate(FIGHTS)}>Simulate {FIGHTS}{box.score ? " more" : ""}</button>
        ) : <button onClick={() => box.stop()}>Back to teams</button>}
        <div className="speeds" role="group" aria-label="Speed">
          {SPEEDS.map((speed) => <button key={speed} aria-pressed={box.speed === speed} onClick={() => box.setSpeed(speed)}>{speed}×</button>)}
        </div>
      </div>
      <p role="status">{box.note}</p>
      <div>
        <button disabled={!box.undoable} onClick={() => box.undo()}>Undo</button>
        <button onClick={share}>{copied ? "Copied" : "Copy link"}</button>
      </div>
    </footer>
  );
}

/** What the pointer carries. A unit turns into its sprite over the arena. */
function Carried({ box }: { box: Sandbox }) {
  const place = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const follow = ({ clientX, clientY }: globalThis.PointerEvent) => {
      if (place.current) place.current.style.translate = `${clientX}px ${clientY}px`;
    };
    window.addEventListener("pointermove", follow, { capture: true });
    return () => window.removeEventListener("pointermove", follow, { capture: true });
  }, []);
  const { drag, parts } = box;
  const unit = drag?.kind === "card" && !drag.out ? unitDef(drag.id) : null;
  return (
    <div ref={place} className="carried" aria-hidden="true">
      {parts ? <ItemTile parts={parts} /> : null}
      {unit ? <span style={tint(COST_COLOR[unit.cost])}><Portrait className="likeness" unit={unit} /></span> : null}
    </div>
  );
}
