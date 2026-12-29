import { COMMODITIES } from './geology/rocks';
import { CELL_M, idx, NX, NY, NZ, type World } from './geology/engine';
import type { Hole } from './drill';
import type { EnvContext } from './geology/environment';
import type { Province } from './geology/province';
import { mulberry32 } from './rng';
import { trueLeach, type OreKind } from './processing';
import { trueDip } from './ug-methods';

type EconomicProvince = Pick<Province, 'rev0' | 'bulkSlot' | 'quarry' | 'costs' | 'radioactive' | 'ore' | 'density' | 'soft' | 'stratiform'>;
export type EstimateTerrain = Pick<World, 'seed' | 'env' | 'river' | 'topZ'> & { province: EconomicProvince };

/** Bloc de 4 x 4 x 2 cellules, soit 40 x 40 x 20 m. */
export const BX = 4, BY = 4, BZ = 2;
export const NBX = NX / BX, NBY = NY / BY, NBZ = NZ / BZ;
export const bidx = (i: number, j: number, k: number) => (k * NBY + j) * NBX + i;

export const BLOCK_DENSITY = 2.8; // t/m3
const BLOCK_M3 = BX * BY * BZ * CELL_M ** 3;

export interface Econ {
  /** multiplicateur de cours par substance, tiré de la graine */
  mult: number[];
  /** revenu net par unité de teneur réelle et par tonne (prix x récupération) */
  rev: number[];
  baseCost: number;
  depthCost: number;
  capexFixed: number;
  capexPerT: number;
  npvFactor: number;
  /** substance de masse (fer) qui exige le chemin de fer, -1 si aucune */
  bulkSlot: number;
  /** multiplicateurs liés à l'environnement */
  envCapex: number;
  envOpex: number;
  /** profondeur de la nappe en mètres et humidité (exhaure) */
  wtDepthM: number;
  wet: number;
  /** carrière : coûts propres et transport vers la ville (€/t), sinon null */
  quarry: { mine: number; proc: number; fixed: number; perMt: number; townKm: number; transport: number; village: { x: number; y: number; r: number } } | null;
  /** carrière : colonnes de blocs interdites (habitations, rivière), sinon null */
  forbidden: Uint8Array | null;
  /** coûts propres à la province (gemmes), sinon null */
  costs: { mine: number; proc: number; fixed: number; perMt: number } | null;
  /** province à minerai radioactif (uranium) : voir mine.ts, PERMIT.uranium */
  uranium: boolean;
  /** famille de minerai qui ouvre le choix du procédé de traitement, sinon indéfini */
  ore?: OreKind;
  /** terrain tendre : coûts propres à la fosse */
  soft?: { mine: number; fixed: number };
}

/** Distance minimale d'exclusion autour des habitations (cellules de 10 m) et le long de la rivière. */
export const HOUSE_BUFFER = 20, RIVER_BUFFER = 1, MAIN_RIVER = 230;

/** Village sur la carte, tiré de la graine, dans un des quatre coins. */
export function villageFor(seed: number): { x: number; y: number; r: number } {
  const r = mulberry32(seed * 71 + 3);
  const cx = r() < 0.5 ? 0.2 : 0.8, cy = r() < 0.5 ? 0.2 : 0.8;
  return { x: Math.round(NX * (cx + 0.08 * (r() - 0.5))), y: Math.round(NY * (cy + 0.08 * (r() - 0.5))), r: 6 + Math.round(4 * r()) };
}

/** Colonnes de blocs où la carrière est interdite : autour des habitations et le long de la rivière. */
export function forbiddenColumns(w: Pick<World, 'river'>, v: { x: number; y: number; r: number }): Uint8Array {
  const f = new Uint8Array(NBX * NBY);
  for (let j = 0; j < NBY; j++)
    for (let i = 0; i < NBX; i++) {
      const cx = i * BX + BX / 2, cy = j * BY + BY / 2;
      if (Math.hypot(cx - v.x, cy - v.y) < v.r + HOUSE_BUFFER) { f[j * NBX + i] = 1; continue; }
      for (let y = j * BY - RIVER_BUFFER; y < (j + 1) * BY + RIVER_BUFFER && !f[j * NBX + i]; y++)
        for (let x = i * BX - RIVER_BUFFER; x < (i + 1) * BX + RIVER_BUFFER; x++)
          if (x >= 0 && y >= 0 && x < NX && y < NY && w.river[y * NX + x] >= MAIN_RIVER) { f[j * NBX + i] = 2; break; }
    }
  return f;
}

