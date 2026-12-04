import { COMMODITIES } from './geology/rocks';
import { CELL_M, idx, NX, NY, NZ, type World } from './geology/engine';
import { Rock } from './geology/rocks';

export const COST_PER_M = 150;

export interface Hole {
  id: number;
  x: number;
  y: number;
  cells: number;
  cost: number;
  /** azimut (degrés depuis le nord, sens horaire) et plongée (degrés sous l'horizontale, 90 = vertical) */
  az: number;
  plunge: number;
  /** position de chaque échantillon, en coordonnées de cellule (x et y au centre, z indice de cellule) */
  px: number[];
  py: number[];
  pz: number[];
  /** interrompu faute de budget */
  truncated: boolean;
  rock: number[];
  /** zone d'altération de chaque échantillon */
  alt: number[];
  grade: number[][]; // [substance][intervalle], 0..1
}

/** Coût de forage relatif par roche : les roches dures usent plus d'outils. */
const ROCK_COST = [1, 0.8, 1, 0.8, 0.9, 1.3, 1.1, 1.5, 1.4, 1.3, 1.4, 1.3, 0.9, 1.2, 1.4, 1.5, 1.4, 1.5];

export const holeCost = (cells: number) => cells * CELL_M * COST_PER_M;

/** Direction d'un forage dans le repère de la carte : x vers l'est, y vers le sud, z vers le haut. */
export function holeDir(az: number, plunge: number): [number, number, number] {
  const a = (az * Math.PI) / 180, p = (plunge * Math.PI) / 180;
  return [Math.sin(a) * Math.cos(p), -Math.cos(a) * Math.cos(p), -Math.sin(p)];
}

/** Fore depuis la cellule (x, y), le long d'une direction, par pas d'une cellule (10 m). */
export function drillHole(w: World, id: number, x: number, y: number, maxCells: number, budget = Infinity, az = 0, plunge = 90): Hole {
  const top = w.topZ[y * NX + x];
  const [dx, dy, dz] = holeDir(az, plunge);
  const rock: number[] = [];
  const alt: number[] = [];
  const grade: number[][] = COMMODITIES.map(() => []);
  const px: number[] = [], py: number[] = [], pz: number[] = [];
  let cost = 0, truncated = false;
  let fx = x + 0.5, fy = y + 0.5, fz = top + 0.5;
  for (let k = 0; k < maxCells; k++) {
    const cx = Math.floor(fx), cy = Math.floor(fy), cz = Math.floor(fz);
    if (cx < 0 || cy < 0 || cx >= NX || cy >= NY || cz < 0 || cz >= NZ) break;
    const i = idx(cx, cy, cz);
    if (w.rock[i] === Rock.Air) break; // le trou ressort à flanc de relief
    const c = CELL_M * COST_PER_M * ROCK_COST[w.rock[i]] * w.env.drill;
    if (cost + c > budget) { truncated = true; break; }
    cost += c;
    rock.push(w.rock[i]);
    alt.push(w.alt[i]);
    COMMODITIES.forEach((_, s) => grade[s].push(w.grade[s][i] / 255));
    px.push(cx + 0.5); py.push(cy + 0.5); pz.push(cz);
    fx += dx; fy += dy; fz += dz;
  }
  return { id, x, y, cells: rock.length, cost, rock, alt, grade, az, plunge, px, py, pz, truncated };
}

export interface Intercept { from: number; to: number; avg: number }

/** Meilleur intervalle continu au-dessus du seuil de coupure (en mètres le long du trou). */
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

/** Tracé prévu d'un forage, calculé sur la seule topographie (connue du joueur), sans révéler les roches. */
export function previewTrace(w: World, x: number, y: number, maxCells: number, az: number, plunge: number): { px: number[]; py: number[]; pz: number[]; cells: number; estCost: number } {
  const top = w.topZ[y * NX + x];
  const [dx, dy, dz] = holeDir(az, plunge);
  const px: number[] = [], py: number[] = [], pz: number[] = [];
  let fx = x + 0.5, fy = y + 0.5, fz = top + 0.5;
  for (let k = 0; k < maxCells; k++) {
    const cx = Math.floor(fx), cy = Math.floor(fy), cz = Math.floor(fz);
    if (cx < 0 || cy < 0 || cx >= NX || cy >= NY || cz < 0 || cz > w.topZ[cy * NX + cx]) break;
    px.push(cx + 0.5); py.push(cy + 0.5); pz.push(cz);
    fx += dx; fy += dy; fz += dz;
  }
  return { px, py, pz, cells: px.length, estCost: px.length * CELL_M * COST_PER_M * w.env.drill };
}
