import type { ProvinceId } from './geology/province';
import { SAVE_FORMAT, type SaveData } from './save';

const KEY = 'orenco-career-v1';
export const CAREER_CAPITAL = 3_000_000;
export const CAREER_MINIMUM = 300_000;
const provinces: ProvinceId[] = ['arc', 'layered', 'granite'];

export type Decision = 'mine' | 'sale' | 'abandon';
export interface Career {
  seed: number;
  cash: number;
  results: { decision: Decision; spent: number; proceeds: number }[];
  active: SaveData | null;
}

export function careerConcession(career: Career) {
  const round = career.results.length;
  return { seed: (career.seed + Math.imul(round, 7919)) >>> 0, province: provinces[round % provinces.length] };
}

export function careerProceeds(npv: number, decision: 'mine' | 'sale'): number {
  const discount = decision === 'sale' ? 0.6 : 1;
  return Math.round(Math.min(CAREER_CAPITAL, Math.max(0, npv) * 0.01) * discount);
}

export function settleConcession(career: Career, decision: Decision, budget: number, npv: number): Career {
  const proceeds = decision === 'abandon' ? 0 : careerProceeds(npv, decision);
  return {
    ...career,
    cash: budget + proceeds,
    results: [...career.results, { decision, spent: career.cash - budget, proceeds }],
    active: null,
  };
}

export function readCareer(): Career | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const career = JSON.parse(raw) as Career | null;
    if (!career || !Number.isInteger(career.seed) || !Number.isFinite(career.cash) || career.cash < 0
      || !Array.isArray(career.results) || !career.results.every((r) =>
        r && ['mine', 'sale', 'abandon'].includes(r.decision) && Number.isFinite(r.spent) && Number.isFinite(r.proceeds))) return null;
    if (career.active !== null) {
      const expected = careerConcession(career);
      if (career.active?.format !== SAVE_FORMAT || career.active.seed !== expected.seed
        || career.active.province !== expected.province || !Array.isArray(career.active.holes)
        || !Array.isArray(career.active.surveys) || !Array.isArray(career.active.preds)) return null;
    }
    return career;
  } catch { return null; }
}

export function writeCareer(career: Career): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(career));
    return true;
  } catch { return false; }
}
