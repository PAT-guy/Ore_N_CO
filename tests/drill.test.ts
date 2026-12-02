import { describe, expect, it } from 'vitest';
import { generateWorld, NX, NY, azimuthOf, strikeOf } from '../src/geology/engine';
import { Rock } from '../src/geology/rocks';
import { drillHole, holeCost } from '../src/drill';

const w = generateWorld(1, undefined, 'mixte');

describe('forage', () => {
  it('le coût dépend de la roche traversée', () => {
    const a = drillHole(w, 1, 20, 20, 40), b = drillHole(w, 2, 80, 80, 40);
    expect(a.cost).toBeGreaterThan(0);
    expect(a.cost === holeCost(a.cells) && b.cost === holeCost(b.cells)).toBe(false);
  });

  it('s\'interrompt quand le budget est épuisé', () => {
    const h = drillHole(w, 1, 80, 80, 72, 30_000);
    expect(h.cost).toBeLessThanOrEqual(30_000);
    expect(h.cells).toBeLessThan(72);
  });
});

describe('forages inclinés', () => {
  it('un forage vertical reste sur sa colonne, un forage incliné se déplace dans la direction de l\'azimut', () => {
    const v = drillHole(w, 1, 80, 80, 30);
    expect(new Set(v.px).size).toBe(1);
    const e = drillHole(w, 2, 80, 80, 30, Infinity, 90, 45);
    expect(e.px[e.cells - 1]).toBeGreaterThan(e.px[0] + 10);
    expect(Math.abs(e.py[e.cells - 1] - e.py[0])).toBeLessThan(1);
    expect(e.pz[e.cells - 1]).toBeLessThan(e.pz[0]);
  });

  it('un forage incliné à contre-pendage recoupe plus souvent la faille aurifère qu\'un vertical', () => {
    const f = w.structures[0];
    const against = (f.dipDir + 180) % 360;
    let vert = 0, incl = 0;
    for (let y = 10; y < NY - 10; y += 5)
      for (let x = 10; x < NX - 10; x += 5) {
        const hit = (h: ReturnType<typeof drillHole>) => h.grade[1].some((g, k) => g >= 0.15 && h.rock[k] !== Rock.Alluvium);
        if (hit(drillHole(w, 0, x, y, 40))) vert++;
        if (hit(drillHole(w, 0, x, y, 40, Infinity, against, 45))) incl++;
      }
    console.log('faille', f, 'trous aurifères : verticaux', vert, 'inclinés à contre-pendage', incl);
    expect(incl).toBeGreaterThan(vert);
  });

  it('les azimuts géographiques sont corrects', () => {
    expect(azimuthOf(0, -1)).toBeCloseTo(0);
    expect(azimuthOf(1, 0)).toBeCloseTo(90);
    expect(azimuthOf(0, 1)).toBeCloseTo(180);
    expect(strikeOf(-1, 0)).toBe(90);
  });
});
