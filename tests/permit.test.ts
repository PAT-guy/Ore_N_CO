import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/geology/engine';
import { trueModel } from '../src/blocks';
import { potential, forecast, PERMIT } from '../src/mine';

describe('autorisation et fermeture', () => {
  it('la production démarre après l instruction et la fermeture est provisionnée', () => {
    const s = 1, m = trueModel(generateWorld(s, undefined, 'arc'));
    const p = potential(m, s, 1);
    expect(p.plan).not.toBeNull();
    const f = forecast(m, p.plan!);
    expect(f.permitYears).toBeGreaterThanOrEqual(PERMIT.mine.years);
    expect(f.rows[0].year).toBe(1 + f.permitYears);
    expect(f.closure).toBeGreaterThan(0);
  });
});
