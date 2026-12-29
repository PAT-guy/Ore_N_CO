import type { ContextId } from './geology/environment';
import type { ProvinceId } from './geology/province';
import type { World } from './geology/engine';
import { Rock } from './geology/rocks';
import { bestIntercept, type Hole } from './drill';
import type { SurveyKind } from './geophysics';
import type { PredictionStats } from './study';
import type { InterpScore } from './interp';

/** Ce qu'un objectif peut regarder pour juger de la réussite. */
export interface ScenarioState {
  world: World;
  holes: Hole[];
  surveysBought: number;
  preds: PredictionStats;
  indicatedTonnes: () => number;
  closed: boolean;
  note: number | null;
  interp: () => InterpScore;
  /** outils et onglets déjà utilisés dans la partie en cours */
  toolsUsed: number;
  tabsUsed: number;
  deliveries?: { sand: number; gravel: number };
}

export interface Scenario {
  id: string;
  kind: 'mission' | 'atelier';
  title: string;
  skill: string;
  intro: string;
  seed: number;
  province: ProvinceId;
  ctx?: ContextId;
  diff: number;
  /** forages gratuits (atelier) : le budget et la part ne bougent pas */
  freeDrill?: boolean;
  /** levés offerts sur toute la carte */
  freeSurveys?: SurveyKind[];
  /** forages déjà en place au départ : grille (pas en cellules) et zone */
  preHoles?: { x0: number; y0: number; x1: number; y1: number; step: number; len: number };
  /** Barème : « decision » quand les forages sont fournis (rien à prédire), « none » quand l'exercice ne se note pas. */
  grading?: 'decision' | 'none';
  /** Chantier école déjà implanté pour les premières commandes. */
  deliveryTutorial?: boolean;
  /** Dernier forage que le joueur prépare et valide lui-même dans le tutoriel. */
  launchTarget?: { x: number; y: number; cells: number };
  /** texte de l'objectif et mesure de progression (0 à 1) */
  goal: string;
  progress: (s: ScenarioState) => { value: number; label: string };
  /** la mission se termine dès que la progression atteint 1 (sinon, elle se juge en fin de partie) */
  endOnSuccess: boolean;
  /** échec avant la fin, s'il y a lieu */
  failed?: (s: ScenarioState) => boolean;
}

const hit = (h: Hole, rocks: number[]) => h.rock.some((r) => rocks.includes(r));