/** Cours des métaux propres au monde : de 0,8 à 1,3 fois la référence. */
export function makeEcon(seed: number, env: EnvContext, prov: EconomicProvince): Econ {
  const r = mulberry32(seed * 31 + 7);
  const mult = [0, 1, 2, 3].map(() => (prov.quarry ? 0.9 + 0.2 * r() : 0.8 + 0.5 * r()));
  const q = prov.quarry;
  const townKm = q ? Math.round(4 + 28 * mulberry32(seed * 53 + 11)()) : 0;
  return {
    costs: prov.costs ?? null,
    uranium: prov.radioactive ?? false,
    ore: prov.ore,
    soft: prov.soft,
    quarry: q ? { mine: q.mine, proc: q.proc, fixed: q.fixed, perMt: q.perMt, townKm, transport: townKm * q.perTkm, village: villageFor(seed) } : null,
    forbidden: null,
    mult,
    rev: prov.rev0.map((r, i) => r * mult[i]),
    bulkSlot: prov.bulkSlot,
    baseCost: q ? q.mine * 2 + q.proc + townKm * q.perTkm : 25,
    depthCost: q ? 0.02 : 0.15,
    capexFixed: 150e6,
    capexPerT: 12,
    npvFactor: 0.35,
    envCapex: env.capex,
    envOpex: env.opex,
    wtDepthM: env.wt * CELL_M,
    wet: env.wet,
  };
}

export const CAT_NONE = 0, CAT_INFERRED = 1, CAT_INDICATED = 2;

export interface BlockModel {
  /** teneurs normalisées 0..1, une grille par substance */
  grade: Float32Array[];
  tonnes: Float32Array;
  depthM: Float32Array;
  cat: Uint8Array;
  /** variance de krigeage relative au palier (0 parfait, 1 aucune information) */
  relVar: Float32Array;
  /** écart-type de krigeage par substance, en teneur normalisée ; absent du modèle réel */
  sd?: Float32Array[];
  /** 1 si le krigeage a calculé une variance pour ce bloc. */
  hasEstimate: Uint8Array;
  /** variogramme de la teneur composite, utilisé pour la classification */
  variogram?: Variogram;
  /** variogrammes par substance (cuivre, or, plomb + zinc, fer) */
  variograms?: Variogram[];
  /** anisotropie géométrique ajustée (horizontal sur vertical) */
  anisotropy?: number;
  econ: Econ;
  /** plan de filon aurifère ajusté sur les forages, s'il existe */
  goldPlane?: Plane;
  /** réponse du minerai à la lixiviation : vraie pour le modèle réel, connue après un essai pour l'estimation */
  leach?: number;
  /** pendage du minerai par bloc : vérité pour le modèle réel, indices du joueur pour l'estimation (voir ug-methods.ts) */
  dipAt?: (b: number) => number | null | undefined;
}

export interface Variogram { c0: number; c: number; a: number; pairs: number; fitted: boolean }

const econFor = (w: EstimateTerrain) => {
  const e = makeEcon(w.seed, w.env, w.province);
  if (e.quarry) e.forbidden = forbiddenColumns(w, e.quarry.village);
  return e;
};

const emptyModel = (w: EstimateTerrain): BlockModel => ({
  econ: econFor(w),
  grade: COMMODITIES.map(() => new Float32Array(NBX * NBY * NBZ)),
  tonnes: new Float32Array(NBX * NBY * NBZ),
  depthM: new Float32Array(NBX * NBY * NBZ),
  cat: new Uint8Array(NBX * NBY * NBZ),
  relVar: new Float32Array(NBX * NBY * NBZ).fill(1),
  hasEstimate: new Uint8Array(NBX * NBY * NBZ),
});

