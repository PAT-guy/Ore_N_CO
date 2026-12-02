import { COMMODITIES } from './geology/rocks';
import { CELL_M, idx, NX, NY, NZ, type World } from './geology/engine';
import type { Hole } from './drill';

/** Bloc de 4 x 4 x 2 cellules, soit 40 x 40 x 20 m. */
export const BX = 4, BY = 4, BZ = 2;
export const NBX = NX / BX, NBY = NY / BY, NBZ = NZ / BZ;
export const bidx = (i: number, j: number, k: number) => (k * NBY + j) * NBX + i;

const DENSITY = 2.8; // t/m3
const BLOCK_T = BX * BY * BZ * CELL_M ** 3 * DENSITY;

/** Revenu net par unité de teneur réelle (prix x récupération). */
const REV = [0.88 * 90, 0.85 * 74, 0.85 * 27, 0.95 * 0.9];
const COST_BASE = 40;
const COST_DEPTH = 0.05; // $/t par mètre de profondeur
const FIXED_INFRA = 40e6;
const NPV_FACTOR = 0.25;

export const CAT_NONE = 0, CAT_INFERRED = 1, CAT_INDICATED = 2;

export interface BlockModel {
  /** teneurs normalisées 0..1, une grille par substance */
  grade: Float32Array[];
  tonnes: Float32Array;
  depthM: Float32Array;
  cat: Uint8Array;
}

const emptyModel = (): BlockModel => ({
  grade: COMMODITIES.map(() => new Float32Array(NBX * NBY * NBZ)),
  tonnes: new Float32Array(NBX * NBY * NBZ),
  depthM: new Float32Array(NBX * NBY * NBZ),
  cat: new Uint8Array(NBX * NBY * NBZ),
});

function geometry(w: World, m: BlockModel) {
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
        m.tonnes[b] = (solid / (BX * BY * BZ)) * BLOCK_T;
        m.depthM[b] = Math.max(0, (top - (k * BZ + BZ / 2)) * CELL_M);
      }
}

/** Modèle réel : moyenne des cellules, connaissance parfaite (debug). */
export function trueModel(w: World): BlockModel {
  const m = emptyModel();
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
  return m;
}

const SEARCH_H = 15, SEARCH_V = 8, NEAR = 8;

/** Estimation par pondération inverse de la distance (pas de krigeage) depuis les forages. */
export function estimateModel(w: World, holes: Hole[]): BlockModel {
  const m = emptyModel();
  geometry(w, m);
  if (!holes.length) return m;
  const tops = holes.map((h) => w.topZ[h.y * NX + h.x]);
  for (let k = 0; k < NBZ; k++)
    for (let j = 0; j < NBY; j++)
      for (let i = 0; i < NBX; i++) {
        const b = bidx(i, j, k);
        if (m.tonnes[b] <= 0) continue;
        const cx = i * BX + BX / 2, cy = j * BY + BY / 2, cz = k * BZ + BZ / 2;
        const acc = [0, 0, 0, 0];
        let wsum = 0, nSamples = 0, nHoles = 0, nearest = Infinity;
        holes.forEach((h, hi) => {
          const dh = Math.hypot(h.x + 0.5 - cx, h.y + 0.5 - cy);
          if (dh > SEARCH_H) return;
          let used = false;
          for (let s = 0; s < h.cells; s++) {
            const dz = tops[hi] - s - cz;
            if (Math.abs(dz) > SEARCH_V) continue;
            const wt = 1 / (dh * dh + dz * dz + 2);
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
export function netValue(m: BlockModel, b: number): number {
  let rev = 0;
  COMMODITIES.forEach((c, s) => (rev += REV[s] * m.grade[s][b] * c.factor));
  return rev - (COST_BASE + COST_DEPTH * m.depthM[b]);
}

export interface CategorySummary { tonnes: number; margin: number; grades: number[] }
export interface Summary { indicated: CategorySummary; inferred: CategorySummary; npv: number }

export function summarize(m: BlockModel): Summary {
  const mk = (): CategorySummary => ({ tonnes: 0, margin: 0, grades: [0, 0, 0, 0] });
  const out = { indicated: mk(), inferred: mk(), npv: 0 };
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
  out.npv = out.indicated.margin * NPV_FACTOR - FIXED_INFRA;
  return out;
}
