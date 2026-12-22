import { COMMODITIES } from './geology/rocks';
import { CELL_M } from './geology/engine';
import { mulberry32 } from './rng';
import { CAT_INDICATED, BX, BY, NBX, NBY, NBZ, bidx, type BlockModel } from './blocks';

import { isProcessFor, LEACH_ASSUMED, LEACH_PRUDENT, LIMONITE_FE, PROCESS_SETS, PROCESSES, ROUTES, recoveryFactor, type Process, type Route } from './processing';
import { cavingColumns, misfit, UG_METHODS, type UgMethod } from './ug-methods';

export type Method = 'pit' | 'ug';
export interface Plan {
  method: Method;
  /** variante souterraine ; absente dans les anciennes parties, calculées avec les coûts des sous-niveaux et sans effet du pendage */
  ugMethod?: UgMethod;
  /** marge minimale par tonne de minerai ($/t) */
  cutoff: number;
  /** capacité de traitement, Mt par an */
  capacity: number;
  /** chemin de fer : seul moyen d'exporter le fer */
  rail?: boolean;
  /** Phase initiale limitée aux blocs du minerai situés à moins de 100 m. */
  shallowFirst?: boolean;
  /** Traitement renforcé pour les minerais autres que le fer, les granulats et les gemmes. */
  enhancedProcessing?: boolean;
  /** procédé de traitement ; sans effet s'il n'appartient pas à la famille de minerai de la province, absent dans les anciennes parties */
  process?: Process;
  pitGeometry?: PitGeometry;
  startBySector?: boolean;
}

export interface PitGeometry {
  depth: number;
  levelsPerSetback: number;
  eastMin: number;
  eastMax: number;
  /** lignes du modèle, en mètres depuis le bord nord : l'affichage passe par flipNorth */
  northMin: number;
  northMax: number;
}

export const DEFAULT_PIT_GEOMETRY: PitGeometry = {
  depth: 0, levelsPerSetback: 2, eastMin: 0, eastMax: NBX * BX * CELL_M,
  northMin: 0, northMax: NBY * BY * CELL_M,
};

export function readPitGeometry(value?: PitGeometry): PitGeometry {
  const clean = (key: keyof PitGeometry, step: number, max: number) => {
    const n = value?.[key];
    return typeof n === 'number' && Number.isFinite(n)
      ? Math.min(max, Math.max(0, Math.round(n / step) * step)) : DEFAULT_PIT_GEOMETRY[key];
  };
  return {
    depth: clean('depth', 20, 720),
    levelsPerSetback: value?.levelsPerSetback === 1 ? 1 : 2,
    eastMin: clean('eastMin', BX * CELL_M, DEFAULT_PIT_GEOMETRY.eastMax),
    eastMax: clean('eastMax', BX * CELL_M, DEFAULT_PIT_GEOMETRY.eastMax),
    northMin: clean('northMin', BY * CELL_M, DEFAULT_PIT_GEOMETRY.northMax),
    northMax: clean('northMax', BY * CELL_M, DEFAULT_PIT_GEOMETRY.northMax),
  };
}

/** Échange bornes du modèle (croissantes vers le sud) et bornes affichées (croissantes vers le nord). Appliquée deux fois, elle ne change rien. */
export const flipNorth = (g: PitGeometry): PitGeometry =>
  ({ ...g, northMin: DEFAULT_PIT_GEOMETRY.northMax - g.northMax, northMax: DEFAULT_PIT_GEOMETRY.northMax - g.northMin });

export const METHODS: Record<Method, { name: string; mine: number; proc: number; depth: number; fixed: number }> = {
  pit: { name: 'Fosse à ciel ouvert', mine: 10, proc: 34, depth: 0.06, fixed: 150e6 },
  ug: { name: 'Souterrain', mine: 45, proc: 34, depth: 0.15, fixed: 250e6 },
};

