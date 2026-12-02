import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/geology/engine';
import { drillHole } from '../src/drill';
import { estimateModel, trueModel } from '../src/blocks';
import { realize, type Plan } from '../src/mine';
import { analyse, lessons } from '../src/debrief';

const w = generateWorld(1, undefined, 'mixte');
const holes = [];
for (let y = 55; y <= 79; y += 6) for (let x = 48; x <= 72; x += 6) holes.push(drillHole(w, holes.length + 1, x, y, 72));
const est = estimateModel(w, holes), tru = trueModel(w);
const plan: Plan = { method: 'ug', cutoff: 10, capacity: 2, rail: false };
const input = { world: w, holes, est, tru, plan, played: true, outcome: null, potentialNpv: 100e6, potentialPlan: plan, spent: 1e6, diff: 1 };

describe('débriefing', () => {
  it('la dernière marche de la cascade égale le résultat réel', () => {
    const a = analyse(input);
    const real = realize(est, tru, plan, w.seed, 1);
    expect(a.waterfall).not.toBeNull();
    expect(Math.abs(a.waterfall![3].npv - real.npv)).toBeLessThan(1);
  });

  it('les classes de blocs sont cohérentes et la couverture est entre 0 et 1', () => {
    const a = analyse(input);
    expect(a.coverage).toBeGreaterThanOrEqual(0);
    expect(a.coverage).toBeLessThanOrEqual(1);
    expect(a.tonnes[1] + a.tonnes[2] + a.tonnes[3]).toBeGreaterThan(0);
    expect(lessons(input, a).length).toBeGreaterThan(2);
  });

  it('l\'abandon utilise le plan optimal et n\'a pas de cascade', () => {
    const a = analyse({ ...input, played: false });
    expect(a.waterfall).toBeNull();
  });
});