function geometry(w: Pick<EstimateTerrain, 'topZ' | 'province'>, m: BlockModel) {
  for (let k = 0; k < NBZ; k++)
    for (let j = 0; j < NBY; j++)
      for (let i = 0; i < NBX; i++) {
        let solid = 0, top = 0;
        for (let z = k * BZ; z < (k + 1) * BZ; z++)
          for (let y = j * BY; y < (j + 1) * BY; y++)
            for (let x = i * BX; x < (i + 1) * BX; x++) if (z <= w.topZ[y * NX + x]) solid++;
        const cx = i * BX + BX / 2, cy = j * BY + BY / 2;
        top = w.topZ[Math.floor(cy) * NX + Math.floor(cx)];
        const b = bidx(i, j, k);
        m.tonnes[b] = (solid / (BX * BY * BZ)) * BLOCK_M3 * (w.province.density ?? BLOCK_DENSITY);
        m.depthM[b] = Math.max(0, (top - (k * BZ + BZ / 2)) * CELL_M);
      }
}

/** Modèle réel : moyenne des cellules, connaissance parfaite (debug). */
export function trueModel(w: World): BlockModel {
  const m = emptyModel(w);
  geometry(w, m);
  for (let k = 0; k < NBZ; k++)
    for (let j = 0; j < NBY; j++)
      for (let i = 0; i < NBX; i++) {
        const b = bidx(i, j, k);
        if (m.tonnes[b] <= 0) continue;
        const sum = [0, 0, 0, 0];
        let n = 0;
        for (let z = k * BZ; z < (k + 1) * BZ; z++)
          for (let y = j * BY; y < (j + 1) * BY; y++)
            for (let x = i * BX; x < (i + 1) * BX; x++) {
              if (z > w.topZ[y * NX + x]) continue;
              const c = idx(x, y, z);
              for (let s = 0; s < 4; s++) sum[s] += w.grade[s][c] / 255;
              n++;
            }
        for (let s = 0; s < 4; s++) m.grade[s][b] = n ? sum[s] / n : 0;
        m.cat[b] = CAT_INDICATED;
      }
  m.dipAt = trueDip(w, m);
  m.leach = trueLeach(w.seed);
  return m;
}

const SEARCH_H = 15, SEARCH_V = 8, NEAR = 8;

/** Ancienne méthode, conservée pour comparaison : pondération inverse de la distance. */
export function estimateIdw(w: World, holes: Hole[]): BlockModel {
  const m = emptyModel(w);
  geometry(w, m);
  if (!holes.length) return m;
  for (let k = 0; k < NBZ; k++)
    for (let j = 0; j < NBY; j++)
      for (let i = 0; i < NBX; i++) {
        const b = bidx(i, j, k);
        if (m.tonnes[b] <= 0) continue;
        const cx = i * BX + BX / 2, cy = j * BY + BY / 2, cz = k * BZ + BZ / 2;
        const acc = [0, 0, 0, 0];
        let wsum = 0, nSamples = 0, nHoles = 0, nearest = Infinity;
        holes.forEach((h, hi) => {
          void hi;
          let used = false;
          let dh = Infinity;
          for (let s = 0; s < h.cells; s++) {
            const dhs = Math.hypot(h.px[s] - cx, h.py[s] - cy);
            if (dhs > SEARCH_H) continue;
            dh = Math.min(dh, dhs);
            const dz = h.pz[s] - cz;
            if (Math.abs(dz) > SEARCH_V) continue;
            const wt = 1 / (dhs * dhs + dz * dz + 2);
            for (let c = 0; c < 4; c++) acc[c] += wt * h.grade[c][s];
            wsum += wt;
            nSamples++;
            used = true;
          }
          if (used) { nHoles++; nearest = Math.min(nearest, Math.hypot(dh, 0)); }
        });
        if (nSamples < 3 || wsum === 0) continue;
        for (let c = 0; c < 4; c++) m.grade[c][b] = acc[c] / wsum;
        m.cat[b] = nHoles >= 2 && nearest <= NEAR ? CAT_INDICATED : CAT_INFERRED;
      }
  return m;
}

/** Valeur nette par tonne ($/t) d'un bloc : revenus des substances moins coût minier dépendant de la profondeur. */
export function netValue(m: BlockModel, b: number, grades: Float32Array[] = m.grade): number {
  let rev = 0;
  COMMODITIES.forEach((c, s) => (rev += m.econ.rev[s] * grades[s][b] * c.factor));
  return rev - (m.econ.baseCost + m.econ.depthCost * m.depthM[b]);
}

export interface CategorySummary { tonnes: number; margin: number; grades: number[] }
export interface Summary { indicated: CategorySummary; inferred: CategorySummary; capex: number; npv: number }