const CAPEX_PER_MT = 110e6;
export const RAIL_CAPEX = 200e6;
/** Fer : concassage et criblage seulement, plus le transport ferroviaire. */
const IRON: Record<Method, { mine: number; proc: number; rail: number; depth: number }> = {
  pit: { mine: 3, proc: 6, rail: 14, depth: 0.03 },
  ug: { mine: 22, proc: 6, rail: 12, depth: 0.08 },
};
const IRON_MIN = 45 / 68;
const isIron = (m: BlockModel, b: number) => m.econ.bulkSlot >= 0 && m.grade[m.econ.bulkSlot][b] >= IRON_MIN;
export const QUARRY_MARKET_MT = 1.5;
const DISCOUNT = 0.1;
const TAX = 0.3;
const ROYALTY = 0.03;
const DEPRECIATION_YEARS = 10;
const MAX_YEARS = 40;

export interface YearRow { year: number; oreT: number; wasteT: number; revenue: number; cost: number; tax: number; cashflow: number }
export interface Risk { dilution: number; recovery: number; opexMult: number; capexMult: number; /** inadaptation supposée quand le pendage n'est pas connu (scénario prudent) */ unknownDip?: number; /** réponse à la lixiviation supposée sans essai */ unknownLeach?: number }

const NOMINAL: Record<Method, { dilution: number; recovery: number }> = {
  pit: { dilution: 0.04, recovery: 0.97 },
  ug: { dilution: 0.08, recovery: 0.92 },
};
type Mining = Pick<Plan, 'method' | 'ugMethod'>;
const ugDef = (p: Mining) => p.method === 'ug' && p.ugMethod ? UG_METHODS[p.ugMethod] : undefined;
const nominal = (p: Mining) => { const d = ugDef(p); return d ? { dilution: d.dilution, recovery: d.recovery } : NOMINAL[p.method]; };
const asMining = (p: Method | Mining): Mining => typeof p === 'string' ? { method: p } : p;
export const nominalRisk = (p: Method | Mining): Risk => ({ ...nominal(asMining(p)), opexMult: 1, capexMult: 1 });
/** Méthode mal adaptée au pendage : minerai laissé en place, stérile mélangé et surcoût, à inadaptation totale. */
const MISFIT = { recovery: .35, dilution: .25, cost: .4 };

/** Aléas de l'exploitation réelle, propres au monde. `diff` vaut 0,5 (facile), 1 (normal) ou 1,6 (difficile). */
export function realRisk(mining: Method | Mining, seed: number, diff: number): Risk {
  const r = mulberry32(seed * 17 + 3);
  const n = nominal(asMining(mining));
  return {
    dilution: n.dilution * (0.7 + 0.9 * r() * diff),
    recovery: Math.min(0.99, n.recovery - 0.05 * r() * diff + 0.015),
    opexMult: 1 + 0.25 * r() * diff - 0.03,
    capexMult: 1 + 0.35 * r() * diff - 0.03,
  };
}

export interface Outcome {
  risk: Risk;
  oreT: number;
  wasteT: number;
  strip: number;
  years: number;
  capex: number;
  npv: number;
  rows: YearRow[];
  /** autorisation : années d'instruction avant la production, coût du dossier ; fermeture et remise en état */
  permitYears: number;
  permitCost: number;
  closure: number;
  /** surface touchée (ha) et part des blocs exploités près des habitations (carrière) */
  areaHa: number;
  nearVillage: number;
  /** inadaptation moyenne de la méthode souterraine au pendage, de 0 à 1 */
  misfit?: number;
  /** part du minerai extrait oxydée (au-dessus de la nappe) ou limonitique */
  oxideShare?: number;
}

/** Autorisation et fermeture : tronc commun mines et carrières, montants différents.
 * Mine : titre minier, autorisation d'ouverture de travaux, étude d'impact ; fermeture chère (résidus, drainage acide).
 * Carrière : autorisation ICPE au titre des carrières ; remise en état coordonnée, moins chère à l'hectare. */
