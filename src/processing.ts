import { mulberry32 } from './rng';

export type OreKind = 'sulfide' | 'laterite';
export type Process = 'flotation' | 'leach' | 'both' | 'export' | 'smelt' | 'hpal' | 'duo';
/** Circuit suivi par un bloc de minerai. */
export type Route = 'flotation' | 'leach' | 'export' | 'smelt' | 'hpal';

export interface ProcessDef {
  name: string;
  /** circuits disponibles : chaque bloc suit celui qui rapporte le plus */
  routes: Route[];
  /** investissement par Mt/an de capacité et supplément fixe, en dollars */
  perMt: number;
  fixed: number;
  fit: string;
  lesson: string;
}

export const PROCESSES: Record<Process, ProcessDef> = {
  flotation: { name: 'Flottation', routes: ['flotation'], perMt: 110e6, fixed: 0, fit: 'sulfures, sous la nappe',
    lesson: 'Le minerai est broyé très fin dans l’eau. Des bulles d’air accrochent les grains de sulfures et les remontent en mousse : on vend un concentré. Les minéraux oxydés n’accrochent pas les bulles et partent en grande partie aux résidus.' },
  leach: { name: 'Lixiviation en tas', routes: ['leach'], perMt: 45e6, fixed: 0, fit: 'minerai oxydé, au-dessus de la nappe',
    lesson: 'Le minerai concassé est mis en tas et arrosé d’une solution qui dissout le métal : acide pour le cuivre, cyanure pour l’or. Usine bien moins chère, mais les sulfures se dissolvent mal, et le plomb et le zinc ne sont pas récupérés.' },
  both: { name: 'Deux circuits', routes: ['flotation', 'leach'], perMt: 110e6, fixed: 100e6, fit: 'gisement oxydé en haut, sulfuré en bas',
    lesson: 'Chaque bloc part vers le circuit qui rapporte le plus. Il faut assez de minerai des deux types pour payer la seconde installation.' },
  export: { name: 'Export du brut', routes: ['export'], perMt: 25e6, fixed: 0, fit: 'saprolite riche, petit budget',
    lesson: 'Pas d’usine : le minerai est séché, chargé sur un bateau et vendu à une fonderie étrangère. L’investissement est faible, mais l’acheteur ne paie qu’une part du nickel et rien pour le cobalt.' },
  smelt: { name: 'Fusion en ferronickel', routes: ['smelt'], perMt: 185e6, fixed: 0, fit: 'saprolite, moins de 30 % de fer',
    lesson: 'Le minerai séché est fondu vers 1 600 °C dans un four électrique : on vend un alliage de fer et de nickel. Très gourmand en énergie. Avec la limonite, trop riche en fer, l’alliage est pauvre en nickel, et le cobalt n’est pas payé.' },
  hpal: { name: 'Lixiviation acide sous pression', routes: ['hpal'], perMt: 180e6, fixed: 0, fit: 'limonite, plus de 30 % de fer',
    lesson: 'Le minerai est attaqué à l’acide sulfurique vers 250 °C, dans des autoclaves en titane. Le procédé récupère le nickel et le cobalt. Le magnésium de la saprolite consomme l’acide : le procédé lui convient mal. Usine chère et délicate à mettre au point.' },
  duo: { name: 'Fusion et lixiviation acide', routes: ['smelt', 'hpal'], perMt: 185e6, fixed: 340e6, fit: 'grand gisement, limonite et saprolite épaisses',
    lesson: 'Le minerai est trié selon sa teneur en fer : la limonite va à l’acide, la saprolite au four. Rien n’est perdu, mais il faut payer deux usines.' },
};
export const PROCESS_SETS: Record<OreKind, Process[]> = { sulfide: ['flotation', 'leach', 'both'], laterite: ['export', 'smelt', 'hpal', 'duo'] };
export const isProcessFor = (ore: OreKind | undefined, v: unknown): v is Process => !!ore && PROCESS_SETS[ore].includes(v as Process);

/** Teneur en fer (%) qui sépare la limonite de la saprolite. */
export const LIMONITE_FE = 30;

/**
 * Traitement par tonne en dollars (sans valeur : celui de la province) et récupération relative à `rev0`, par substance.
 * `upper` : minerai oxydé ou limonite ; `lower` : sulfures ou saprolite.
 */
export const ROUTES: Record<Route, { proc?: number; upper: number[]; lower: number[] }> = {
  flotation: { upper: [.35, .75, .4, .5], lower: [1, 1, 1, 1] },
  leach: { proc: 12, upper: [1, 1.15, 0, .7], lower: [.25, .55, 0, .3] },
  export: { proc: 22, upper: [.15, 0, 0, 0], lower: [.46, 0, 0, 0] },
  smelt: { proc: 62, upper: [.5, 0, 0, 0], lower: [1, 0, 0, 0] },
  hpal: { proc: 40, upper: [1, 1, 1, 0], lower: [.45, .5, .3, 0] },
};
export const LEACH_TEST_COST = 80_000;
/** Réponse supposée sans essai, et dans le scénario prudent. */
export const LEACH_ASSUMED = .8, LEACH_PRUDENT = .6;

export const recoveryFactor = (route: Route, upper: boolean, slot: number, response: number) =>
  ROUTES[route][upper ? 'upper' : 'lower'][slot] * (route === 'leach' ? response : 1);

/** Réponse réelle du minerai à la lixiviation, propre au monde : argiles, carbonates qui consomment l'acide, or enfermé dans la pyrite. */
export const trueLeach = (seed: number) => .55 + .5 * mulberry32(seed * 43 + 19)();
