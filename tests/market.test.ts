import { describe, expect, it } from 'vitest';
import { marketIndex } from '../src/mine';

describe('cours évolutifs', () => {
  it('partent de la référence et restent déterministes', () => {
    expect(marketIndex(42, 0)).toEqual([1, 1, 1, 1]);
    expect(marketIndex(42, 12)).toEqual(marketIndex(42, 12));
  });
  it('bougent sans exploser sur 5 ans', () => {
    for (let s = 1; s < 50; s++) for (const v of marketIndex(s, 60)) { expect(v).toBeGreaterThan(0.4); expect(v).toBeLessThan(2.5); }
    expect(marketIndex(7, 6)).not.toEqual(marketIndex(7, 7));
  });
});