export const PERMIT = {
  mine: { years: 3, cost: 8e6, closurePerHa: 200_000, closureUg: 15e6 },
  quarry: { years: 2, cost: 0.6e6, closurePerHa: 20_000, closureUg: 1.5e6 },
  /** mine d'uranium : sûreté radiologique, gestion et surveillance des résidus sur le très long terme. */
  uranium: { years: 5, cost: 15e6, closurePerHa: 1_200_000, closureUg: 60e6 },
};
/** Carrière : au-delà de la zone interdite et jusqu'à 200 m de plus, nuisances (tirs, poussières, bruit) : surcoût et instruction plus longue. */
export const NUISANCE_CELLS = 20, NUISANCE_OPEX = 0.15;

/** Revenu par tonne d'un bloc : le fer exige le chemin de fer et n'est valorisé que seul, les autres blocs ignorent le fer. */
const blockRevenue = (m: BlockModel, b: number, grades: Float32Array[], plan: Plan, path?: number[], route?: Route, response = LEACH_ASSUMED) => {
  const px = (s: number) => (path ? path[s] : 1);
  const bs = m.econ.bulkSlot;
  if (isIron(m, b)) return plan.rail ? m.econ.rev[bs] * px(bs) * grades[bs][b] * COMMODITIES[bs].factor : 0;
  let r = 0;
  // carrière : une tonne ne part que vers un seul débouché, le meilleur
  if (m.econ.quarry) { for (let s = 0; s < 4; s++) r = Math.max(r, m.econ.rev[s] * px(s) * grades[s][b] * COMMODITIES[s].factor); return r; }
  const oxide = isOxide(m, b, grades);
  for (let s = 0; s < 4; s++) if (s !== bs) r += m.econ.rev[s] * px(s) * grades[s][b] * COMMODITIES[s].factor * (route ? recoveryFactor(route, oxide, s, response) : 1);
  return r;
};

/** Partie haute du gisement : sulfures oxydés au-dessus de la nappe, ou limonite reconnue à sa teneur en fer. */
export const isOxide = (m: BlockModel, b: number, grades = m.grade) => m.econ.ore === 'laterite'
  ? grades[3][b] * COMMODITIES[3].factor >= LIMONITE_FE : m.depthM[b] < m.econ.wtDepthM;

/** Circuit suivi par un bloc, décidé sur le modèle estimé. Indéfini si le choix du procédé ne s'applique pas. */
function routeOf(est: BlockModel, b: number, plan: Plan): Route | undefined {
  if (!isProcessFor(est.econ.ore, plan.process) || isIron(est, b)) return undefined;
  const [first, second] = PROCESSES[plan.process].routes;
  return second && routeMargin(est, est, b, plan, second) > routeMargin(est, est, b, plan, first) ? second : first;
}
function routeMargin(est: BlockModel, source: BlockModel, b: number, plan: Plan, route?: Route): number {
  const enhanced = canEnhance(est, b, plan, route);
  return blockRevenue(est, b, source.grade, plan, undefined, route, source.leach) * (enhanced ? 1.03 : 1)
    - productionBlockCost(est, b, plan, enhanced, route);
}

/** Marge par tonne d'un bloc : `est` fournit l'identification (fer) et les coûts, `source` les teneurs. */
export const blockMargin = (est: BlockModel, source: BlockModel, b: number, plan: Plan): number =>
  routeMargin(est, source, b, plan, routeOf(est, b, plan));

/** Contribution de chaque substance au revenu par tonne d'un bloc (fer seul pour un bloc ferrifère). */
export const revenueBreakdown = (m: BlockModel, b: number, plan: Plan): number[] =>
  COMMODITIES.map((c, s) => {
    const iron = isIron(m, b);
    if ((s === m.econ.bulkSlot) !== iron) return 0;
    if (iron && !plan.rail) return 0;
    return m.econ.rev[s] * m.grade[s][b] * c.factor;
  });

/** Exhaure : en dessous de la nappe, coût par tonne proportionnel à l'humidité et à la profondeur noyée. */
const dewatering = (m: BlockModel, b: number) => 6 * m.econ.wet * Math.max(0, m.depthM[b] - m.econ.wtDepthM) / 100;

