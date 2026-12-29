import { Rock } from './geology/rocks';
import { CELL_M, NX, NY, NZ, idx, type World } from './geology/engine';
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
  [2.7, 0.35, 0.04], // kimberlite : magnétite et ilménite
  [2.6, 0, 0.01], // pegmatite
  [2.71, 0, 0.01], // marbre
  [2.58, 0.01, 0.02], // greisen : quartz et muscovite, un peu de pyrite
  [2.45, 0, 0.02], // épisyénite : granite décalcifié et poreux, albitisé
  [2.7, 0.35, 0.03], // cuirasse : maghémite
  [1.7, 0.1, 0.03], // limonite : poreuse et légère
  [1.9, 0.12, 0.05], // saprolite : argiles et serpentine
  [4.5, 0.15, 0.9], // sulfures massifs : pyrite dominante, un peu de pyrrhotite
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
  const ipAdd = a === 2 ? 0.3 : a === 1 ? 0.08 : a === 3 ? 0.05 : a === 4 ? 0.12 : a === 5 ? -0.1 : a === 7 ? 0.15 : a === 8 ? 0.3 : 0;
  if (kind === 'grav') return dens + sum(ph.dens) - 2.67;
  if (kind === 'mag') return Math.max(0, (susc + sum(ph.mag)) * magK + (a === 1 ? 0.1 : 0));
  return Math.max(0, chg + sum(ph.ip) + ipAdd);
}

/**
 * Susceptibilité magnétique réelle par roche (SI), ordres de grandeur des tables de pétrophysique :
 * sédiments 1e-4 à 1e-3, andésite ~0,02, granite à magnétite ~0,005, skarn à magnétite ~0,05, formation ferrifère ~0,5,
 * péridotite serpentinisée ~0,05. Voir docs/CONSTANTES.md.
 */
export const CHI_SI = [0, 0.0005, 0.0004, 0.0006, 0.0001, 0.02, 0.001, 0.005, 0.01, 0.05, 0.003, 0.5, 0.0005, 0.05, 0.01, 0.005, 0.0005, 0.01, 0.03, 0.0001, 0.00001, 0.0002, 0.0001, 0.02, 0.005, 0.01, 0.01];
const G = 6.674e-11;
const F_NT = 50000; // intensité du champ terrestre (nT)
const INC = (60 * Math.PI) / 180; // inclinaison du champ (latitudes moyennes)
const DEC = 0;

/** Contraste de densité (kg/m3) par rapport à 2,67 g/cm3 et susceptibilité (SI) d'une cellule, altération comprise. */
function petro(w: World, i: number): [number, number] {
  const r = w.rock[i];
  const g = [0, 1, 2, 3].map((k) => w.grade[k][i] / 255);
  const ph = w.province.phys;
  const dens = PROPS[r][0] + g.reduce((acc, v, k) => acc + ph.dens[k] * v, 0);
  const a = w.alt[i];
  // potassique : magnétite hydrothermale (2 à 5 %, χ ~0,04 de plus) ; phyllique et argilique : magnétite détruite
  const altK = a === 2 ? 0.1 : a === 4 ? 0.15 : a === 5 ? 0.4 : 1;
  const chi = (CHI_SI[r] + 0.3 * g.reduce((acc, v, k) => acc + ph.mag[k] * v, 0)) * altK + (a === 1 ? 0.04 : 0);
  return [(dens - 2.67) * 1000, chi];
}

/**
 * Modélisation directe : chaque bloc de 20 m (2 x 2 x 2 cellules) est une source ponctuelle.
 * Gravimétrie : g_z = G Δρ V Δz / r³, au sol, en mGal (anomalie de Bouguer complète, contraste par rapport à 2,67).
 * Magnétisme : anomalie du champ total d'un dipôle induit, ΔT = χ V F (3 cos² θ − 1) / (4π r³), en nT,
 * mesurée 60 m au-dessus du sol (levé aéroporté drapé), champ incliné de 60°.
 * Sources au-delà de 300 m ignorées ; tendance régionale (plan moyen) retirée pour la gravimétrie.
 */