export function summarize(m: BlockModel): Summary {
  const mk = (): CategorySummary => ({ tonnes: 0, margin: 0, grades: [0, 0, 0, 0] });
  const out = { indicated: mk(), inferred: mk(), capex: 0, npv: 0 };
  for (let b = 0; b < m.cat.length; b++) {
    if (m.cat[b] === CAT_NONE) continue;
    const nv = netValue(m, b);
    if (nv <= 0) continue;
    const s = m.cat[b] === CAT_INDICATED ? out.indicated : out.inferred;
    s.tonnes += m.tonnes[b];
    s.margin += nv * m.tonnes[b];
    COMMODITIES.forEach((c, i) => (s.grades[i] += m.grade[i][b] * c.factor * m.tonnes[b]));
  }
  for (const s of [out.indicated, out.inferred]) if (s.tonnes) s.grades = s.grades.map((g) => g / s.tonnes);
  out.capex = m.econ.capexFixed + m.econ.capexPerT * out.indicated.tonnes;
  out.npv = out.indicated.margin * m.econ.npvFactor - out.capex;
  return out;
}

// ---------------------------------------------------------------- krigeage

interface Sample { x: number; y: number; z: number; h: number; g: number[]; comp: number }
/** rapport de continuité horizontale sur verticale, estimé sur les forages (1,5 par défaut) */
let vaniso = 1.5;

function collectSamples(holes: Hole[]): Sample[] {
  const out: Sample[] = [];
  holes.forEach((h, hi) => {
    for (let k = 0; k < h.cells; k++) {
      const g = COMMODITIES.map((_, c) => h.grade[c][k]);
      out.push({ x: h.px[k], y: h.py[k], z: h.pz[k], h: hi, g, comp: g[0] + g[1] + g[2] + g[3] });
    }
  });
  return out;
}

const dist = (a: Sample, x: number, y: number, z: number) => Math.hypot(a.x - x, a.y - y, (a.z - z) * vaniso);

const gamma = (v: Variogram, h: number) => (h <= 0 ? 0 : v.c0 + v.c * (1 - Math.exp((-3 * h) / v.a)));

const attr = (s: Sample, a: number) => (a < 4 ? s.g[a] : s.comp);

/** Portée d'un modèle exponentiel avec pépite ajusté sur un variogramme expérimental. */
function fitRange(sum: Float64Array, cnt: Float64Array, width: number, variance: number): number {
  let best = 8, bestErr = Infinity;
  for (const nug of [0, 0.1, 0.3, 0.5])
    for (let r = 1; r <= 60; r += 1) {
      let err = 0;
      for (let k = 0; k < cnt.length; k++) {
        if (!cnt[k]) continue;
        const h = (k + 0.5) * width;
        err += cnt[k] * (sum[k] / cnt[k] - (nug * variance + (1 - nug) * variance * (1 - Math.exp((-3 * h) / r)))) ** 2;
      }
      if (err < bestErr) { bestErr = err; best = r; }
    }
  return best;
}

/**
 * Anisotropie géométrique : rapport des portées horizontale et verticale de la teneur composite.
 * Les gisements stratiformes ont une continuité latérale très supérieure à la continuité verticale.
 */
export function fitAnisotropy(samples: Sample[]): number {
  const sub = samples.filter((_, i) => i % 2 === 0);
  const nv = 12, nh = 14;
  const sv = new Float64Array(nv), cv = new Float64Array(nv), sh = new Float64Array(nh), ch = new Float64Array(nh);
  let mean = 0;
  for (const q of sub) mean += q.comp / (sub.length || 1);
  let variance = 0;
  for (const q of sub) variance += (q.comp - mean) ** 2 / (sub.length || 1);
  for (let i = 0; i < sub.length; i++)
    for (let j = i + 1; j < sub.length; j++) {
      const dh = Math.hypot(sub[i].x - sub[j].x, sub[i].y - sub[j].y), dz = Math.abs(sub[i].z - sub[j].z);
      const g = 0.5 * (sub[i].comp - sub[j].comp) ** 2;
      if (dh < 0.6 && dz >= 1 && dz < nv + 1) { sv[dz - 1] += g; cv[dz - 1]++; }
      else if (dz <= 1 && dh >= 1 && dh < nh * 2) { const k = Math.floor(dh / 2); sh[k] += g; ch[k]++; }
    }
  const nV = cv.reduce((a, b) => a + b, 0), nH = ch.reduce((a, b) => a + b, 0);
  if (nV < 30 || nH < 30 || variance < 1e-6) return 1.5;
  const av = fitRange(sv, cv, 1, variance), ah = fitRange(sh, ch, 2, variance);
  return Math.max(1, Math.min(25, ah / av));
}

