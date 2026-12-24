import { describe, expect, it } from 'vitest';
import { ATELIERS, MISSIONS, makeClassCode, parseClassCode } from '../src/scenarios';
import { generateWorld } from '../src/geology/engine';

describe('modes de jeu', () => {
  it('le code de classe se relit à l\'identique', () => {
    const code = makeClassCode('layered', 2, 48213);
    expect(code).toBe('LD-48213');
    expect(parseClassCode(' ld-48213 ')).toEqual({ province: 'layered', diff: 2, seed: 48213 });
    expect(parseClassCode('XN-7')).toEqual({ province: undefined, diff: 1, seed: 7 });
    expect(parseClassCode('n\'importe quoi')).toBeNull();
  });

  it('chaque mission et atelier a un monde générable et une progression initiale nulle', () => {
    for (const sc of [...MISSIONS, ...ATELIERS]) {
      const w = generateWorld(sc.seed, sc.ctx, sc.province);
      const p = sc.progress({ world: w, holes: [], surveysBought: 0, preds: { n: 0, blind: 0, rockRate: null, mineralRate: null, calibration: [], firstHalf: null, secondHalf: null, accuracy: null }, indicatedTonnes: () => 0, closed: false, note: null, interp: () => ({ contactPts: 0, contactOk: 0, faultPts: 0, faultOk: 0, faultsFound: 0, faultsTotal: 1, secPts: 0, secOk: 0, measures: 0, accuracy: null }), toolsUsed: 0, tabsUsed: 0 });
      expect(p.value).toBe(0);
      expect(w.province.id).toBe(sc.province);
    }
  });
});
