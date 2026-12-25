"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type PointerEvent } from "react";
import { Hud } from "./hud";
import { Scene } from "./scene";
import { Session } from "./session";
import { typeClass } from "./type";
import "./play.css";

export default function Table() {
  const [match, setMatch] = useState(() => ({ id: 0, session: new Session() }));
  const restart = useCallback(
    () => setMatch(({ id }) => ({ id: id + 1, session: new Session() })),
    [],
  );
  return <Match key={match.id} session={match.session} onRestart={restart} />;
}

function Match({ session, onRestart }: { session: Session; onRestart: () => void }) {
  useSyncExternalStore(session.subscribe, session.snapshot);
  const host = useRef<HTMLDivElement>(null);
  const ground = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const scene = useRef<Scene | null>(null);
  const press = useRef<{ x: number; y: number; dragging: boolean } | null>(null);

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
      if (key === "d") session.act((game, me) => game.reroll(me));
      else if (key === "f") session.act((game, me) => game.buyXp(me));
      else if (key === "e") session.sellHovered();
      else if (key === "escape") session.select(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [session]);

  const local = (event: PointerEvent) => {
    const box = host.current!.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };

  const onDown = (event: PointerEvent<HTMLDivElement>) => {
    const board = scene.current;
    if (!board || event.button !== 0) return;
    const { x, y } = local(event);
    const orb = board.orbAt(x, y);
    if (orb) {
      board.popAtOrb(orb);
      session.act((game, me) => game.openOrb(me, orb.uid));
      return;
    }
    const option = board.optionAt(x, y);
    if (option) {
      session.act((game, me) => game.pickCarousel(me, option.uid));
      return;
    }
    const unit = board.unitAt(x, y);
    if (!unit) {
      session.select(null);
      return;
    }
    session.select(
      unit.fighterId !== null
        ? { kind: "fighter", fighterId: unit.fighterId }
        : { kind: "unit", uid: unit.uid },
    );
    const movable = unit.spot && session.atHome && (session.game.boardOpen || unit.spot.area === "bench");
    if (!movable || !unit.spot) return;
    press.current = { x, y, dragging: false };
    session.startDrag({ kind: "unit", spot: unit.spot, x, y }, false);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onMove = (event: PointerEvent<HTMLDivElement>) => {
    const board = scene.current;
    if (!board) return;
    const { x, y } = local(event);
    const start = press.current;
    if (start) {
      if (!start.dragging && Math.hypot(x - start.x, y - start.y) > 5) {
        start.dragging = true;
        session.showDrag();
      }
      if (start.dragging) session.moveDrag(x, y);
      return;
    }
    const unit = board.unitAt(x, y);
    session.hover(unit?.spot ?? null);
    event.currentTarget.style.cursor =
      unit || board.orbAt(x, y) || board.optionAt(x, y) ? "pointer" : "default";
  };

  const drop = (event: PointerEvent) => {
    press.current = null;
    const { x, y } = local(event);
    const overShop = document
      .elementsFromPoint(event.clientX, event.clientY)
      .some((element) => element.closest("[data-sell]"));
    session.drop(overShop ? "sell" : (scene.current?.spotAt(x, y) ?? null));
  };

  return (
    <main className={`game ${typeClass}`}>
      <div
        ref={host}
        className="board"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={(event) => press.current && drop(event)}
        onPointerCancel={() => {
          press.current = null;
          session.drop(null);
        }}
      >
        <canvas ref={ground} />
        <canvas ref={overlay} />
      </div>
      <Hud
        session={session}
        onRestart={onRestart}
        onItemDown={(event, itemUid) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          session.startDrag({ kind: "item", itemUid, ...local(event) }, true);
        }}
        onItemMove={(event) => {
          const { x, y } = local(event);
          session.moveDrag(x, y);
        }}
        onItemUp={(event) => {
          const { x, y } = local(event);
          session.drop(scene.current?.unitAt(x, y)?.spot ?? null);
        }}
      />
    </main>
  );
}
