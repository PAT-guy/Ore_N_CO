import { describe, expect, it } from 'vitest';
import { SAMPLES, SERIES, makeSeries, points } from '../src/core-quiz';
import { mulberry32 } from '../src/rng';

describe('carotte flash', () => {
  it('chaque roche a trois confusions distinctes, sans sa propre réponse, et son nom n’est pas dans l’indice', () => {
    for (const s of SAMPLES) {
      expect(new Set([s.name, ...s.others]).size).toBe(4);
      expect(s.loupe.toLowerCase()).not.toContain(s.name.toLowerCase());
      expect(s.test.toLowerCase()).not.toContain(s.name.toLowerCase());
    }
  });
  it('dix roches différentes, la bonne réponse toujours proposée, les erreurs reviennent', () => {
    for (let i = 0; i < 50; i++) {
      const q = makeSeries(mulberry32(i), ['skarn', 'gabbro']);
      expect(new Set(q.map((x) => x.sample.id)).size).toBe(SERIES);
      expect(q.every((x) => x.choices.length === 4 && x.choices.includes(x.sample.name))).toBe(true);
      expect(q.map((x) => x.sample.id)).toEqual(expect.arrayContaining(['skarn', 'gabbro']));
    }
  });
  it('les tests coûtent un point', () => expect([points(true, false), points(true, true), points(false, false)]).toEqual([2, 1, 0]));
});
