import { describe, expect, it } from 'vitest';
import { readSiteLayout, traceLink, type Link, type SiteLayout } from '../src/site-layout';

const origin = { x: 100, z: 100 }, destination = { x: 200, z: 100 };
const road: Link = { kind: 'road', from: 1, to: 2 };
const flat = () => 0;

describe('tracé des réseaux', () => {
  it('conserve les anciennes liaisons et les points intermédiaires valides', () => {
    const saved: SiteLayout = { facilities: [
      { id: 1, kind: 'crusher', size: 1, ...origin },
      { id: 2, kind: 'scale', size: 1, ...destination },
    ], links: [road, { ...road, kind: 'belt', via: [{ x: 120, z: 130 }, { x: -1, z: 10 }] }] };
    expect(readSiteLayout(saved).links).toEqual([road, { ...road, kind: 'belt', via: [{ x: 120, z: 130 }] }]);
  });

  it('réduit les rotations avec un détour ou une pente, à camion égal', () => {
    const direct = traceLink(road, origin, destination, flat);
    const detour = traceLink({ ...road, via: [{ x: 150, z: 300 }] }, origin, destination, flat);
    const uphill = traceLink(road, origin, destination, x => x * .1);
    expect(direct.length).toBe(100);
    expect(detour.length).toBeGreaterThan(direct.length);
    expect(detour.rotations).toBeLessThan(direct.rotations);
    expect(uphill.slope).toBeCloseTo(.1);
    expect(uphill.rotations).toBeLessThan(direct.rotations);
  });
});
