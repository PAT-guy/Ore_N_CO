import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/geology/engine';
import { drillHole } from '../src/drill';
import { CAT_INFERRED, estimateModel } from '../src/blocks';
import { blockColor } from '../src/render';
import { forecast, prudent, type Plan } from '../src/mine';

const w = generateWorld(1, undefined, 'mixte');
const holes = [];
for (let y = 55; y <= 79; y += 6) for (let x = 48; x <= 72; x += 6) holes.push(drillHole(w, holes.length + 1, x, y, 72));
const est = estimateModel(w, holes);

describe('aide à la décision minière', () => {
  it('surligne en orange les blocs inférés rentables au plan donné, jamais sans plan', () => {
    const plan: Plan = { method: 'ug', cutoff: 0, capacity: 2 };
    let oranges = 0, infs = 0;
    for (let b = 0; b < est.cat.length; b++) {
      if (est.cat[b] === CAT_INFERRED) infs++;
      const [r, g, bl] = blockColor(est, b, plan);
      if (r === 235 && g === 155 && bl === 40) oranges++;
      const [r2, g2, bl2] = blockColor(est, b);
      expect(r2 === 235 && g2 === 155 && bl2 === 40).toBe(false);
    }
    expect(infs).toBeGreaterThan(0);
    expect(oranges).toBeGreaterThan(0);
  });

  it('la VAN prudente ne dépasse jamais la VAN prévue, pour borner la fourchette affichée', () => {
    for (const plan of [{ method: 'pit', cutoff: 10, capacity: 2 }, { method: 'ug', cutoff: 20, capacity: 1 }] as Plan[]) {
      expect(prudent(est, plan).npv).toBeLessThanOrEqual(forecast(est, plan).npv);
    }
  });
});
