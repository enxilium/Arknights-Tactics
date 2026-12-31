"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type PointerEvent, type ReactNode } from "react";
import { onPlatform } from "@/lib/game/doctors";
import { placeOf } from "@/lib/game/hex";
import { Hud } from "./hud";
import { Scene } from "./scene";
import { Session, type ItemTarget } from "./session";
import { typeClass } from "./type";
import "./play.css";

const under = (event: PointerEvent, selector: string) =>
  document.elementsFromPoint(event.clientX, event.clientY).find((element) => element.closest(selector))?.closest<HTMLElement>(selector);

/** A match in this browser alone. */
export default function Table() {
  const [match, setMatch] = useState(() => ({ id: 0, session: new Session() }));
  const restart = useCallback(
    () => setMatch(({ id }) => ({ id: id + 1, session: new Session() })),
    [],
  );
  return <Match key={match.id} session={match.session} leave="New game" onLeave={restart} />;
}

/** `leave` is what the button says that ends it for this player. */
export function Match({ session, leave, onLeave, children }: { session: Session; leave: string; onLeave: () => void; children?: ReactNode }) {
  useSyncExternalStore(session.subscribe, session.snapshot);
  const host = useRef<HTMLDivElement>(null);
  const ground = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const scene = useRef<Scene | null>(null);
  /** Whether the button that took up a unit is still down. */
  const pressing = useRef(false);
  /** Whether the Doctor follows the pointer. */
  const steering = useRef(false);

  useEffect(() => {
    // A canvas keeps its first WebGL context for life, so each scene gets a new one.
    const canvas = document.createElement("canvas");
    ground.current!.after(canvas);
    let made: Scene | null = null;
    try {
      made = new Scene(session, host.current!, {
        ground: ground.current!,
        units: canvas,
        overlay: overlay.current!,
      });
    } catch (error) {
      session.fail((error as Error).message);
    }
    scene.current = made;
    return () => {
      made?.dispose();
      canvas.remove();
      scene.current = null;
    };
  }, [session]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === "d") session.shop("reroll");
      else if (key === "f") session.shop("buyXp");
      else if (key === "e") session.sellHovered();
      else if (key === "t") session.togglePlanner();
      else if (key === "escape") {
        if (session.drag) session.drop(null);
        else if (session.fusing) session.fuse(null);
        else if (session.planning) session.togglePlanner();
        else session.select(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [session]);

  const local = (event: PointerEvent) => {
    const box = host.current!.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };

  const send = (x: number, y: number) => {
    const board = scene.current!;
    const option = board.optionAt(x, y);
    if (option) return session.steer({ option: option.uid });
    const orb = board.orbAt(x, y);
    const place = orb ? placeOf(orb.hex) : onPlatform(board.floorAt(x, y));
    session.steer(place);
    if (session.steers) board.plant(place);
  };

  /** The right button shows who is there, or else sends the Doctor. Held, it keeps the Doctor walking after the pointer. */
  const command = (event: PointerEvent) => {
    const board = scene.current!;
    const { x, y } = local(event);
    const unit = board.orbAt(x, y) || board.optionAt(x, y) ? null : board.unitAt(x, y);
    if (unit) return session.select(unit.fighterId !== null ? { kind: "fighter", fighterId: unit.fighterId } : { kind: "unit", uid: unit.uid });
    const prop = board.orbAt(x, y) || board.optionAt(x, y) ? null : board.propAt(x, y);
    if (prop || session.selection?.kind === "prop") session.select(prop);
    if (prop) return;
    steering.current = true;
    host.current!.setPointerCapture(event.pointerId);
    send(x, y);
  };

  const onDown = (event: PointerEvent) => {
    const board = scene.current;
    if (!board) return;
    // On a Mac, control and a click is a right click.
    if (event.button === 2 || (event.button === 0 && event.ctrlKey)) return command(event);
    if (event.button !== 0) return;
    if (session.selection?.kind === "prop") session.select(null);
    const { x, y } = local(event);
    if (session.drag) {
      session.moveDrag(x, y);
      return drop(event);
    }
    const piece = board.pieceAt(x, y);
    if (!piece?.spot || piece.enemy || !session.lift(piece.uid, piece.spot, { x, y })) {
      if (session.selection) session.select(null);
      return;
    }
    pressing.current = true;
    host.current!.setPointerCapture(event.pointerId);
  };

  const onMove = (event: PointerEvent) => {
    const board = scene.current;
    if (!board) return;
    const { x, y } = local(event);
    if (steering.current) return session.steer(onPlatform(board.floorAt(x, y)));
    if (session.drag) {
      session.moveDrag(x, y);
      session.carryOut(!under(event, "[data-sell]"));
      return;
    }
    session.hover(board.unitAt(x, y)?.spot ?? null);
  };

  const onUp = (event: PointerEvent) => {
    if (steering.current && (event.button === 2 || event.button === 0)) {
      steering.current = false;
      return;
    }
    if (event.button !== 0 || !pressing.current) return;
    pressing.current = false;
    // After a mere click the unit stays in hand until the next one.
    if (session.drag?.kind !== "unit" || session.drag.moved) drop(event);
  };

  const onCancel = () => {
    steering.current = pressing.current = false;
    session.drop(null);
  };

  const drop = (event: PointerEvent) => {
    pressing.current = false;
    if (under(event, "[data-sell]")) return session.drop("shop");
    session.drop(scene.current?.target() ?? "elsewhere");
  };

  /** What an item would go to from here. The item bench covers the units behind it. */
  const itemTarget = (event: PointerEvent): ItemTarget | null => {
    if (under(event, ".items")) {
      const uid = under(event, "[data-item]")?.dataset.item;
      return uid ? { item: Number(uid) } : null;
    }
    const { x, y } = local(event);
    return (session.atHome && scene.current?.holderAt(x, y)) || null;
  };

  return (
    <main className={`game ${typeClass}`} onContextMenu={(event) => event.preventDefault()}>
      <div
        ref={host}
        className="board"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onCancel}
      >
        <canvas ref={ground} />
        <canvas ref={overlay} />
      </div>
      <Hud
        session={session}
        leave={leave}
        onLeave={onLeave}
        onItemDown={(event, held) => {
          if (event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          session.startDrag({ ...held, ...local(event) });
        }}
        onItemMove={(event) => {
          if (!session.drag) return;
          const { x, y } = local(event);
          session.moveDrag(x, y);
          const target = itemTarget(event);
          session.aim(target, target && "area" in target ? scene.current!.anchor(target) : null);
        }}
        onItemUp={(event) => session.drop(itemTarget(event))}
        onItemCancel={() => session.drop(null)}
        onCardOut={(event, slot) => {
          const id = session.me.shop[slot];
          if (!id || !host.current) return;
          const at = local(event);
          // The board follows the pointer from here, as it does for its own units.
          host.current.setPointerCapture(event.pointerId);
          pressing.current = true;
          session.startDrag({ kind: "card", slot, id, out: !under(event, "[data-sell]"), ...at });
        }}
      />
      {/* Over everything while a unit is in hand, so that the next click places it and presses nothing else. */}
      {session.drag?.kind === "unit" ? <div className="hand" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} /> : null}
      {children}
    </main>
  );
}
