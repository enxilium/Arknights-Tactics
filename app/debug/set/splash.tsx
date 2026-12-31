import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { Banner, CardFace, Portrait, tint, TraitName } from "@/app/play/card";
import { COST_COLOR } from "@/app/play/palette";
import { cardCut, fitFrame } from "@/lib/frame";
import { labelOf } from "@/lib/game/forms";
import type { UnitDef } from "@/lib/game/set";
import type { Crop } from "@/lib/png";
import type { Pick, Splash } from "@/lib/splashes";
import { typing } from "./fields";

const API = "/api/debug/splashes";
const imageUrl = (source: string) => `${API}?source=${encodeURIComponent(source)}`;
const sameFrame = (a: Crop, b: Crop) => a.every((value, index) => value === b[index]);

/** The room shown around a painting, as a share of its size, so a frame can hang over the edge. */
const MARGIN = 0.05;

type Loaded = { url: string; image: HTMLImageElement | null };

/** An image once it has arrived. Null while it is on its way, "failed" if it never will. */
function useImage(url: string): HTMLImageElement | "failed" | null {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  useEffect(() => {
    const image = new Image();
    image.onload = () => setLoaded({ url, image });
    image.onerror = () => setLoaded({ url, image: null });
    image.src = url;
    return () => {
      image.onload = image.onerror = null;
    };
  }, [url]);
  return loaded?.url === url ? (loaded.image ?? "failed") : null;
}

/** The card art a frame would cut out of a painting, as the script does it. Empty until the painting arrives. */
function useFace(image: HTMLImageElement | "failed" | null, splash: Splash, [x, y, width]: Crop, across: number): string {
  return useMemo(() => {
    if (!image || image === "failed") return "";
    const canvas = document.createElement("canvas");
    const cut = cardCut([x, y, width]);
    const scale = across / cut.width;
    [canvas.width, canvas.height] = [across, Math.round(cut.height * scale)];
    const context = canvas.getContext("2d")!;
    context.imageSmoothingQuality = "high";
    context.drawImage(image, -cut.left * scale, -cut.top * scale, splash.size[0] * scale, splash.size[1] * scale);
    return canvas.toDataURL();
  }, [image, splash, x, y, width, across]);
}

