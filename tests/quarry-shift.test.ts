import { expect, it } from 'vitest';
import type { BlockModel } from '../src/blocks';
import { nextRestorableColumn, readQuarryShift, simulateQuarryShift, takeQuarryFeed } from '../src/quarry-shift';
import type { ProductionLine } from '../src/site-production';

it('décape avant de produire et conserve les tonnes et la valeur en stock après reprise', () => {
  const crusher = { id: 1, kind: 'crusher', size: 2, x: 0, z: 0 } as const;
  const stock = { id: 2, kind: 'stock', size: 1, x: 80, z: 0 } as const;
  const scale = { id: 3, kind: 'scale', size: 0, x: 160, z: 0 } as const;
  const line: ProductionLine = { crusher, stock, scale, road: { kind: 'road', from: 2, to: 3 } };
  const layout = { facilities: [crusher, stock, scale], links: [line.road] };
  const model = {
    tonnes: [2400, 1000], grade: [[0, .5]],
    econ: { quarry: { mine: 2.5, proc: 3.5, transport: 1 }, envOpex: 1 },
  } as unknown as BlockModel;
  const plan = { model, sequence: [0, 1], ore: new Set([1]), marketFactor: 1, pricePerGrade: 20 };
  const first = simulateQuarryShift(readQuarryShift(undefined, layout), line, 500, plan);
  expect(first).toMatchObject({ waste: 2400, processed: 0, shipped: 0, revenue: 0, costs: 6000 });
  const second = simulateQuarryShift(readQuarryShift(first.next, layout), line, 500, plan);
  expect(second).toMatchObject({ waste: 0, processed: 1000, shipped: 500, stockEnd: 500, revenue: 5000, costs: 6500 });
  const third = simulateQuarryShift(readQuarryShift(second.next, layout), line, 500, plan);
  expect(third).toMatchObject({ waste: 0, processed: 0, shipped: 500, stockEnd: 0, revenue: 5000, costs: 500 });
  expect(third.next.dispatched).toBe(1000);
  expect(third.next.removed).toEqual({ 0: 2400, 1: 1000 });
});

it('propose un secteur épuisé et le protège après son réaménagement', () => {
  const layout = { facilities: [], links: [] };
  const above = 40 * 40;
  const tonnes = new Float32Array(above + 1);
  tonnes[0] = 100;
  tonnes[above] = 100;
  const model = { tonnes, grade: [new Float32Array(above + 1)] } as unknown as BlockModel;
  const plan = { model, sequence: [above], ore: new Set([above]), marketFactor: 1, pricePerGrade: 20 };
  const state = { ...readQuarryShift(undefined, layout), removed: { [above]: 100 } };
  expect(nextRestorableColumn(state, plan)).toBe(0);
  const restored = { ...state, restored: [0] };
  expect(nextRestorableColumn(restored, plan)).toBeUndefined();
  expect(takeQuarryFeed(restored, 1000, { ...plan, sequence: [above, 0], ore: new Set([0]) }).oreTonnes).toBe(0);
});
