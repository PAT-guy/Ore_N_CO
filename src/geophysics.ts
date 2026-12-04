import { Rock } from './geology/rocks';
import { NX, NY, NZ, idx, type World } from './geology/engine';
import { Noise } from './noise';

/** Propriétés physiques de base par roche : densité (g/cm3), susceptibilité relative, chargeabilité relative. */
const PROPS: [number, number, number][] = [
  [0, 0, 0],
  [2.0, 0, 0.02], // alluvions
  [2.45, 0.01, 0.03], // grès
  [2.55, 0.03, 0.05], // argilite
  [2.72, 0, 0.02], // calcaire
  [2.85, 0.25, 0.06], // volcanites
  [2.78, 0.08, 0.08], // schiste
  [2.65, 0.12, 0.05], // granite
  [2.62, 0.2, 0.08], // porphyre
  [3.1, 0.55, 0.12], // skarn
  [2.8, 0.1, 0.06], // cornéenne
  [3.5, 0.9, 0.1], // formation ferrifère
  [2.6, 0.04, 0.45], // argilite carbonée : graphite, faux positif PP classique
  [3.2, 0.5, 0.03], // péridotite (serpentinisée : magnétite)
  [3.3, 0.3, 0.03], // pyroxénite
  [2.95, 0.15, 0.03], // gabbro
  [2.75, 0.02, 0.02], // anorthosite
  [4.3, 0.4, 0.05], // chromitite
];
void Rock;

export type SurveyKind = 'mag' | 'grav' | 'ip0' | 'ip1' | 'ip2' | 'gc0' | 'gc1' | 'gc2';

export interface SurveyDef {
  kind: SurveyKind;
  label: string;
  unit: string;
  /** pas de station en cellules */
  step: number;
  /** coût par station */
  rate: number;
}

export const SURVEYS: SurveyDef[] = [
  { kind: 'mag', label: 'Magnétisme aéroporté', unit: 'nT', step: 2, rate: 12 },
  { kind: 'grav', label: 'Gravimétrie au sol', unit: 'mGal', step: 4, rate: 60 },
  { kind: 'ip0', label: 'Polarisation provoquée, 0 à 80 m', unit: 'mV/V', step: 3, rate: 350 },
  { kind: 'ip1', label: 'Polarisation provoquée, 80 à 200 m', unit: 'mV/V', step: 3, rate: 350 },
  { kind: 'ip2', label: 'Polarisation provoquée, 200 à 400 m', unit: 'mV/V', step: 3, rate: 350 },
  { kind: 'gc0', label: 'Géochimie des sols, cuivre', unit: 'ppm', step: 4, rate: 25 },
  { kind: 'gc1', label: 'Géochimie des sols, or', unit: 'ppb', step: 4, rate: 25 },
  { kind: 'gc2', label: 'Géochimie des sols, plomb + zinc', unit: 'ppm', step: 4, rate: 25 },
];

export const stationCount = (def: SurveyDef, w: number, h: number) => Math.ceil(w / def.step) * Math.ceil(h / def.step);

const clampI = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

function blurLine(a: Float32Array, b: Float32Array, start: number, step: number, n: number, r: number) {
  let sum = 0;
  for (let k = -r; k <= r; k++) sum += a[start + clampI(k, 0, n - 1) * step];
  const inv = 1 / (2 * r + 1);
  for (let i = 0; i < n; i++) {
    b[start + i * step] = sum * inv;
    sum += a[start + clampI(i + r + 1, 0, n - 1) * step] - a[start + clampI(i - r, 0, n - 1) * step];
  }
}

/** Flou gaussien approché par trois passes de flou boîte, indépendant de sigma. */
export function gaussBlur(src: Float32Array, sigma: number): Float32Array {
  const r = Math.max(0, Math.round((Math.sqrt(4 * sigma * sigma + 1) - 1) / 2));
  let a: Float32Array = Float32Array.from(src);
  if (r === 0) return a;
  let b: Float32Array = new Float32Array(src.length);
  for (let p = 0; p < 3; p++) {
    for (let y = 0; y < NY; y++) blurLine(a, b, y * NX, 1, NX, r);
    for (let x = 0; x < NX; x++) blurLine(b, a, x, NX, NY, r);
  }
  return a;
}

const highPass = (f: Float32Array, sigma: number) => {
  const low = gaussBlur(f, sigma);
  return f.map((v, i) => v - low[i]);
};

const cache = new WeakMap<World, Map<string, Float32Array>>();

/** Champ complet d'un levé, sur toute la carte (la partie achetée est révélée ensuite). */
export function surveyField(w: World, kind: SurveyKind): Float32Array {
  let m = cache.get(w);
  if (!m) cache.set(w, (m = new Map()));
  let f = m.get(kind);
  if (!f) m.set(kind, (f = compute(w, kind)));
  return f;
}