export const MISSIONS: Scenario[] = [
  {
    id: 'm1', kind: 'mission', title: 'Lire la carte', skill: 'Prédire le sous-sol à partir de l\'affleurement',
    intro: "Désert, roche à nu : tout ce que tu dois savoir est sur la carte. Avant chaque forage, prédis la roche à la profondeur choisie. Les couches plissées affleurent en bandes : suis-les en profondeur.",
    seed: 5, province: 'arc', ctx: 'desert', diff: 0, freeDrill: true,
    goal: 'Prédire juste la roche sur 3 forages (sur 5 au plus).',
    progress: (s) => {
      const ok = Math.round((s.preds.rockRate ?? 0) * (s.preds.n));
      return { value: Math.min(1, ok / 3), label: `${ok} / 3 roches justes, ${s.preds.n} prédiction${s.preds.n > 1 ? 's' : ''}` };
    },
    endOnSuccess: true,
    failed: (s) => s.preds.n >= 5 && Math.round((s.preds.rockRate ?? 0) * s.preds.n) < 3,
  },
  {
    id: 'm2', kind: 'mission', title: 'Trouver le pluton', skill: 'Utiliser un levé avant de forer',
    intro: "Un pluton affleure par endroits, mais les alluvions de la plaine en masquent une partie. Les intrusions sont souvent magnétiques. Achète un levé magnétique sur une zone, repère jusqu'où va l'anomalie, puis fore dedans.",
    seed: 7, province: 'arc', ctx: 'plaine', diff: 1,
    goal: 'Acheter au moins un levé, puis recouper une intrusion (granite, porphyre ou skarn).',
    progress: (s) => {
      const found = s.holes.some((h) => hit(h, [Rock.Granite, Rock.Porphyry, Rock.Skarn]));
      return { value: (s.surveysBought > 0 ? 0.5 : 0) + (found ? 0.5 : 0), label: `${s.surveysBought > 0 ? 'Levé acheté' : 'Aucun levé'} · ${found ? 'intrusion recoupée' : 'intrusion non recoupée'}` };
    },
    endOnSuccess: true,
  },
  {
    id: 'm3', kind: 'mission', title: 'Recouper une faille', skill: 'Orienter un forage incliné',
    intro: "L'or est piégé sur une faille à fort pendage. Un forage vertical la longe sans la traverser. Repère sa trace sur la carte (contacts décalés), puis fore incliné à contre-pendage.",
    seed: 3, province: 'arc', ctx: 'plaine', diff: 1,
    goal: 'Obtenir un intervalle d\'or au-dessus du seuil.',
    progress: (s) => {
      const ok = s.holes.some((h) => bestIntercept(h, 1));
      return { value: ok ? 1 : 0, label: ok ? 'Or recoupé' : `${s.holes.length} forage${s.holes.length > 1 ? 's' : ''}, pas encore d'or` };
    },
    endOnSuccess: true,
  },
  {
    id: 'm4', kind: 'mission', title: 'Délimiter une ressource', skill: 'Forer en maille serrée pour l\'estimation',
    intro: "Une ressource n'est indiquée qu'avec plusieurs forages proches. Trouve le porphyre, puis resserre la maille autour (60 m environ) jusqu'à 5 Mt indiquées.",
    seed: 1, province: 'arc', ctx: 'plaine', diff: 0,
    goal: 'Atteindre 5 Mt de ressource indiquée.',
    progress: (s) => {
      const t = s.holes.length ? s.indicatedTonnes() : 0;
      return { value: Math.min(1, t / 5e6), label: `${(t / 1e6).toFixed(1)} / 5 Mt indiquées` };
    },
    endOnSuccess: true,
  },
  {
    id: 'm5', kind: 'mission', title: 'Décider', skill: 'Mener un projet jusqu\'à la décision',
    intro: "Une partie complète en montagne : explore, prédis, estime, conçois la mine, puis lance ou abandonne. Abandonner peut être la bonne réponse.",
    seed: 6, province: 'arc', ctx: 'montagne', diff: 1,
    goal: 'Obtenir au moins 10 / 20.',
    progress: (s) => ({ value: s.note === null ? 0 : Math.min(1, s.note / 10), label: s.note === null ? 'Note calculée en fin de partie' : `${s.note.toFixed(1)} / 20` }),
    endOnSuccess: false,
  },
  {
    id: 'm6', kind: 'mission', title: 'L\'intrusion litée', skill: 'Une autre province, d\'autres règles',
    intro: "Ici, la minéralisation est en couches minces et très continues : quelques forages bien placés suffisent à les suivre. Repère le litage incliné sur la carte.",
    seed: 1, province: 'layered', ctx: 'plaine', diff: 1,
    goal: 'Obtenir au moins 10 / 20.',
    progress: (s) => ({ value: s.note === null ? 0 : Math.min(1, s.note / 10), label: s.note === null ? 'Note calculée en fin de partie' : `${s.note.toFixed(1)} / 20` }),
    endOnSuccess: false,
  },
  {
    id: 'm7', kind: 'mission', title: 'Ouvrir une carrière', skill: 'La géographie décide autant que la géologie',
    intro: "Une ville voisine a besoin de granulats pour ses chantiers. Cherche une roche dure et saine, loin des failles, avec peu de terre à décaper. Le village et une bande de 200 m autour sont interdits, comme le lit de la rivière et ses berges. Une tonne de granulat vaut une vingtaine d'euros : chaque kilomètre de camion compte (distance dans l'onglet Exploiter).",
    seed: 13, province: 'carriere', ctx: 'plaine', diff: 0,
    goal: 'Ouvrir une carrière et obtenir au moins 10 / 20.',
    progress: (s) => ({ value: s.note === null ? 0 : Math.min(1, s.note / 10), label: s.note === null ? 'Note calculée en fin de partie' : `${s.note.toFixed(1)} / 20` }),
    endOnSuccess: false,
  },
];