/** Variogrammes expérimentaux (quatre substances puis composite) calculés en une passe, puis modèles exponentiels avec pépite. */
export function fitVariograms(samples: Sample[]): Variogram[] {
  const sub = samples.filter((_, i) => i % 2 === 0);
  const nb = 14, width = 2, NA = 5;
  const sum = Array.from({ length: NA }, () => new Float64Array(nb));
  const cnt = new Float64Array(nb);
  const mean = new Float64Array(NA), varr = new Float64Array(NA);
  for (const s of sub) for (let a = 0; a < NA; a++) mean[a] += attr(s, a) / (sub.length || 1);
  for (const s of sub) for (let a = 0; a < NA; a++) varr[a] += (attr(s, a) - mean[a]) ** 2 / (sub.length || 1);
  for (let i = 0; i < sub.length; i++)
    for (let j = i + 1; j < sub.length; j++) {
      const bin = Math.floor(dist(sub[i], sub[j].x, sub[j].y, sub[j].z) / width);
      if (bin >= nb) continue;
      cnt[bin]++;
      for (let a = 0; a < NA; a++) sum[a][bin] += 0.5 * (attr(sub[i], a) - attr(sub[j], a)) ** 2;
    }
  const pairs = cnt.reduce((x, y) => x + y, 0);
  return Array.from({ length: NA }, (_, a) => {
    const v0 = Math.max(varr[a], 1e-4);
    const fallback: Variogram = { c0: 0.1 * v0, c: 0.9 * v0, a: 8, pairs, fitted: false };
    if (pairs < 40 || varr[a] < 1e-5) return fallback;
    let best = fallback, bestErr = Infinity;
    for (const nug of [0, 0.05, 0.1, 0.2, 0.3, 0.5, 0.7])
      for (let r = 2; r <= 40; r += 1.5) {
        const v: Variogram = { c0: nug * varr[a], c: (1 - nug) * varr[a], a: r, pairs, fitted: true };
        let err = 0;
        for (let k = 0; k < nb; k++) {
          if (!cnt[k]) continue;
          err += cnt[k] * (sum[a][k] / cnt[k] - gamma(v, (k + 0.5) * width)) ** 2;
        }
        if (err < bestErr) { bestErr = err; best = v; }
      }
    return best;
  });
}

/** Résolution d'un système linéaire par élimination de Gauss avec pivot partiel. Renvoie null si singulier. */
function solve(A: Float64Array, b: Float64Array, n: number): Float64Array | null {
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r * n + c]) > Math.abs(A[p * n + c])) p = r;
    if (Math.abs(A[p * n + c]) < 1e-12) return null;
    if (p !== c) {
      for (let k = 0; k < n; k++) { const t = A[c * n + k]; A[c * n + k] = A[p * n + k]; A[p * n + k] = t; }
      const t = b[c]; b[c] = b[p]; b[p] = t;
    }
    for (let r = c + 1; r < n; r++) {
      const f = A[r * n + c] / A[c * n + c];
      if (!f) continue;
      for (let k = c; k < n; k++) A[r * n + k] -= f * A[c * n + k];
      b[r] -= f * b[c];
    }
  }
  const x = new Float64Array(n);
  for (let r = n - 1; r >= 0; r--) {
    let t = b[r];
    for (let k = r + 1; k < n; k++) t -= A[r * n + k] * x[k];
    x[r] = t / A[r * n + r];
  }
  return x;
}


// ------------------------------------------------ anisotropie orientée (or)

export interface Plane { n: [number, number, number]; p: [number, number, number]; inliers: number }
type Metric = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => number;
const PLANE_BAND = 6; // cellules
const PLANE_NORMAL_SCALE = 4; // la continuité est 4 fois plus courte perpendiculairement au plan

const distToPlane = (pl: Plane, x: number, y: number, z: number) => Math.abs((x - pl.p[0]) * pl.n[0] + (y - pl.p[1]) * pl.n[1] + (z - pl.p[2]) * pl.n[2]);