/** Coûts de la méthode, remplacés par ceux de la carrière si la province en a. */
const meth = (m: BlockModel, plan: Mining) => {
  const base = methodBase(m, plan.method), d = ugDef(plan);
  if (!d) return base;
  // les coûts souterrains d'une carrière sont déjà ceux de chambres et piliers
  const ref = m.econ.quarry ? UG_METHODS.rooms : { mine: 1, fixed: 1 };
  return { ...base, mine: base.mine * d.mine / ref.mine, fixed: base.fixed * d.fixed / ref.fixed };
};
const methodBase = (m: BlockModel, method: Method) => {
  const c = m.econ.costs;
  if (c) return method === 'pit'
    ? { name: METHODS.pit.name, mine: c.mine, proc: c.proc, depth: 0.04, fixed: c.fixed }
    : { name: METHODS.ug.name, mine: c.mine * 8, proc: c.proc, depth: 0.1, fixed: c.fixed * 1.5 };
  const q = m.econ.quarry;
  if (!q) return method === 'pit' && m.econ.soft ? { ...METHODS.pit, ...m.econ.soft } : METHODS[method];
  return method === 'pit'
    ? { name: METHODS.pit.name, mine: q.mine, proc: q.proc + q.transport, depth: 0.01, fixed: q.fixed }
    : { name: METHODS.ug.name, mine: q.mine * 5, proc: q.proc + q.transport, depth: 0.03, fixed: q.fixed * 3 };
};

const blockCost = (m: BlockModel, b: number, plan: Mining, route?: Route) => {
  let c: number;
  if (isIron(m, b)) {
    const i = IRON[plan.method];
    c = i.mine * (ugDef(plan)?.mine ?? 1) + i.proc + i.rail + i.depth * m.depthM[b];
  } else {
    const p = meth(m, plan);
    c = p.mine + ((route && ROUTES[route].proc) ?? p.proc) + p.depth * m.depthM[b];
  }
  return (c + dewatering(m, b)) * m.econ.envOpex;
};

const canEnhance = (m: BlockModel, b: number, plan: Plan, route?: Route) =>
  !!plan.enhancedProcessing && (!route || route === 'flotation') && !m.econ.quarry && !m.econ.costs && !isIron(m, b);

function productionBlockCost(m: BlockModel, b: number, plan: Plan, enhanced: boolean, route?: Route): number {
  const extra = enhanced ? 0.1 * meth(m, plan).proc * m.econ.envOpex : 0;
  return blockCost(m, b, plan, route) + extra;
}

export interface Design { shell: Uint8Array | null; ore: number[]; sequence: number[] }

