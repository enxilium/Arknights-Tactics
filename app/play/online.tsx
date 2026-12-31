"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import type { Mirror } from "@/lib/net/mirror";
import { door } from "./door";
import { Home, LobbyScreen } from "./lobby";
import { Session } from "./session";
import { Match } from "./table";

/** The front page, then the lobby, then the match. */
export default function Online() {
  useSyncExternalStore(door.subscribe, door.snapshot);
  /** The match that was left for the lobby, which may still be going on. */
  const [left, setLeft] = useState<Mirror | null>(null);
  const { link } = door;
  const mirror = link?.mirror ?? null;
  const session = useMemo(() => mirror && new Session(mirror, mirror.seat), [mirror]);
  if (!link) return <Home door={door} />;
  if (!session || mirror === left) return <LobbyScreen door={door} link={link} onReturn={() => setLeft(null)} />;
  return (
    <Match key={link.game} session={session} leave="Back to lobby" onLeave={() => setLeft(mirror)}>
      {link.live ? null : <p className="notice" role="status">Connection lost. Reconnecting.</p>}
    </Match>
  );
}
