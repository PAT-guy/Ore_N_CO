import type { Facility, Link, SiteLayout } from './site-layout';

export const STARTING_RAW_T = 5000;
export const STOCK_CAPACITY = [400, 900, 2000] as const;
const CRUSHER_T_PER_SHIFT = [50 * 8, 120 * 8, 250 * 8] as const;

export interface SiteProduction {
  shifts: number;
  raw: number;
  dispatched: number;
  stocks: Record<number, number>;
}

export function readSiteProduction(saved: SiteProduction | undefined, layout: SiteLayout, maxTonnes = STARTING_RAW_T): SiteProduction {
  const count = (n: unknown, maximum: number) =>
    typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && n <= maximum ? n : undefined;
  const stocks: Record<number, number> = {};
  for (const f of layout.facilities) {
    if (f.kind === 'stock') stocks[f.id] = count(saved?.stocks?.[f.id], STOCK_CAPACITY[f.size]) ?? 0;
  }
  return {
    shifts: count(saved?.shifts, Number.MAX_SAFE_INTEGER - 1) ?? 0,
    raw: count(saved?.raw, STARTING_RAW_T) ?? STARTING_RAW_T,
    dispatched: count(saved?.dispatched, maxTonnes) ?? 0,
    stocks,
  };
}

export interface ProductionLine {
  crusher: Facility;
  stock: Facility;
  scale: Facility;
  road: Link;
}

export function productionLines(layout: SiteLayout): ProductionLine[] {
  const facilities = new Map(layout.facilities.map(f => [f.id, f]));
  const lines: ProductionLine[] = [];
  for (const belt of layout.links.filter(link => link.kind === 'belt')) {
    const endpoints = [facilities.get(belt.from), facilities.get(belt.to)];
    const crusher = endpoints.find(f => f?.kind === 'crusher');
    const stock = endpoints.find(f => f?.kind === 'stock');
    if (!crusher || !stock) continue;
    for (const road of layout.links.filter(link => link.kind === 'road')) {
      const other = road.from === stock.id ? road.to : road.to === stock.id ? road.from : undefined;
      const scale = other === undefined ? undefined : facilities.get(other);
      if (scale?.kind === 'scale') lines.push({ crusher, stock, scale, road });
    }
  }
  return lines;
}

export function simulateSiteShift(state: SiteProduction, line: ProductionLine, roadCapacity: number) {
  const stockStart = state.stocks[line.stock.id] ?? 0;
  const capacity = STOCK_CAPACITY[line.stock.size];
  // Au début du poste, les premières rotations libèrent de la place dans le stock.
  const shippedFromStock = Math.min(stockStart, roadCapacity);
  const crusherCapacity = CRUSHER_T_PER_SHIFT[line.crusher.size];
  const availableSpace = capacity - stockStart + roadCapacity;
  const processed = Math.min(state.raw, crusherCapacity, availableSpace);
  const shipped = shippedFromStock + Math.min(processed, roadCapacity - shippedFromStock);
  const stockEnd = stockStart + processed - shipped;
  const next: SiteProduction = {
    shifts: state.shifts + 1,
    raw: state.raw - processed,
    dispatched: state.dispatched + shipped,
    stocks: { ...state.stocks, [line.stock.id]: stockEnd },
  };
  const limiting = processed === state.raw ? 'Brut disponible'
    : processed === availableSpace ? 'Place en stock et débit de la piste'
    : 'Capacité du concasseur';
  return { processed, shipped, stockStart, stockEnd, limiting, next };
}
