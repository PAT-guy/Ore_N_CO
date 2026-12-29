import { evaluate, type Prediction, type PredictionStats } from './study';
import { type Hole } from './drill';
import { COMMODITIES, ROCK_INFO } from './geology/rocks';

export interface ReportInput {
  version: string;
  activity: string;
  province: string;
  seed: number;
  holes: Hole[];
  /** forages fournis par l'atelier, que l'étudiant n'a pas placés */
  given: number;
  surveys: number;
  preds: Map<number, Prediction>;
  stats: PredictionStats;
  leachTest?: boolean;
  /** absent tant que la partie n'est pas terminée par une décision */
  decision?: {
    kind: 'mine' | 'abandon' | 'vente';
    reason: string;
    plan?: string;
    /** VAN en M$ : prudente et optimiste au lancement, réelle aux cours de référence */
    prudent?: number; forecast?: number; real?: number;
    causes?: { label: string; npv: number }[];
    note?: number;
  };
}

const MAX_LINES = 12;
const pct = (v: number | null) => (v === null ? 'sans objet' : `${Math.round(100 * v)} %`);
const m = (v: number) => `${Math.round(v / 1e6).toLocaleString('fr-FR')} M$`;
const mineral = (i: number) => (i < 0 ? 'stérile' : COMMODITIES[i].name.toLowerCase());

/** Bilan en texte simple, à coller dans un courriel : il ne quitte le navigateur que si l'étudiant le copie. */
export function reportText(r: ReportInput): string {
  const out = ['ORE N CO · BILAN', 'Nom : ', `Activité : ${r.activity}`, `Monde : ${r.province}, graine ${r.seed}, jeu ${r.version}`, ''];
  const own = r.holes.length - r.given;
  out.push('EXPLORATION', `Forages placés : ${own}${r.given ? ` (en plus de ${r.given} fournis)` : ''}. Levés achetés : ${r.surveys}.`);
  if (r.stats.n) {
    out.push(`Prédictions : ${r.stats.n}. Roche juste : ${pct(r.stats.rockRate)}. Minéralisation juste : ${pct(r.stats.mineralRate)}.`);
    const lines = r.holes.flatMap((h) => {
      const p = r.preds.get(h.id);
      if (!p) return [];
      const v = evaluate(h, p);
      const got = v.actualRock === null ? 'profondeur non atteinte' : ROCK_INFO[v.actualRock].name;
      const said = p.rock < 0 ? 'non précisée' : ROCK_INFO[p.rock].name;
      return [`- F${h.id}, à ${p.depthM} m : prévu ${said}, trouvé ${got}. Minéralisation prévue : ${mineral(p.mineral)}, trouvée : ${v.found.length ? v.found.map(mineral).join(', ') : 'stérile'}.`];
    });
    out.push(...lines.slice(0, MAX_LINES));
    if (lines.length > MAX_LINES) out.push(`- ... et ${lines.length - MAX_LINES} autres.`);
  } else if (own) out.push('Aucune prédiction avant forage.');
  const d = r.decision;
  if (d) {
    out.push('', 'DÉCISION', d.kind === 'mine' ? `Mine lancée : ${d.plan}.` : d.kind === 'vente' ? 'Concession vendue.' : 'Projet abandonné.');
    out.push(`Ma justification, écrite avant le résultat : ${d.reason.trim() || 'aucune'}`);
    if (r.leachTest) out.push('Essai de lixiviation : fait avant la décision.');
    if (d.prudent !== undefined && d.forecast !== undefined) out.push(`VAN prévue : ${m(d.prudent)} (prudente) à ${m(d.forecast)} (optimiste).`);
    if (d.real !== undefined) out.push(`VAN réelle aux cours de référence : ${m(d.real)}.`);
    if (d.causes && d.causes.length > 1) {
      out.push('Écart entre la prévision et le résultat aux cours réels du marché :');
      d.causes.forEach((c, i) => { if (i) { const delta = c.npv - d.causes![i - 1].npv; out.push(`- ${c.label} : ${delta >= 0 ? '+' : ''}${m(delta)}`); } });
    }
    if (d.note !== undefined) out.push(`Note du jeu : ${d.note.toFixed(1).replace('.', ',')} / 20 (par rapport à une connaissance parfaite du gisement).`);
  }
  out.push('', 'CE QUE JE RETIENS', '');
  return out.join('\n');
}