function physField(w: World, kind: 'grav' | 'mag' | 'ip', i: number, r: number): number {
  const [dens, susc, chg] = PROPS[r];
  const g = [0, 1, 2, 3].map((k) => w.grade[k][i] / 255);
  const ph = w.province.phys;
  const sum = (coef: number[]) => g.reduce((acc, v, k) => acc + coef[k] * v, 0);
  // l'altération change les propriétés : la phyllique détruit la magnétite et apporte la pyrite (creux magnétique, forte PP)
  const a = w.alt[i];
  const magK = a === 1 ? 1.6 : a === 2 ? 0.15 : a === 4 ? 0.2 : a === 5 ? 0.5 : 1;
  const ipAdd = a === 2 ? 0.3 : a === 1 ? 0.08 : a === 3 ? 0.05 : a === 4 ? 0.12 : a === 5 ? -0.1 : 0;
  if (kind === 'grav') return dens + sum(ph.dens) - 2.67;
  if (kind === 'mag') return Math.max(0, (susc + sum(ph.mag)) * magK + (a === 1 ? 0.1 : 0));
  return Math.max(0, chg + sum(ph.ip) + ipAdd);
}

function compute(w: World, kind: SurveyKind): Float32Array {
  const noise = new Noise(w.seed + 9001);
  let maxTop = 0;
  for (let i = 0; i < w.topZ.length; i++) maxTop = Math.max(maxTop, w.topZ[i]);

  if (kind === 'grav' || kind === 'mag') {
    const out = new Float32Array(NX * NY);
    const layer = new Float32Array(NX * NY);
    const zObs = NZ + 4;
    for (let z = 0; z <= maxTop; z++) {
      let any = false;
      for (let y = 0; y < NY; y++)
        for (let x = 0; x < NX; x++) {
          const c = y * NX + x;
          if (z > w.topZ[c]) { layer[c] = 0; continue; }
          const i = idx(x, y, z);
          layer[c] = physField(w, kind, i, w.rock[i]);
          if (layer[c] !== 0) any = true;
        }
      if (!any) continue;
      const d = zObs - z;
      const b = gaussBlur(layer, (kind === 'grav' ? 0.6 : 0.4) * d + 1);
      const wt = kind === 'grav' ? 1 : 1 / ((d + 2) * (d + 2));
      for (let c = 0; c < out.length; c++) out[c] += b[c] * wt;
    }
    const res = highPass(out, kind === 'grav' ? 22 : 12);
    let k = 0;
    for (const v of res) k += v * v;
    const std = Math.sqrt(k / res.length) || 1;
    const scale = kind === 'grav' ? 1.2 / std : 160 / std;
    return res.map((v, i) => v * scale + (kind === 'grav' ? 0.08 : 6) * (noise.fbm(i % NX / 3, Math.floor(i / NX) / 3, 0, 2) - 0.5) * 4);
  }

  if (kind === 'ip0' || kind === 'ip1' || kind === 'ip2') {
    const band = { ip0: [0, 8], ip1: [8, 20], ip2: [20, 40] }[kind];
    const sigma = { ip0: 1.5, ip1: 3, ip2: 5.5 }[kind];
    const col = new Float32Array(NX * NY);
    for (let y = 0; y < NY; y++)
      for (let x = 0; x < NX; x++) {
        const c = y * NX + x;
        const top = w.topZ[c];
        let s = 0, n = 0;
        for (let k = band[0]; k < band[1] && top - k >= 0; k++) {
          const i = idx(x, y, top - k);
          s += physField(w, 'ip', i, w.rock[i]);
          n++;
        }
        col[c] = n ? s / n : 0;
      }
    const b = gaussBlur(col, sigma);
    return b.map((v, i) => 3 + v * 38 + 1.2 * (noise.fbm((i % NX) / 2, Math.floor(i / NX) / 2, 4, 2) - 0.5));
  }

  // géochimie des sols : le signal décroît vite avec la profondeur et s'affaiblit sous couverture alluviale
  const e = Number(kind[2]);
  const col = new Float32Array(NX * NY);
  for (let y = 0; y < NY; y++)
    for (let x = 0; x < NX; x++) {
      const c = y * NX + x;
      const top = w.topZ[c];
      let s = 0;
      for (let k = 0; k < 30 && top - k >= 0; k++) s += (w.grade[e][idx(x, y, top - k)] / 255) * Math.exp(-k / 5);
      if (w.rock[idx(x, y, top)] === Rock.Alluvium) s *= 0.35;
      s *= 1 - 0.45 * (w.veg[c] / 255); // couvert végétal et humus atténuent le signal des sols
      col[c] = s;
    }
  const b = gaussBlur(col, 2);
  const A = w.province.geochem.A[e], bg = w.province.geochem.bg[e];
  return b.map((v, i) => (bg + v * A * 0.35) * (0.75 + 0.5 * noise.value((i % NX) / 1.5, Math.floor(i / NX) / 1.5, 20 + e)));
}

/** Adapte les libellés et unités des levés géochimiques aux substances de la province. */
export function relabelSurveys(w: World) {
  [0, 1, 2].forEach((e) => {
    const d = SURVEYS.find((x) => x.kind === (`gc${e}` as SurveyKind));
    if (!d) return;
    d.label = `Géochimie des sols, ${w.province.commodities[e].name.toLowerCase()}`;
    d.unit = w.province.geochem.units[e];
  });
}
