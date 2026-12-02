import { describe, expect, it } from 'vitest';
import { hydrology } from '../src/geology/hydro';
import { contextFor, CONTEXT_IDS } from '../src/geology/environment';
import { generateWorld, NX, NY, idx } from '../src/geology/engine';
import { Rock } from '../src/geology/rocks';

describe('hydrologie', () => {
  it('route toute l\'eau vers les sorties et conserve la surface drainée', () => {
    const nx = 40, ny = 40;
    const h = new Float32Array(nx * ny);
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) h[y * nx + x] = 50 - y + 3 * Math.sin(x / 4) + (x === 20 && y === 20 ? -20 : 0);
    const hy = hydrology(h, nx, ny);
    let outlets = 0, drained = 0;
    for (let i = 0; i < nx * ny; i++) if (hy.down[i] === -1) { outlets++; drained += hy.acc[i]; }
    expect(outlets).toBeGreaterThan(0);
    expect(drained).toBe(nx * ny);
    for (let i = 0; i < nx * ny; i++) if (hy.down[i] >= 0) expect(hy.filled[hy.down[i]]).toBeLessThanOrEqual(hy.filled[i]);
  });
});

describe('contextes', () => {
  it('le contexte dépend de la graine et peut être forcé', () => {
    const seen = new Set(Array.from({ length: 60 }, (_, i) => contextFor(i + 1).id));
    expect(seen.size).toBeGreaterThanOrEqual(4);
    expect(contextFor(1, 'jungle').id).toBe('jungle');
    expect(CONTEXT_IDS.length).toBe(5);
  });

  it('la jungle est plus végétalisée que le désert, la montagne plus accidentée que la plaine', () => {
    const j = generateWorld(3, 'jungle'), d = generateWorld(3, 'desert');
    const mean = (a: Uint8Array) => a.reduce((s, v) => s + v, 0) / a.length;
    expect(mean(j.veg)).toBeGreaterThan(mean(d.veg) + 60);
    const range = (w: typeof j) => Math.max(...w.topZ) - Math.min(...w.topZ);
    expect(range(generateWorld(3, 'montagne'))).toBeGreaterThan(range(generateWorld(3, 'plaine')));
  });

  it('les rivières existent, y compris dans le désert, et les alluvions les accompagnent', () => {
    for (const id of ['plaine', 'desert'] as const) {
      const w = generateWorld(2, id);
      let rivers = 0, alluvium = 0;
      for (let c = 0; c < NX * NY; c++) {
        if (w.river[c] > 0) rivers++;
        if (w.rock[idx(c % NX, Math.floor(c / NX), w.topZ[c])] === Rock.Alluvium) alluvium++;
      }
      expect(rivers).toBeGreaterThan(20);
      expect(alluvium).toBeGreaterThan(0);
    }
  });
});
