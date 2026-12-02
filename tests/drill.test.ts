import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/geology/engine';
import { drillHole, holeCost } from '../src/drill';

const w = generateWorld(1, undefined, 'mixte');

describe('forage', () => {
  it('le coût dépend de la roche traversée', () => {
    const a = drillHole(w, 1, 20, 20, 40), b = drillHole(w, 2, 80, 80, 40);
    expect(a.cost).toBeGreaterThan(0);
    expect(a.cost === holeCost(a.cells) && b.cost === holeCost(b.cells)).toBe(false);
  });

  it('s\'interrompt quand le budget est épuisé', () => {
    const h = drillHole(w, 1, 80, 80, 72, 30_000);
    expect(h.cost).toBeLessThanOrEqual(30_000);
    expect(h.cells).toBeLessThan(72);
  });
});