export const ATELIERS: Scenario[] = [
  {
    id: 'a12', kind: 'atelier', title: 'Livrer ses premiers granulats', skill: 'Production, stocks et commandes',
    intro: 'La carrière école a déjà ses sondages, ses installations et un premier lot de sable. Ouvre Exploiter puis la vue 3D pour mettre le chantier en service. Les deux commandes t’apprennent à expédier un stock puis à changer de calibre.',
    seed: 13, province: 'carriere', ctx: 'plaine', diff: 0, freeDrill: true, deliveryTutorial: true,
    preHoles: { x0: 110, y0: 38, x1: 118, y1: 46, step: 4, len: 20 },
    goal: 'Livrer une première commande en 0/4, puis transformer le circuit pour produire du 4/8.',
    progress: (s) => {
      const completed = Number((s.deliveries?.sand ?? 0) >= 300 - 1e-6) + Number((s.deliveries?.gravel ?? 0) >= 450 - 1e-6);
      return { value: completed / 2, label: `${completed} / 2 commandes livrées` };
    },
    endOnSuccess: false,
  },

  {
    id: 'a11', kind: 'atelier', title: 'Lancer sa première carrière', skill: 'Du forage au lancement',
    intro: 'Huit forages sont déjà disponibles. Ouvre « Exploiter » et suis le tutoriel pour compléter l’étude, lire les blocs estimés et lancer ta carrière.',
    seed: 13, province: 'carriere', ctx: 'plaine', diff: 0, freeDrill: true,
    preHoles: { x0: 110, y0: 38, x1: 118, y1: 46, step: 4, len: 20 },
    launchTarget: { x: 114, y: 42, cells: 20 },
    goal: 'Préparer un dernier forage, concevoir la fosse et lancer l’exploitation.',
    progress: (s) => ({ value: s.closed ? 1 : s.holes.length >= 9 ? .5 : 0,
      label: s.closed ? 'Exercice terminé · consulte le débriefing' : 'Suis les étapes dans Exploiter' }),
    endOnSuccess: false,
  },

  {
    id: 'a5', kind: 'atelier', title: 'Cartographier', skill: 'Mesures de pendage et tracé des structures',
    intro: "Désert, roche à nu. Avec « Inspecter », examine les affleurements puis relève la direction et le pendage des couches sur plusieurs affleurements : le symbole s'affiche sur la carte. Repère où les couches sont décalées, puis trace la faille avec l'outil « Tracer » (type Faille). Double-clic ou Entrée pour terminer un tracé.",
    seed: 3, province: 'arc', ctx: 'desert', diff: 0, freeDrill: true,
    goal: 'Faire 5 mesures et reconnaître au moins une faille.',
    progress: (s) => {
      const i = s.interp();
      return { value: Math.min(1, i.measures / 5) * 0.5 + (i.faultsFound >= 1 ? 0.5 : 0), label: `${i.measures} / 5 mesures · ${i.faultsFound} / ${i.faultsTotal} faille${i.faultsTotal > 1 ? 's' : ''} reconnue${i.faultsFound > 1 ? 's' : ''}` };
    },
    endOnSuccess: true,
  },
  {
    id: 'a1', kind: 'atelier', title: 'Prédire des carottes', skill: 'Lecture de carte et prédiction',
    intro: "Forages gratuits. Avant chacun, prédis la roche et la minéralisation, puis compare avec la carotte. L'atelier se termine après 8 prédictions.",
    seed: 11, province: 'arc', diff: 0, freeDrill: true,
    goal: 'Faire 8 prédictions.',
    progress: (s) => ({ value: Math.min(1, s.preds.n / 8), label: `${s.preds.n} / 8 prédictions · justesse ${Math.round(100 * (s.preds.accuracy ?? 0))} %` }),
    endOnSuccess: true,
  },
  {
    id: 'a2', kind: 'atelier', title: 'Interpréter des levés', skill: 'Géophysique et géochimie',
    intro: "Magnétisme, polarisation provoquée et géochimie du cuivre sont offerts sur toute la carte. Compare-les (menu « Vue », en haut à droite de la carte), fore gratuitement sur les anomalies, et vérifie lesquelles sont de vrais gîtes et lesquelles sont des pièges.",
    seed: 12, province: 'arc', diff: 0, freeDrill: true, freeSurveys: ['mag', 'ip1', 'gc0'],
    goal: 'Forer 5 anomalies et trouver au moins 2 intervalles minéralisés.',
    progress: (s) => {
      const min = s.holes.filter((h) => [0, 1, 2, 3].some((c) => bestIntercept(h, c))).length;
      return { value: Math.min(1, s.holes.length / 5) * 0.5 + Math.min(1, min / 2) * 0.5, label: `${s.holes.length} / 5 forages, ${min} / 2 minéralisés` };
    },
    endOnSuccess: true,
  },
  {
    id: 'a3', kind: 'atelier', title: 'Juger un modèle de blocs', skill: 'Krigeage, maille et lissage',
    intro: "Une maille de forages est déjà en place. Ouvre l'onglet Estimer, regarde le modèle en plan et en coupe, ajoute quelques forages là où il te semble mal contraint, puis termine (Décider, Concevoir la mine, Abandonner le projet) pour comparer ton modèle à la réalité dans le débriefing.",
    seed: 1, province: 'arc', diff: 0, freeDrill: true, grading: 'none', preHoles: { x0: 46, y0: 52, x1: 74, y1: 80, step: 7, len: 72 },
    goal: 'Terminer et lire « Prévision contre réalité », puis « Fiabilité annoncée », dans le débriefing.',
    progress: (s) => ({ value: s.closed ? 1 : 0, label: s.closed ? 'Débriefing ouvert' : 'Termine quand tu es prêt (Décider, Concevoir la mine, puis Abandonner le projet)' }),
    endOnSuccess: false,
  },
  {
    id: 'a4', kind: 'atelier', title: 'Choisir un plan de mine', skill: 'Économie minière',
    intro: "Le gisement est déjà bien foré. Compare la fosse, les quatre méthodes souterraines et les procédés de traitement, joue sur la marge minimale et la capacité, regarde la VAN prudente, puis lance. Seule ta décision compte ici.",
    seed: 1, province: 'mixte', diff: 1, freeDrill: true, grading: 'decision', preHoles: { x0: 48, y0: 55, x1: 72, y1: 79, step: 6, len: 72 },
    goal: 'Lancer une mine avec une VAN réelle positive.',
    progress: (s) => ({ value: s.closed ? (s.note !== null && s.note > 0 ? 1 : 0.5) : 0, label: s.closed ? 'Mine lancée, lis le débriefing' : 'Onglet Exploiter : concevoir, puis lancer' }),
    endOnSuccess: false,
  },
  {
    id: 'a6', kind: 'atelier', title: 'Repérer les commandes', skill: 'Se servir de l\'interface sans aide',
    intro: "Une carte déjà explorée, sans enjeu de budget. Avant de jouer une vraie partie seul, utilise au moins une fois chacun des 4 outils de la barre du bas (Inspecter, Forer, Lever, Tracer) et chacun des 4 onglets de droite (Explorer, Estimer, Exploiter, Monde). Regarde où chaque commande se trouve et ce qu'elle affiche : c'est tout ce qu'il faut pour être autonome sur n'importe quelle autre partie ensuite.",
    seed: 9, province: 'arc', ctx: 'plaine', diff: 0, freeDrill: true,
    goal: 'Utiliser les 4 outils et les 4 onglets au moins une fois chacun.',
    progress: (s) => ({
      value: Math.min(1, s.toolsUsed / 4) * 0.5 + Math.min(1, s.tabsUsed / 4) * 0.5,
      label: `${Math.min(4, s.toolsUsed)} / 4 outils · ${Math.min(4, s.tabsUsed)} / 4 onglets`,
    }),
    endOnSuccess: true,
  },
  {
    id: 'a7', kind: 'atelier', title: 'Roche et ressource', skill: 'Associer chaque roche au type de ressource qu\'elle porte',
    intro: "Ici, 4 ressources différentes sont portées par 4 roches bien distinctes : le cuivre dans le porphyre, l'or sur les failles, le zinc et le plomb dans le skarn, le fer dans la formation ferrifère. Avant chaque forage gratuit, prédis la roche ET la minéralisation : le but n'est pas de deviner juste une fois, mais de reconnaître la règle (quelle roche porte quelle ressource) pour t'en servir seul sur une autre carte.",
    seed: 15, province: 'mixte', diff: 0, freeDrill: true,
    goal: 'Faire 6 prédictions avec au moins 60 % de roches justes et 50 % de minéralisations justes.',
    progress: (s) => {
      const n = Math.min(1, s.preds.n / 6);
      const acc = (s.preds.rockRate ?? 0) >= 0.6 && (s.preds.mineralRate ?? 0) >= 0.5 ? 1 : 0.5;
      return {
        value: s.preds.n >= 6 ? acc : n * 0.5,
        label: `${s.preds.n} / 6 prédictions · roches justes ${Math.round(100 * (s.preds.rockRate ?? 0))} % · minéralisations justes ${Math.round(100 * (s.preds.mineralRate ?? 0))} %`,
      };
    },
    endOnSuccess: true,
    failed: (s) => s.preds.n >= 6 && !((s.preds.rockRate ?? 0) >= 0.6 && (s.preds.mineralRate ?? 0) >= 0.5),
  },
  {
    id: 'a8', kind: 'atelier', title: 'Granite sous couverture', skill: 'Comparer radiométrie et géochimie',
    intro: 'La radiométrie indique surtout les roches exposées. Compare la radiométrie et la géochimie du même secteur, puis réalise quatre forages. Observe ce que les couvertures masquent dans les deux levés.',
    seed: 11, province: 'granite', ctx: 'plaine', diff: 0, freeDrill: true, freeSurveys: ['gc2', 'gc1'],
    goal: 'Vérifier quatre points après avoir comparé les indices.',
    progress: (s) => ({ value: Math.min(1, s.holes.length / 4), label: `${s.holes.length} / 4 forages` }),
    endOnSuccess: true,
  },
  {
    id: 'a9', kind: 'atelier', title: 'Gemmes et effet pépite', skill: 'Vérifier les teneurs par un échantillon en vrac',
    intro: 'Une carotte de petite taille peut manquer les pierres. Fore dans deux zones, puis prélève un échantillon en vrac sur un forage pour comparer les résultats.',
    seed: 5, province: 'gemmes', diff: 0, freeDrill: true,
    goal: 'Réaliser deux forages et un prélèvement en vrac.',
    progress: (s) => {
      const bulk = s.holes.some((h) => h.bulk);
      return { value: Math.min(1, s.holes.length / 2) * 0.5 + (bulk ? 0.5 : 0), label: `${s.holes.length} / 2 forages · Vrac ${bulk ? 'réalisé' : 'à faire'}` };
    },
    endOnSuccess: true,
  },
  {
    id: 'a10', kind: 'atelier', title: 'Budget serré en montagne', skill: 'Choisir les travaux qui réduisent le plus le risque',
    intro: 'Le relief renchérit les forages. Tu disposes du budget Difficile. Inspecte gratuitement les affleurements, cible les leviers qui apportent de l’information et décide avant d’épuiser le budget.',
    seed: 6, province: 'arc', ctx: 'montagne', diff: 2,
    goal: 'Terminer le projet et obtenir au moins 10 / 20.',
    progress: (s) => ({ value: s.note === null ? 0 : Math.min(1, s.note / 10), label: s.note === null ? 'Décision en attente' : `${s.note.toFixed(1)} / 20` }),
    endOnSuccess: false,
  },
  {
    id: 'a13', kind: 'atelier', title: 'Trier une latérite', skill: 'Choisir un procédé selon le minerai',
    intro: "Ce plateau de péridotite altérée est déjà foré par une maille de trous courts. Ouvre une carotte et repère la limonite (plus de 30 % de fer) puis la saprolite. Compare ensuite l'export du brut, les deux usines possibles et leur association. Méfie-toi du plan qui promet le plus.",
    seed: 2, province: 'laterite', diff: 1, freeDrill: true, grading: 'decision', preHoles: { x0: 2, y0: 2, x1: 92, y1: 92, step: 10, len: 10 },
    goal: 'Lancer une mine de nickel avec une VAN réelle positive.',
    progress: (s) => ({ value: s.closed ? (s.note !== null && s.note > 0 ? 1 : 0.5) : 0, label: s.closed ? 'Mine lancée, lis le débriefing' : 'Onglet Exploiter : comparer les procédés, puis lancer' }),
    endOnSuccess: false,
  },
  {
    id: 'a14', kind: 'atelier', title: 'Amas ou schiste noir ?', skill: 'Croiser deux levés pour écarter un faux signal',
    intro: "Des amas de sulfures dorment sous cette plaine, au contact entre des schistes noirs et des laves. La polarisation provoquée réagit aux sulfures, mais aussi au graphite des schistes noirs. La gravimétrie, elle, ne voit que ce qui est lourd. Les deux levés sont offerts : compare leurs anomalies une par une et écarte celles que la gravimétrie ne confirme pas. Lis chaque carotte : l'altération te dit si le conduit est proche.",
    seed: 36, province: 'vms', ctx: 'plaine', diff: 0, freeDrill: true, freeSurveys: ['ip1', 'grav'],
    goal: 'Recouper des sulfures massifs avec deux forages, en 6 forages au plus.',
    progress: (s) => {
      const n = s.holes.filter((h) => hit(h, [Rock.MassiveSulfide])).length;
      return { value: Math.min(1, n / 2), label: `${Math.min(2, n)} / 2 forages dans l'amas, ${s.holes.length} / 6 forages` };
    },
    endOnSuccess: true,
    failed: (s) => s.holes.length >= 6 && s.holes.filter((h) => hit(h, [Rock.MassiveSulfide])).length < 2,
  },
];

