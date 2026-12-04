import { describe, expect, it } from 'vitest';
import { generateWorld, NX, NY } from '../src/geology/engine';
import { scoreInterp, trueFaultCells, type Trace } from '../src/interp';

describe('interprétation', () => {
  it('le pendage mesuré dans l\'intrusion litée correspond au basculement (7 à 11°)', () => {
    const w = generateWorld(1, 'desert', 'layered');
    const dips: number[] = [];
    for (let y = 20; y < NY - 20; y += 15) for (let x = 20; x < NX - 20; x += 15) { const b = w.bedding(x, y, w.topZ[y * NX + x]); if (b) dips.push(b.dip); }
    dips.sort((a, b) => a - b);
    const med = dips[Math.floor(dips.length / 2)];
    expect(dips.length).toBeGreaterThan(10);
    expect(med).toBeGreaterThanOrEqual(5);
    expect(med).toBeLessThanOrEqual(14);
  });

  it('tracer exactement une vraie faille la fait reconnaître, un tracé au hasard non', () => {
    const w = generateWorld(3, 'desert', 'arc');
    const isF = trueFaultCells(w, 0);
    const cells: { x: number; y: number }[] = [];
    for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) if (isF(x, y)) cells.push({ x, y });
    expect(cells.length).toBeGreaterThan(10);
    const good: Trace[] = cells.filter((_, i) => i % 3 === 0).map((c) => ({ kind: 'faille', view: 'map', line: 0, pts: [c, { x: c.x + 0.5, y: c.y }] }));
    const s = scoreInterp(w, good, []);
    expect(s.faultsFound).toBeGreaterThanOrEqual(1);
    expect(s.faultOk / s.faultPts).toBeGreaterThan(0.9);
    const bad = scoreInterp(w, [{ kind: 'faille', view: 'map', line: 0, pts: [{ x: 2, y: 2 }, { x: 4, y: 2 }] }], []);
    expect(bad.faultsFound).toBe(0);
  });
});
