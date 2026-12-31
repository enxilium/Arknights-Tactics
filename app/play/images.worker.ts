// Reads images away from the page, which would stop for as long as a large one takes.

export type Wanted = { id: number; url: string; kind: "sprite" | "effect" };
export type Found = { id: number; image: ImageBitmap } | { id: number; problem: string };

/**
 * Sources of sprites disagree on whether colour is already multiplied by transparency.
 * If it is, no colour channel can exceed the alpha of its pixel.
 */
async function sprite(blob: Blob): Promise<ImageBitmap> {
  const raw = await createImageBitmap(blob, { premultiplyAlpha: "none" });
  const context = new OffscreenCanvas(raw.width, raw.height).getContext("2d", { willReadFrequently: true })!;
  context.drawImage(raw, 0, 0);
  const { data } = context.getImageData(0, 0, raw.width, raw.height);
  let edges = 0;
  let brighter = 0;
  for (let index = 0; index < data.length; index += 4 * 3) {
    const alpha = data[index + 3];
    if (alpha < 40 || alpha > 210) continue;
    edges++;
    if (Math.max(data[index], data[index + 1], data[index + 2]) > alpha + 16) brighter++;
  }
  if (edges < 20 || brighter / edges < 0.03) return raw;
  raw.close();
  return createImageBitmap(blob, { premultiplyAlpha: "premultiply" });
}

self.onmessage = async ({ data: { id, url, kind } }: MessageEvent<Wanted>) => {
  const answer = (found: Found, moved: Transferable[] = []) => self.postMessage(found, { transfer: moved });
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url} (HTTP ${response.status})`);
    const blob = await response.blob();
    // Effects count an image's rows from the bottom.
    const image = await (kind === "sprite" ? sprite(blob) : createImageBitmap(blob, { imageOrientation: "flipY", premultiplyAlpha: "none" }));
    answer({ id, image }, [image]);
  } catch (error) {
    answer({ id, problem: error instanceof Error ? error.message : String(error) });
  }
};
