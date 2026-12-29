import { pitSectorSequence } from './mine';
import { CELL_M } from './geology/engine';
import { SERVICE_INTERVAL, TRUCK_MAX } from './quarry-operations';
import { GRANULATE_CONTRACTS, contractComplete, isContractId, type ContractProgress, type GranulateContractId } from './granulate-contracts';
import { BX, BY, NBX, NBY, NBZ, type BlockModel } from './blocks';
import { readSiteProduction, simulateSiteShift, STOCK_CAPACITY, type ProductionLine, type SiteProduction } from './site-production';
import type { FacilityKind, FacilitySize, SiteLayout } from './site-layout';

export const ROCK_PER_SHIFT = 2400;

export interface QuarryShiftState extends SiteProduction {
  removed: Record<number, number>;
  stockValue: Record<number, number>;
  fractions?: Record<number, Record<string, number>>;
  contract?: GranulateContractId;
  contractProgress?: ContractProgress;
  lastTicket?: { wages?: number; processed: number; shipped: number; revenue: number; costs: number;
    waste?: number; exportedSpoil?: number; spoilExportCost?: number; wasteMiningCost?: number };
  serviceShifts?: number;
  trucks?: Record<number, number>;
  spoil?: number;
  outsourceSpoil?: boolean;
  sectorTarget?: number;
  restored?: number[];
  revenue: number;
  costs: number;
}

export interface QuarryShiftPlan {
  model: BlockModel;
  sequence: readonly number[];
  ore: ReadonlySet<number>;
  marketFactor: number;
  pricePerGrade: number;
  gravelPricePerGrade?: number;
  sectorSetback?: number;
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
  const contract = isContractId(saved?.contract) && !contractComplete(saved.contract, contractProgress)
    ? saved.contract : undefined;
  const trucks: Record<number, number> = {};
  for (const f of layout.facilities) {
    const n = saved?.trucks?.[f.id];
    if (typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= TRUCK_MAX) trucks[f.id] = n;
  }
  const restored = Array.isArray(saved?.restored)
    ? [...new Set(saved.restored.filter(col => Number.isInteger(col) && col >= 0 && col < NBX * NBY))] : [];
  const ticket = saved?.lastTicket;
  const lastTicket = ticket && [ticket.processed, ticket.shipped, ticket.revenue, ticket.costs].every(valid)
    ? { wages: valid(ticket.wages) ? ticket.wages : undefined, processed: ticket.processed, shipped: ticket.shipped, revenue: ticket.revenue, costs: ticket.costs,
      waste: valid(ticket.waste) ? ticket.waste : undefined,
      exportedSpoil: valid(ticket.exportedSpoil) ? ticket.exportedSpoil : undefined,
      spoilExportCost: valid(ticket.spoilExportCost) ? ticket.spoilExportCost : undefined,
      wasteMiningCost: valid(ticket.wasteMiningCost) ? ticket.wasteMiningCost : undefined } : undefined;
  return { ...production, lastTicket, raw: 0, removed, stockValue, fractions, contract, contractProgress, trucks, restored, serviceShifts: valid(saved?.serviceShifts) ? Math.min(2 * SERVICE_INTERVAL, Math.floor(saved.serviceShifts)) : 0, spoil: valid(saved?.spoil) ? saved.spoil : 0, outsourceSpoil: saved?.outsourceSpoil === true,
    sectorTarget: valid(saved?.sectorTarget) && Number.isInteger(saved.sectorTarget) && saved.sectorTarget < NBX * NBY * NBZ ? saved.sectorTarget : undefined,
    revenue: valid(saved?.revenue) ? saved!.revenue : 0,
    costs: valid(saved?.costs) ? saved!.costs : 0 };
}

export function depotCapacity(kind: FacilityKind, size: FacilitySize) {
  if (kind === 'stock') return STOCK_CAPACITY[size];
  if (kind === 'silos') return [200, 500, 1000][size];
  if (kind === 'waste') return [1000, 2500, 5000][size];
  return 0;
}