function forward(w: World, kind: 'grav' | 'mag', noise: Noise): Float32Array {
  const C = 2, cx = NX / C, cy = NY / C, cz = Math.ceil(NZ / C);
  const L = C * CELL_M, V = L * L * L;
  const src = new Float32Array(cx * cy * cz);
  const top = new Float32Array(cx * cy);
  for (let j = 0; j < cy; j++)
    for (let i = 0; i < cx; i++) {
      let t = 0;
      for (let dy = 0; dy < C; dy++) for (let dx = 0; dx < C; dx++) t += w.topZ[(j * C + dy) * NX + i * C + dx];
      top[j * cx + i] = (t / (C * C) + 0.5) * CELL_M;
      for (let k = 0; k < cz; k++) {
        let sum = 0;
        for (let dz = 0; dz < C; dz++) for (let dy = 0; dy < C; dy++) for (let dx = 0; dx < C; dx++) {
          const x = i * C + dx, y = j * C + dy, z = k * C + dz;
          if (z >= NZ || z > w.topZ[y * NX + x]) continue;
          const p = petro(w, idx(x, y, z));
          sum += kind === 'grav' ? p[0] : p[1];
        }
        src[(k * cy + j) * cx + i] = sum / (C * C * C);
      }
    }
  const R = 15; // rayon de calcul en blocs (300 m)
  const hObs = kind === 'grav' ? 1 : 60;
  // direction du champ : vers le nord (y négatif) et vers le bas ; x est, y sud, z haut
  const tx = Math.cos(INC) * Math.sin(DEC), ty = -Math.cos(INC) * Math.cos(DEC), tz = -Math.sin(INC);
  const coarse = new Float32Array(cx * cy);
  for (let j = 0; j < cy; j++)
    for (let i = 0; i < cx; i++) {
      const ox = (i + 0.5) * L, oy = (j + 0.5) * L, oz = top[j * cx + i] + hObs;
      let acc = 0;
      for (let k = 0; k < cz; k++) {
        const sz = (k + 0.5) * L;
        for (let jj = Math.max(0, j - R); jj <= Math.min(cy - 1, j + R); jj++)
          for (let ii = Math.max(0, i - R); ii <= Math.min(cx - 1, i + R); ii++) {
            const v = src[(k * cy + jj) * cx + ii];
            if (v === 0) continue;
            const rx = (ii + 0.5) * L - ox, ry = (jj + 0.5) * L - oy, rz = sz - oz;
            const r2 = rx * rx + ry * ry + rz * rz + (L * L) / 4;
            const r = Math.sqrt(r2);
            if (kind === 'grav') acc += (G * v * V * -rz) / (r2 * r);
            else { const ct = (rx * tx + ry * ty + rz * tz) / r; acc += (v * V * F_NT * (3 * ct * ct - 1)) / (4 * Math.PI * r2 * r); }
          }
      }
      coarse[j * cx + i] = kind === 'grav' ? acc * 1e5 : acc;
    }
  // tendance régionale : plan moyen retiré (gravimétrie seulement)
  if (kind === 'grav') {
    let m = 0;
    for (const v of coarse) m += v / coarse.length;
    for (let q = 0; q < coarse.length; q++) coarse[q] -= m;
  }
  const out = new Float32Array(NX * NY);
  for (let y = 0; y < NY; y++)
    for (let x = 0; x < NX; x++) {
      const fx = Math.min(cx - 1.001, Math.max(0, x / C - 0.25)), fy = Math.min(cy - 1.001, Math.max(0, y / C - 0.25));
      const i0 = Math.floor(fx), j0 = Math.floor(fy), ax = fx - i0, ay = fy - j0;
      const v = (1 - ax) * (1 - ay) * coarse[j0 * cx + i0] + ax * (1 - ay) * coarse[j0 * cx + i0 + 1] + (1 - ax) * ay * coarse[(j0 + 1) * cx + i0] + ax * ay * coarse[(j0 + 1) * cx + i0 + 1];
      // bruit de mesure : 0,02 mGal en gravimétrie, 2 nT en magnétisme aéroporté
      out[y * NX + x] = v + (kind === 'grav' ? 0.02 : 2) * 2 * (noise.value(x * 0.9, y * 0.9, 31) - 0.5) * 1.7;
    }
  return out;
}

function compute(w: World, kind: SurveyKind): Float32Array {
  const noise = new Noise(w.seed + 9001);
  let maxTop = 0;
  for (let i = 0; i < w.topZ.length; i++) maxTop = Math.max(maxTop, w.topZ[i]);

  if (kind === 'grav' || kind === 'mag') return forward(w, kind, noise);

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

  const e = Number(kind[2]);
  // radiométrie (province granitique, uranium) : contrairement à la géochimie des sols, le rayonnement gamma
  // ne vient que de la roche exposée, sur quelques dizaines de centimètres ; tout recouvrement l'arrête presque totalement.
  if (w.province.radioactive && e === 2) {
    const col = new Float32Array(NX * NY);
    for (let y = 0; y < NY; y++)
      for (let x = 0; x < NX; x++) {
        const c = y * NX + x;
        const top = w.topZ[c];
        const i = idx(x, y, top);
        let s = w.grade[2][i] / 255;
        if (w.rock[i] === Rock.Alluvium) s *= 0.08;
        s *= 1 - 0.85 * (w.veg[c] / 255);
        col[c] = s;
      }
    const b = gaussBlur(col, 1.2);
    return b.map((v, i) => (12 + v * 900) * (0.85 + 0.3 * noise.value((i % NX) / 1.5, Math.floor(i / NX) / 1.5, 20 + e)));
  }
  // géochimie des sols : le signal décroît vite avec la profondeur et s'affaiblit sous couverture alluviale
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
    d.label = w.province.radioactive && e === 2 ? `Radiométrie (rayonnement gamma), ${w.province.commodities[e].name.toLowerCase()}`
      : w.province.nugget ? `Minéraux indicateurs, ${w.province.commodities[e].name.toLowerCase()}` : `Géochimie des sols, ${w.province.commodities[e].name.toLowerCase()}`;
    d.unit = w.province.geochem.units[e];
  });
}
