// Loads battle effects and draws them between the sprites, on the same canvas.
import { BUILTIN, PAINTED } from "@/lib/effects/builtin";
import type { EffectData, EffectPack, Material, Quad, Texture } from "@/lib/effects/data";
import { loadImage } from "./images";
import { Playing, type Look, type Pose, type Sink } from "@/lib/effects/simulate";

const FOLDER = "/set/effects";
/** Particles on the board before basic attacks stop adding more. */
const CROWDED = 2500;
/** Position, image place, colour, and the numbers particles hand to their material. */
const WIDTH = 16;

const VERTEX = `#version 300 es
  in vec2 a_at;
  in vec2 a_place;
  in vec4 a_color;
  in vec4 a_slide;
  in vec4 a_own;
  uniform vec2 u_size;
  uniform vec4 u_main;
  uniform vec4 u_mask;
  uniform vec4 u_over;
  uniform vec4 u_wave;
  out vec2 v_main;
  out vec2 v_mask;
  out vec2 v_over;
  out vec2 v_wave;
  out vec2 v_own;
  out vec4 v_color;
  void main() {
    gl_Position = vec4(a_at.x / u_size.x * 2.0 - 1.0, 1.0 - a_at.y / u_size.y * 2.0, 0.0, 1.0);
    v_main = a_place * u_main.xy + u_main.zw + a_slide.xy;
    v_mask = a_place * u_mask.xy + u_mask.zw + a_slide.zw;
    v_over = a_place * u_over.xy + u_over.zw;
    v_wave = a_place * u_wave.xy + u_wave.zw + a_own.zw;
    v_own = a_own.xy;
    v_color = a_color;
  }
`;

/**
 * The game's own particle shaders, folded into one. Colours count double there, so
 * half grey is unchanged. Light adds to the picture without covering it.
 */
const FRAGMENT = `#version 300 es
  precision highp float;
  in vec2 v_main;
  in vec2 v_mask;
  in vec2 v_over;
  in vec2 v_wave;
  in vec2 v_own;
  in vec4 v_color;
  uniform sampler2D u_image;
  uniform sampler2D u_hole;
  uniform sampler2D u_second;
  uniform sampler2D u_ripple;
  uniform vec4 u_tint;
  uniform int u_channel;
  /** 0 has no mask, 1 dissolves by amount and 2 by how far the particle has faded. */
  uniform int u_dissolve;
  uniform float u_amount;
  uniform float u_border;
  uniform float u_additive;
  uniform float u_bright;
  uniform int u_holepart;
  /** Particles' own second number changes the border instead of the ripple. */
  uniform bool u_widens;
  /** The second image: 0 has none, 1 colours and 2 says where it ripples. */
  uniform int u_overlaid;
  uniform int u_overpart;
  uniform bool u_rippled;
  uniform int u_ripplepart;
  uniform vec2 u_by;
  /** How much of the ripple moves the image, and how much its mask. */
  uniform vec2 u_moves;
  out vec4 color;
  void main() {
    vec2 push = vec2(0.0);
    if (u_rippled) push = (u_by + v_own.y) * texture(u_ripple, v_wave)[u_ripplepart];
    if (u_overlaid == 2) push *= texture(u_second, v_over).rg;
    vec4 texel = texture(u_image, v_main + push * u_moves.x);
    if (u_channel > 0) texel = vec4(texel[u_channel - 1]);
    if (u_overlaid == 1) {
      vec4 second = texture(u_second, v_over);
      texel *= u_overpart > 0 ? vec4(second[u_overpart - 1]) : second;
    }
    float kept = 1.0;
    if (u_dissolve > 0) {
      float hole = texture(u_hole, v_mask + push * u_moves.y)[u_holepart];
      float amount = u_amount + v_own.x;
      float border = u_widens ? clamp(u_border + v_own.y, 0.001, 1.0) : u_border;
      if (u_dissolve == 2) kept = (hole - 1.0 + v_color.a + v_color.a * border) / border;
      else kept = (hole - amount + (amount > 0.001 ? 0.0 : border)) / border;
      kept = clamp(kept, 0.0, 1.0);
    }
    vec3 light = u_dissolve == 2 ? texel.rgb * v_color.rgb * 2.0 : texel.rgb * v_color.rgb * u_tint.rgb * 2.0;
    float alpha = clamp(kept * texel.a * u_tint.a * (u_dissolve == 2 ? 1.0 : 2.0 * v_color.a), 0.0, 1.0);
    vec3 shone = u_bright > 0.5 ? clamp(light * alpha * 2.0, 0.0, 1.0) : clamp(light, 0.0, 1.0) * alpha;
    color = vec4(shone, alpha * (1.0 - u_additive));
  }
`;

