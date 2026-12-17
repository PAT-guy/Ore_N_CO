import { expect, it } from 'vitest';
import type { BlockModel } from '../src/blocks';
import { simulateQuarryCircuit } from '../src/quarry-circuit';
import { readQuarryShift } from '../src/quarry-shift';
import type { FacilityKind, SiteLayout } from '../src/site-layout';

const types: FacilityKind[] = ['hopper', 'crusher', 'screen', 'stock', 'silos'];
const layout: SiteLayout = {
  facilities: types.map((kind, i) => ({ id: i + 1, kind, size: 2, x: i * 50, z: 0 })),
  links: [],
  process: { hopper: 1, feed: 100, apertures: { 2: 32, 3: 8 }, links: [
    { from: 1, to: 2, outlet: 'product' },
    { from: 2, to: 3, outlet: 'product' },
    { from: 3, to: 4, outlet: 'passing' },
    { from: 3, to: 5, outlet: 'oversize' },
  ] },
};
const model = {
  tonnes: [2400, 1000], grade: [[0, .5]],
  econ: { quarry: { mine: 2.5, proc: 3.5, transport: 1 }, envOpex: 1 },
} as unknown as BlockModel;
const plan = { model, sequence: [0, 1], ore: new Set([1]), marketFactor: 1, pricePerGrade: 20 };

it('stocke les fractions séparément et valorise uniquement la part expédiée', () => {
  const start = readQuarryShift(undefined, layout);
  const decap = simulateQuarryCircuit(start, layout, plan, new Map());
  expect(decap.waste).toBe(2400);
  const stock = simulateQuarryCircuit(decap.next, layout, plan, new Map());
  expect(stock.processed).toBe(800);
  expect(stock.revenue).toBe(0);
  expect(stock.next.stocks[4] + stock.next.stocks[5]).toBeCloseTo(800);
  const restored = readQuarryShift(stock.next, layout);
  expect(restored.fractions).toEqual(stock.next.fractions);
  const sold = simulateQuarryCircuit(restored, layout, plan, new Map([[4, 60]]));
  expect(sold.shipped).toBe(60);
  expect(sold.revenue).toBeCloseTo(600);
  expect(sold.next.stocks[4] + sold.next.stocks[5] + sold.next.dispatched).toBeCloseTo(1000);
  expect(sold.next.stockValue[4] + sold.next.stockValue[5]).toBeCloseTo(9400);
});

it('bloque l’alimentation avant extraction quand une sortie utile reste libre', () => {
  const incomplete = { ...layout, process: { ...layout.process!, links: layout.process!.links.slice(0, -1) } };
  const shift = simulateQuarryCircuit(readQuarryShift(undefined, layout), incomplete, plan, new Map());
  expect(shift).toMatchObject({ inputLimit: 0, processed: 0, waste: 0, shipped: 0 });
});

it('honore le quota d’une commande à son tarif et écarte le dépôt de calibre incompatible', () => {
  const start = readQuarryShift(undefined, layout);
  const decap = simulateQuarryCircuit(start, layout, plan, new Map()).next;
  // Avec un tamis de 4 mm, les classes supérieures à 4 mm ne satisfont pas la commande de sable.
  const selected = { ...decap, contract: 'sand' as const };
  const altered = { ...layout, process: { ...layout.process!, apertures: { 2: 32, 3: 4 } } };
  const first = simulateQuarryCircuit(selected, altered, plan, new Map([[4, 1000], [5, 1000]]));
  expect(first.shipped).toBe(0);
  expect(first.compatible.get(5)).toBe(false);

  const prepared = readQuarryShift({ ...start, contract: 'sand', contractProgress: { sand: 270 },
    stocks: { 4: 80, 5: 50 }, fractions: { 4: { 3: 80 }, 5: { 9: 50 } },
  }, layout);
  const sale = simulateQuarryCircuit(prepared, layout, { ...plan, sequence: [] }, new Map([[4, 60], [5, 60]]));
  expect(sale.shipped).toBe(30);
  expect(sale.revenue).toBe(540);
  expect(sale.next.stocks).toMatchObject({ 4: 50, 5: 50 });
  expect(readQuarryShift(sale.next, layout).contractProgress?.sand).toBe(300);
  expect(simulateQuarryCircuit(sale.next, layout, { ...plan, sequence: [] }, new Map([[4, 60]])).shipped).toBe(0);
});
