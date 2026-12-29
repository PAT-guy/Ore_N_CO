/** Compare l'erreur que le krigeage annonçait à l'erreur réelle, bloc par bloc. */
import { CAT_INDICATED, CAT_NONE, NBX, NBY, type BlockModel } from './blocks';
import { COMMODITIES } from './geology/rocks';

/** Intervalle à 80 % d'une loi normale : plus ou moins 1,28 écart-type. */
const Z80 = 1.2816;
const MIN_BLOCKS = 20;

export interface ReliabilityClass { name: string; n: number; announced: number; actual: number; inside: number }
export interface Reliability {
  /** substance qui porte le revenu estimé */
  s: number; name: string; unit: string;
  classes: ReliabilityClass[];
  /** part de tous les blocs jugés tombant dans leur intervalle, de 0 à 1 */
  inside: number; n: number;
  /** erreur réelle rapportée à l'erreur annoncée, tous blocs confondus */
  ratio: number;
  /** par bloc : 0 non jugé, 1 dans l'intervalle, 2 plus pauvre que prévu, 3 plus riche */
  state: Uint8Array;
  /** couche de blocs où les écarts hors intervalle sont les plus nombreux */
  level: number;
}

/** Blocs jugés : ceux que l'estimation classe et voit minéralisés. Ce choix n'utilise jamais la réalité. */
export function reliability(est: BlockModel, tru: BlockModel): Reliability | null {
  if (!est.sd || est.econ.quarry) return null;
  const rev = COMMODITIES.map((c, s) => {
    let t = 0;
    for (let b = 0; b < est.cat.length; b++) if (est.cat[b] !== CAT_NONE) t += est.econ.rev[s] * est.grade[s][b] * c.factor * est.tonnes[b];
    return t;
  });
  const s = rev.indexOf(Math.max(...rev)), c = COMMODITIES[s];
  if (rev[s] <= 0) return null;
  const state = new Uint8Array(est.cat.length), layer = NBX * NBY;
  const out = new Float64Array(est.cat.length / layer);
  const acc = [0, 1].map(() => ({ n: 0, v: 0, e: 0, k: 0 }));
  for (let b = 0; b < est.cat.length; b++) {
    if (est.cat[b] === CAT_NONE || est.grade[s][b] * c.factor < c.cutoff * .1) continue;
    const sd = est.sd[s][b], d = tru.grade[s][b] - est.grade[s][b], a = acc[est.cat[b] === CAT_INDICATED ? 0 : 1];
    a.n++; a.v += sd * sd; a.e += d * d;
    if (Math.abs(d) <= Z80 * sd) { a.k++; state[b] = 1; } else { state[b] = d < 0 ? 2 : 3; out[Math.floor(b / layer)]++; }
  }
  const n = acc[0].n + acc[1].n;
  if (n < MIN_BLOCKS) return null;
  return {
    s, name: c.name, unit: c.unit, n, inside: (acc[0].k + acc[1].k) / n, ratio: Math.sqrt((acc[0].e + acc[1].e) / (acc[0].v + acc[1].v || 1)), state, level: out.indexOf(Math.max(...out)),
    classes: acc.map((a, i) => ({ name: i ? 'Inférés' : 'Indiqués', n: a.n, announced: Math.sqrt(a.v / (a.n || 1)) * c.factor, actual: Math.sqrt(a.e / (a.n || 1)) * c.factor, inside: a.k / (a.n || 1) })).filter((x) => x.n >= MIN_BLOCKS),
  };
}

/** Au-delà, les erreurs hors intervalle sont nettement plus grosses que prévu. */
const BIG = 1.25;
export const reliabilityVerdict = (inside: number, ratio = 1) =>
  inside < .7 ? 'Ton modèle était trop sûr de lui' : ratio > BIG ? 'Ton modèle se trompait rarement, mais lourdement' : inside > .9 ? 'Ton modèle était trop prudent' : 'Ton modèle évaluait bien son incertitude';

export function reliabilityHtml(r: Reliability): string {
  const p = (v: number) => `${Math.round(100 * v)} %`, g = (v: number) => `± ${v.toFixed(v < 10 ? 2 : 0).replace('.', ',')} ${r.unit}`;
  return `<p>Le krigeage donne une teneur et l’erreur qu’il s’attend à commettre. S’il se juge bien, environ 80 % des blocs doivent tomber dans son intervalle à 80 %.</p>
    <p><b>${reliabilityVerdict(r.inside, r.ratio)} : ${p(r.inside)} des blocs sont dans l’intervalle.</b></p>
    <div class="compare-scroll"><table class="plan-compare"><thead><tr><th scope="col">${r.name}, blocs estimés minéralisés</th><th scope="col">Blocs</th><th scope="col">Erreur annoncée</th><th scope="col">Erreur réelle</th><th scope="col">Dans l’intervalle</th></tr></thead><tbody>${r.classes.map((c) => `<tr><th scope="row">${c.name}</th><td>${c.n}</td><td>${g(c.announced)}</td><td>${g(c.actual)}</td><td>${p(c.inside)}</td></tr>`).join('')}</tbody></table></div>
    <p class="hint">${r.inside < .7 ? 'La variance de krigeage dépend de la position des forages et de la variabilité mesurée, pas de la géologie. Une faille, un filon ou un contact entre deux trous lui échappe.' : r.ratio > BIG ? `La plupart des blocs respectent l’intervalle, mais l’erreur réelle vaut ${r.ratio.toFixed(1).replace('.', ',')} fois l’erreur annoncée. Quelques blocs très éloignés suffisent : une loi normale prévoit mal un filon riche dans une roche pauvre.` : r.inside > .9 ? 'Les teneurs varient moins que ce que tes forages laissaient craindre. Un intervalle trop large pousse à forer plus que nécessaire.' : 'Un bon score d’ensemble n’empêche pas de grosses surprises locales : regarde où elles se regroupent sur la carte.'} Intervalle calculé au centre du bloc, avec une loi normale : c’est une approximation.</p>
    <p class="hint">Ce contrôle ne porte que sur les blocs estimés. Le minerai situé au-delà de tes forages n’y figure pas : le modèle ne sait pas qu’il l’ignore.</p>`;
}
