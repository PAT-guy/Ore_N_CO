import { describe, expect, it } from 'vitest';
import { productionLines, readSiteProduction, simulateSiteShift } from '../src/site-production';
import type { SiteLayout } from '../src/site-layout';

const layout: SiteLayout = {
  facilities: [
    { id: 1, kind: 'crusher', size: 2, x: 100, z: 100 },
    { id: 2, kind: 'stock', size: 0, x: 130, z: 100 },
    { id: 3, kind: 'scale', size: 0, x: 160, z: 100 },
  ],
  links: [{ kind: 'belt', from: 1, to: 2 }, { kind: 'road', from: 2, to: 3 }],
};

describe('production du chantier', () => {
  it('requiert un convoyeur et une piste jusqu’à la bascule', () => {
    expect(productionLines({ ...layout, links: layout.links.slice(0, 1) })).toHaveLength(0);
    expect(productionLines(layout)).toHaveLength(1);
  });

  it('conserve le bilan matière malgré la saturation puis la reprise des expéditions', () => {
    const [line] = productionLines(layout);
    const start = readSiteProduction(undefined, layout);
    const blocked = simulateSiteShift(start, line, 0);
    expect(blocked).toMatchObject({ processed: 400, shipped: 0, stockEnd: 400 });
    const slow = simulateSiteShift(blocked.next, line, 300);
    expect(slow).toMatchObject({ processed: 300, shipped: 300, stockEnd: 400 });
    expect(slow.next.raw + slow.next.dispatched + slow.stockEnd).toBe(start.raw);
    expect(readSiteProduction(slow.next, layout)).toEqual(slow.next);
  });
});
