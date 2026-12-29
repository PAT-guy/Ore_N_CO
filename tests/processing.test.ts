import { describe, expect, it } from 'vitest';
import { trueModel } from '../src/blocks';
import { generateWorld } from '../src/geology/engine';
import { blockMargin, design, forecast, isOxide, nominalRisk, potential, prudent, simulate, type Plan } from '../src/mine';
import { recoveryFactor, trueLeach } from '../src/processing';

const plan = (process: Plan['process'], method: Plan['method'] = 'pit'): Plan => ({ method, process, cutoff: 20, capacity: 3 });

describe('traitement du minerai', () => {
  it('la flottation récupère les sulfures, la lixiviation les oxydés', () => {
    expect(recoveryFactor('flotation', false, 0, 1)).toBeGreaterThan(recoveryFactor('leach', false, 0, 1));
    expect(recoveryFactor('leach', true, 0, 1)).toBeGreaterThan(recoveryFactor('flotation', true, 0, 1));
    for (let seed = 1; seed < 50; seed++) { expect(trueLeach(seed)).toBeGreaterThanOrEqual(.55); expect(trueLeach(seed)).toBeLessThanOrEqual(1.05); }
  });

  it('nappe profonde : la lixiviation bat la flottation, et deux circuits valent toujours le meilleur des deux par bloc', () => {
    const tru = trueModel(generateWorld(1, 'desert', 'arc'));
    expect(forecast(tru, plan('leach')).npv).toBeGreaterThan(forecast(tru, plan('flotation')).npv);
    expect(potential(tru, 1, 1).plan?.process).toBe('leach');
    for (let b = 0; b < tru.tonnes.length; b += 97) {
      const margin = (p: Plan['process']) => blockMargin(tru, tru, b, plan(p));
      expect(margin('both')).toBeCloseTo(Math.max(margin('leach'), margin('flotation')), 6);
    }
  });

  it('sans essai, seule la VAN prudente doute davantage ; l’essai remplace les deux hypothèses', () => {
    const tru = trueModel(generateWorld(1, 'desert', 'arc')), untested = { ...tru, leach: undefined }, p = plan('leach');
    const d = design(untested, p), run = (leach: number) => simulate(untested, { ...tru, leach }, p, d, undefined, nominalRisk(p)).npv;
    expect(forecast(untested, p).npv).toBeCloseTo(run(.8), 0);
    expect(prudent(untested, p).npv).toBeLessThan(prudent({ ...untested, leach: .8 }, p).npv);
  });

  it('ne change rien hors des provinces à sulfures', () => {
    const tru = trueModel(generateWorld(3, undefined, 'layered'));
    expect(forecast(tru, plan('leach', 'ug'))).toEqual(forecast(tru, plan(undefined, 'ug')));
    expect(isOxide(tru, 0)).toBe(false);
  });
});
