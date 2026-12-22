import { mulberry32 } from './rng';

export type Process = 'flotation' | 'leach' | 'both';
/** Circuit suivi par un bloc de minerai. */
export type Route = 'flotation' | 'leach';

export interface ProcessDef {
  name: string;
  /** investissement par Mt/an de capacité et supplément fixe, en dollars */
  perMt: number;
  fixed: number;
  fit: string;
  lesson: string;
}

export const PROCESSES: Record<Process, ProcessDef> = {
  flotation: { name: 'Flottation', perMt: 110e6, fixed: 0, fit: 'sulfures, sous la nappe',
    lesson: 'Le minerai est broyé très fin dans l’eau. Des bulles d’air accrochent les grains de sulfures et les remontent en mousse : on vend un concentré. Les minéraux oxydés n’accrochent pas les bulles et partent en grande partie aux résidus.' },
  leach: { name: 'Lixiviation en tas', perMt: 45e6, fixed: 0, fit: 'minerai oxydé, au-dessus de la nappe',
    lesson: 'Le minerai concassé est mis en tas et arrosé d’une solution qui dissout le métal : acide pour le cuivre, cyanure pour l’or. Usine bien moins chère, mais les sulfures se dissolvent mal, et le plomb et le zinc ne sont pas récupérés.' },
  both: { name: 'Deux circuits', perMt: 110e6, fixed: 100e6, fit: 'gisement oxydé en haut, sulfuré en bas',
    lesson: 'Chaque bloc part vers le circuit qui rapporte le plus. Il faut assez de minerai des deux types pour payer la seconde installation.' },
};
export const isProcess = (v: unknown): v is Process => typeof v === 'string' && Object.hasOwn(PROCESSES, v);

/** Traitement par tonne, en dollars. */
export const LEACH_PROC = 12;
export const LEACH_TEST_COST = 80_000;
/** Réponse supposée sans essai, et dans le scénario prudent. */
export const LEACH_ASSUMED = .8, LEACH_PRUDENT = .6;

/** Récupération relative à celle d'une flottation de sulfures : cuivre, or, plomb et zinc. */
const FACTORS: Record<Route, { oxide: number[]; sulfide: number[] }> = {
  flotation: { oxide: [.35, .75, .4, 1], sulfide: [1, 1, 1, 1] },
  leach: { oxide: [1, 1.15, 0, 0], sulfide: [.25, .55, 0, 0] },
};
export const recoveryFactor = (route: Route, oxide: boolean, slot: number, response: number) =>
  FACTORS[route][oxide ? 'oxide' : 'sulfide'][slot] * (route === 'leach' ? response : 1);

/** Réponse réelle du minerai à la lixiviation, propre au monde : argiles, carbonates qui consomment l'acide, or enfermé dans la pyrite. */
export const trueLeach = (seed: number) => .55 + .5 * mulberry32(seed * 43 + 19)();
