import { COMMODITIES } from './geology/rocks';
import { mulberry32 } from './rng';
import { CAT_INDICATED, NBX, NBY, NBZ, bidx, type BlockModel } from './blocks';

export type Method = 'pit' | 'ug';
export interface Plan { method: Method; /** marge minimale par tonne de minerai ($/t) */ cutoff: number; /** capacité de traitement, Mt par an */ capacity: number }

export const METHODS: Record<Method, { name: string; mine: number; proc: number; depth: number; fixed: number }> = {
  pit: { name: 'Fosse à ciel ouvert', mine: 18, proc: 40, depth: 0.06, fixed: 80e6 },
  ug: { name: 'Souterrain', mine: 45, proc: 40, depth: 0.15, fixed: 140e6 },
};

const CAPEX_PER_MT = 55e6;
const DISCOUNT = 0.1;
const TAX = 0.3;
const ROYALTY = 0.03;
const DEPRECIATION_YEARS = 10;
const MAX_YEARS = 40;
const PIT_SLOPE = 2; // 1 bloc de recul horizontal par 2 blocs de profondeur

export interface YearRow { year: number; oreT: number; wasteT: number; revenue: number; cost: number; tax: number; cashflow: number }
export interface Outcome {
  oreT: number;
  wasteT: number;
  strip: number;
  years: number;
  capex: number;
  npv: number;
  rows: YearRow[];
}

const revenueAt = (m: BlockModel, b: number, grades: Float32Array[], path?: number[]) => {
  let r = 0;
  COMMODITIES.forEach((c, s) => (r += m.econ.rev[s] * (path ? path[s] : 1) * grades[s][b] * c.factor));
  return r;
};

const oreCost = (m: BlockModel, b: number, method: Method) => {
  const p = METHODS[method];
  return p.mine + p.proc + p.depth * m.depthM[b];
};

interface Design { shell: Uint8Array | null; ore: number[]; sequence: number[] }

/** Choix des blocs à exploiter, sur la base du modèle estimé. */
export function design(est: BlockModel, plan: Plan): Design {
  const size = NBX * NBY * NBZ;
  let ore: number[] = [];
  for (let b = 0; b < size; b++) {
    if (est.cat[b] !== CAT_INDICATED || est.tonnes[b] <= 0) continue;
    if (revenueAt(est, b, est.grade) - oreCost(est, b, plan.method) >= plan.cutoff) ore.push(b);
  }
  if (plan.method === 'ug') {
    ore.sort((a, b) => revenueAt(est, b, est.grade) - oreCost(est, b, 'ug') - (revenueAt(est, a, est.grade) - oreCost(est, a, 'ug')));
    return { shell: null, ore, sequence: ore };
  }
  // fosse : on retire le niveau de minerai le plus bas tant que la coque ne paie pas son découverture
  for (let guard = 0; guard < NBZ; guard++) {
    if (!ore.length) return { shell: null, ore, sequence: [] };
    const shell = pitShell(est, ore);
    let value = 0;
    const oreSet = new Set(ore);
    for (let b = 0; b < size; b++) {
      if (!shell[b]) continue;
      if (oreSet.has(b)) value += est.tonnes[b] * (revenueAt(est, b, est.grade) - oreCost(est, b, 'pit'));
      else value -= est.tonnes[b] * METHODS.pit.mine;
    }
    if (value >= 0) return { shell, ore, sequence: pitSequence(shell) };
    const kOf = (b: number) => Math.floor(b / (NBX * NBY));
    const lowest = Math.min(...ore.map(kOf));
    ore = ore.filter((b) => kOf(b) !== lowest);
  }
  return { shell: null, ore: [], sequence: [] };
}

