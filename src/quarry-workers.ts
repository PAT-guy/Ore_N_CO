import { mulberry32, pick, range } from './rng';
import type { FacilityKind } from './site-layout';

export interface JobDef {
  id: string;
  label: string;
  /** installation où ce métier est représenté dans la vue 3D, si elle existe sur le site */
  facility: FacilityKind;
  /** ce que son embauche change concrètement, à afficher au joueur */
  lesson: string;
}

/** Dix métiers de la carrière, chacun relié à une installation déjà existante dans le jeu. */
export const JOBS: readonly JobDef[] = [
  { id: 'conducteur', label: "Conducteur d'engins", facility: 'hopper',
    lesson: "Alimente la trémie depuis le front d'abattage. Un poste vacant tourne au régime de base ; un bon conducteur augmente le tonnage extrait par poste." },
  { id: 'concasseur', label: 'Opérateur de concassage-criblage', facility: 'crusher',
    lesson: "Règle les ouvertures du concasseur et du crible. Comme le conducteur, il agit sur le tonnage extrait par poste." },
  { id: 'lavage', label: 'Opérateur de lavage', facility: 'wash',
    lesson: "Surveille le lavage et le tri. Complète l'équipe d'extraction et de traitement." },
  { id: 'chauffeur', label: 'Chauffeur poids lourd', facility: 'scale',
    lesson: "Conduit les camions sur la piste. Son expérience augmente le nombre de rotations utiles par camion affecté à un dépôt." },
  { id: 'mecanicien', label: "Mécanicien d'atelier", facility: 'workshop',
    lesson: "Entretient la flotte entre les postes. Un bon mécanicien retarde l'immobilisation de la flotte pour entretien." },
  { id: 'laborantin', label: 'Laborantin', facility: 'lab',
    lesson: "Contrôle la qualité du produit et les bordereaux de commande. Réduit les coûts d'exploitation par une meilleure gestion." },
  { id: 'peseur', label: 'Peseur / pontier', facility: 'scale',
    lesson: "Tient la bascule et trace chaque tonne expédiée. Réduit les coûts d'exploitation par une meilleure gestion." },
  { id: 'electricien', label: 'Électricien', facility: 'substation',
    lesson: "Maintient l'alimentation électrique du site. Réduit les coûts d'exploitation par une meilleure gestion." },
  { id: 'chef', label: 'Chef de poste', facility: 'gate',
    lesson: "Organise l'équipe et arbitre les priorités. Réduit les coûts d'exploitation par une meilleure gestion." },
  { id: 'pompiste', label: 'Technicien eau / pompiste', facility: 'pump',
    lesson: "Gère les bassins et les pompes. Le lavage s'arrête si l'eau manque : un bon pompiste recule cette limite." },
];

export interface Worker {
  id: number;
  name: string;
  job: string;
  /** 0 à 100 */
  skill: number;
  /** salaire mensuel, $ */
  wage: number;
}

export type Workforce = Partial<Record<string, Worker>>;

const FIRST_NAMES = ['Lucie', 'Hugo', 'Inès', 'Noah', 'Léa', 'Yanis', 'Camille', 'Idris', 'Manon', 'Paul',
  'Sofia', 'Tom', 'Chloé', 'Amine', 'Julie', 'Rayan', 'Emma', 'Louis', 'Nina', 'Karim'];
const LAST_NAMES = ['Boucher', 'Fabre', 'Nguyen', 'Roux', 'Faure', 'Girard', 'Petit', 'Moreau', 'Benali', 'Lambert',
  'Caron', 'Dubois', 'Perrot', 'Diallo', 'Reynaud'];

function hashJob(job: string): number {
  let h = 0;
  for (let i = 0; i < job.length; i++) h = (h * 131 + job.charCodeAt(i)) >>> 0;
  return h;
}

/** Trois candidats pour un métier donné, stables pour un même monde, un même mois et un même métier. */
export function candidatesFor(seed: number, month: number, job: string, count = 3): Worker[] {
  const r = mulberry32((seed * 97 + month * 733 + hashJob(job)) >>> 0);
  const list: Worker[] = [];
  for (let i = 0; i < count; i++) {
    const skill = Math.round(range(r, 20, 95));
    const wage = Math.round((700 + skill * 16 + range(r, -120, 120)) / 10) * 10;
    list.push({ id: (month * 1000 + hashJob(job) % 1000) * 10 + i, name: `${pick(r, FIRST_NAMES)} ${pick(r, LAST_NAMES)}`, job, skill, wage });
  }
  return list;
}

export interface WorkforceEffects {
  /** multiplie le tonnage brut extractible par poste (conducteur, concasseur, lavage) */
  extractionMult: number;
  /** multiplie l'effet utile de chaque camion affecté à un dépôt (chauffeur) */
  truckMult: number;
  /** multiplie l'intervalle avant immobilisation de la flotte pour entretien (mécanicien) */
  serviceMult: number;
  /** multiplie les coûts d'exploitation du poste (laborantin, peseur, électricien, chef de poste) */
  opexMult: number;
  /** multiplie le débit d'eau disponible pour le lavage (pompiste) */
  waterMult: number;
}

export function workforceEffects(hired: Workforce): WorkforceEffects {
  const skill = (job: string) => hired[job]?.skill ?? 0;
  const bonus = (job: string, per: number) => (skill(job) / 100) * per;
  return {
    extractionMult: 1 + bonus('conducteur', .08) + bonus('concasseur', .08) + bonus('lavage', .04),
    truckMult: 1 + bonus('chauffeur', .3),
    serviceMult: 1 + bonus('mecanicien', .6),
    opexMult: 1 - (bonus('laborantin', .04) + bonus('peseur', .04) + bonus('electricien', .04) + bonus('chef', .04)),
    waterMult: 1 + bonus('pompiste', .4),
  };
}

export function monthlyWageBill(hired: Workforce): number {
  return Object.values(hired).reduce((sum, w) => sum + (w?.wage ?? 0), 0);
}

export function readWorkforce(saved: unknown): Workforce {
  const out: Workforce = {};
  if (!saved || typeof saved !== 'object') return out;
  const jobIds = new Set(JOBS.map(j => j.id));
  for (const [job, w] of Object.entries(saved as Record<string, unknown>)) {
    if (!jobIds.has(job) || !w || typeof w !== 'object') continue;
    const worker = w as Partial<Worker>;
    if (typeof worker.id !== 'number' || typeof worker.name !== 'string' || worker.name.length > 60
      || typeof worker.job !== 'string' || worker.job !== job
      || typeof worker.skill !== 'number' || !Number.isFinite(worker.skill) || worker.skill < 0 || worker.skill > 100
      || typeof worker.wage !== 'number' || !Number.isFinite(worker.wage) || worker.wage < 0) continue;
    out[job] = { id: worker.id, name: worker.name, job, skill: worker.skill, wage: worker.wage };
  }
  return out;
}
