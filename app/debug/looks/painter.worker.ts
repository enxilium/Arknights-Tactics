// Recolours cards away from the page, which would stop while a slider moves.
import { dissect, grade, prepare, type Anatomy, type Canvas, type Look } from "@/lib/grade";

export type Wanted = { id: number; unit: string; anatomy: Anatomy; look: Look; /** The part to pick out from the rest. */ show?: string };
export type Painted = { id: number; image: ImageBitmap } | { id: number; problem: string };

type Sheet = { canvas: Canvas; masks: Map<string, Float32Array> };

/** Cards taken apart, the last used at the end. Each holds about 10 MB. */
const sheets = new Map<string, Promise<Sheet>>();
const KEEP = 6;

async function pixels(url: string): Promise<ImageData> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(await response.text());
  const image = await createImageBitmap(await response.blob());
  const context = new OffscreenCanvas(image.width, image.height).getContext("2d", { willReadFrequently: true })!;
  context.drawImage(image, 0, 0);
  return context.getImageData(0, 0, image.width, image.height);
}

async function open(unit: string, anatomy: Anatomy): Promise<Sheet> {
  const url = `${self.location.origin}/api/debug/looks?unit=${encodeURIComponent(unit)}`;
  const [card, figure] = await Promise.all([pixels(url), pixels(`${url}&figure`)]);
  const mask = new Uint8Array(card.width * card.height);
  for (let at = 0; at < mask.length; at++) mask[at] = figure.data[at * 4];
  const canvas = prepare({ width: card.width, height: card.height, rgba: card.data }, mask);
  return { canvas, masks: dissect(canvas, anatomy) };
}

function sheetOf(unit: string, anatomy: Anatomy): Promise<Sheet> {
  const sheet = sheets.get(unit) ?? open(unit, anatomy);
  sheets.delete(unit);
  sheets.set(unit, sheet);
  sheet.catch(() => sheets.delete(unit));
  if (sheets.size > KEEP) sheets.delete(sheets.keys().next().value!);
  return sheet;
}

/** Leaves the part as it is, and the rest dark and grey. */
function pickOut(rgba: Uint8ClampedArray, part: Float32Array): void {
  for (let at = 0; at < part.length; at++) {
    const grey = (rgba[at * 4] * 0.3 + rgba[at * 4 + 1] * 0.59 + rgba[at * 4 + 2] * 0.11) * 0.3;
    for (let c = 0; c < 3; c++) rgba[at * 4 + c] = grey + (rgba[at * 4 + c] - grey) * part[at];
  }
}

self.onmessage = async ({ data: { id, unit, anatomy, look, show } }: MessageEvent<Wanted>) => {
  const answer = (painted: Painted, moved: Transferable[] = []) => self.postMessage(painted, { transfer: moved });
  try {
    const { canvas, masks } = await sheetOf(unit, anatomy);
    const rgba = grade(canvas, masks, look);
    const part = show && masks.get(show);
    if (part) pickOut(rgba, part);
    const image = await createImageBitmap(new ImageData(rgba, canvas.width, canvas.height));
    answer({ id, image }, [image]);
  } catch (error) {
    answer({ id, problem: error instanceof Error ? error.message : String(error) });
  }
};
