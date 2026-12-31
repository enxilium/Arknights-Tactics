// Reads Unity asset bundles (the .ab files of an Arknights install) into plain
// objects. Only what the effect importer needs is here, and nothing is written.

/** Objects are read through the field lists stored in the file, so any class works. */
/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
export type Fields = any;
export type Ref = { m_FileID: number; m_PathID: string };
type Field = { depth: number; type: string; name: string; aligned: boolean; children: Field[] };
type Entry = { classId: number; type: Field | null; start: number };
export type Archive = {
  /** Name other archives use to point at this one, in lower case. */
  name: string;
  bytes: Buffer;
  /** Other archives this one points at. A reference's file 1 is the first of these. */
  links: string[];
  objects: Map<string, Entry>;
  /** Bytes kept beside it, such as texture pixels. */
  resources: Map<string, Buffer>;
};
export type Bundle = { archives: Archive[]; resources: Map<string, Buffer> };
export type Found = { archive: Archive; id: string; classId: number };

/**
 * Unpacks one LZ4 block. Arknights writes its own variant, with the two halves of
 * each token swapped and match distances stored high byte first.
 */
export function unpackLz4(source: Uint8Array, size: number, swapped = false): Buffer {
  const out = Buffer.alloc(size);
  let from = 0;
  let to = 0;
  const long = (length: number) => {
    if (length < 15) return length;
    for (;;) {
      const more = source[from++];
      length += more;
      if (more !== 255) return length;
    }
  };
  while (from < source.length) {
    const token = source[from++];
    const literals = long(swapped ? token & 15 : token >> 4);
    if (to + literals > size) throw new Error("Compressed block is damaged");
    out.set(source.subarray(from, from + literals), to);
    from += literals;
    to += literals;
    if (from >= source.length || to >= size) break;
    const [first, second] = [source[from], source[from + 1]];
    const distance = swapped ? (first << 8) | second : first | (second << 8);
    from += 2;
    const end = to + long(swapped ? token >> 4 : token & 15) + 4;
    if (!distance || distance > to || end > size) throw new Error("Compressed block is damaged");
    // Copies may overlap what they are writing, so this goes byte by byte.
    for (; to < end; to++) out[to] = out[to - distance];
  }
  if (to !== size) throw new Error("Compressed block is damaged");
  return out;
}

class Reader {
  at = 0;
  bytes: Buffer;
  little: boolean;

  constructor(bytes: Buffer, little = false) {
    this.bytes = bytes;
    this.little = little;
  }

  private skip(count: number): number {
    const start = this.at;
    this.at += count;
    return start;
  }
  u8 = () => this.bytes.readUInt8(this.skip(1));
  u16 = () => (this.little ? this.bytes.readUInt16LE(this.skip(2)) : this.bytes.readUInt16BE(this.skip(2)));
  i16 = () => (this.little ? this.bytes.readInt16LE(this.skip(2)) : this.bytes.readInt16BE(this.skip(2)));
  u32 = () => (this.little ? this.bytes.readUInt32LE(this.skip(4)) : this.bytes.readUInt32BE(this.skip(4)));
  i32 = () => (this.little ? this.bytes.readInt32LE(this.skip(4)) : this.bytes.readInt32BE(this.skip(4)));
  i64 = () => (this.little ? this.bytes.readBigInt64LE(this.skip(8)) : this.bytes.readBigInt64BE(this.skip(8)));
  f32 = () => (this.little ? this.bytes.readFloatLE(this.skip(4)) : this.bytes.readFloatBE(this.skip(4)));
  f64 = () => (this.little ? this.bytes.readDoubleLE(this.skip(8)) : this.bytes.readDoubleBE(this.skip(8)));
  take = (count: number) => {
    const start = this.skip(count);
    return this.bytes.subarray(start, start + count);
  };
  text = () => {
    const end = this.bytes.indexOf(0, this.at);
    const value = this.bytes.toString("utf8", this.at, end);
    this.at = end + 1;
    return value;
  };
  align = (step = 4, base = 0) => {
    this.at = base + Math.ceil((this.at - base) / step) * step;
  };
}

function unpack(bytes: Buffer, size: number, kind: number): Buffer {
  if (kind === 0) return bytes;
  if (kind === 2 || kind === 3) return unpackLz4(bytes, size);
  if (kind === 4) return unpackLz4(bytes, size, true);
  throw new Error(`Compression ${kind} is not supported`);
}