/** Choix des blocs à exploiter, sur la base du modèle estimé. */
export function design(est: BlockModel, plan: Plan): Design {
  const size = NBX * NBY * NBZ;
  let ore: number[] = [];
  const margins = new Float64Array(size).fill(NaN);
  const margin = (b: number) => Number.isNaN(margins[b]) ? (margins[b] = blockMargin(est, est, b, plan)) : margins[b];
  const geometry = readPitGeometry(plan.method === 'pit' ? plan.pitGeometry : undefined);
  const x0 = geometry.eastMin / (BX * CELL_M), x1 = geometry.eastMax / (BX * CELL_M);
  const y0 = geometry.northMin / (BY * CELL_M), y1 = geometry.northMax / (BY * CELL_M);
  const bounded = x0 > 0 || y0 > 0 || x1 < NBX || y1 < NBY;
  const fits = (b: number) => {
    const i = b % NBX, j = Math.floor(b / NBX) % NBY, k = Math.floor(b / (NBX * NBY));
    if (i < x0 || i >= x1 || j < y0 || j >= y1) return false;
    for (let level = k + 1; level < NBZ; level++) {
      const r = Math.floor((level - k) / geometry.levelsPerSetback);
      if (i - r >= x0 && i + r < x1 && j - r >= y0 && j + r < y1) continue;
      for (let y = Math.max(0, j - r); y <= Math.min(NBY - 1, j + r); y++) {
        for (let x = Math.max(0, i - r); x <= Math.min(NBX - 1, i + r); x++) {
          if ((x < x0 || x >= x1 || y < y0 || y >= y1) && est.tonnes[bidx(x, y, level)] > 0) return false;
        }
      }
    }
    return true;
  };
  if (plan.method === 'ug' && plan.ugMethod === 'caving') {
    ore = cavingColumns(est, NBZ, b => est.cat[b] === CAT_INDICATED && est.tonnes[b] > 0 && !est.econ.forbidden?.[b % (NBX * NBY)],
      margin, plan.cutoff);
    return { shell: null, ore, sequence: ore };
  }
  for (let b = 0; b < size; b++) {
    if (est.cat[b] !== CAT_INDICATED || est.tonnes[b] <= 0) continue;
    if (est.econ.forbidden?.[b % (NBX * NBY)]) continue; // carrière : habitations et rivière
    if (geometry.depth && est.depthM[b] > geometry.depth) continue;
    if (margin(b) >= plan.cutoff && (!bounded || fits(b))) ore.push(b);
  }
  if (plan.method === 'ug') {
    ore.sort((a, b) => margin(b) - margin(a));
    return { shell: null, ore, sequence: ore };
  }
  // fosse : on retire le niveau de minerai le plus bas tant que la coque ne paie pas son découverture
  for (let guard = 0; guard < NBZ; guard++) {
    if (!ore.length) return { shell: null, ore, sequence: [] };
    const shell = pitShell(est, ore, geometry.levelsPerSetback);
    let value = 0;
    const oreSet = new Set(ore);
    for (let b = 0; b < size; b++) {
      if (!shell[b]) continue;
      if (oreSet.has(b)) value += est.tonnes[b] * margin(b);
      else value -= est.tonnes[b] * meth(est, { method: 'pit' }).mine * est.econ.envOpex;
    }
    if (value >= 0) {
      const sequence = pitSequence(shell);
      if (plan.startBySector && ore.length > 1) {
        let starterShell = shell, leastWaste = Infinity;
        const options = [...ore].sort((a, b) => est.depthM[a] - est.depthM[b]).slice(0, 24);
        for (const candidate of options) {
          const sector = pitShell(est, [candidate], geometry.levelsPerSetback);
          let waste = 0;
          for (const block of pitSequence(sector)) {
            if (oreSet.has(block)) break;
            waste += est.tonnes[block];
          }
          if (waste < leastWaste) { starterShell = sector; leastWaste = waste; }
          if (!waste) break;
        }
        return { shell, ore, sequence: [...pitSequence(starterShell), ...sequence.filter(b => !starterShell[b])] };
      }
      const shallow = plan.shallowFirst ? ore.filter((b) => est.depthM[b] <= 100) : [];
      if (shallow.length > 0 && shallow.length < ore.length) {
        const firstShell = pitShell(est, shallow, geometry.levelsPerSetback);
        return { shell, ore, sequence: [...pitSequence(firstShell), ...sequence.filter((b) => !firstShell[b])] };
      }
      return { shell, ore, sequence };
    }
    const kOf = (b: number) => Math.floor(b / (NBX * NBY));
    const lowest = Math.min(...ore.map(kOf));
    ore = ore.filter((b) => kOf(b) !== lowest);
  }
  return { shell: null, ore: [], sequence: [] };
}

/** Coque de la fosse : au-dessus de chaque bloc de minerai, l'emprise s'élargit d'un bloc tous les `levelsPerSetback` niveaux. */
function pitShell(est: BlockModel, ore: number[], levelsPerSetback: number): Uint8Array {
  const layer = NBX * NBY, shell = new Uint8Array(layer * NBZ), isOre = new Uint8Array(layer * NBZ);
  let bottom = NBZ;
  for (const b of ore) { isOre[b] = 1; bottom = Math.min(bottom, Math.floor(b / layer)); }
  // une emprise par classe de niveaux, élargie de proche en proche en montant
  const fields = Array.from({ length: levelsPerSetback }, () => new Uint8Array(layer));
  for (let k = bottom; k < NBZ; k++) {
    const phase = k % levelsPerSetback, before = fields[phase], field = isOre.slice(k * layer, (k + 1) * layer);
    for (let j = 0; j < NBY; j++) for (let i = 0; i < NBX; i++) {
      if (!before[j * NBX + i]) continue;
      for (let y = Math.max(0, j - 1); y <= Math.min(NBY - 1, j + 1); y++)
        for (let x = Math.max(0, i - 1); x <= Math.min(NBX - 1, i + 1); x++) field[y * NBX + x] = 1;
    }
    fields[phase] = field;
    for (const f of fields) for (let c = 0; c < layer; c++) if (f[c] && est.tonnes[k * layer + c] > 0) shell[k * layer + c] = 1;
  }
  return shell;
}

