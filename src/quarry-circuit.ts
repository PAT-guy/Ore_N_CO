import { granulateFlow } from './granulate-flow';
import { depotCapacity, ROCK_PER_SHIFT, takeQuarryFeed, type QuarryShiftPlan, type QuarryShiftState } from './quarry-shift';
import type { SiteLayout } from './site-layout';

const HOURS = 8;
const EPS = 1e-6;

export function simulateQuarryCircuit(
  state: QuarryShiftState, layout: SiteLayout, plan: QuarryShiftPlan, shipping: ReadonlyMap<number, number>,
) {
  const depots = layout.facilities.filter(f => depotCapacity(f.kind, f.size));
  const configured = granulateFlow(layout);
  function fits(tonnes: number) {
    const flow = granulateFlow(layout, tonnes / HOURS);
    if ((flow.oversized + flow.capacityHeld + flow.disconnected + flow.inCircuit) * HOURS > EPS) return false;
    return depots.every(f => (flow.sinks.get(f.id)?.tonnes ?? 0) * HOURS
      <= depotCapacity(f.kind, f.size) - (state.stocks[f.id] ?? 0) + (shipping.get(f.id) ?? 0) + EPS);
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
  const deliveries = new Map<number, number>();
  let shipped = 0, revenue = 0;

  for (const f of depots) {
    const input = flow.sinks.get(f.id);
    const produced = (input?.tonnes ?? 0) * HOURS;
    const existing = stocks[f.id] ?? 0;
    const total = existing + produced;
    if (!total) continue;
    const delivered = f.kind === 'waste' ? 0 : Math.min(total, shipping.get(f.id) ?? 0);
    const share = delivered / total;
    // Un dépôt est traité comme un stock homogénéisé.
    const bookValue = (stockValue[f.id] ?? 0) + (f.kind === 'waste' || !oreTonnes ? 0 : value * produced / oreTonnes);
    revenue += bookValue * share * plan.marketFactor;
    shipped += delivered;
    deliveries.set(f.id, delivered);
    stocks[f.id] = total - delivered;
    stockValue[f.id] = bookValue * (1 - share);
    const bins = { ...fractions[f.id] };
    for (const [mm, tonnes] of Object.entries(input?.fractions ?? {})) {
      bins[mm] = (bins[mm] ?? 0) + tonnes * HOURS;
    }
    fractions[f.id] = Object.fromEntries(Object.entries(bins)
      .map(([mm, mass]) => [mm, mass * (1 - share)]).filter(([, mass]) => Number(mass) > 0));
  }
  const rates = plan.model.econ.quarry!;
  const costs = ((oreTonnes + waste) * rates.mine + oreTonnes * rates.proc + shipped * rates.transport) * plan.model.econ.envOpex;
  const next: QuarryShiftState = {
    ...state, stocks, stockValue, fractions, removed, shifts: state.shifts + 1, dispatched: state.dispatched + shipped,
    revenue: state.revenue + revenue, costs: state.costs + costs,
  };
  return { next, processed: oreTonnes, shipped, waste, revenue, costs, inputLimit: low, flow, deliveries };
}
