import { describe, expect, it } from 'vitest';
import { generateWorld, NX, NY, idx } from '../src/geology/engine';
import { Rock } from '../src/geology/rocks';
import { surveyField, SURVEYS, stationCount } from '../src/geophysics';

const w = generateWorld(1, undefined, 'mixte');

const surfaceMean = (kind: Parameters<typeof surveyField>[1], rocks: number[]) => {
  const f = surveyField(w, kind);
  let s = 0, n = 0;
  for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
    if (rocks.includes(w.rock[idx(x, y, w.topZ[y * NX + x])])) { s += f[y * NX + x]; n++; }
  }
  return n ? s / n : NaN;
};

describe('géophysique et géochimie', () => {
  it('produit des champs finis pour tous les levés', () => {
    for (const d of SURVEYS) {
      const f = surveyField(w, d.kind);
      expect(f.length).toBe(NX * NY);
      expect(f.every((v) => Number.isFinite(v))).toBe(true);
    }
  });

  it('met en évidence le granite et le skarn en magnétisme par rapport au calcaire', () => {
    expect(surfaceMean('mag', [Rock.Skarn, Rock.Porphyry])).toBeGreaterThan(surfaceMean('mag', [Rock.Limestone]));
  });

  it('la géochimie du cuivre est plus forte sur les zones minéralisées en surface', () => {
    const f = surveyField(w, 'gc0');
    let hi = 0, lo = 0, nh = 0, nl = 0;
    for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
      const g = w.grade[0][idx(x, y, w.topZ[y * NX + x])];
      if (g > 20) { hi += f[y * NX + x]; nh++; } else { lo += f[y * NX + x]; nl++; }
    }
    if (nh) expect(hi / nh).toBeGreaterThan(lo / nl);
  });

  it('compte les stations d\'une zone', () => {
    expect(stationCount(SURVEYS[0], 10, 10)).toBe(25);
  });
});