export function pitSectorSequence(model: BlockModel, target: number, levelsPerSetback: number) {
  return pitSequence(pitShell(model, [target], levelsPerSetback));
}

function pitSequence(shell: Uint8Array): number[] {
  const seq: number[] = [];
  for (let k = NBZ - 1; k >= 0; k--)
    for (let j = 0; j < NBY; j++)
      for (let i = 0; i < NBX; i++) if (shell[bidx(i, j, k)]) seq.push(bidx(i, j, k));
  return seq;
}

/** Indice des cours (1 = référence) après `month` mois d'exploration : marche aléatoire avec retour à la moyenne,
 * environ 5 % de volatilité par mois, chocs rares. Déterministe pour un monde donné. */
export function marketIndex(seed: number, month: number, diff = 1): number[] {
  const r = mulberry32(seed * 101 + 9);
  const gauss = () => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const x = COMMODITIES.map(() => 0);
  for (let m = 0; m < Math.min(month, 240); m++)
    for (let c = 0; c < x.length; c++) {
      x[c] = 0.97 * x[c] + 0.05 * diff * gauss();
      if (r() < 0.01 * diff) x[c] += (r() < 0.5 ? -1 : 1) * (0.1 + 0.1 * r());
    }
  return x.map(Math.exp);
}

/** Trajectoire de cours propre au monde : retour à la moyenne, volatilité d'environ 18 % par an. */
export function pricePath(seed: number, diff = 1, start?: number[]): number[][] {
  const r = mulberry32(seed * 13 + 5);
  const gauss = () => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  return COMMODITIES.map((_, c) => {
    let x = start ? Math.log(start[c]) : 0;
    return Array.from({ length: MAX_YEARS + 1 }, () => {
      x = 0.85 * x + 0.16 * diff * gauss();
      if (r() < 0.05 * diff) x -= 0.25 + 0.15 * r(); // choc de cours
      return Math.exp(x);
    });
  });
}

