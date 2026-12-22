import { expect, it } from 'vitest';
import { granulateFlow } from '../src/granulate-flow';
import { advanceQuarryMonth } from '../src/quarry-month';
import { starterQuarry } from '../src/quarry-operations';
import { readQuarryShift } from '../src/quarry-shift';
import { candidatesFor, effectText, JOBS, readWorkforce, wagePerShift, workforceEffects, type Worker } from '../src/quarry-workers';

const worker = (job: string, skill = 80, wage = 6000): Worker => ({ id: 1, name: 'Test', job, skill, wage });
const month = (cash: number, shifts = 0) => advanceQuarryMonth(
  { cash, shifts, active: 0, sites: [{ name: 'A' }], workforce: { chef: worker('chef') } }, {} as never, false, () => 1);

it('chaque métier a un effet chiffré', () => {
  for (const job of JOBS) expect(effectText(worker(job.id))).toMatch(/%/);
});

it('l’opérateur de concassage augmente la capacité des machines saturées', () => {
  const layout = starterQuarry();
  const base = granulateFlow(layout, 300), boosted = granulateFlow(layout, 300, workforceEffects({ concasseur: worker('concasseur') }));
  expect(boosted.capacityHeld).toBeLessThan(base.capacityHeld);
});

it('prélève les salaires au prorata des jours, sans payer deux fois les postes déjà joués', () => {
  expect(wagePerShift({ chef: worker('chef') })).toBe(200);
  expect(month(100_000).company.cash).toBeCloseTo(94_000);
  expect(month(100_000, 20).company.cash).toBeCloseTo(98_000);
});

it('compte les jours impayés sans rendre la trésorerie négative', () => {
  const result = month(1000);
  expect(result.wages).toBeCloseTo(1000);
  expect(result.unpaidDays).toBe(25);
  expect(result.company.cash).toBeCloseTo(0);
});

it('le coût monte plus vite que la compétence et les anciennes embauches sont réévaluées', () => {
  for (const c of candidatesFor(13, 0, 'chef', 50)) {
    expect(c.wage).toBeGreaterThanOrEqual(2100);
    expect(readWorkforce({ chef: c }).chef).toEqual(c);
  }
  expect(readWorkforce({ chef: worker('chef', 80, 2000) }).chef!.wage).toBeGreaterThan(4000);
});

it('conserve à la recharge l’usure de la flotte prolongée par le mécanicien et les salaires du ticket', () => {
  const layout = starterQuarry();
  const saved = { ...readQuarryShift(undefined, layout), serviceShifts: 7,
    lastTicket: { processed: 1, shipped: 1, revenue: 10, costs: 2, wages: 3 } };
  const read = readQuarryShift(saved, layout);
  expect(read.serviceShifts).toBe(7);
  expect(read.lastTicket?.wages).toBe(3);
});
