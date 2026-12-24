import { describe, expect, it } from 'vitest';
import { trueModel } from '../src/blocks';
import { drillHole } from '../src/drill';
import { generateWorld } from '../src/geology/engine';
import { design, forecast, nominalRisk, potential, prudent, simulate, type Plan } from '../src/mine';
import { misfit, oreEvidence } from '../src/ug-methods';

const ug = (ugMethod: Plan['ugMethod'], capacity = 2): Plan => ({ method: 'ug', ugMethod, cutoff: 20, capacity });

describe('méthodes souterraines', () => {
  it('associe chaque méthode à sa géométrie', () => {
    expect([misfit('rooms', 10), misfit('rooms', 70), misfit('sublevel', 10), misfit('sublevel', 70)]).toEqual([0, 1, 1, 0]);
    expect([misfit('caving', null), misfit('caving', 10), misfit('fill', 10), misfit('rooms', undefined)]).toEqual([0, 1, 0, 0]);
  });

  it('intrusion litée : les couches plates favorisent les chambres et piliers', () => {
    const w = generateWorld(3, undefined, 'layered'), tru = trueModel(w);
    expect(potential(tru, 3, 1).plan?.ugMethod).toBe('rooms');
    const holes = [];
    for (let y = 40; y <= 120; y += 20) for (let x = 40; x <= 120; x += 20) holes.push(drillHole(w, holes.length + 1, x, y, 72));
    const blind = oreEvidence(tru, holes, [], 'layered');
    expect(blind.shape).toBe('couche');
    expect(blind.dip).toBeUndefined();
    expect(oreEvidence(tru, holes, [{ x: 80, y: 80, strike: 0, dip: 9, dipDir: 90 }], 'layered').dip).toBe(9);
  });

  it('un pendage inconnu ne pèse que sur la VAN prudente, un mauvais choix pèse sur le résultat', () => {
    const tru = trueModel(generateWorld(3, undefined, 'layered'));
    const plan = ug('sublevel'), unknown = { ...tru, dipAt: undefined };
    const run = (source: typeof tru) => simulate(tru, source, plan, design(tru, plan), undefined, nominalRisk(plan));
    expect(run(tru).npv).toBeLessThan(run(unknown).npv);
    expect(run(tru).misfit).toBeGreaterThan(.8);
    expect(prudent(unknown, plan).misfit).toBe(.5);
    expect(forecast(unknown, plan).misfit).toBe(0);
  });

  it('le foudroyage extrait des colonnes continues d’au moins 100 m', () => {
    const tru = trueModel(generateWorld(1, undefined, 'gemmes'));
    const ore = design(tru, ug('caving')).ore, columns = new Map<number, number[]>();
    for (const b of ore) columns.set(b % 1600, [...columns.get(b % 1600) ?? [], Math.floor(b / 1600)]);
    expect(columns.size).toBeGreaterThanOrEqual(6);
    for (const levels of columns.values()) {
      expect(levels.length).toBeGreaterThanOrEqual(5);
      expect(Math.max(...levels) - Math.min(...levels) + 1).toBe(levels.length);
    }
  });
});