export function openBundle(bytes: Buffer): Bundle {
  const file = new Reader(bytes);
  if (file.text() !== "UnityFS") throw new Error("Not a Unity bundle");
  const version = file.u32();
  file.text();
  file.text();
  file.i64();
  const packed = file.u32();
  const size = file.u32();
  const flags = file.u32();
  if (version >= 7) file.align(16);
  if (flags & 0x80) throw new Error("This bundle layout is not supported");
  const info = new Reader(unpack(file.take(packed), size, flags & 63));
  if (flags & 0x200) file.align(16);
  info.take(16);
  const blocks = Array.from({ length: info.u32() }, () => ({ size: info.u32(), packed: info.u32(), flags: info.u16() }));
  const data = Buffer.concat(blocks.map((block) => unpack(file.take(block.packed), block.size, block.flags & 63)));
  const bundle: Bundle = { archives: [], resources: new Map() };
  for (let count = info.u32(); count > 0; count--) {
    const start = Number(info.i64());
    const part = data.subarray(start, start + Number(info.i64()));
    info.u32();
    const name = info.text();
    if (/\.res(S|ource)$/.test(name)) bundle.resources.set(name.toLowerCase(), part);
    else bundle.archives.push(openArchive(name, part, bundle.resources));
  }
  return bundle;
}

/** Unity leaves common names out of its files and points into this list instead. */
const SHARED_NAMES = new Map<number, string>();
{
  const names =
    "AABB|AnimationClip|AnimationCurve|AnimationState|Array|Base|BitField|bitset|bool|char|ColorRGBA|Component|data|deque|double|dynamic_array|FastPropertyName|first|float|Font|GameObject|Generic Mono|GradientNEW|GUID|GUIStyle|int|list|long long|map|Matrix4x4f|MdFour|MonoBehaviour|MonoScript|m_ByteSize|m_Curve|m_EditorClassIdentifier|m_EditorHideFlags|m_Enabled|m_ExtensionPtr|m_GameObject|m_Index|m_IsArray|m_IsStatic|m_MetaFlag|m_Name|m_ObjectHideFlags|m_PrefabInternal|m_PrefabParentObject|m_Script|m_StaticEditorFlags|m_Type|m_Version|Object|pair|PPtr<Component>|PPtr<GameObject>|PPtr<Material>|PPtr<MonoBehaviour>|PPtr<MonoScript>|PPtr<Object>|PPtr<Prefab>|PPtr<Sprite>|PPtr<TextAsset>|PPtr<Texture>|PPtr<Texture2D>|PPtr<Transform>|Prefab|Quaternionf|Rectf|RectInt|RectOffset|second|set|short|size|SInt16|SInt32|SInt64|SInt8|staticvector|string|TextAsset|TextMesh|Texture|Texture2D|Transform|TypelessData|UInt16|UInt32|UInt64|UInt8|unsigned int|unsigned long long|unsigned short|vector|Vector2f|Vector3f|Vector4f|m_ScriptingClassIdentifier|Gradient|Type*|int2_storage|int3_storage|BoundsInt|m_CorrespondingSourceObject|m_PrefabInstance|m_PrefabAsset|FileSize|Hash128";
  let at = 0;
  for (const name of names.split("|")) {
    SHARED_NAMES.set(at, name);
    at += name.length + 1;
  }
}

function readType(file: Reader): Field | null {
  const count = file.i32();
  const textSize = file.i32();
  const rows = Array.from({ length: count }, () => {
    file.u16();
    const depth = file.u8();
    file.u8();
    const row = { depth, type: file.u32(), name: file.u32(), aligned: false };
    file.take(8);
    row.aligned = (file.i32() & 0x4000) !== 0;
    file.take(8);
    return row;
  });
  const text = file.take(textSize);
  const word = (at: number) =>
    at >= 0x80000000 ? (SHARED_NAMES.get(at - 0x80000000) ?? "") : text.toString("utf8", at, text.indexOf(0, at));
  const path: Field[] = [];
  for (const row of rows) {
    const field: Field = { ...row, type: word(row.type), name: word(row.name), children: [] };
    path.length = row.depth;
    path.at(-1)?.children.push(field);
    path.push(field);
  }
  return path[0] ?? null;
}

/** Opens an archive as it is, such as the .assets files beside a game's bundles. */
export function openArchive(name: string, bytes: Buffer, resources: Archive["resources"] = new Map()): Archive {
  const file = new Reader(bytes);
  file.take(8);
  const version = file.u32();
  if (version < 22) throw new Error(`Archive version ${version} is not supported`);
  file.take(4);
  const big = file.u8();
  file.take(3 + 4 + 8);
  const start = Number(file.i64());
  file.take(8);
  file.little = !big;
  file.text();
  file.i32();
  const described = file.u8() !== 0;
  const types = Array.from({ length: file.i32() }, () => {
    const classId = file.i32();
    file.take(3);
    if (classId === 114) file.take(16);
    file.take(16);
    const type = described ? readType(file) : null;
    if (described) file.take(4 * file.i32());
    return { classId, type };
  });
  const objects: Archive["objects"] = new Map();
  for (let count = file.i32(); count > 0; count--) {
    file.align();
    const id = String(file.i64());
    const at = start + Number(file.i64());
    file.u32();
    objects.set(id, { ...types[file.i32()], start: at });
  }
  for (let count = file.i32(); count > 0; count--) {
    file.i32();
    file.align();
    file.i64();
  }
  const links = Array.from({ length: file.i32() }, () => {
    file.text();
    file.take(20);
    return file.text().split("/").pop()!.toLowerCase();
  });
  return { name: name.toLowerCase(), bytes, links, objects, resources };
}

