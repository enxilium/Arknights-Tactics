import { itemUrl } from "@/lib/art";
import { component, emblemOf, type Item } from "@/lib/game/items";
import { COLOR } from "./palette";
import { faceOf, paintFace } from "./tiles";

/** Images that load on first use and may not have been downloaded. */
export type Picture = { image: HTMLImageElement; state: "loading" | "ready" | "missing" };

const TILE_SIZE = 96;

/** A symbol's shape in one colour. */
function stencil(image: HTMLImageElement, width: number, height: number, color: string = COLOR.ink): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [Math.ceil(width), Math.ceil(height)];
  const context = canvas.getContext("2d")!;
  context.drawImage(image, 0, 0, width, height);
  context.globalCompositeOperation = "source-in";
  context.fillStyle = color;
  context.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

export class Pictures {
  private known = new Map<string, Picture>();
  private tiles = new Map<string, HTMLCanvasElement>();
  private objects = new Map<string, { image: HTMLCanvasElement; white: HTMLCanvasElement }>();

  get(url: string): Picture {
    let picture = this.known.get(url);
    if (!picture) {
      const made: Picture = { image: new Image(), state: "loading" };
      made.image.onload = () => (made.state = "ready");
      made.image.onerror = () => (made.state = "missing");
      made.image.src = url;
      this.known.set(url, (picture = made));
    }
    return picture;
  }

  /** A symbol in one colour. Null until it has loaded. */
  symbol(url: string, color: string): HTMLCanvasElement | null {
    const key = `${url} ${color}`;
    const made = this.tiles.get(key);
    if (made) return made;
    const { image, state } = this.get(url);
    if (state !== "ready") return null;
    // A drawing may not say how large it is.
    const [wide, tall] = [image.naturalWidth || 1, image.naturalHeight || 1];
    const scale = TILE_SIZE / Math.max(wide, tall);
    const canvas = stencil(image, wide * scale, tall * scale, color);
    this.tiles.set(key, canvas);
    return canvas;
  }

  /** A picture's shape in one colour, as large as the picture. Null until that has loaded. */
  shape(url: string, color: string): HTMLCanvasElement | null {
    const key = `${url} ${color} whole`;
    const made = this.tiles.get(key);
    if (made) return made;
    const { image, state } = this.get(url);
    if (state !== "ready") return null;
    const canvas = stencil(image, image.naturalWidth, image.naturalHeight, color);
    this.tiles.set(key, canvas);
    return canvas;
  }

  /** An item without a backdrop, unless it is a module, and only its shape in white. Null until it has loaded. */
  object(item: Item): { image: HTMLCanvasElement; white: HTMLCanvasElement } | null {
    const key = item.parts.join("+");
    const made = this.objects.get(key);
    if (made) return made;
    // Modules are painted, so there is no picture to wait for.
    const art = faceOf(item.parts) ? null : this.get(itemUrl(item.parts[0]));
    if (art?.state === "loading") return null;
    // Without art it goes as it lies on the item bench.
    const drawn = art?.state === "ready" ? art.image : this.tile(item);
    const image = document.createElement("canvas");
    image.width = image.height = TILE_SIZE;
    const [wide, tall] = [drawn.width || 1, drawn.height || 1];
    const scale = TILE_SIZE / Math.max(wide, tall);
    const shape = emblemOf(item) && art?.state === "ready" ? stencil(art.image, wide * scale, tall * scale, COLOR.paper) : drawn;
    image.getContext("2d")!.drawImage(shape, (TILE_SIZE - wide * scale) / 2, (TILE_SIZE - tall * scale) / 2, wide * scale, tall * scale);
    const white = document.createElement("canvas");
    white.width = white.height = TILE_SIZE;
    const context = white.getContext("2d")!;
    context.drawImage(image, 0, 0);
    context.globalCompositeOperation = "source-in";
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, TILE_SIZE, TILE_SIZE);
    const object = { image, white };
    this.objects.set(key, object);
    return object;
  }

  /** An item as `ItemTile` shows it, standing still. */
  tile({ parts }: Item): HTMLCanvasElement {
    const key = parts.join("+");
    const made = this.tiles.get(key);
    if (made) return made;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = TILE_SIZE;
    const context = canvas.getContext("2d")!;
    const face = faceOf(parts);
    if (face) {
      // On the board it is too small for the marks at its foot.
      paintFace(context, face, TILE_SIZE, null, 0);
      this.tiles.set(key, canvas);
      return canvas;
    }
    const { hue } = component(parts[0]);
    const middle = TILE_SIZE / 2;
    const emblem = emblemOf({ parts });
    context.fillStyle = emblem ? hue : COLOR.night;
    context.fillRect(0, 0, TILE_SIZE, TILE_SIZE);
    const light = emblem
      ? context.createRadialGradient(middle, middle, 0, middle, middle, middle * Math.SQRT2 * 0.8)
      : context.createLinearGradient(0, 0, 0, TILE_SIZE);
    light.addColorStop(emblem ? 0 : 0.1, emblem ? COLOR.paper : `${hue}33`);
    light.addColorStop(1, emblem ? `${hue}00` : `${hue}d9`);
    context.fillStyle = light;
    context.fillRect(0, 0, TILE_SIZE, TILE_SIZE);

    const { image, state } = this.get(itemUrl(parts[0]));
    const room = TILE_SIZE * (emblem ? 0.78 : 0.92);
    if (state === "missing") {
      context.fillStyle = hue;
      context.fillRect(middle - room / 4, middle - room / 4, room / 2, room / 2);
    } else if (state === "ready") {
      const scale = room / Math.max(image.naturalWidth, image.naturalHeight);
      const [width, height] = [image.naturalWidth * scale, image.naturalHeight * scale];
      const shape = emblem ? stencil(image, width, height) : image;
      // A pale edge keeps dark objects clear of their backdrop.
      if (!emblem) [context.shadowColor, context.shadowBlur] = ["#ffffffb0", 6];
      context.drawImage(shape, middle - width / 2, middle - height / 2, width, height);
    }
    if (state !== "loading") this.tiles.set(key, canvas);
    return canvas;
  }
}