export function quarrySector(state: QuarryShiftState, plan: QuarryShiftPlan, target: number) {
  const column = target % (NBX * NBY);
  if (!plan.sectorSetback || !plan.ore.has(target) || state.restored?.includes(column)
    || (state.removed[target] ?? 0) >= Math.floor(plan.model.tonnes[target])) return;
  const sequence = pitSectorSequence(plan.model, target, plan.sectorSetback);
  const approved = new Set(plan.sequence);
  if (sequence.some(block => !approved.has(block) || state.restored?.includes(block % (NBX * NBY)))) return;
  let waste = 0;
  let ore = 0;
  for (const block of sequence) {
    const remaining = Math.max(0, Math.floor(plan.model.tonnes[block]) - (state.removed[block] ?? 0));
    if (plan.ore.has(block)) ore += remaining;
    else if (!ore) waste += remaining;
  }
  return { target, sequence, waste, ore, depth: plan.model.depthM[target],
    x: (column % NBX + .5) * BX * CELL_M, z: (Math.floor(column / NBX) + .5) * BY * CELL_M };
}

export function quarrySectorOptions(state: QuarryShiftState, plan: QuarryShiftPlan) {
  const selected = state.sectorTarget === undefined ? undefined : quarrySector(state, plan, state.sectorTarget);
  const candidates = [...plan.ore]
    .filter(b => (state.removed[b] ?? 0) < Math.floor(plan.model.tonnes[b]))
    .sort((a, b) => Number((state.removed[b] ?? 0) > 0) - Number((state.removed[a] ?? 0) > 0)
      || plan.model.depthM[a] - plan.model.depthM[b]);
  const columns = new Set<number>();
  const options = [];
  if (selected) {
    options.push(selected);
    columns.add(selected.target % (NBX * NBY));
  }
  for (const block of candidates) {
    const column = block % (NBX * NBY);
    if (columns.has(column)) continue;
    const sector = quarrySector(state, plan, block);
    if (!sector) continue;
    columns.add(column);
    options.push(sector);
    if (options.length >= 5) break;
  }
  return options.sort((a, b) => a.waste - b.waste);
}

export function takeQuarryFeed(state: QuarryShiftState, capacity: number, plan: QuarryShiftPlan, wasteLimit = Infinity) {
  let oreTonnes = 0, waste = 0, value = 0;
  const removed = { ...state.removed };
  const restored = new Set(state.restored);
  if (capacity > 0) for (const block of plan.sequence) {
    if (restored.has(block % (NBX * NBY))) continue;
    if (oreTonnes >= capacity || oreTonnes + waste >= ROCK_PER_SHIFT) break;
    const available = Math.max(0, Math.floor(plan.model.tonnes[block]) - (removed[block] ?? 0));
    const ore = plan.ore.has(block);
    const tonnes = Math.min(available, ROCK_PER_SHIFT - oreTonnes - waste, ore ? capacity - oreTonnes : wasteLimit - waste);
    if (!tonnes) { if (available > 0 && !ore) break; continue; }
    removed[block] = (removed[block] ?? 0) + tonnes;
    if (ore) {
      oreTonnes += tonnes;
      const crushed = plan.model.grade[0][block] * plan.pricePerGrade;
      const gravel = plan.gravelPricePerGrade === undefined ? 0
        : plan.model.grade[1][block] * plan.gravelPricePerGrade;
      value += tonnes * Math.max(crushed, gravel);
    } else waste += tonnes;
    if (tonnes < available) break;
  }
  return { oreTonnes, waste, value, removed };
}

export function nextRestorableColumn(state: QuarryShiftState, plan: QuarryShiftPlan) {
  const groups = new Map<number, boolean>();
  for (const block of plan.sequence) {
    const column = block % (NBX * NBY);
    const complete = (state.removed[block] ?? 0) >= Math.floor(plan.model.tonnes[block]);
    groups.set(column, (groups.get(column) ?? true) && complete);
  }
  const restored = new Set(state.restored);
  for (const [column, complete] of groups) if (complete && !restored.has(column)) return column;
  return undefined;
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
