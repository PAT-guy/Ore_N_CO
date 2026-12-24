import { describe, expect, it } from 'vitest';
import { generateWorld, northing, NX } from '../src/geology/engine';
import { COMMODITIES, ROCK_INFO } from '../src/geology/rocks';
import { drillHole, type Hole } from '../src/drill';
import { toGeoModeler } from '../src/geomodeler';

const w = generateWorld(1, undefined, 'mixte');
const holes: Hole[] = [];
for (let y = 10; y < 150; y += 20) for (let x = 10; x < 150; x += 20) holes.push(drillHole(w, holes.length + 1, x, y, 40, Infinity, 90, x % 40 === 10 ? 90 : 60));

describe('export vers GeoModeler', () => {
  const d = toGeoModeler(w, holes, 'Essai');

  it('conserve position, roche et teneur de chaque échantillon', () => {
    expect(d.forages).toHaveLength(holes.length);
    holes.forEach((h, i) => {
      const f = d.forages[i];
      expect([f.x, f.y, f.z]).toEqual([h.x * 10, northing(h.y), w.topZ[h.y * NX + h.x] * 10]);
      expect(f.echantillons).toHaveLength(h.cells);
      f.echantillons.forEach((e, k) => {
        expect(e.roche).toBe(ROCK_INFO[h.rock[k]].name);
        d.substances.forEach((s, j) => {
          const c = COMMODITIES.findIndex((q) => q.name === s.nom);
          expect(e.teneurs[j]).toBeCloseTo(h.grade[c][k] * COMMODITIES[c].factor, 1);
        });
      });
    });
  });

  it('ne transmet que les substances trouvées par les forages', () => {
    expect(d.substances.length).toBeGreaterThan(0);
    d.substances.forEach((s, j) => expect(d.forages.some((f) => f.echantillons.some((e) => e.teneurs[j] >= s.coupure * 0.999))).toBe(true));
  });

  it('accepte une partie sans forage', () => {
    expect(toGeoModeler(w, [], 'Vide')).toMatchObject({ forages: [], substances: [] });
  });

  it('tient largement dans le stockage du navigateur', () => {
    expect(JSON.stringify(d).length).toBeLessThan(1_500_000);
  });
});
