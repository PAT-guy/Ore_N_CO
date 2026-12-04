import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/geology/engine';
import { trueModel } from '../src/blocks';
import { potential } from '../src/mine';

describe('carrière', () => {
  const ws = [2, 11, 13, 4, 6, 7].map((s) => ({ s, w: generateWorld(s, undefined, 'carriere') }));
  it('sables et graviers seulement dans les alluvions, calcaire à ciment seulement dans le calcaire', () => {
    const { w } = ws[0];
    for (let i = 0; i < w.rock.length; i += 97) {
      if (w.grade[1][i] > 0) expect(w.rock[i]).toBe(1);
      if (w.grade[3][i] > 0) expect(w.rock[i]).toBe(4);
    }
  });
  it('la distance à la ville décide : proches rentables, lointaines non', () => {
    const r = ws.map(({ s, w }) => { const m = trueModel(w); return { km: m.econ.quarry!.townKm, npv: potential(m, s, 1).npv }; });
    const near = r.filter((x) => x.km <= 12), far = r.filter((x) => x.km >= 21);
    expect(near.length).toBeGreaterThan(0);
    expect(far.length).toBeGreaterThan(0);
    for (const n of near) expect(n.npv).toBeGreaterThan(0);
    expect(Math.max(...far.map((x) => x.npv))).toBeLessThan(Math.min(...near.map((x) => x.npv)));
  });
});
