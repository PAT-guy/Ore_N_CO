import { contractAccepts, GRANULATE_CONTRACTS } from './granulate-contracts';
import { granulateFlow } from './granulate-flow';
import { depotCapacity, ROCK_PER_SHIFT, takeQuarryFeed, type QuarryShiftPlan, type QuarryShiftState } from './quarry-shift';
import type { SiteLayout } from './site-layout';

const HOURS = 8;
const EPS = 1e-6;

export function simulateQuarryCircuit(
  state: QuarryShiftState, layout: SiteLayout, plan: QuarryShiftPlan, shipping: ReadonlyMap<number, number>,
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
  function fits(tonnes: number) {
    const flow = granulateFlow(layout, tonnes / HOURS);
    if ((flow.oversized + flow.capacityHeld + flow.disconnected + flow.inCircuit) * HOURS > EPS) return false;
    return dispatch(flow).every(({ facility, total, delivered }) =>
      total - delivered <= depotCapacity(facility.kind, facility.size) + EPS);
  }

  // Réduit l’alimentation avant extraction si une machine ou un dépôt sature.
  let low = 0, high = Math.min(ROCK_PER_SHIFT, Math.floor(configured.feed * HOURS));
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (fits(middle)) low = middle;
    else high = middle - 1;
  }
  const { oreTonnes, waste, value, removed } = takeQuarryFeed(state, low, plan);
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
  const costs = ((oreTonnes + waste) * rates.mine + oreTonnes * rates.proc + shipped * rates.transport) * plan.model.econ.envOpex;
  const contractProgress = { ...state.contractProgress };
  if (orderId && order) contractProgress[orderId] = Math.min(order.tonnes, deliveredBefore + shipped);
  const next: QuarryShiftState = {
    ...state, stocks, stockValue, fractions, removed, contractProgress, shifts: state.shifts + 1,
    dispatched: state.dispatched + shipped, revenue: state.revenue + revenue, costs: state.costs + costs,
  };
  return { next, processed: oreTonnes, shipped, waste, revenue, costs, inputLimit: low, flow, deliveries, compatible };
}
