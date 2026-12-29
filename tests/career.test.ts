import { describe, expect, it } from 'vitest';
import { CAREER_CAPITAL, acceptConcession, careerConcession, careerOffers, careerProceeds, parseCareer, settleConcession, type Career } from '../src/career';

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

  it('conserve les anciennes carrières et facture une offre payante une seule fois', () => {
    const initial = newCareer();
    expect(parseCareer(JSON.stringify(initial))).toEqual(initial);
    const offer = careerOffers(initial)[1];
    const accepted = acceptConcession(initial, offer.option)!;
    expect(accepted.cash).toBe(CAREER_CAPITAL - offer.fee);
    expect(careerConcession(accepted)).toEqual(offer);
    const result = settleConcession(accepted, 'abandon', accepted.cash - 50_000, 0);
    expect(result.results[0]).toEqual({ decision: 'abandon', spent: 50_000, proceeds: 0, fee: offer.fee });
    expect(result.cash).toBe(CAREER_CAPITAL - offer.fee - 50_000);
    expect(acceptConcession({ ...initial, cash: 300_000 }, offer.option)).toBeNull();
  });

});
