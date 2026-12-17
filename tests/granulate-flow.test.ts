import { expect, it } from 'vitest';
import { granulateFlow } from '../src/granulate-flow';
import type { FacilityKind, ProcessLink, SiteLayout } from '../src/site-layout';

const types: FacilityKind[] = ['hopper', 'crusher', 'screen', 'stock', 'mill', 'waste'];
const facilities = types.map((kind, i) => ({ id: i + 1, kind, size: 2 as const, x: i * 50, z: 0 }));
const links: ProcessLink[] = [
  { from: 1, to: 2, outlet: 'product' },
  { from: 2, to: 3, outlet: 'product' },
  { from: 3, to: 4, outlet: 'passing' },
  { from: 3, to: 5, outlet: 'oversize' },
  { from: 5, to: 3, outlet: 'product' },
];

function run(opening: number, edges = links, feed = 75) {
  const layout: SiteLayout = { facilities, links: [], process: {
    hopper: 1, feed, links: edges, apertures: { 2: 32, 3: opening, 5: 4 },
  } };
  return granulateFlow(layout);
}

it('sépare le passant et fait repasser le refus broyé au tamis', () => {
  const fine = run(8);
  expect(fine.edges.get('3/oversize')).toBeGreaterThan(0);
  expect(fine.inputs.get(3)).toBeGreaterThan(75);
  expect(fine.sinks.get(4)?.max).toBeLessThanOrEqual(8);
  expect(fine.sinks.get(4)?.tonnes).toBeCloseTo(75);
  expect(run(20).edges.get('3/oversize')).toBeLessThan(fine.edges.get('3/oversize')!);
});

it('conserve le débit entrant malgré saturation et sortie libre', () => {
  const report = run(8, links.slice(0, 3), 500);
  expect(report.capacityHeld).toBeGreaterThan(0);
  expect(report.disconnected).toBeGreaterThan(0);
  expect((report.sinks.get(4)?.tonnes ?? 0) + report.capacityHeld + report.disconnected
    + report.oversized + report.inCircuit).toBeCloseTo(500);
});
