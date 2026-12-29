/** Carte géologique de surface : contacts lissés et tracés, relief doux, altération en hachures. */
import { ALT_INFO, NX, NY, idx, type World } from './geology/engine';
import { Rock, ROCK_INFO } from './geology/rocks';

/** pixels par cellule de l'image produite */
export const MAP_PX = 8;
export const RIVER_COLOR = [74, 124, 160];
export const VEG_COLOR = [62, 94, 56];
/** seuil d'affleurement visible, le même que pour relever un pendage */
const EXPOSED = 0.5;

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

function blur(src: ArrayLike<number>, sigma: number): Float32Array {
  const r = Math.ceil(sigma * 3);
  const kernel = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma * sigma)));
  const total = kernel.reduce((a, b) => a + b);
  let from = Float32Array.from(src), to = new Float32Array(from.length);
  for (const [dx, dy] of [[1, 0], [0, 1]]) {
    for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
      let v = 0;
      for (let i = -r; i <= r; i++) v += kernel[i + r] * from[clamp(y + i * dy, 0, NY - 1) * NX + clamp(x + i * dx, 0, NX - 1)];
      to[y * NX + x] = v / total;
    }
    [from, to] = [to, from];
  }
  return from;
}

interface Fields {
  rock: Uint8Array;
  weight: Float32Array;
  /** 1 si toutes les cellules voisines sont de la même roche */
  uniform: Uint8Array;
  alt: Uint8Array;
  exposure: Float32Array;
  shade: Float32Array;
  river: Float32Array;
  stream: Float32Array;
}

function buildFields(w: World): Fields {
  const n = NX * NY;
  const rock = new Uint8Array(n), alt = new Uint8Array(n), exposure = new Float32Array(n);
  const count = new Uint32Array(ROCK_INFO.length);
  const top = (x: number, y: number) => w.topZ[clamp(y, 0, NY - 1) * NX + clamp(x, 0, NX - 1)];
  for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
    const c = y * NX + x, i = idx(x, y, w.topZ[c]);
    rock[c] = w.rock[i];
    count[rock[c]]++;
    alt[c] = w.alt[i] === 6 ? 0 : w.alt[i];
    const slope = Math.abs(top(x + 1, y) - top(x - 1, y)) + Math.abs(top(x, y + 1) - top(x, y - 1));
    exposure[c] = clamp(1 - w.veg[c] / 255 + 0.3 * slope, 0.1, 1);
  }
  const weight = new Float32Array(n), uniform = new Uint8Array(n), shade = new Float32Array(n);
  const height = blur(w.topZ, 1.7);
  const h = (x: number, y: number) => height[clamp(y, 0, NY - 1) * NX + clamp(x, 0, NX - 1)];
  for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
    const c = y * NX + x;
    let near = 0, same = 0, cells = 0;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const a = x + i, b = y + j;
      if (a < 0 || b < 0 || a >= NX || b >= NY) continue;
      cells++;
      if (rock[b * NX + a] !== rock[c]) continue;
      same++;
      if (Math.abs(i) <= 1 && Math.abs(j) <= 1) near++;
    }
    uniform[c] = same === cells ? 1 : 0;
    // les roches rares (chromitite, filons, skarn) guident l'exploration : le lissage ne doit pas les effacer
    const rare = rock[c] !== Rock.Alluvium && count[rock[c]] < 0.02 * n;
    weight[c] = rare ? (near <= 2 ? 2.8 : 1.8) : rock[c] === Rock.Alluvium ? 0.9 : 1;
    shade[c] = clamp(0.97 + 0.08 * (h(x + 1, y) - h(x - 1, y) + h(x, y + 1) - h(x, y - 1)), 0.74, 1.1);
  }
  return {
    rock, weight, uniform, alt, exposure: blur(exposure, 0.9), shade,
    river: blur(Array.from(w.river, (v) => (v >= 100 ? 1 : 0)), 0.6),
    stream: blur(Array.from(w.river, (v) => (v >= 30 ? 1 : 0)), 0.5),
  };
}

const fieldsCache = new WeakMap<World, Fields>();
const idsCache = new WeakMap<World, Uint8Array>();
const fieldsOf = (w: World) => {
  let f = fieldsCache.get(w);
  if (!f) fieldsCache.set(w, (f = buildFields(w)));
  return f;
};

/** Roche affichée à chaque pixel, contacts lissés. */
export function surfaceRocks(w: World): Uint8Array {
  const cached = idsCache.get(w);
  if (cached) return cached;
  const { rock, weight, uniform } = fieldsOf(w);
  const W = NX * MAP_PX, ids = new Uint8Array(W * NY * MAP_PX), score = new Float64Array(ROCK_INFO.length);
  const gauss = Array.from({ length: MAP_PX }, (_, p) => Array.from({ length: 5 }, (_, i) => Math.exp(-((i - 2 + 0.5 - (p + 0.5) / MAP_PX) ** 2) / 1.1)));
  for (let cy = 0; cy < NY; cy++) for (let cx = 0; cx < NX; cx++) {
    const c = cy * NX + cx;
    for (let py = 0; py < MAP_PX; py++) for (let px = 0; px < MAP_PX; px++) {
      let best = rock[c];
      if (!uniform[c]) {
        score.fill(0);
        for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) {
          const a = cx + i - 2, b = cy + j - 2;
          if (a < 0 || b < 0 || a >= NX || b >= NY) continue;
          const q = b * NX + a;
          score[rock[q]] += gauss[px][i] * gauss[py][j] * weight[q];
        }
        for (let r = 1; r < score.length; r++) if (score[r] > score[best]) best = r;
      }
      ids[(cy * MAP_PX + py) * W + cx * MAP_PX + px] = best;
    }
  }
  idsCache.set(w, ids);
  return ids;
}

