import { describe, expect, it } from 'vitest';
import { CAREER_CAPITAL, careerConcession, careerProceeds, settleConcession, type Career } from '../src/career';

const newCareer = (): Career => ({ seed: 42, cash: CAREER_CAPITAL, results: [], active: null });

describe('carrière', () => {
  it('reporte le solde de la concession et crédite le produit de la vente', () => {
    const initial = newCareer();
    const sold = settleConcession(initial, 'sale', 2_500_000, 70_000_000);
    expect(sold.cash).toBe(2_920_000);
    expect(sold.results).toEqual([{ decision: 'sale', spent: 500_000, proceeds: 420_000 }]);
    expect(sold.active).toBeNull();
    expect(initial.cash).toBe(CAREER_CAPITAL);
    expect(careerConcession(sold)).not.toEqual(careerConcession(initial));
  });

  it('plafonne les recettes et conserve le budget restant après une perte ou un abandon', () => {
    expect(careerProceeds(700_000_000, 'mine')).toBe(CAREER_CAPITAL);
    expect(careerProceeds(700_000_000, 'sale')).toBe(1_800_000);
    expect(settleConcession(newCareer(), 'mine', 1_000_000, -10_000_000).cash).toBe(1_000_000);
    expect(settleConcession(newCareer(), 'abandon', 1_000_000, 700_000_000).cash).toBe(1_000_000);
  });
});
