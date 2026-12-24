import type { QuarryCompany } from './quarry-operations';
import type { QuarryShiftState } from './quarry-shift';
import type { SiteProduction } from './site-production';
import type { SiteLayout } from './site-layout';
import type { FieldNote } from './field-notes';
import type { ContextId } from './geology/environment';
import type { ProvinceId } from './geology/province';
import type { World } from './geology/engine';
import type { Plan } from './mine';
import type { Prediction } from './study';
import type { Measure, Trace } from './interp';

/** Version du format de sauvegarde. À incrémenter quand le contenu change de forme. */
export const SAVE_FORMAT = 1;
/** Version du jeu : une sauvegarde d'une autre version est refusée si le monde a changé (empreinte). */
export const GAME_VERSION = 'V0.66';
const KEY = 'orenco-save';

export interface SavedHole { x: number; y: number; cells: number; az: number; plunge: number; cost: number; bulk?: boolean }
export interface SavedSurvey { kind: string; x0: number; y0: number; x1: number; y1: number }

export interface SaveData {
  format: number;
  game: string;
  savedAt: string;
  /** empreinte du monde : si le moteur a changé, la même graine ne donne plus le même monde */
  fingerprint: string;
  seed: number;
  province?: ProvinceId;
  ctx?: ContextId;
  diff: number;
  scenario: string | null;
  classCode: string | null;
  budget: number;
  holes: SavedHole[];
  preds: [number, Prediction][];
  surveys: SavedSurvey[];
  traces: Trace[];
  measures: Measure[];
  /** essai de lixiviation payé */
  leachTest?: boolean;
  /** justification écrite avant la décision */
  reason?: string;
  plan: Plan;
  designing: boolean;
  notes?: FieldNote[];
  comparison?: Plan;
  quarryCompany?: QuarryCompany;
  quarryOperating?: boolean;
  siteLayout?: SiteLayout;
  siteProduction?: SiteProduction;
  quarryShift?: QuarryShiftState;
}

/** Empreinte courte du monde (relief et roches de surface), stable pour une même version du moteur. */
export function fingerprint(w: World): string {
  let h = 2166136261;
  for (let i = 0; i < w.topZ.length; i += 7) { h ^= w.topZ[i]; h = Math.imul(h, 16777619); }
  for (let i = 0; i < w.rock.length; i += 997) { h ^= w.rock[i]; h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16);
}

export function writeSave(d: SaveData) {
  try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* stockage indisponible ou plein */ }
}

export function readSave(): SaveData | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? parseSave(raw) : null;
  } catch { return null; }
}

export function clearSave() {
  try { localStorage.removeItem(KEY); } catch { /* rien */ }
}

/** Lit une sauvegarde (texte JSON) et vérifie sa forme ; null si elle est illisible ou d'un autre format. */
export function parseSave(raw: string): SaveData | null {
  try {
    const d = JSON.parse(raw) as SaveData;
    if (!d || d.format !== SAVE_FORMAT || typeof d.seed !== 'number' || !Array.isArray(d.holes) || !Array.isArray(d.surveys)) return null;
    return d;
  } catch { return null; }
}