const AT = { x: 0, y: 0 };

type Picture = { texture: WebGLTexture; ready: boolean };
type Run = { material: Material; look: Look; textures: Texture[]; from: number; count: number };
export type Shown = { playing: Playing; tint: Quad | null };
/** Turns a place on the board, in tiles, into pixels, which it writes to `out`. */
export type Lens = (x: number, y: number, z: number, out: { x: number; y: number }) => void;

export class EffectRenderer {
  private gl: WebGL2RenderingContext;
  private program: WebGLProgram;
  private spots: Record<string, WebGLUniformLocation | null> = {};
  /** What the shader was last given. */
  private values = new Map<string, readonly number[]>();
  private buffer: WebGLBuffer;
  private layout: WebGLVertexArrayObject;
  /** Stands in for images a material leaves out. */
  private white: WebGLTexture;
  private pictures = new Map<string, Picture>();
  private packs = new Map<string, EffectPack | "loading" | "missing">();
  private imported: Promise<string[]> | null = null;
  private vertices = new Float32Array(WIDTH * 6000);
  private used = 0;
  private runs: Run[] = [];
  private shown: Shown[] = [];
  private seed = 1;

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    const part = (kind: number, source: string) => {
      const shader = gl.createShader(kind)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      return shader;
    };
    this.program = gl.createProgram()!;
    gl.attachShader(this.program, part(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(this.program, part(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(this.program);
    if (!gl.getProgramParameter(this.program, gl.LINK_STATUS))
      throw new Error(`Effects cannot be drawn: ${gl.getProgramInfoLog(this.program)}`);
    for (const name of [
      "size", "main", "mask", "over", "wave", "image", "hole", "second", "ripple", "tint", "channel", "dissolve", "amount", "border",
      "additive", "bright", "holepart", "widens", "overlaid", "overpart", "rippled", "ripplepart", "by", "moves",
    ])
      this.spots[name] = gl.getUniformLocation(this.program, `u_${name}`);
    this.buffer = gl.createBuffer()!;
    this.layout = gl.createVertexArray()!;
    gl.bindVertexArray(this.layout);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    let offset = 0;
    for (const [name, size] of [["a_at", 2], ["a_place", 2], ["a_color", 4], ["a_slide", 4], ["a_own", 4]] as const) {
      const spot = gl.getAttribLocation(this.program, name);
      gl.enableVertexAttribArray(spot);
      gl.vertexAttribPointer(spot, size, gl.FLOAT, false, WIDTH * 4, offset * 4);
      offset += size;
    }
    gl.bindVertexArray(null);
    for (const texture of BUILTIN.textures) this.picture(texture);
    this.white = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.white);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  // ---- Loading ------------------------------------------------------------

  /** Asks for a unit's imported effects. Null until loaded, or if there are none. */
  pack(unit: string): EffectPack | null {
    const known = this.packs.get(unit);
    if (known) return typeof known === "string" ? null : known;
    this.packs.set(unit, "loading");
    // The list says which units were imported, so the rest are never asked for.
    this.imported ??= fetch(`${FOLDER}/index.json`)
      .then((response) => (response.ok ? response.json() : []))
      .catch(() => []);
    this.imported
      .then(async (units) => {
        if (!units.includes(unit)) return "missing" as const;
        const response = await fetch(`${FOLDER}/${unit}.json`);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const pack: EffectPack = await response.json();
        for (const texture of pack.textures) this.picture(texture);
        return pack;
      })
      .catch((error) => {
        console.warn(`Effects for ${unit} could not be loaded`, error);
        return "missing" as const;
      })
      .then((pack) => this.packs.set(unit, pack));
    return null;
  }

  private picture({ file, clamp }: Texture): Picture {
    const key = `${file}${clamp ? "|clamp" : ""}`;
    const known = this.pictures.get(key);
    if (known) return known;
    const { gl } = this;
    const picture: Picture = { texture: gl.createTexture()!, ready: false };
    this.pictures.set(key, picture);
    const painted = file.startsWith("painted:");
    const fill = (image: TexImageSource) => {
      if (gl.isContextLost()) return;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, picture.texture);
      // Rows go in bottom first, as the effects count them. Loaded images come that way round.
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, painted);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.generateMipmap(gl.TEXTURE_2D);
      const edge = clamp ? gl.CLAMP_TO_EDGE : gl.REPEAT;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, edge);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, edge);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.bindTexture(gl.TEXTURE_2D, null);
      picture.ready = true;
    };
    if (painted) fill(paint(file.slice(8) as (typeof PAINTED)[number]));
    else
      loadImage(`${FOLDER}/${file}`, "effect")
        .then((image) => {
          fill(image);
          image.close();
        })
        .catch(() => console.warn(`The effect image ${file} could not be loaded`));
    return picture;
  }

  // ---- Playing ------------------------------------------------------------

  /** Starts an effect. Minor ones are left out when the board is already full. */
  play(pack: EffectPack, effect: EffectData, pose: Pose, options: { tint?: Quad; minor?: boolean } = {}): Playing | null {
    if (options.minor && this.particles > CROWDED) return null;
    const playing = new Playing(pack, effect, pose, this.seed++);
    this.shown.push({ playing, tint: options.tint ?? null });
    return playing;
  }

  get particles(): number {
    return this.shown.reduce((total, { playing }) => total + playing.particles, 0);
  }

  update(delta: number): void {
    for (const { playing } of this.shown) playing.update(delta);
    this.shown = this.shown.filter(({ playing }) => !playing.done);
  }

  clear(): void {
    this.shown = [];
  }

  // ---- Drawing ------------------------------------------------------------

  /** Effects whose place on the board is between two values of Y. */
  between(from: number, to: number): Shown[] {
    return this.shown.filter(({ playing }) => playing.y >= from && playing.y < to);
  }

  /** Hands a value to the shader, unless it has it already. Most layers share most of them. */
  private set(name: string, value: number | readonly number[]): void {
    const list = typeof value === "number" ? [value] : value;
    const had = this.values.get(name);
    if (had && list.every((one, index) => had[index] === one)) return;
    this.values.set(name, [...list]);
    const spot = this.spots[name];
    if (list.length === 1) this.gl.uniform1f(spot, list[0]);
    else if (list.length === 2) this.gl.uniform2f(spot, list[0], list[1]);
    else this.gl.uniform4f(spot, list[0], list[1], list[2], list[3]);
  }

  /** The same for a whole number, a switch or an image. */
  private whole(name: string, value: number): void {
    if (this.values.get(name)?.[0] === value) return;
    this.values.set(name, [value]);
    this.gl.uniform1i(this.spots[name], value);
  }

  draw(list: Shown[], under: boolean, width: number, height: number, lens: Lens): void {
    this.used = 0;
    this.runs = [];
    for (const { playing, tint } of list) {
      const [red, green, blue, alpha] = tint ?? [1, 1, 1, 1];
      const sink: Sink = {
        use: (material, look) => {
          const textures = playing.pack.textures;
          this.runs.push({ material, look, textures, from: this.used / WIDTH, count: 0 });
        },
        vertex: (x, y, z, u, v, r, g, b, a, own) => {
          if (this.used + WIDTH > this.vertices.length) {
            const larger = new Float32Array(this.vertices.length * 2);
            larger.set(this.vertices);
            this.vertices = larger;
          }
          // Written one by one: a fight has tens of thousands of these a frame.
          const { vertices, used } = this;
          lens(x, y, z, AT);
          vertices[used] = AT.x;
          vertices[used + 1] = AT.y;
          vertices[used + 2] = u;
          vertices[used + 3] = v;
          vertices[used + 4] = r * red;
          vertices[used + 5] = g * green;
          vertices[used + 6] = b * blue;
          vertices[used + 7] = a * alpha;
          for (let index = 0; index < 8; index++) vertices[used + 8 + index] = own ? own[index] : 0;
          this.used += WIDTH;
          this.runs[this.runs.length - 1].count++;
        },
      };
      playing.draw(sink, under);
    }
    if (!this.used) return;
    const { gl, spots } = this;
    gl.useProgram(this.program);
    gl.bindVertexArray(this.layout);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.vertices.subarray(0, this.used), gl.STREAM_DRAW);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform2f(spots.size, width, height);
    gl.uniform1i(spots.image, 0);
    gl.uniform1i(spots.hole, 1);
    gl.uniform1i(spots.second, 2);
    gl.uniform1i(spots.ripple, 3);
    const bound: WebGLTexture[] = [];
    for (const { material, look, textures, from, count } of this.runs) {
      if (!count || material.image === null) continue;
      const { mask, over, wave } = material;
      const second = over ?? wave?.weight;
      const pictures = [material.image, mask?.image, second?.image, wave?.image].map((index) =>
        typeof index === "number" ? this.picture(textures[index]) : null,
      );
      if (pictures.some((picture) => picture && !picture.ready)) continue;
      for (let unit = pictures.length - 1; unit >= 0; unit--) {
        const texture = pictures[unit]?.texture ?? this.white;
        if (bound[unit] === texture) continue;
        bound[unit] = texture;
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, texture);
      }
      this.set("main", look.main);
      this.set("mask", look.mask);
      this.set("over", look.over);
      this.set("wave", look.wave);
      this.set("tint", material.tint);
      this.whole("channel", material.channel ?? 0);
      this.whole("dissolve", mask ? (mask.byAlpha ? 2 : 1) : 0);
      this.whole("holepart", Math.min(3, mask?.part ?? 0));
      this.whole("widens", mask?.widens ? 1 : 0);
      this.whole("overlaid", over ? 1 : second ? 2 : 0);
      this.whole("overpart", over?.channel ?? 0);
      this.whole("rippled", wave ? 1 : 0);
      this.whole("ripplepart", Math.min(3, wave?.part ?? 0));
      this.set("by", [wave?.by[0] ?? 0, wave?.by[1] ?? 0]);
      this.set("moves", [wave?.main ?? 0, wave?.mask ?? 0]);
      this.set("bright", material.bright ? 1 : 0);
      this.set("amount", look.amount);
      this.set("border", look.border);
      this.set("additive", material.additive ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, from, count);
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
  }
}

