import type { ProvinceId } from './geology/province';
import { SAVE_FORMAT, type SaveData } from './save';
import { NX, NY, NZ } from './geology/engine';

const KEY = 'orenco-career-v1';
export const CAREER_CAPITAL = 3_000_000;
export const CAREER_MINIMUM = 300_000;
const provinces: ProvinceId[] = ['arc', 'layered', 'granite'];

export type Decision = 'mine' | 'sale' | 'abandon';
export interface Career {
  seed: number;
  cash: number;
  results: { decision: Decision; spent: number; proceeds: number; fee?: number }[];
  active: SaveData | null;
  offer?: number;
}

const briefs = [
  'Observe les contacts autour des intrusions. Les halos d’altération peuvent aider à cibler un forage.',
  'Suis les couches et mesure leur pendage. Un levé magnétique peut aider à suivre un horizon.',
  'Recherche les petits corps granitiques. La couverture végétale peut masquer les indices de surface.',
];

export function careerOffers(career: Career) {
  const round = career.results.length;
  return provinces.map((_, option) => {
    const index = (round + option) % provinces.length;
    return {
      option, fee: [0, 100_000, 225_000][option],
      seed: (career.seed + Math.imul(round, 7919) + Math.imul(option, 26953)) >>> 0,
      province: provinces[index], brief: briefs[index],
    };
  });
}

export function careerConcession(career: Career) {
  return careerOffers(career)[career.offer ?? 0];
}

export function acceptConcession(career: Career, option: number): Career | null {
  const offer = careerOffers(career)[option];
  if (!offer || career.active || career.cash - offer.fee < CAREER_MINIMUM) return null;
  return { ...career, offer: option, cash: career.cash - offer.fee };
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
    results: [...career.results, {
      decision, spent: career.cash - budget, proceeds,
      ...(careerConcession(career).fee ? { fee: careerConcession(career).fee } : {}),
    }],
    active: null,
    offer: undefined,
  };
}

export function parseCareer(raw: string): Career | null {
  try {
    const career = JSON.parse(raw) as Career | null;
    if (!career || !Number.isInteger(career.seed) || !Number.isFinite(career.cash) || career.cash < 0
      || (career.offer !== undefined && ![0, 1, 2].includes(career.offer))
      || !Array.isArray(career.results) || !career.results.every((r) =>
        r && ['mine', 'sale', 'abandon'].includes(r.decision) && Number.isFinite(r.spent) && r.spent >= 0
        && Number.isFinite(r.proceeds) && r.proceeds >= 0
        && (r.fee === undefined || (Number.isFinite(r.fee) && r.fee >= 0)))) return null;
    if (career.active !== null) {
      const expected = careerConcession(career);
      const game = career.active;
      if (game?.format !== SAVE_FORMAT || game.seed !== expected.seed || game.province !== expected.province
        || game.diff !== 1 || game.classCode !== null || game.scenario !== null
        || typeof game.fingerprint !== 'string' || typeof game.game !== 'string'
        || !Number.isFinite(game.budget) || game.budget < 0 || game.budget > career.cash
        || !Array.isArray(game.holes) || game.holes.length > 1500
        || !game.holes.every((h) => h && Number.isInteger(h.x) && h.x >= 0 && h.x < NX
          && Number.isInteger(h.y) && h.y >= 0 && h.y < NY && Number.isInteger(h.cells) && h.cells >= 0 && h.cells <= NZ
          && Number.isFinite(h.az) && Number.isFinite(h.plunge) && Number.isFinite(h.cost))
        || !Array.isArray(game.surveys) || !Array.isArray(game.preds) || !game.preds.every((p) => Array.isArray(p) && p.length === 2)
        || !game.plan || !['ug', 'pit'].includes(game.plan.method)
        || !Number.isFinite(game.plan.cutoff) || !Number.isFinite(game.plan.capacity)) return null;
    }
    return career;
  } catch { return null; }
}

export function readCareer(): Career | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? parseCareer(raw) : null;
  } catch { return null; }
}

export function writeCareer(career: Career): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(career));
    return true;
  } catch { return false; }
}
