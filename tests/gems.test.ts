import { describe, expect, it } from 'vitest';
import { generateWorld, NX } from '../src/geology/engine';
import { drillHole, bulkSample } from '../src/drill';
import { Rock } from '../src/geology/rocks';

describe('pierres précieuses', () => {
  const w = generateWorld(1, undefined, 'gemmes');
  it('une cheminée de kimberlite existe et porte le diamant', () => {
    let kim = 0, dia = 0;
    for (let i = 0; i < w.rock.length; i++) if (w.rock[i] === Rock.Kimberlite) { kim++; if (w.grade[0][i] > 0) dia++; }
    expect(kim).toBeGreaterThan(1000);
    expect(dia / kim).toBeGreaterThan(0.9);
  });
  it('effet pépite : la carotte lit surtout zéro, l\'échantillon en vrac lit la vraie teneur', () => {
    // colonne qui traverse le plus de kimberlite (centre de la cheminée)
    let col = -1, best = 0;
    for (let c = 0; c < NX * NX; c++) { let n = 0; for (let z = 0; z <= w.topZ[c]; z++) if (w.rock[(z * NX + Math.floor(c / NX)) * NX + (c % NX)] === Rock.Kimberlite) n++; if (n > best) { best = n; col = c; } }
    const h = drillHole(w, 1, col % NX, Math.floor(col / NX), 20);
    const zeros = h.grade[0].filter((v) => v === 0).length;
    expect(zeros / h.cells).toBeGreaterThan(0.6);
    const b = bulkSample(w, h);
    expect(b.grade[0].filter((v) => v > 0).length).toBeGreaterThan(h.grade[0].filter((v) => v > 0).length);
  });
});