/** Simule l'exploitation du plan avec les teneurs de `source`. Sans trajectoire, les cours restent constants. */
export function simulate(est: BlockModel, source: BlockModel, plan: Plan, d: Design, path: number[][] | undefined, risk: Risk): Outcome {
  const oreSet = new Set(d.ore);
  // carrière : le marché local (rayon de livraison en camion) absorbe au plus QUARRY_MARKET_MT par an
  const capT = (est.econ.quarry ? Math.min(plan.capacity, QUARRY_MARKET_MT) : plan.capacity) * 1e6;
  const rows: YearRow[] = [];
  const P = est.econ.quarry ? PERMIT.quarry : est.econ.uranium ? PERMIT.uranium : PERMIT.mine;
  const v = est.econ.quarry?.village;
  const nearV = (b: number) => {
    if (!v) return false;
    const c = b % (NBX * NBY), i = c % NBX, j = Math.floor(c / NBX);
    const dd = Math.hypot(i * 4 + 2 - v.x, j * 4 + 2 - v.y) - v.r - 20;
    return dd < NUISANCE_CELLS;
  };
  let nNear = 0, nSeq = 0;
  const cols = new Set<number>();
  for (const b of d.sequence) { cols.add(b % (NBX * NBY)); nSeq++; if (nearV(b)) nNear++; }
  const nearVillage = nSeq ? nNear / nSeq : 0;
  const permitYears = d.sequence.length ? P.years + (nearVillage > 0 ? 1 : 0) : 0;
  let year = 1 + permitYears, oreT = 0, wasteT = 0, rev = 0, cost = 0;
  let totalOre = 0, totalWaste = 0, misfitT = 0, oxideT = 0;
  const close = () => {
    const royalty = ROYALTY * rev;
    rows.push({ year, oreT, wasteT, revenue: rev, cost: cost + royalty, tax: 0, cashflow: 0 });
    year++; oreT = 0; wasteT = 0; rev = 0; cost = 0;
  };
  for (const b of d.sequence) {
    let t = est.tonnes[b];
    if (oreSet.has(b)) {
      t *= ugDef(plan)?.extraction ?? 1;
      const p = path ? path.map((s) => s[Math.min(year - permitYears, MAX_YEARS)]) : undefined;
      const route = routeOf(est, b, plan);
      const enhanced = canEnhance(est, b, plan, route);
      if (isOxide(est, b)) oxideT += t;
      const bad = plan.method === 'ug' && plan.ugMethod
        ? Math.max(misfit(plan.ugMethod, source.dipAt?.(b)), source.dipAt?.(b) === undefined && plan.ugMethod !== 'fill' ? risk.unknownDip ?? 0 : 0) : 0;
      misfitT += bad * t;
      const recovery = Math.min(1, risk.recovery * (enhanced ? 1.03 : 1)) * (1 - MISFIT.recovery * bad);
      rev += t * blockRevenue(est, b, source.grade, plan, p, route, source.leach ?? risk.unknownLeach) * recovery;
      cost += t * productionBlockCost(est, b, plan, enhanced, route) * (1 + risk.dilution + MISFIT.dilution * bad) * (1 + MISFIT.cost * bad) * risk.opexMult * (nearV(b) ? 1 + NUISANCE_OPEX : 1);
      oreT += t; totalOre += t;
    } else {
      cost += t * meth(est, plan).mine * est.econ.envOpex * risk.opexMult;
      wasteT += t; totalWaste += t;
    }
    if (oreT >= capT && year - permitYears < MAX_YEARS) close();
  }
  if (oreT > 0 || wasteT > 0) close();
  const process = isProcessFor(est.econ.ore, plan.process) ? PROCESSES[plan.process] : undefined;
  const capex = (meth(est, plan).fixed + (process?.fixed ?? 0) + (est.econ.quarry?.perMt ?? est.econ.costs?.perMt ?? process?.perMt ?? CAPEX_PER_MT) * plan.capacity + (plan.rail ? RAIL_CAPEX : 0)) * est.econ.envCapex * risk.capexMult;
  const permitCost = d.sequence.length ? P.cost : 0;
  // l'usine se construit pendant la dernière année d'instruction : le capex est actualisé d'autant
  let npv = -permitCost - capex / (1 + DISCOUNT) ** Math.max(0, permitYears - 1);
  const areaHa = plan.method === 'pit' || plan.ugMethod === 'caving' ? cols.size * 0.16 : 0; // le foudroyage fait s'affaisser la surface
  const closure = d.sequence.length ? (plan.method === 'pit' ? areaHa * P.closurePerHa : P.closureUg + areaHa * P.closurePerHa) : 0;
  // mise sous cocon : l'exploitation s'arrête après deux années de flux négatif
  let neg = 0, wasPositive = false;
  for (let n = 0; n < rows.length; n++) {
    const row = rows[n];
    const depreciation = n < DEPRECIATION_YEARS ? capex / DEPRECIATION_YEARS : 0;
    const base = row.revenue - row.cost - depreciation;
    row.tax = Math.max(0, base) * TAX;
    row.cashflow = row.revenue - row.cost - row.tax;
    npv += row.cashflow / (1 + DISCOUNT) ** row.year;
    if (row.cashflow > 0) wasPositive = true;
    neg = row.cashflow < 0 && wasPositive ? neg + 1 : 0; // le découvrement initial d'une fosse n'est pas un arrêt
    if (neg >= 2) { rows.length = n + 1; break; }
  }
  // fermeture et remise en état, dues à la fin de l'exploitation (garanties financières constituées dès le départ)
  const endYear = rows.length ? rows[rows.length - 1].year + 1 : 1;
  npv -= closure / (1 + DISCOUNT) ** endYear;
  return { risk, oreT: totalOre, wasteT: totalWaste, strip: totalOre ? totalWaste / totalOre : 0, years: rows.length, capex, npv, rows, permitYears, permitCost, closure, areaHa, nearVillage, misfit: totalOre ? misfitT / totalOre : 0, oxideShare: totalOre ? oxideT / totalOre : 0 };
}

