import { describe, expect, it } from 'vitest';
import { NX, NY, generateWorld, idx } from '../src/geology/engine';
import { Rock } from '../src/geology/rocks';
import { MAP_PX, paintSurface, surfaceRocks } from '../src/map-style';

const W = NX * MAP_PX;

describe('carte de surface lissée', () => {
  const worlds = ([[15, 'layered'], [9, 'arc'], [4, 'granite'], [2, 'carriere']] as const).map(([s, p]) => generateWorld(s, undefined, p));

  it('reste fidèle : aucune roche affleurante ne disparaît et la plupart des cellules gardent leur roche', () => {
    for (const w of worlds) {
      const ids = surfaceRocks(w), shown = new Set(ids), real = new Set<number>();
      let ok = 0, cells = 0;
      for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
        const r = w.rock[idx(x, y, w.topZ[y * NX + x])];
        real.add(r);
        if (r === Rock.Alluvium) continue;
        cells++;
        if (ids[(y * MAP_PX + MAP_PX / 2) * W + x * MAP_PX + MAP_PX / 2] === r) ok++;
      }
      expect([...real].filter((r) => !shown.has(r))).toEqual([]);
      expect(ok / cells).toBeGreaterThan(0.93);
    }
  });

  it('le surlignage ne révèle pas la roche cachée sous la végétation', () => {
    const w = { ...worlds[1], veg: new Uint8Array(NX * NY).fill(255), topZ: new Uint8Array(NX * NY).fill(30) };
    const covered = paintSurface(w as typeof worlds[0], { highlight: Rock.Limestone });
    const none = paintSurface(w as typeof worlds[0], { highlight: Rock.Anorthosite });
    expect(surfaceRocks(w as typeof worlds[0]).includes(Rock.Limestone)).toBe(true);
    expect(covered.every((v, i) => v === none[i])).toBe(true);
  });
});
