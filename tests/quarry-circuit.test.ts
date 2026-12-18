import { expect, it } from 'vitest';
import type { BlockModel } from '../src/blocks';
import { simulateQuarryCircuit, SPOIL_EXPORT_RATE } from '../src/quarry-circuit';
import { recordOperatingTicket } from '../src/quarry-operations';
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
  depthM: [0, 0],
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

it('valorise le gravier naturel sans cumuler les deux débouchés', () => {
  const aggregatePlan = { ...plan, model: { ...model, grade: [[0, .5], [0, .8]] } as unknown as BlockModel,
    gravelPricePerGrade: 20 };
  const clean = readQuarryShift(undefined, layout);
  const excavated = { ...clean, removed: { 0: 2400 } };
  const result = simulateQuarryCircuit(excavated, layout, aggregatePlan, new Map([[4, 800], [5, 800]]));
  expect(result.shipped).toBeCloseTo(800);
  expect(result.revenue).toBeCloseTo(800 * 16);
});

it('attend un secteur après la première vente sur un chantier phasé', () => {
  const clean = readQuarryShift(undefined, layout);
  const started = { ...clean, dispatched: 320 };
  const result = simulateQuarryCircuit(started, layout, { ...plan, sectorSetback: 2 }, new Map(), true);
  expect(result).toMatchObject({ sectorPending: true, waste: 0, processed: 0, costs: 0 });
  expect(result.next.removed).toEqual(started.removed);
  const controlled = simulateQuarryCircuit({ ...started, sectorTarget: 1 }, layout,
    { ...plan, sectorSetback: 2 }, new Map([[4, 800], [5, 800]]), true);
  expect(controlled).toMatchObject({ sectorPending: false, waste: 0, processed: 800, shipped: 800 });
  expect(controlled.next.removed).toEqual({ 1: 800 });
  expect(readQuarryShift(controlled.next, layout).sectorTarget).toBe(1);
});

it('bloque l’alimentation avant extraction quand une sortie utile reste libre', () => {
  const incomplete = { ...layout, process: { ...layout.process!, links: layout.process!.links.slice(0, -1) } };
  const shift = simulateQuarryCircuit(readQuarryShift(undefined, layout), incomplete, plan, new Map());
  expect(shift).toMatchObject({ inputLimit: 0, processed: 0, waste: 0, shipped: 0 });
});

it('indique la contrainte quand la chaîne peut traiter une partie du débit demandé', () => {
  const constrained: SiteLayout = {
    ...layout,
    facilities: layout.facilities.map(f => f.kind === 'screen' ? { ...f, size: 0 } : f),
  };
  const start = readQuarryShift(undefined, constrained);
  const shift = simulateQuarryCircuit({ ...start, removed: { 0: 2400 } }, constrained, plan, new Map());
  expect(shift).toMatchObject({
    inputLimit: 480, processed: 480, inputBlocker: undefined,
    inputRestriction: 'Capacité de traitement insuffisante · Crible 3',
  });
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
  const recorded = recordOperatingTicket(sale, false);
  expect(recorded.contract).toBeUndefined();
  expect(readQuarryShift(sale.next, layout)).toMatchObject({ contract: undefined, contractProgress: { sand: 300 } });
  expect(simulateQuarryCircuit(recorded, layout, { ...plan, sequence: [] }, new Map([[4, 60]])).shipped).toBe(50);
  expect(simulateQuarryCircuit(sale.next, layout, { ...plan, sequence: [] }, new Map([[4, 60]])).shipped).toBe(0);
});

it('borne la découverture au dépôt disponible dans un chantier en service', () => {
  const clean = readQuarryShift(undefined, layout);
  expect(simulateQuarryCircuit(clean, layout, plan, new Map(), true).waste).toBe(0);
  const extended: SiteLayout = { ...layout, facilities: [...layout.facilities,
    { id: 8, kind: 'waste', size: 0, x: 300, z: 50 }] };
  const shift = simulateQuarryCircuit(clean, extended, plan, new Map(), true);
  expect(shift.waste).toBe(1000);
  expect(shift.next.spoil).toBe(1000);
  expect(simulateQuarryCircuit(shift.next, extended, plan, new Map(), true).waste).toBe(0);
});

it('facture uniquement le surplus externe et conserve ce qui tient au dépôt', () => {
  const extended: SiteLayout = { ...layout, facilities: [...layout.facilities,
    { id: 8, kind: 'waste', size: 0, x: 300, z: 50 }] };
  const clean = readQuarryShift(undefined, extended);
  const local = simulateQuarryCircuit(clean, extended, plan, new Map(), true);
  const exported = simulateQuarryCircuit({ ...clean, outsourceSpoil: true }, extended, plan, new Map(), true);
  expect(exported).toMatchObject({ waste: 2400, exportedSpoil: 1400, next: { spoil: 1000 } });
  expect(exported.costs - local.costs).toBeCloseTo(1400 * (2.5 + SPOIL_EXPORT_RATE));
  const restored = readQuarryShift(recordOperatingTicket(exported, false), extended);
  expect(restored.outsourceSpoil).toBe(true);
  expect(restored.lastTicket).toMatchObject({ waste: 2400, exportedSpoil: 1400, spoilExportCost: 5600, wasteMiningCost: 6000 });
});

it('demande une boucle d’eau raccordée pour laver sur un chantier en service', () => {
  const extended: SiteLayout = { ...layout, facilities: [...layout.facilities,
    { id: 6, kind: 'wash', size: 2, x: 300, z: 50 },
    { id: 7, kind: 'pond', size: 0, x: 300, z: 100 },
    { id: 8, kind: 'pump', size: 0, x: 350, z: 100 },
    { id: 9, kind: 'waste', size: 2, x: 400, z: 100 }],
    process: { ...layout.process!, links: [
      { from: 1, to: 2, outlet: 'product' },
      { from: 2, to: 6, outlet: 'product' },
      { from: 6, to: 4, outlet: 'oversize' },
      { from: 6, to: 9, outlet: 'passing' },
    ] },
  };
  const start = readQuarryShift(undefined, extended);
  expect(simulateQuarryCircuit(start, extended, plan, new Map(), true).waterBlocked).toBe(true);
  const connected: SiteLayout = { ...extended, links: [
    { kind: 'pipe', from: 7, to: 8 }, { kind: 'pipe', from: 8, to: 6 },
  ] };
  expect(simulateQuarryCircuit(start, connected, plan, new Map(), true).waste).toBe(2400);
  const after = simulateQuarryCircuit({ ...start, removed: { 0: 2400 } }, connected, plan, new Map(), true);
  expect(after.processed).toBe(800);
  expect(after.waterCosts).toBeCloseTo(96);
});