function pitShell(est: BlockModel, ore: number[]): Uint8Array {
  const shell = new Uint8Array(NBX * NBY * NBZ);
  for (const b of ore) {
    const i = b % NBX, j = Math.floor(b / NBX) % NBY, k = Math.floor(b / (NBX * NBY));
    for (let k2 = k; k2 < NBZ; k2++) {
      const r = Math.floor((k2 - k) / PIT_SLOPE);
      for (let dj = -r; dj <= r; dj++)
        for (let di = -r; di <= r; di++) {
          const ii = i + di, jj = j + dj;
          if (ii < 0 || jj < 0 || ii >= NBX || jj >= NBY) continue;
          const bb = bidx(ii, jj, k2);
          if (est.tonnes[bb] > 0) shell[bb] = 1;
        }
    }
  }
  return shell;
}

function pitSequence(shell: Uint8Array): number[] {
  const seq: number[] = [];
  for (let k = NBZ - 1; k >= 0; k--)
    for (let j = 0; j < NBY; j++)
      for (let i = 0; i < NBX; i++) if (shell[bidx(i, j, k)]) seq.push(bidx(i, j, k));
  return seq;
}

/** Trajectoire de cours propre au monde : retour à la moyenne, volatilité d'environ 18 % par an. */
export function pricePath(seed: number): number[][] {
  const r = mulberry32(seed * 13 + 5);
  const gauss = () => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  return COMMODITIES.map(() => {
    let x = 0;
    return Array.from({ length: MAX_YEARS + 1 }, () => {
      x = 0.85 * x + 0.18 * gauss();
      return Math.exp(x);
    });
  });
}

/** Simule l'exploitation du plan avec les teneurs de `source`. Sans trajectoire, les cours restent constants. */
export function simulate(est: BlockModel, source: BlockModel, plan: Plan, d: Design, path?: number[][]): Outcome {
  const oreSet = new Set(d.ore);
  const capT = plan.capacity * 1e6;
  const rows: YearRow[] = [];
  let year = 1, oreT = 0, wasteT = 0, rev = 0, cost = 0;
  let totalOre = 0, totalWaste = 0;
  const close = () => {
    const royalty = ROYALTY * rev;
    rows.push({ year, oreT, wasteT, revenue: rev, cost: cost + royalty, tax: 0, cashflow: 0 });
    year++; oreT = 0; wasteT = 0; rev = 0; cost = 0;
  };
  for (const b of d.sequence) {
    const t = est.tonnes[b];
    if (oreSet.has(b)) {
      const p = path ? path.map((s) => s[Math.min(year, MAX_YEARS)]) : undefined;
      rev += t * revenueAt(est, b, source.grade, p);
      cost += t * oreCost(est, b, plan.method);
      oreT += t; totalOre += t;
    } else {
      cost += t * METHODS[plan.method].mine;
      wasteT += t; totalWaste += t;
    }
    if (oreT >= capT && year < MAX_YEARS) close();
  }
  if (oreT > 0 || wasteT > 0) close();
  const capex = METHODS[plan.method].fixed + CAPEX_PER_MT * plan.capacity;
  let npv = -capex;
  rows.forEach((row, n) => {
    const depreciation = n < DEPRECIATION_YEARS ? capex / DEPRECIATION_YEARS : 0;
    const base = row.revenue - row.cost - depreciation;
    row.tax = Math.max(0, base) * TAX;
    row.cashflow = row.revenue - row.cost - row.tax;
    npv += row.cashflow / (1 + DISCOUNT) ** row.year;
  });
  return { oreT: totalOre, wasteT: totalWaste, strip: totalOre ? totalWaste / totalOre : 0, years: rows.length, capex, npv, rows };
}

/** Prévision sur le modèle estimé, cours constants. */
export function forecast(est: BlockModel, plan: Plan): Outcome {
  return simulate(est, est, plan, design(est, plan));
}

/** Résultat réel : mêmes blocs, teneurs vraies et cours variables. */
export function realize(est: BlockModel, tru: BlockModel, plan: Plan, seed: number): Outcome {
  return simulate(est, tru, plan, design(est, plan), pricePath(seed));
}
