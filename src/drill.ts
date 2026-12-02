import { COMMODITIES } from './geology/rocks';
import { CELL_M, idx, NX, type World } from './geology/engine';

export const COST_PER_M = 150;

export interface Hole {
  id: number;
  x: number;
  y: number;
  cells: number;
  cost: number;
  rock: number[];
  grade: number[][]; // [substance][intervalle], 0..1
}

export const holeCost = (cells: number) => cells * CELL_M * COST_PER_M;

export function drillHole(w: World, id: number, x: number, y: number, maxCells: number): Hole {
  const top = w.topZ[y * NX + x];
  const cells = Math.min(maxCells, top + 1);
  const rock: number[] = [];
  const grade: number[][] = COMMODITIES.map(() => []);
  for (let k = 0; k < cells; k++) {
    const i = idx(x, y, top - k);
    rock.push(w.rock[i]);
    COMMODITIES.forEach((_, c) => grade[c].push(w.grade[c][i] / 255));
  }
  return { id, x, y, cells, cost: holeCost(cells), rock, grade };
}

export interface Intercept { from: number; to: number; avg: number }

/** Meilleur intervalle continu au-dessus du seuil de coupure (en mètres de profondeur). */
export function bestIntercept(h: Hole, c: number): Intercept | null {
  const com = COMMODITIES[c];
  const cut = com.cutoff / com.factor;
  let best: Intercept | null = null;
  let start = -1, sum = 0;
  const close = (end: number) => {
    if (start < 0) return;
    const n = end - start;
    const cand = { from: start * CELL_M, to: end * CELL_M, avg: (sum / n) * com.factor };
    if (!best || n * cand.avg > ((best.to - best.from) / CELL_M) * best.avg) best = cand;
    start = -1; sum = 0;
  };
  h.grade[c].forEach((g, k) => {
    if (g >= cut) { if (start < 0) start = k; sum += g; } else close(k);
  });
  close(h.cells);
  return best;
}
