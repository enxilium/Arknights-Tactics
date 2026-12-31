import { useState, type PointerEvent } from "react";
import { CardFace, tint } from "@/app/play/card";
import { COST_COLOR } from "@/app/play/palette";
import type { UnitDef } from "@/lib/game/set";
import type { Anatomy, Change, Glow, Look } from "@/lib/grade";
import { RANGE, type Direction } from "@/lib/looks";
import { entry } from "../set/fields";
import { Graded } from "./graded";

const SETTINGS: [keyof typeof RANGE, string][] = [
  ["amount", "Strength"],
  ["calm", "Evenness"],
  ["light", "Brightness"],
  ["contrast", "Contrast"],
  ["vivid", "Vividness"],
];
const GLOW: Glow = { at: [0.2, 0.2], reach: 0.4, color: "#ffe0b0", strength: 0.25 };
/** The section that places the light, which no part is named after. */
const LIGHT = "\0light";
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** One card, enlarged beside its original, and what is done to each of its parts. */
export function Adjust({ unit, anatomy, directions, from, look, base, painted, onPick, onLook }: {
  unit: UnitDef;
  anatomy: Anatomy;
  directions: Direction[];
  from: string;
  look: Look;
  /** The look before it was adjusted. */
  base: Look;
  painted: Look;
  onPick: (from: string) => void;
  onLook: (look: Look | null) => void;
}) {
  const [open, setOpen] = useState(anatomy.parts[0].name);
  const [show, setShow] = useState<string>();
  const [face, setFace] = useState("");

  const put = (next: Look) => onLook(same(next, base) ? null : next);
  const change = (name: string, next: Change | undefined) => put({ ...look, parts: entry(look.parts, name, next) });
  const shine = (glow: Glow | undefined) => put(entry(look, "glow", glow));

  const drag = (event: PointerEvent<HTMLElement>) => {
    if (open !== LIGHT || !look.glow || !(event.buttons & 1)) return;
    if (event.type === "pointerdown") event.currentTarget.setPointerCapture(event.pointerId);
    const box = event.currentTarget.getBoundingClientRect();
    const share = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * 100) / 100;
    shine({ ...look.glow, at: [share((event.clientX - box.left) / box.width), share((event.clientY - box.top) / box.height)] });
  };

  return (
    <div className="adjust">
      <div className="bench">
        <div className="sources" role="group" aria-label="Direction">
          {directions.map(({ id, name }) => <button key={id} aria-pressed={id === from} onClick={() => onPick(id)}>{name}</button>)}
        </div>
        <div className="pair">
          <figure>
            <Graded unit={unit.id} anatomy={anatomy} look={painted} />
            <figcaption>Original</figcaption>
          </figure>
          <figure data-placing={(open === LIGHT && !!look.glow) || undefined} onPointerDown={drag} onPointerMove={drag}>
            <Graded unit={unit.id} anatomy={anatomy} look={look} show={show} onDrawn={(canvas) => (show ? null : setFace(canvas.toDataURL("image/jpeg", 0.92)))} />
            {open === LIGHT && look.glow ? <i style={{ left: `${look.glow.at[0] * 100}%`, top: `${look.glow.at[1] * 100}%`, background: look.glow.color }} /> : null}
          </figure>
        </div>
        <div className="card" style={tint(COST_COLOR[unit.cost])}><CardFace unit={unit} face={face} /></div>
      </div>
      <aside aria-label="Parts">
        {[...anatomy.parts.map(({ name }) => name), "Skin"].map((name) => {
          const own = look.parts[name];
          return (
            <section key={name} onPointerEnter={() => setShow(undefined)}>
              <button className="part" aria-expanded={open === name} onClick={() => setOpen(name)} onPointerEnter={() => setShow(name)} onPointerLeave={() => setShow(undefined)}>
                {name}
                {own?.to ? <span className="colors" aria-hidden="true"><i style={{ background: own.to }} />{own.shade ? <i style={{ background: own.shade }} /> : null}</span> : null}
              </button>
              {open === name ? <Part value={own ?? {}} base={base.parts[name]} onChange={(next) => change(name, next)} /> : null}
            </section>
          );
        })}
        <section>
          <button className="part" aria-expanded={open === LIGHT} onClick={() => setOpen(LIGHT)}>
            Light
            {look.glow ? <span className="colors" aria-hidden="true"><i style={{ background: look.glow.color }} /></span> : null}
          </button>
          {open === LIGHT ? (
            look.glow ? (
              <div className="settings">
                <Color name="Color" value={look.glow.color} onChange={(color) => shine({ ...look.glow!, color })} />
                <Slider name="Strength" value={look.glow.strength} low={0} high={1} onChange={(strength) => shine({ ...look.glow!, strength })} />
                <Slider name="Size" value={look.glow.reach} low={0.05} high={1} onChange={(reach) => shine({ ...look.glow!, reach })} />
                <button className="undo" onClick={() => shine(undefined)}>Remove light</button>
              </div>
            ) : (
              <div className="settings"><button className="undo" onClick={() => shine(base.glow ?? GLOW)}>Add light</button></div>
            )
          ) : null}
        </section>
        {same(look, base) ? null : <button className="undo card-undo" onClick={() => onLook(null)}>Undo all changes to {unit.name}</button>}
      </aside>
    </div>
  );
}

function Part({ value, base, onChange }: { value: Change; base: Change | undefined; onChange: (value: Change | undefined) => void }) {
  return (
    <div className="settings">
      {/* A part that kept its colour starts at half strength, so that picking one shows at once. */}
      <Color name="Color" value={value.to} onChange={(to) => onChange({ amount: 0.5, ...value, to })} />
      <Color name="Shadows" value={value.shade ?? value.to} onChange={(shade) => onChange({ amount: 0.5, to: shade, ...value, shade })} />
      {SETTINGS.map(([key, name]) => (
        <Slider key={key} name={name} value={value[key] ?? 0} low={RANGE[key][0]} high={RANGE[key][1]} disabled={key === "amount" && !value.to} onChange={(next) => onChange({ ...value, [key]: next })} />
      ))}
      {same(value, base ?? {}) ? null : <button className="undo" onClick={() => onChange(base)}>Undo</button>}
    </div>
  );
}

function Color({ name, value, onChange }: { name: string; value: string | undefined; onChange: (value: string) => void }) {
  return (
    <label className="color">
      {name}
      <input type="color" value={value ?? "#808080"} data-none={!value || undefined} onChange={({ target }) => onChange(target.value)} />
    </label>
  );
}

function Slider({ name, value, low, high, disabled, onChange }: { name: string; value: number; low: number; high: number; disabled?: boolean; onChange: (value: number) => void }) {
  const share = (at: number) => ((at - low) / (high - low)) * 100;
  const zero = share(Math.max(low, 0));
  const [left, right] = [Math.min(zero, share(value)), Math.max(zero, share(value))];
  return (
    <label className="slider">
      {name}
      <output>{Math.round(value * 100)}</output>
      <input
        type="range" min={low} max={high} step={0.01} value={value} disabled={disabled}
        style={{ "--fill": `linear-gradient(90deg, transparent ${left}%, var(--act) ${left}% ${right}%, transparent ${right}%)` } as React.CSSProperties}
        onChange={({ target }) => onChange(Number(target.value))}
      />
    </label>
  );
}
