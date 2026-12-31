// The layer in front of the interface in which items arrive.
import { useEffect, useRef } from "react";
import { ParcelLayer } from "./parcels";
import { Pictures } from "./pictures";
import type { Session } from "./session";

export function Arrivals({ session }: { session: Session }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const layer = useRef<ParcelLayer>(null);
  const { parcels, taken } = session;
  useEffect(() => {
    const made = new ParcelLayer(canvas.current!, new Pictures(), session);
    layer.current = made;
    return () => made.close();
  }, [session]);
  useEffect(() => layer.current!.send(parcels), [session, parcels]);
  useEffect(() => {
    const card = taken && canvas.current!.closest(".game")!.querySelector(".offer [data-chosen]");
    if (card) layer.current!.choose(card, taken.place);
  }, [session, taken]);
  return <canvas ref={canvas} className="arrivals" aria-hidden="true" />;
}