export interface SurfaceStyle {
  hideVeg?: boolean;
  /** roche à surligner, -1 pour aucune ; seuls les affleurements visibles ressortent */
  highlight?: number;
}

type Pixels = Uint8ClampedArray<ArrayBuffer>;
/** Carte peinte ; l'alpha vaut 254 là où la végétation cache la roche, pour que le surlignage l'ignore. */
const baseCache = new WeakMap<World, { hideVeg: boolean; pixels: Pixels }>();

/** Pixels RGBA de la carte, NX * MAP_PX de large. */
export function paintSurface(w: World, { hideVeg = false, highlight = -1 }: SurfaceStyle = {}): Pixels {
  let base = baseCache.get(w);
  if (!base || base.hideVeg !== hideVeg) baseCache.set(w, (base = { hideVeg, pixels: paintBase(w, hideVeg) }));
  if (highlight < 0) return base.pixels;
  const out = base.pixels.slice(), ids = surfaceRocks(w);
  // une roche sombre (chromitite, cornéenne) ressort sur fond clair, les autres sur fond sombre
  const [cr, cg, cb] = ROCK_INFO[highlight].color, lift = cr + cg + cb < 390 ? 150 : 36;
  for (let p = 0, q = 0; p < ids.length; p++, q += 4) {
    if (ids[p] === highlight && out[q + 3] === 255) continue;
    const grey = (out[q] + out[q + 1] + out[q + 2]) / 14 + lift;
    out[q] = grey + 0.14 * out[q]; out[q + 1] = grey + 3 + 0.14 * out[q + 1]; out[q + 2] = grey + 9 + 0.14 * out[q + 2];
  }
  return out;
}

function paintBase(w: World, hideVeg: boolean): Pixels {
  const f = fieldsOf(w), ids = surfaceRocks(w);
  const W = NX * MAP_PX, H = NY * MAP_PX, out = new Uint8ClampedArray(W * H * 4);
  let r = 0, g = 0, b = 0;
  const mix = (c: number[], t: number) => { r += (c[0] - r) * t; g += (c[1] - g) * t; b += (c[2] - b) * t; };
  const { exposure: exposures, shade: shades, river, stream } = f;
  const ink = [38, 30, 26], white = [255, 255, 255];
  for (let Y = 0; Y < H; Y++) {
    const y = clamp((Y + 0.5) / MAP_PX - 0.5, 0, NY - 1.001), j = y | 0, v = y - j, row = ((Y / MAP_PX) | 0) * NX;
    for (let X = 0; X < W; X++) {
      const x = clamp((X + 0.5) / MAP_PX - 0.5, 0, NX - 1.001), i = x | 0, u = x - i, q = j * NX + i;
      const w00 = (1 - u) * (1 - v), w10 = u * (1 - v), w01 = (1 - u) * v, w11 = u * v;
      const q1 = q + 1, q2 = q + NX, q3 = q2 + 1;
      const p = Y * W + X, cell = row + ((X / MAP_PX) | 0), id = ids[p], alt = f.alt[cell];
      const base = ROCK_INFO[id].color;
      r = base[0]; g = base[1]; b = base[2];
      // hachures : la couleur de la roche, donc sa légende, reste lisible dessous
      if (alt && (X + Y) % 16 < 4) mix(alt === 2 || alt === 4 ? white : ALT_INFO[alt].color, 0.75);
      const exposure = hideVeg ? 1 : exposures[q] * w00 + exposures[q1] * w10 + exposures[q2] * w01 + exposures[q3] * w11;
      if (exposure < 1) {
        mix(VEG_COLOR, 1 - exposure);
        if (exposure < EXPOSED) {
          const tx = ((X + ((Y / 14) & 1) * 7) % 14) - 6.5, ty = (Y % 14) - 6.5;
          if (tx * tx + ty * ty < 12) { r *= 0.78; g *= 0.78; b *= 0.78; }
        }
      }
      const shade = shades[q] * w00 + shades[q1] * w10 + shades[q2] * w01 + shades[q3] * w11;
      if (exposure >= EXPOSED) {
        const other = X + 1 < W && ids[p + 1] !== id ? ids[p + 1] : Y + 1 < H && ids[p + W] !== id ? ids[p + W] : X > 0 && ids[p - 1] !== id ? ids[p - 1] : 0;
        if (other) mix(ink, other === Rock.Alluvium || id === Rock.Alluvium ? 0.38 : 0.82);
      }
      r *= shade; g *= shade; b *= shade;
      const flow = stream[q] * w00 + stream[q1] * w10 + stream[q2] * w01 + stream[q3] * w11;
      if (flow > 0.05) {
        const main = river[q] * w00 + river[q1] * w10 + river[q2] * w01 + river[q3] * w11;
        const water = Math.max(clamp((main - 0.56) * 9, 0, 1), clamp((flow - 0.42) * 6, 0, 1) * 0.45);
        if (water) mix(RIVER_COLOR, water * 0.9);
      }
      out[p * 4] = r; out[p * 4 + 1] = g; out[p * 4 + 2] = b; out[p * 4 + 3] = exposure < EXPOSED ? 254 : 255;
    }
  }
  return out;
}

export function surfaceCanvas(w: World, style?: SurfaceStyle): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = NX * MAP_PX; c.height = NY * MAP_PX;
  c.getContext('2d')!.putImageData(new ImageData(paintSurface(w, style), c.width, c.height), 0, 0);
  return c;
}
