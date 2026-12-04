import { describe, expect, it } from 'vitest';
import { Alt, generateWorld, NX, NY, NZ, idx } from '../src/geology/engine';
import { Rock } from '../src/geology/rocks';
import { drillHole } from '../src/drill';
import { readHole } from '../src/system';
import { surveyField } from '../src/geophysics';

const w = generateWorld(7, 'plaine', 'arc');

describe('altération et système minéral', () => {
  it('l\'arc contient les zones potassique, phyllique et propylitique, de plus en plus loin du pluton', () => {
    const cnt = [0, 0, 0, 0, 0, 0, 0];
    for (const a of w.alt) cnt[a]++;
    expect(cnt[Alt.Potassic]).toBeGreaterThan(0);
    expect(cnt[Alt.Phyllic]).toBeGreaterThan(0);
    expect(cnt[Alt.Propylitic]).toBeGreaterThan(cnt[Alt.Phyllic]);
    // la potassique est surtout dans les roches intrusives
    let k = 0, kInt = 0;
    for (let i = 0; i < w.alt.length; i++) if (w.alt[i] === Alt.Potassic) { k++; if (w.rock[i] === Rock.Granite || w.rock[i] === Rock.Porphyry) kInt++; }
    expect(kInt / k).toBeGreaterThan(0.6);
  });

  it('la zone phyllique est un creux magnétique par rapport à l\'encaissant et un maximum de polarisation provoquée', () => {
    const mag = surveyField(w, 'mag'), ip = surveyField(w, 'ip0');
    const mean = (f: Float32Array, a: number, rock?: number) => {
      let s = 0, n = 0;
      for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) { const i = idx(x, y, Math.max(0, w.topZ[y * NX + x] - 3)); if (w.alt[i] === a && (rock === undefined || w.rock[i] === rock)) { s += f[y * NX + x]; n++; } }
      return n ? s / n : NaN;
    };
    expect(mean(ip, Alt.Phyllic)).toBeGreaterThan(mean(ip, Alt.Propylitic));
    // creux magnétique : la phyllique détruit la magnétite, elle est plus basse que l'andésite encaissante non altérée
    expect(mean(mag, Alt.Phyllic)).toBeLessThan(mean(mag, Alt.None, Rock.Volcanics) - 30);
  });

  it('un forage hors système est diagnostiqué comme tel, un forage dans le pluton prouve la source', () => {
    let inside: ReturnType<typeof drillHole> | null = null, outside: ReturnType<typeof drillHole> | null = null;
    for (let y = 10; y < NY - 10 && (!inside || !outside); y += 6) for (let x = 10; x < NX - 10; x += 6) {
      const h = drillHole(w, 1, x, y, 40);
      if (!inside && h.rock.some((r) => r === Rock.Granite)) inside = h;
      if (!outside && h.alt.every((a) => a === 0) && !h.rock.some((r) => r === Rock.Granite || r === Rock.Porphyry)) {
        const r = readHole(w, h);
        if (r.trap.state !== 'prouvé' && r.transport.state === 'non observé') outside = h;
      }
    }
    expect(inside && readHole(w, inside).source.state).toBe('prouvé');
    expect(outside && readHole(w, outside).barrenCause).toBe('hors système');
  });

  it('l\'intrusion litée lit les horizons et donne un vecteur de pendage', () => {
    const l = generateWorld(1, 'plaine', 'layered');
    const r = readHole(l, drillHole(l, 1, 80, 80, NZ));
    expect(r.source.state).toBe('prouvé');
    expect(r.vector).toMatch(/plonge/);
  });
});