const KEY = 'orenco-campaign';
export function readProgress(): Record<string, { done: boolean; best: number }> {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; }
}
export function saveProgress(id: string, done: boolean, value: number) {
  try {
    const all = readProgress();
    const e = all[id] ?? { done: false, best: 0 };
    e.done = e.done || done;
    e.best = Math.max(e.best, value);
    all[id] = e;
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch { /* stockage indisponible */ }
}
/** Une mission est accessible si la précédente est réussie. */
export const unlocked = (i: number, prog = readProgress()) => i === 0 || !!prog[MISSIONS[i - 1].id]?.done;

// ------------------------------------------------------------------ codes de classe

const PL: Record<string, ProvinceId | undefined> = { A: 'arc', L: 'layered', N: 'granite', M: 'mixte', C: 'carriere', G: 'gemmes', T: 'laterite', V: 'vms', X: undefined };
const DL = ['F', 'N', 'D'];

/** Code partagé par l'enseignant : province, difficulté, graine. Exemple : AN-48213. */
export function makeClassCode(province: ProvinceId | undefined, diff: number, seed: number): string {
  const p = Object.keys(PL).find((k) => PL[k] === province) ?? 'X';
  return `${p}${DL[diff]}-${seed}`;
}

export function parseClassCode(code: string): { province: ProvinceId | undefined; diff: number; seed: number } | null {
  const m = code.trim().toUpperCase().match(/^([ALNMCGTVX])([FND])-(\d{1,9})$/);
  if (!m) return null;
  return { province: PL[m[1]], diff: DL.indexOf(m[2]), seed: Number(m[3]) };
}