const NUMBERS: Record<string, "u8" | "u16" | "i16" | "u32" | "i32" | "i64" | "f32" | "f64" | "bool" | "i8"> = {
  bool: "bool", char: "i8", SInt8: "i8", UInt8: "u8", SInt16: "i16", short: "i16", UInt16: "u16",
  "unsigned short": "u16", int: "i32", SInt32: "i32", "unsigned int": "u32", UInt32: "u32", "Type*": "u32",
  "long long": "i64", SInt64: "i64", UInt64: "i64", "unsigned long long": "i64", FileSize: "i64",
  float: "f32", double: "f64",
};

function readField(file: Reader, field: Field, base: number): Fields {
  const number = NUMBERS[field.type];
  let value: Fields;
  if (number === "bool") value = file.u8() !== 0;
  else if (number === "i8") value = (file.u8() << 24) >> 24;
  // Ids do not fit in a number, so whole 64-bit values stay as text.
  else if (number === "i64") value = String(file.i64());
  else if (number) value = file[number]();
  else if (field.type === "string") {
    value = file.take(file.i32()).toString("utf8");
    file.align(4, base);
  } else if (field.type === "TypelessData") {
    value = file.take(file.i32());
    file.align(4, base);
  } else if (field.children[0]?.type === "Array") {
    const [array] = field.children;
    const [, item] = array.children;
    const count = file.i32();
    value =
      item.type === "UInt8" || item.type === "char"
        ? file.take(count)
        : Array.from({ length: count }, () => readField(file, item, base));
    if (array.aligned) file.align(4, base);
  } else {
    value = {};
    for (const child of field.children) value[child.name] = readField(file, child, base);
  }
  if (field.aligned) file.align(4, base);
  return value;
}

/** Objects of this class each have fields of their own. */
const SCRIPT = 114;

/** Every opened archive, and the way to follow a reference from one to another. */
export class Library {
  private archives = new Map<string, Archive[]>();
  private read = new Map<Entry, Fields>();
  /** The field list of each of Unity's own classes, for archives that leave them out. */
  private known = new Map<number, Field>();

  /**
   * Versions of one archive share a name. The first one opened that has an object
   * provides it, so add updates before originals.
   */
  add(bundle: Bundle): Archive[] {
    for (const archive of bundle.archives) {
      this.archives.set(archive.name, [...(this.archives.get(archive.name) ?? []), archive]);
      for (const { classId, type } of archive.objects.values()) if (type && classId !== SCRIPT) this.known.set(classId, type);
    }
    return bundle.archives;
  }

  /** Null when the reference is empty or points at something that is not open. */
  follow(archive: Archive, ref: Ref): Found | null {
    if (ref.m_PathID === "0") return null;
    const owners = ref.m_FileID ? (this.archives.get(archive.links[ref.m_FileID - 1]) ?? []) : [archive];
    const owner = owners.find(({ objects }) => objects.has(ref.m_PathID));
    return owner ? { archive: owner, id: ref.m_PathID, classId: owner.objects.get(ref.m_PathID)!.classId } : null;
  }

  get({ archive, id }: Pick<Found, "archive" | "id">): Fields {
    const entry = archive.objects.get(id);
    const type = entry?.type ?? this.known.get(entry?.classId ?? SCRIPT);
    if (!entry || !type) throw new Error("This object has no field list");
    let value = this.read.get(entry);
    if (!value) {
      const file = new Reader(archive.bytes, true);
      file.at = entry.start;
      this.read.set(entry, (value = readField(file, type, entry.start)));
    }
    return value;
  }

  /** The contents of a text file, which may not be text at all. */
  file({ archive, id }: Pick<Found, "archive" | "id">): Buffer {
    const entry = archive.objects.get(id);
    if (!entry) throw new Error("This file is not here");
    const reader = new Reader(archive.bytes, true);
    reader.at = entry.start;
    reader.take(reader.i32());
    reader.align(4, entry.start);
    return reader.take(reader.i32());
  }

  /** Bytes an object keeps outside its archive, such as texture pixels. */
  resource({ resources }: Archive, stream: { path: string; offset: string | number; size: number }): Buffer | null {
    const bytes = resources.get(stream.path.split("/").pop()!.toLowerCase());
    return bytes?.subarray(Number(stream.offset), Number(stream.offset) + stream.size) ?? null;
  }
}