function planeMetric(pl: Plane): Metric {
  return (ax, ay, az, bx, by, bz) => {
    const dx = ax - bx, dy = ay - by, dz = az - bz;
    // hors de la bande du plan, retour à la métrique isotrope
    if (distToPlane(pl, ax, ay, az) > PLANE_BAND || distToPlane(pl, bx, by, bz) > PLANE_BAND) return Math.hypot(dx, dy, dz * vaniso);
    const dn = dx * pl.n[0] + dy * pl.n[1] + dz * pl.n[2];
    const dp2 = Math.max(0, dx * dx + dy * dy + dz * dz - dn * dn);
    return Math.sqrt(dp2 + (PLANE_NORMAL_SCALE * dn) ** 2);
  };
}

function pickNearest(cand: { s: Sample; d: number }[]): { s: Sample; d: number }[] {
  cand.sort((p, q) => p.d - q.d);
  const perHole = new Map<number, number>();
  const out: { s: Sample; d: number }[] = [];
  for (const c of cand) {
    const k = perHole.get(c.s.h) ?? 0;
    if (k >= MAX_PER_HOLE) continue;
    perHole.set(c.s.h, k + 1);
    out.push(c);
    if (out.length === MAX_SAMPLES) break;
  }
  return out;
}

/** Plan de filon : RANSAC sur les meilleures intersections aurifères de chaque forage (un point par forage). */
export function fitGoldPlane(samples: Sample[], seed: number): Plane | null {
  const best = new Map<number, Sample>();
  for (const s of samples) if (s.g[1] >= 0.12 && s.g[1] > (best.get(s.h)?.g[1] ?? 0)) best.set(s.h, s);
  const pts = [...best.values()];
  if (pts.length < 4) return null;
  const r = mulberry32(seed * 5 + 1);
  let bestPlane: Plane | null = null;
  for (let it = 0; it < 120; it++) {
    const a = pts[Math.floor(r() * pts.length)], b = pts[Math.floor(r() * pts.length)], c = pts[Math.floor(r() * pts.length)];
    if (a === b || b === c || a === c) continue;
    const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    if (len < 1e-6) continue;
    nx /= len; ny /= len; nz /= len;
    if (Math.abs(nz) > 0.7) continue; // les filons aurifères sont portés par des plans à fort pendage
    let inl = 0;
    for (const q of pts) if (Math.abs((q.x - a.x) * nx + (q.y - a.y) * ny + (q.z - a.z) * nz) <= 1.5) inl++;
    if (inl >= 4 && (!bestPlane || inl > bestPlane.inliers)) bestPlane = { n: [nx, ny, nz], p: [a.x, a.y, a.z], inliers: inl };
  }
  return bestPlane;
}

const MAX_SAMPLES = 12, MAX_PER_HOLE = 4;

