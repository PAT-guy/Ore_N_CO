import { GRANULATE_CONTRACTS, isContractId, type ContractProgress, type GranulateContractId } from './granulate-contracts';
import { NBX, NBY, NBZ, type BlockModel } from './blocks';
import { readSiteProduction, simulateSiteShift, STOCK_CAPACITY, type ProductionLine, type SiteProduction } from './site-production';
import type { FacilityKind, FacilitySize, SiteLayout } from './site-layout';

export const ROCK_PER_SHIFT = 2400;

export interface QuarryShiftState extends SiteProduction {
  removed: Record<number, number>;
  stockValue: Record<number, number>;
  fractions?: Record<number, Record<string, number>>;
  contract?: GranulateContractId;
  contractProgress?: ContractProgress;
  revenue: number;
  costs: number;
}

export interface QuarryShiftPlan {
  model: BlockModel;
  sequence: readonly number[];
  ore: ReadonlySet<number>;
  marketFactor: number;
  pricePerGrade: number;
}

export function readQuarryShift(saved: QuarryShiftState | undefined, layout: SiteLayout): QuarryShiftState {
  const valid = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;
  const removed: Record<number, number> = {};
  if (saved?.removed && typeof saved.removed === 'object') {
    for (const [key, value] of Object.entries(saved.removed)) {
      const index = Number(key);
      if (Number.isInteger(index) && index >= 0 && index < NBX * NBY * NBZ && Number.isSafeInteger(value) && value > 0) {
        removed[index] = value;
      }
    }
  }
  const production = readSiteProduction(saved, layout, Number.MAX_SAFE_INTEGER);
  const stockValue: Record<number, number> = {};
  const fractions: NonNullable<QuarryShiftState['fractions']> = {};
  production.dispatched = valid(saved?.dispatched) ? saved!.dispatched : 0;
  for (const f of layout.facilities) {
    const capacity = depotCapacity(f.kind, f.size);
    const tonnes = saved?.stocks?.[f.id];
    if (!capacity || !valid(tonnes) || tonnes > capacity + 1e-6) continue;
    production.stocks[f.id] = Math.min(tonnes, capacity);
    const bins = saved?.fractions?.[f.id];
    if (!bins || typeof bins !== 'object') continue;
    let remaining = tonnes;
    fractions[f.id] = {};
    for (const [diameter, mass] of Object.entries(bins).slice(0, 100)) {
      if (!Number.isFinite(Number(diameter)) || Number(diameter) <= 0 || !valid(mass)) continue;
      fractions[f.id][diameter] = Math.min(mass, remaining);
      remaining -= fractions[f.id][diameter];
    }
  }
  for (const [id, tonnes] of Object.entries(production.stocks)) {
    const value = saved?.stockValue?.[Number(id)];
    if (tonnes > 0 && valid(value)) stockValue[Number(id)] = value!;
  }
  const contractProgress: ContractProgress = {};
  for (const [id, quantity] of Object.entries(saved?.contractProgress ?? {})) {
    if (isContractId(id) && valid(quantity)) contractProgress[id] = Math.min(quantity, GRANULATE_CONTRACTS[id].tonnes);
  }
  const contract = isContractId(saved?.contract) ? saved.contract : undefined;
  return { ...production, raw: 0, removed, stockValue, fractions, contract, contractProgress,
    revenue: valid(saved?.revenue) ? saved!.revenue : 0,
    costs: valid(saved?.costs) ? saved!.costs : 0 };
}

export function depotCapacity(kind: FacilityKind, size: FacilitySize) {
  if (kind === 'stock') return STOCK_CAPACITY[size];
  if (kind === 'silos') return [200, 500, 1000][size];
  if (kind === 'waste') return [1000, 2500, 5000][size];
  return 0;
}

export function takeQuarryFeed(state: QuarryShiftState, capacity: number, plan: QuarryShiftPlan) {
  let oreTonnes = 0, waste = 0, value = 0;
  const removed = { ...state.removed };
  if (capacity > 0) for (const block of plan.sequence) {
    if (oreTonnes >= capacity || oreTonnes + waste >= ROCK_PER_SHIFT) break;
    const available = Math.max(0, Math.floor(plan.model.tonnes[block]) - (removed[block] ?? 0));
    const ore = plan.ore.has(block);
    const tonnes = Math.min(available, ROCK_PER_SHIFT - oreTonnes - waste, ore ? capacity - oreTonnes : Infinity);
    if (!tonnes) continue;
    removed[block] = (removed[block] ?? 0) + tonnes;
    if (ore) {
      oreTonnes += tonnes;
      value += tonnes * plan.model.grade[0][block] * plan.pricePerGrade;
    } else waste += tonnes;
  }
  return { oreTonnes, waste, value, removed };
}

export function simulateQuarryShift(state: QuarryShiftState, line: ProductionLine, roadCapacity: number, plan: QuarryShiftPlan) {
  const capacity = simulateSiteShift({ ...state, raw: ROCK_PER_SHIFT }, line, roadCapacity).processed;
  const { oreTonnes, waste, value, removed } = takeQuarryFeed(state, capacity, plan);
  const flow = simulateSiteShift({ ...state, raw: oreTonnes }, line, roadCapacity);
  const stockId = line.stock.id;
  const stockValueStart = state.stockValue[stockId] ?? 0;
  const fromOldStock = Math.min(flow.stockStart, flow.shipped);
  const oldValueSold = flow.stockStart ? stockValueStart * fromOldStock / flow.stockStart : 0;
  const newValueSold = oreTonnes ? value * (flow.shipped - fromOldStock) / oreTonnes : 0;
  const revenue = (oldValueSold + newValueSold) * plan.marketFactor;
  const quarry = plan.model.econ.quarry!;
  const costs = ((oreTonnes + waste) * quarry.mine + oreTonnes * quarry.proc + flow.shipped * quarry.transport)
    * plan.model.econ.envOpex;
  const next: QuarryShiftState = {
    ...flow.next, removed, raw: 0,
    fractions: { ...state.fractions, [stockId]: Object.fromEntries(
      Object.entries(state.fractions?.[stockId] ?? {}).map(([mm, mass]) =>
        [mm, mass * (flow.stockStart ? 1 - fromOldStock / flow.stockStart : 0)]),
    ) },
    stockValue: { ...state.stockValue, [stockId]: flow.stockEnd ? Math.max(0, stockValueStart + value - oldValueSold - newValueSold) : 0 },
    revenue: state.revenue + revenue, costs: state.costs + costs,
  };
  const limiting = oreTonnes + waste === ROCK_PER_SHIFT ? 'capacité d’extraction'
    : oreTonnes < capacity ? 'tonnage restant dans le plan'
    : capacity === ROCK_PER_SHIFT ? 'capacité d’extraction'
    : capacity === STOCK_CAPACITY[line.stock.size] - flow.stockStart + roadCapacity
      ? 'place en stock et débit de la piste' : 'capacité du concasseur';
  return { ...flow, next, waste, revenue, costs, limiting };
}