/** The images behind our own effects, in white. */
function paint(name: (typeof PAINTED)[number]): OffscreenCanvas {
  const size = 128;
  const canvas = new OffscreenCanvas(size, size);
  const context = canvas.getContext("2d")!;
  const middle = size / 2;
  if (name === "streak") {
    // Brightest at the right, which is where a streak is heading.
    const fade = context.createLinearGradient(0, 0, size, 0);
    fade.addColorStop(0, "#fff0");
    fade.addColorStop(0.85, "#fff");
    fade.addColorStop(1, "#fff0");
    context.fillStyle = fade;
    context.beginPath();
    context.moveTo(0, middle);
    context.quadraticCurveTo(size * 0.8, size * 0.2, size, middle);
    context.quadraticCurveTo(size * 0.8, size * 0.8, 0, middle);
    context.fill();
  } else if (name === "plus") {
    context.fillStyle = "#fff";
    context.fillRect(middle - 14, 16, 28, size - 32);
    context.fillRect(16, middle - 14, size - 32, 28);
  } else {
    const fade = context.createRadialGradient(middle, middle, 0, middle, middle, middle);
    const stops: [number, string][] =
      name === "glow"
        ? [[0, "#fff"], [0.2, "#ffffffd0"], [0.5, "#ffffff40"], [1, "#fff0"]]
        : [[0.62, "#fff0"], [0.84, "#fff"], [0.9, "#ffffff90"], [1, "#fff0"]];
    for (const [at, color] of stops) fade.addColorStop(at, color);
    context.fillStyle = fade;
    context.fillRect(0, 0, size, size);
  }
  return canvas;
}
