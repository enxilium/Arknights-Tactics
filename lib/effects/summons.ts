// Takes the sprite of someone a skill calls, such as one of Ling's dragons, or of an enemy out of the game.
import type { Archive, Fields, Found, Library, Ref } from "../unity/bundle.ts";
import { systemTexture } from "../unity/system-texture.ts";
import { decodeTexture, encodePng } from "../unity/texture.ts";

export type SummonFiles = { skeleton: Buffer; atlas: Buffer; pages: { name: string; image: Buffer }[] };

const CLASS = { transform: 4, script: 114 };

/** The names and roots of everyone in one of the game's packs of summons or enemies. */
export function summonsIn(library: Library, archive: Archive): Map<string, string> {
  const found = new Map<string, string>();
  for (const [id, { classId }] of archive.objects) {
    if (classId !== CLASS.transform) continue;
    const place = library.get({ archive, id });
    if (place.m_Father.m_PathID !== "0") continue;
    const { m_Name: name } = library.get({ archive, id: place.m_GameObject.m_PathID });
    const [, short] = /^(?:token|enemy)_\d+_(\w+)$/.exec(name) ?? [];
    if (short) found.set(short, id);
  }
  return found;
}

/** `root` is a transform. Sprites seen from the front come first, as the game lists them. */
export function readSummon(library: Library, archive: Archive, root: string): SummonFiles {
  const follow = (from: Archive, ref: Ref): Found => {
    const found = library.follow(from, ref);
    if (!found) throw new Error("part of its sprite is missing");
    return found;
  };
  const sprite = (transform: Fields): Found | null => {
    const object = library.get(follow(archive, transform.m_GameObject));
    for (const { component } of object.m_Component) {
      const part = library.follow(archive, component);
      if (part?.classId !== CLASS.script) continue;
      const data = library.get(part);
      if (data.skeletonDataAsset && data.skeletonDataAsset.m_PathID !== "0") return follow(part.archive, data.skeletonDataAsset);
    }
    for (const child of transform.m_Children) {
      const place = library.follow(archive, child);
      const found = place && sprite(library.get(place));
      if (found) return found;
    }
    return null;
  };
  const place = sprite(library.get({ archive, id: root }));
  if (!place) throw new Error("it has no sprite");
  // An enemy's sprite is in another archive than the enemy.
  const read = (from: Found, ref: Ref) => {
    const found = follow(from.archive, ref);
    return { found, data: library.get(found) };
  };
  const asset = library.get(place);
  const atlasAsset = read(place, asset.atlasAssets[0]);
  const atlas = library.file(follow(atlasAsset.found.archive, atlasAsset.data.atlasFile));
  const names = [...atlas.toString("utf8").matchAll(/^\s*([^:/\\\r\n]+\.png)\s*$/gm)].map(([, name]) => name);
  // One material for each image, in the atlas' order.
  const { materials } = atlasAsset.data;
  if (!names.length || names.length !== materials.length) throw new Error("its atlas does not fit its images");
  const pages = names.map((name, index) => {
    const material = read(atlasAsset.found, materials[index]);
    const images = new Map<string, Ref>(material.data.m_SavedProperties.m_TexEnvs.map(({ first, second }: Fields) => [first, second.m_Texture]));
    const pixels = (ref: Ref) => {
      const { found, data: texture } = read(material.found, ref);
      const { m_Width: width, m_Height: height, m_TextureFormat: format } = texture;
      const bytes = texture["image data"].length ? texture["image data"] : library.resource(found.archive, texture.m_StreamData);
      if (!bytes) throw new Error("its image was not found");
      return { format, width, height, bytes };
    };
    return { name, image: solidify(pixels, images) };
  });
  return { skeleton: library.file(follow(place.archive, asset.skeletonJSON)), atlas, pages };
}

type Pixels = { format: number; width: number; height: number; bytes: Uint8Array };

/** One image as a file. How solid each pixel is may be an image of its own. */
function solidify(pixels: (ref: Ref) => Pixels, images: Map<string, Ref>): Buffer {
  const { format, width, height, bytes } = pixels(images.get("_MainTex")!);
  const solid = images.get("_AlphaTex");
  if (!solid || solid.m_PathID === "0") return systemTexture(format, width, height, bytes) ?? encodePng(width, height, decodeTexture(format, width, height, bytes));
  const rgba = decodeTexture(format, width, height, bytes);
  const own = pixels(solid);
  const mask = { ...own, rgba: decodeTexture(own.format, own.width, own.height, own.bytes) };
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const from = Math.floor((y * mask.height) / height) * mask.width + Math.floor((x * mask.width) / width);
      rgba[(y * width + x) * 4 + 3] = mask.rgba[from * 4];
    }
  return encodePng(width, height, rgba);
}
