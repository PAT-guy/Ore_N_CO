import { describe, expect, it } from 'vitest';
import { drillHole } from '../src/drill';
import { estimateModel, trueModel } from '../src/blocks';
import { generateWorld } from '../src/geology/engine';
import { reliability, reliabilityVerdict } from '../src/reliability';

const w = generateWorld(1, undefined, 'arc'), holes = [];
for (let y = 52; y <= 80; y += 7) for (let x = 46; x <= 74; x += 7) holes.push(drillHole(w, holes.length + 1, x, y, 72));
const est = estimateModel(w, holes), tru = trueModel(w);

describe('fiabilité du krigeage', () => {
  it('compte chaque bloc jugé une seule fois et reste entre 0 et 1', () => {
    const r = reliability(est, tru)!;
    expect(r.state.filter((x) => x > 0).length).toBe(r.n);
    expect(r.state.filter((x) => x === 1).length / r.n).toBeCloseTo(r.inside, 6);
    expect(reliabilityVerdict(r.inside, r.ratio)).toContain('lourdement');
    r.classes.forEach((c) => { expect(c.announced).toBeGreaterThan(0); expect(c.inside).toBeLessThanOrEqual(1); });
    expect(r.classes[0].announced).toBeLessThan(r.classes[1].announced);
  });
  it('un modèle parfait est dans son intervalle ; sans forage, rien à juger', () => {
    expect(reliability(est, est)!.inside).toBe(1);
    expect(reliability(estimateModel(w, []), tru)).toBeNull();
  });
});