/** Estimation par krigeage ordinaire. Classification par la variance du composite, teneurs par variogramme propre à chaque substance. */
export function estimateModel(w: EstimateTerrain, holes: Hole[], perSubstance = true, anisotropy = true): BlockModel {
  const m = emptyModel(w);
  geometry(w, m);
  if (!holes.length) return m;
  const sds = (m.sd = COMMODITIES.map(() => new Float32Array(m.cat.length)));
  const samples = collectSamples(holes);
  // latérite : le minerai suit la surface ; on estime « à plat », en profondeur sous le sol et non en altitude
  const flat = w.province.ore === 'laterite';
  const ground = (x: number, y: number) => w.topZ[Math.max(0, Math.min(NY - 1, Math.floor(y))) * NX + Math.max(0, Math.min(NX - 1, Math.floor(x)))];
  if (flat) for (const s of samples) s.z -= ground(s.x, s.y);
  vaniso = fitAnisotropy(samples);
  m.anisotropy = vaniso;
  const vgs = fitVariograms(samples);
  const vg = vgs[4];
  m.variogram = vg;
  m.variograms = vgs.slice(0, 4);
  const sill = vg.c0 + vg.c;
  const plane = anisotropy && w.province.ore !== 'laterite' && !w.province.stratiform ? fitGoldPlane(samples, w.seed) : null;
  m.goldPlane = plane ?? undefined;
  for (let k = 0; k < NBZ; k++)
    for (let j = 0; j < NBY; j++)
      for (let i = 0; i < NBX; i++) {
        const b = bidx(i, j, k);
        if (m.tonnes[b] <= 0) continue;
        const cx = i * BX + BX / 2, cy = j * BY + BY / 2, cz = k * BZ + BZ / 2 - (flat ? ground(cx, cy) : 0);
        const cand: { s: Sample; d: number }[] = [];
        for (const s of samples) {
          if (Math.hypot(s.x - cx, s.y - cy) > SEARCH_H || Math.abs(s.z - cz) > SEARCH_V) continue;
          cand.push({ s, d: dist(s, cx, cy, cz) });
        }
        if (cand.length < 3) continue;
        cand.sort((p, q) => p.d - q.d);
        const perHole = new Map<number, number>();
        const use: { s: Sample; d: number }[] = [];
        for (const c of cand) {
          const n = perHole.get(c.s.h) ?? 0;
          if (n >= MAX_PER_HOLE) continue;
          perHole.set(c.s.h, n + 1);
          use.push(c);
          if (use.length === MAX_SAMPLES) break;
        }
        const n = use.length;
        if (n < 3) continue;
        const isoMetric: Metric = (ax, ay, az, bx, by, bz) => Math.hypot(ax - bx, ay - by, (az - bz) * vaniso);
        const krige = (list: { s: Sample; d: number }[], v: Variogram, metric: Metric): { sol: Float64Array; variance: number } | null => {
          const n = list.length;
          const A = new Float64Array((n + 1) * (n + 1)), rhs = new Float64Array(n + 1);
          for (let p = 0; p < n; p++) {
            for (let q = 0; q < n; q++) A[p * (n + 1) + q] = gamma(v, metric(list[p].s.x, list[p].s.y, list[p].s.z, list[q].s.x, list[q].s.y, list[q].s.z));
            A[p * (n + 1) + n] = 1;
            A[n * (n + 1) + p] = 1;
            rhs[p] = gamma(v, list[p].d);
          }
          rhs[n] = 1;
          const sol = solve(A, rhs.slice(), n + 1);
          if (!sol) return null;
          let variance = sol[n];
          for (let p = 0; p < n; p++) variance += sol[p] * rhs[p];
          return { sol, variance };
        };
        const comp = krige(use, vg, isoMetric);
        if (!comp) continue;
        // or : anisotropie orientée selon le plan de filon ajusté sur les intersections de forage
        let auKrig: { list: { s: Sample; d: number }[]; sol: Float64Array; variance: number } | null = null;
        if (plane && perSubstance && vgs[1].fitted && distToPlane(plane, cx, cy, cz) < PLANE_BAND) {
          const metric = planeMetric(plane);
          const list = pickNearest(cand.map((c) => ({ s: c.s, d: metric(c.s.x, c.s.y, c.s.z, cx, cy, cz) })));
          if (list.length >= 3) {
            const r = krige(list, vgs[1], metric);
            if (r) auKrig = { list, sol: r.sol, variance: r.variance };
          }
        }
        for (let c = 0; c < 4; c++) {
          if (!use.some((u) => u.s.g[c] > 0) && !(c === 1 && auKrig)) continue;
          let g = 0, vk = (comp.variance / (sill || 1)) * (vgs[c].c0 + vgs[c].c);
          if (c === 1 && auKrig) {
            vk = auKrig.variance;
            for (let p = 0; p < auKrig.list.length; p++) g += auKrig.sol[p] * auKrig.list[p].s.g[1];
          } else {
            const k: { sol: Float64Array; variance: number } | null = perSubstance && vgs[c].fitted ? krige(use, vgs[c], isoMetric) : comp;
            const sol = (k ?? comp).sol;
            if (k && k !== comp) vk = k.variance;
            for (let p = 0; p < n; p++) g += sol[p] * use[p].s.g[c];
          }
          m.grade[c][b] = Math.max(0, Math.min(1, g));
          sds[c][b] = Math.sqrt(Math.max(0, vk));
        }
        const variance = comp.variance;
        const rel = Math.max(0, Math.min(1, variance / (sill || 1)));
        m.relVar[b] = rel;
        m.hasEstimate[b] = 1;
        m.cat[b] = perHole.size >= 2 && rel < 0.5 ? CAT_INDICATED : rel < 0.9 ? CAT_INFERRED : CAT_NONE;
      }
  return m;
}