/** The paintings of one unit, and the frame that is cut out of the one it uses. */
export function Splashes({ unit, list, pick, onPick }: { unit: UnitDef; list: Splash[]; pick: Pick | undefined; onPick: (pick: Pick) => void }) {
  /** The painting being looked at for each unit, and the frames moved since the last save. */
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [frames, setFrames] = useState<Record<string, Crop>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState({ id: "", text: "" });

  const { id } = unit;
  const splash = list.find(({ source }) => source === (chosen[id] ?? pick?.source)) ?? list[0];
  const frameOf = (entry: Splash) => frames[entry.source] ?? (pick && entry.source === pick.source ? pick.crop : entry.crop);
  const crop = splash && frameOf(splash);
  const inUse = !!pick && !!splash && splash.source === pick.source && sameFrame(crop, pick.crop);

  const choose = (source: string) => {
    setChosen((all) => ({ ...all, [id]: source }));
    setError({ id, text: "" });
  };
  const frame = (next: Crop) => setFrames((all) => ({ ...all, [splash.source]: fitFrame(splash.size, next) }));

  const save = async () => {
    if (!splash || inUse || saving) return;
    setSaving(true);
    setError({ id, text: "" });
    try {
      const response = await fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, source: splash.source, crop }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      onPick(result);
    } catch (problem) {
      setError({ id, text: problem instanceof Error ? problem.message : "The splash could not be saved. Try again." });
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || typing(event)) return;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        const next = list[list.indexOf(splash) + (event.key === "ArrowLeft" ? -1 : 1)];
        if (next) choose(next.source);
      } else if (event.key.toLowerCase() === "s" && !event.repeat) void save();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!splash) return <p className="nothing">There are no paintings of {unit.name}.</p>;
  return (
    <>
      <section className="choices" aria-label={`Splashes of ${unit.name}`} key={id}>
        <h1>{labelOf(unit)}</h1>
        {[...new Set(list.map(({ set }) => set))].map((set) => (
          <div key={set ?? ""}>
            {set ? <h2>{set}</h2> : null}
            <ul>
              {list.filter((entry) => entry.set === set).map((entry) => (
                <li key={entry.source}>
                  <Choice
                    unit={unit}
                    splash={entry}
                    crop={frameOf(entry)}
                    chosen={entry === splash}
                    inUse={entry.source === pick?.source}
                    onChoose={() => choose(entry.source)}
                  />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
      <Editor
        key={splash.source}
        unit={unit}
        splash={splash}
        crop={crop}
        onFrame={frame}
        actions={
          <>
            <button className="use" disabled={inUse || saving} onClick={save}>
              <kbd>S</kbd>{saving ? "Saving" : inUse ? "In use" : splash.source === pick?.source ? "Use this frame" : "Use this splash"}
            </button>
            {sameFrame(crop, splash.crop) ? null : <button className="reset" onClick={() => frame(splash.crop)}>Reset frame</button>}
            {error.id === id && error.text ? <p role="alert">{error.text}</p> : null}
          </>
        }
      />
    </>
  );
}

function Choice({ unit, splash, crop, chosen, inUse, onChoose }: {
  unit: UnitDef;
  splash: Splash;
  crop: Crop;
  chosen: boolean;
  inUse: boolean;
  onChoose: () => void;
}) {
  const tile = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (chosen) tile.current?.scrollIntoView({ block: "nearest" });
  }, [chosen]);
  const image = useImage(imageUrl(splash.small ?? splash.source));
  const face = useFace(image, splash, crop, 448);
  return (
    <button ref={tile} style={tint(COST_COLOR[unit.cost])} aria-pressed={chosen} onClick={onChoose}>
      <Portrait className="painting" unit={unit} face={face} />
      {inUse ? <b>In use</b> : null}
      <span>{image === "failed" ? "Could not be downloaded" : splash.name}</span>
    </button>
  );
}

function Editor({ unit, splash, crop, onFrame, actions }: {
  unit: UnitDef;
  splash: Splash;
  crop: Crop;
  onFrame: (crop: Crop) => void;
  actions: React.ReactNode;
}) {
  const small = useImage(imageUrl(splash.small ?? splash.source));
  const full = useImage(imageUrl(splash.source));
  const image = full && full !== "failed" ? full : small;
  const face = useFace(image, splash, crop, 640);
  const grip = useRef<{ resize: boolean; dx: number; dy: number } | null>(null);

  const [x, y, width] = crop;
  const [across, down] = splash.size;
  const [middle, centre] = [x + width / 2, y + width * 0.375];
  const share = (value: number, size: number) => `${((value / size + MARGIN) / (1 + 2 * MARGIN)) * 100}%`;
  const length = (value: number, size: number) => `${(value / size / (1 + 2 * MARGIN)) * 100}%`;
  const around = (cx: number, cy: number, wide: number) => onFrame([cx - wide / 2, cy - wide * 0.375, wide]);

  /** Where the pointer is, in pixels of the painting. */
  const at = (event: PointerEvent<HTMLElement>): [number, number] => {
    const box = event.currentTarget.getBoundingClientRect();
    return [
      (((event.clientX - box.left) / box.width) * (1 + 2 * MARGIN) - MARGIN) * across,
      (((event.clientY - box.top) / box.height) * (1 + 2 * MARGIN) - MARGIN) * down,
    ];
  };
  const press = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const [px, py] = at(event);
    const resize = (event.target as HTMLElement).tagName === "I";
    const inside = Math.abs(px - middle) < width / 2 && Math.abs(py - centre) < width * 0.375;
    grip.current = { resize, dx: inside ? middle - px : 0, dy: inside ? centre - py : 0 };
    if (!resize && !inside) around(px, py, width);
  };
  const move = (event: PointerEvent<HTMLElement>) => {
    if (!grip.current) return;
    const [px, py] = at(event);
    if (grip.current.resize) around(middle, centre, 2 * Math.max(Math.abs(px - middle), Math.abs(py - centre) / 0.75));
    else around(px + grip.current.dx, py + grip.current.dy, width);
  };
  const release = () => {
    grip.current = null;
  };

  return (
    <>
      <section className="easel" aria-label="Frame">
        <div
          style={{ aspectRatio: `${across} / ${down}` }}
          onPointerDown={press}
          onPointerMove={move}
          onPointerUp={release}
          onPointerCancel={release}
          onWheel={(event) => around(middle, centre, width * Math.exp(event.deltaY * 0.002))}
        >
          {image && image !== "failed" ? (
            // eslint-disable-next-line @next/next/no-img-element -- already loaded, and resized by the frame's own scale
            <img src={image.src} alt="" draggable={false} />
          ) : (
            <p>{image ? "This painting could not be downloaded." : "Loading"}</p>
          )}
          <span style={{ left: share(x, across), top: share(y, down), width: length(width, across), height: length(width * 0.75, down) }}><i /></span>
        </div>
      </section>
      <aside className="shown" aria-label="In the game" style={tint(COST_COLOR[unit.cost])}>
        <div className="card"><CardFace unit={unit} face={face} /></div>
        <div className="details"><Banner unit={unit} star={1} face={face}><ul className="tags">{unit.traits.map((id) => <li key={id}><TraitName id={id} /></li>)}</ul></Banner></div>
        {actions}
      </aside>
    </>
  );
}