/** Prévision sur le modèle estimé, cours constants, aléas nominaux. */
export function forecast(est: BlockModel, plan: Plan, d = design(est, plan)): Outcome {
  return simulate(est, est, plan, d, undefined, nominalRisk(plan));
}

/** Sensibilité des flux à un autre niveau de cours, avec les mêmes blocs et le même plan. */
export function forecastAtPrices(est: BlockModel, plan: Plan, factor: number): Outcome {
  const path = COMMODITIES.map(() => Array<number>(MAX_YEARS + 1).fill(factor));
  return simulate(est, est, plan, design(est, plan), path, nominalRisk(plan));
}

/** Scénario prudent : dilution x1,5, récupération -3 points, coûts +10 %, capex +25 %, cours constants. */
export function prudent(est: BlockModel, plan: Plan, d = design(est, plan)): Outcome {
  const n = nominalRisk(plan);
  return simulate(est, est, plan, d, undefined, { dilution: n.dilution * 1.5, recovery: n.recovery - 0.03, opexMult: 1.1, capexMult: 1.25, unknownDip: .5, unknownLeach: LEACH_PRUDENT });
}

/** Résultat réel : mêmes blocs, teneurs vraies, cours variables et aléas tirés. */
export function realize(est: BlockModel, tru: BlockModel, plan: Plan, seed: number, diff = 1, start?: number[]): Outcome {
  return simulate(est, tru, plan, design(est, plan), pricePath(seed, diff, start), realRisk(plan, seed, diff));
}

/** Meilleure VAN atteignable avec une connaissance parfaite du gisement, dans les mêmes conditions réelles. */
/**
 * Résultat servant au score : teneurs vraies et aléas d'exploitation, mais cours de référence constants.
 * Le joueur ne contrôle pas les cours, le score ne doit pas récompenser la chance sur le marché.
 */
export function scoreRealize(est: BlockModel, tru: BlockModel, plan: Plan, seed: number, diff = 1): Outcome {
  return simulate(est, tru, plan, design(est, plan), undefined, realRisk(plan, seed, diff));
}

/**
 * Part du fondateur après financement de l'exploration par émission d'actions :
 * dépenser tout le budget dilue la part à 50 %. L'argent non dépensé garde donc une valeur.
 */
export const founderShare = (spent: number, budget: number) => Math.max(0.5, 1 - 0.5 * (spent / budget));

/** Meilleure VAN atteignable avec connaissance parfaite, mêmes aléas, cours de référence (comme le score). */
export function potential(tru: BlockModel, seed: number, diff = 1, nominal = false): { npv: number; plan: Plan | null } {
  let best = 0;
  let bestPlan: Plan | null = null;
  const path = undefined;
  const processes: (Process | undefined)[] = tru.econ.ore ? PROCESS_SETS[tru.econ.ore] : [undefined];
  // terrain tendre et superficiel : une mine souterraine n'y tiendrait pas
  const minings: Mining[] = [{ method: 'pit' }, ...(tru.econ.soft ? [] : Object.keys(UG_METHODS) as UgMethod[]).map(ugMethod => ({ method: 'ug' as const, ugMethod }))];
  for (const mining of minings)
    for (const process of processes)
    for (const cutoff of [0, 20, 40])
    for (const rail of tru.econ.bulkSlot >= 0 ? [false, true] : [false])
    {
      const d = design(tru, { ...mining, process, cutoff, capacity: 1, rail });
      for (const capacity of [0.5, 1.5, 3, 6, 10]) {
        const plan = { ...mining, process, cutoff, capacity, rail };
        const o = simulate(tru, tru, plan, d, path, nominal ? { ...nominalRisk(mining), unknownDip: .5 } : realRisk(mining, seed, diff));
        if (o.npv > best) { best = o.npv; bestPlan = plan; }
      }
    }
  return { npv: best, plan: bestPlan };
}
