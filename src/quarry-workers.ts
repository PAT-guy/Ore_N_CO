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

/** Onze métiers de la carrière, chacun relié à une installation déjà existante dans le jeu. */
export const JOBS: readonly JobDef[] = [
  { id: 'conducteur', label: "Conducteur d'engins", facility: 'hopper',
    lesson: "Alimente la trémie depuis le front d'abattage. Un bon conducteur fait moins de manœuvres et consomme moins : chaque tonne extraite, minerai ou stérile, coûte moins cher." },
  { id: 'concasseur', label: 'Opérateur de concassage-criblage', facility: 'crusher',
    lesson: "Règle et surveille le concasseur, le broyeur et le crible. Il augmente leur capacité horaire, ce qui n'est utile que si ces machines limitent la production." },
  { id: 'lavage', label: 'Opérateur de lavage', facility: 'wash',
    lesson: "Surveille le lavage et le tri. Il augmente la capacité horaire du lavage, ce qui n'est utile que si le circuit comporte un laveur saturé." },
  { id: 'chauffeur', label: 'Chauffeur poids lourd', facility: 'scale',
    lesson: "Conduit les camions sur la piste. Son expérience augmente le tonnage livré par camion, ce qui n'est utile que si le transport limite les expéditions." },
  { id: 'mecanicien', label: "Mécanicien d'atelier", facility: 'workshop',
    lesson: "Entretient la flotte entre les postes. Un bon mécanicien retarde l'immobilisation de la flotte pour entretien. L'entretien n'existe qu'au niveau expert." },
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
  { id: 'geotechnicien', label: 'Géotechnicien', facility: 'waste',
    lesson: "Étudie la tenue des sols et des roches, puis fixe la hauteur de talus admissible. Les pistes peuvent alors être creusées (déblai) ou rehaussées (remblai) pour adoucir leur pente. La limite de 15 % ne change pas. Utile si une piste est trop raide ou si le transport limite les expéditions. Sans suivi, les talus ne sont plus autorisés : les pistes reprennent la pente du terrain." },
];

export interface Worker {
  id: number;
  name: string;
  job: string;
  /** 0 à 100 */
  skill: number;
  /** coût mensuel pour l'employeur, salaire et charges, en euros */
  wage: number;
}

export type Workforce = Partial<Record<string, Worker>>;

const FIRST_NAMES = ['Lucie', 'Hugo', 'Inès', 'Noah', 'Léa', 'Yanis', 'Camille', 'Idris', 'Manon', 'Paul',
  'Sofia', 'Tom', 'Chloé', 'Amine', 'Julie', 'Rayan', 'Emma', 'Louis', 'Nina', 'Karim'];
const LAST_NAMES = ['Boucher', 'Fabre', 'Nguyen', 'Roux', 'Faure', 'Girard', 'Petit', 'Moreau', 'Benali', 'Lambert',
  'Caron', 'Dubois', 'Perrot', 'Diallo', 'Reynaud'];

/** Le coût monte plus vite que la compétence : le meilleur profil n'est pas toujours le plus rentable. */
const baseWage = (skill: number) => 2200 + .4 * skill * skill;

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
    const wage = Math.round(baseWage(skill) * range(r, .9, 1.1) / 10) * 10;
    list.push({ id: (month * 1000 + hashJob(job) % 1000) * 10 + i, name: `${pick(r, FIRST_NAMES)} ${pick(r, LAST_NAMES)}`, job, skill, wage });
  }
  return list;
}

export interface WorkforceEffects {
  /** coût d'extraction par tonne, minerai et stérile (conducteur) */
  mineMult: number;
  /** capacité horaire du concasseur, du broyeur et du crible (opérateur de concassage-criblage) */
  crushMult: number;
  /** capacité horaire du lavage (opérateur de lavage) */
  washMult: number;
  /** tonnage transporté par camion affecté à un dépôt (chauffeur) */
  truckMult: number;
  /** intervalle avant immobilisation de la flotte pour entretien (mécanicien) */
  serviceMult: number;
  /** coûts d'exploitation du poste, hors salaires (laborantin, peseur, électricien, chef de poste) */
  opexMult: number;
  /** débit d'eau disponible pour le lavage (pompiste) */
  waterMult: number;
  /** hauteur de déblai ou de remblai autorisée le long des pistes, en mètres (géotechnicien) */
  earthwork: number;
}

export function workforceEffects(hired: Workforce): WorkforceEffects {
  const bonus = (job: string, per: number) => ((hired[job]?.skill ?? 0) / 100) * per;
  return {
    mineMult: 1 - bonus('conducteur', .12),
    crushMult: 1 + bonus('concasseur', .15),
    washMult: 1 + bonus('lavage', .15),
    truckMult: 1 + bonus('chauffeur', .3),
    serviceMult: 1 + bonus('mecanicien', .6),
    opexMult: 1 - (bonus('laborantin', .04) + bonus('peseur', .04) + bonus('electricien', .04) + bonus('chef', .04)),
    waterMult: 1 + bonus('pompiste', .4),
    earthwork: bonus('geotechnicien', 3),
  };
}

export const NEUTRAL_EFFECTS: WorkforceEffects = workforceEffects({});

const EFFECT_LABELS: Record<Exclude<keyof WorkforceEffects, 'earthwork'>, string> = {
  mineMult: "de coût d'extraction", crushMult: 'de capacité de concassage-criblage', washMult: 'de capacité de lavage',
  truckMult: 'de tonnage par camion', serviceMult: 'de délai entre deux entretiens',
  opexMult: "de coûts d'exploitation", waterMult: "de débit d'eau",
};

/** Effet chiffré d'une personne, par exemple « −9,6 % de coût d'extraction ». */
export function effectText(worker: Worker): string {
  const effects = workforceEffects({ [worker.job]: worker });
  if (effects.earthwork) return `talus de piste jusqu’à ${effects.earthwork.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} m`;
  return (Object.keys(EFFECT_LABELS) as (keyof typeof EFFECT_LABELS)[]).filter(key => effects[key] !== 1).map(key => {
    const change = (effects[key] - 1) * 100;
    return `${change < 0 ? '−' : '+'}${Math.abs(change).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} % ${EFFECT_LABELS[key]}`;
  }).join(', ');
}

/** Un mois compte 30 postes, un poste par jour. */
export const wagePerShift = (hired: Workforce) => monthlyWageBill(hired) / 30;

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
    out[job] = { id: worker.id, name: worker.name, job, skill: worker.skill, 
      // les embauches de la V0.49 étaient sous-payées
      wage: Math.max(worker.wage, Math.floor(baseWage(worker.skill) * .9 / 10) * 10) };
  }
  return out;
}
