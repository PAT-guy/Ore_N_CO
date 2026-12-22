import { TRUCK_SHIFT_COST } from './quarry-operations';
import { contractAccepts, GRANULATE_CONTRACTS } from './granulate-contracts';
import { granulateFlow } from './granulate-flow';
import { depotCapacity, ROCK_PER_SHIFT, quarrySector, takeQuarryFeed, type QuarryShiftPlan, type QuarryShiftState } from './quarry-shift';
import { FACILITIES, type SiteLayout } from './site-layout';
import type { WorkforceEffects } from './quarry-workers';

const HOURS = 8;
export const SPOIL_EXPORT_RATE = 4;
const EPS = 1e-6;
const NEUTRAL_EFFECTS: WorkforceEffects = { extractionMult: 1, truckMult: 1, serviceMult: 1, opexMult: 1, waterMult: 1 };

export function simulateQuarryCircuit(
  state: QuarryShiftState, layout: SiteLayout, plan: QuarryShiftPlan, shipping: ReadonlyMap<number, number>,
  operating = false, effects: WorkforceEffects = NEUTRAL_EFFECTS,
) {
  const depots = layout.facilities.filter(f => depotCapacity(f.kind, f.size));
  const orderId = state.contract;
  const order = orderId ? GRANULATE_CONTRACTS[orderId] : undefined;
  const deliveredBefore = orderId ? state.contractProgress?.[orderId] ?? 0 : 0;
  const remaining = order ? Math.max(0, order.tonnes - deliveredBefore) : Infinity;

  function dispatch(flow: ReturnType<typeof granulateFlow>) {
    let demand = remaining;
    return depots.map(f => {
      const input = flow.sinks.get(f.id);
      const produced = (input?.tonnes ?? 0) * HOURS;
      const total = (state.stocks[f.id] ?? 0) + produced;
      const bins = { ...state.fractions?.[f.id] };
      for (const [mm, tonnes] of Object.entries(input?.fractions ?? {})) {
        bins[mm] = (bins[mm] ?? 0) + tonnes * HOURS;
      }
      const complies = !orderId || contractAccepts(orderId, total, bins);
      const delivered = f.kind !== 'waste' && complies ? Math.min(total, shipping.get(f.id) ?? 0, demand) : 0;
      demand -= delivered;
      return { facility: f, produced, total, bins, complies, delivered };
    });
  }

  const configured = granulateFlow(layout);
  const washers = layout.facilities.filter(f => f.kind === 'wash' && (configured.inputs.get(f.id) ?? 0) > EPS);
  const pumps = layout.facilities.filter(f => f.kind === 'pump');
  const ponds = layout.facilities.filter(f => f.kind === 'pond');
  const connected = (a: number, b: number) => layout.links.some(l => l.kind === 'pipe'
    && ((l.from === a && l.to === b) || (l.from === b && l.to === a)));
  const supplied = pumps.filter(pump => ponds.some(pond => connected(pond.id, pump.id)));
  const waterBlocked = operating && washers.some(wash => !supplied.some(pump => connected(pump.id, wash.id)));
  const usedPumps = supplied.filter(pump => washers.some(wash => connected(pump.id, wash.id)));
  const usedPonds = ponds.filter(pond => usedPumps.some(pump => connected(pump.id, pond.id)));
  const flowWater = Math.min(usedPumps.reduce((sum, f) => sum + [40, 100, 200][f.size], 0),
    usedPonds.reduce((sum, f) => sum + [50, 140, 300][f.size], 0)) * effects.waterMult;
  const washWater = (flow: ReturnType<typeof granulateFlow>) => washers.reduce((sum, f) =>
    sum + (flow.inputs.get(f.id) ?? 0) * .35, 0);
  const spoil = state.spoil ?? 0;
  const wasteCapacity = depots.filter(f => f.kind === 'waste')
    .reduce((sum, f) => sum + depotCapacity(f.kind, f.size) - (state.stocks[f.id] ?? 0), 0);
  let displaced = spoil;
  const occupied = new Map<number, number>();
  for (const f of depots.filter(f => f.kind === 'waste')) {
    const local = Math.min(displaced, Math.max(0, depotCapacity(f.kind, f.size) - (state.stocks[f.id] ?? 0)));
    occupied.set(f.id, local);
    displaced -= local;
  }
  function feedObstacle(tonnes: number) {
    const flow = granulateFlow(layout, tonnes / HOURS);
    if (flow.oversized * HOURS > EPS) return 'Blocs trop gros en entrée de machine';
    if (flow.disconnected * HOURS > EPS) return 'Une sortie du circuit est sans destination';
    if (flow.capacityHeld * HOURS > EPS) {
      const limited = layout.facilities.filter(f => !depotCapacity(f.kind, f.size)
        && ((flow.inputs.get(f.id) ?? 0) - (flow.processed.get(f.id) ?? 0)) * HOURS > EPS);
      return 'Capacité de traitement insuffisante' + (limited.length
        ? ' · ' + limited.map(f => `${FACILITIES[f.kind].name} ${f.id}`).join(', ') : '');
    }
    if (flow.inCircuit * HOURS > EPS) return 'Matière bloquée dans un retour de circuit';
    if (operating && washWater(flow) > flowWater + EPS) return 'Débit d’eau de lavage insuffisant';
    const full = dispatch(flow).find(({ facility, total, delivered }) =>
      total - delivered > depotCapacity(facility.kind, facility.size) + EPS
      - (operating ? occupied.get(facility.id) ?? 0 : 0));
    return full ? `Dépôt ${full.facility.id} saturé` : undefined;
  }

  // Réduit l’alimentation avant extraction si une machine ou un dépôt sature.
  const requested = Math.min(Math.floor(ROCK_PER_SHIFT * effects.extractionMult), Math.floor(configured.feed * HOURS));
  let low = 0, high = waterBlocked ? 0 : requested;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (!feedObstacle(middle)) low = middle;
    else high = middle - 1;
  }
  const inputBlocker = low > 0 ? undefined
    : waterBlocked ? 'Alimentation du lavage à raccorder'
    : configured.feed === 0 ? 'Alimentation de la trémie à l’arrêt'
    : configured.feed * HOURS < 1 ? 'Alimentation inférieure à une tonne par poste'
    : feedObstacle(1);
  const inputRestriction = low > 0 && low < requested ? feedObstacle(low + 1) : undefined;
  const planned = granulateFlow(layout, low / HOURS);
  const wasteFromCircuit = depots.filter(f => f.kind === 'waste')
    .reduce((sum, f) => sum + (planned.sinks.get(f.id)?.tonnes ?? 0) * HOURS, 0);
  const wasteLimit = operating ? Math.max(0, Math.floor(wasteCapacity - spoil - wasteFromCircuit)) : Infinity;
  const manualSectors = operating && plan.sectorSetback && state.dispatched > 1e-6;
  const sector = manualSectors && state.sectorTarget !== undefined ? quarrySector(state, plan, state.sectorTarget) : undefined;
  const sectorPending = Boolean(manualSectors && !sector);
  const extraction = manualSectors ? { ...plan, sequence: sector?.sequence ?? [] } : plan;
  const { oreTonnes, waste, value, removed } = takeQuarryFeed(state, low, extraction, operating && state.outsourceSpoil ? Infinity : wasteLimit);
  const exportedSpoil = operating && state.outsourceSpoil ? Math.max(0, waste - wasteLimit) : 0;
  const flow = granulateFlow(layout, oreTonnes / HOURS);
  const stocks = { ...state.stocks }, stockValue = { ...state.stockValue }, fractions = { ...state.fractions };
  const deliveries = new Map<number, number>(), compatible = new Map<number, boolean>();
  let shipped = 0, revenue = 0;

  for (const { facility, produced, total, bins, complies, delivered } of dispatch(flow)) {
    if (!total) continue;
    const { id, kind } = facility;
    const share = delivered / total;
    // Un dépôt est traité comme un stock homogénéisé.
    const bookValue = (stockValue[id] ?? 0) + (kind === 'waste' || !oreTonnes ? 0 : value * produced / oreTonnes);
    revenue += order ? delivered * order.price : bookValue * share * plan.marketFactor;
    shipped += delivered;
    deliveries.set(id, delivered);
    compatible.set(id, complies);
    stocks[id] = total - delivered;
    stockValue[id] = bookValue * (1 - share);
    fractions[id] = Object.fromEntries(Object.entries(bins)
      .map(([mm, mass]) => [mm, mass * (1 - share)]).filter(([, mass]) => Number(mass) > 0));
  }
  const rates = plan.model.econ.quarry!;
  const truckCosts = operating ? [...deliveries].reduce((sum, [id, tonnes]) =>
    sum + (tonnes > EPS ? (state.trucks?.[id] ?? 1) * TRUCK_SHIFT_COST : 0), 0) : 0;
  const waterUsed = operating ? washWater(flow) * HOURS : 0;
  const waterCosts = waterUsed * (.12 / .35);
  const spoilExportCost = exportedSpoil * SPOIL_EXPORT_RATE;
  const wasteMiningCost = waste * rates.mine * plan.model.econ.envOpex;
  const costs = (spoilExportCost + truckCosts + waterCosts + wasteMiningCost
    + (oreTonnes * (rates.mine + rates.proc) + shipped * rates.transport) * plan.model.econ.envOpex) * effects.opexMult;
  const contractProgress = { ...state.contractProgress };
  if (orderId && order) contractProgress[orderId] = Math.min(order.tonnes, deliveredBefore + shipped);
  const next: QuarryShiftState = {
    ...state, stocks, stockValue, fractions, removed, contractProgress, spoil: spoil + (operating ? waste - exportedSpoil : 0), shifts: state.shifts + 1,
    dispatched: state.dispatched + shipped, revenue: state.revenue + revenue, costs: state.costs + costs,
  };
  return { next, processed: oreTonnes, shipped, waste, revenue, costs, inputLimit: low, inputBlocker, inputRestriction, flow, deliveries, compatible, waterBlocked, truckCosts, waterCosts, waterUsed, flowWater, wasteLimit, exportedSpoil, spoilExportCost, wasteMiningCost, sectorPending };
}
