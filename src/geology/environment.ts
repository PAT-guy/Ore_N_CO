import { mulberry32 } from '../rng';

export type ContextId = 'plaine' | 'plateau' | 'montagne' | 'desert' | 'jungle';

export interface EnvContext {
  id: ContextId;
  label: string;
  /** altitude moyenne en cellules et amplitude du relief */
  base: number;
  amp: number;
  /** relief en plateau : sommet plat, canyons encaissés */
  plateau: boolean;
  /** surface drainée minimale (cellules) pour qu'un cours d'eau existe : plus petit = réseau plus dense */
  riverArea: number;
  /** profondeur d'incision des rivières, en cellules */
  carve: number;
  /** couverture végétale de base (0 à 1) */
  veg: number;
  /** profondeur de la nappe sous la surface, en cellules */
  wt: number;
  /** humidité (0 à 1) : coûts d'exhaure et de traitement des eaux */
  wet: number;
  /** abondance d'alluvions le long des cours d'eau */
  allu: number;
  /** multiplicateurs de coût : forage, capex, exploitation */
  drill: number;
  capex: number;
  opex: number;
}

export const CONTEXTS: Record<ContextId, EnvContext> = {
  plaine: { id: 'plaine', label: 'Plaine alluviale tempérée', base: 42, amp: 9, plateau: false, riverArea: 60, carve: 3, veg: 0.5, wt: 6, wet: 0.7, allu: 1.5, drill: 1.0, capex: 1.0, opex: 1.0 },
  plateau: { id: 'plateau', label: 'Plateau semi-aride incisé', base: 46, amp: 14, plateau: true, riverArea: 90, carve: 9, veg: 0.25, wt: 20, wet: 0.3, allu: 0.8, drill: 1.05, capex: 1.05, opex: 1.0 },
  montagne: { id: 'montagne', label: 'Montagne alpine', base: 44, amp: 26, plateau: false, riverArea: 70, carve: 7, veg: 0.3, wt: 14, wet: 0.5, allu: 0.6, drill: 1.3, capex: 1.35, opex: 1.1 },
  desert: { id: 'desert', label: 'Désert aride', base: 42, amp: 14, plateau: false, riverArea: 420, carve: 4, veg: 0.04, wt: 28, wet: 0.1, allu: 0.7, drill: 1.0, capex: 1.15, opex: 1.1 },
  jungle: { id: 'jungle', label: 'Jungle équatoriale', base: 42, amp: 15, plateau: false, riverArea: 40, carve: 5, veg: 0.92, wt: 3, wet: 1.0, allu: 1.2, drill: 1.15, capex: 1.2, opex: 1.15 },
};

/** Climat de la jungle, relief de plateaux séparés par des vallées, maquis clairsemé : le cadre des latérites à nickel. */
export const TROPICAL_PLATEAU: EnvContext = { ...CONTEXTS.jungle, label: 'Plateaux tropicaux humides', base: 44, amp: 18, plateau: true, riverArea: 160, carve: 6, veg: 0.35, wt: 5, allu: 0.45 };

export const CONTEXT_IDS = Object.keys(CONTEXTS) as ContextId[];

/** Contexte tiré de la graine, avec un générateur indépendant de celui de la géologie. */
export function contextFor(seed: number, forced?: ContextId): EnvContext {
  if (forced) return CONTEXTS[forced];
  const r = mulberry32(seed * 101 + 9);
  return CONTEXTS[CONTEXT_IDS[Math.floor(r() * CONTEXT_IDS.length)]];
}
