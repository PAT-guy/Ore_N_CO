import { describe, expect, it } from 'vitest';
import { generateWorld, NX, NY } from '../src/geology/engine';
import { drillHole } from '../src/drill';
import { estimateModel, summarize, trueModel, CAT_NONE } from '../src/blocks';

const w = generateWorld(1);

describe('modèle de blocs', () => {
  it('sans forage, aucun bloc estimé', () => {
    const m = estimateModel(w, []);
    expect(m.cat.every((c) => c === CAT_NONE)).toBe(true);
  });

  it('un maillage dense de forages corrèle avec le modèle vrai', () => {
    const holes = [];
    for (let y = 4; y < NY; y += 8) for (let x = 4; x < NX; x += 8) holes.push(drillHole(w, holes.length + 1, x, y, 72));
    const est = estimateModel(w, holes), tru = trueModel(w);
    let sx = 0, sy = 0, sxy = 0, sxx = 0, syy = 0, n = 0;
    for (let b = 0; b < est.cat.length; b++) {
      if (!est.cat[b]) continue;
      const a = est.grade[0][b], t = tru.grade[0][b];
      sx += a; sy += t; sxy += a * t; sxx += a * a; syy += t * t; n++;
    }
    const r = (n * sxy - sx * sy) / Math.sqrt((n * sxx - sx * sx) * (n * syy - sy * sy) || 1);
    expect(n).toBeGreaterThan(1000);
    expect(r).toBeGreaterThan(0.3);
  });

  it('résume des tonnages positifs', () => {
    const s = summarize(trueModel(w));
    expect(s.indicated.tonnes).toBeGreaterThan(0);
  });
});
