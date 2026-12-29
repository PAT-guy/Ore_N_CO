/** Cours réels de référence, relevés à la main. Mettre à jour la date avec les valeurs. */
export const MARKET_DATE = '27/11/2026';

export interface MarketQuote {
  /** libellé affiché */
  label: string;
  /** cours réel, texte avec unité */
  real: string;
  /** prix du métal contenu en $ par unité de teneur et par tonne de minerai (comparable à rev0 / payable) */
  realPerUnit: number | null;
  source: string;
}

/** Clé = clé de substance du jeu. Prix par unité de teneur : % → $/t de métal / 100 ; g/t → $/g. */
export const MARKET: Record<string, MarketQuote> = {
  cu: { label: 'Cuivre', real: '12 312 $/t', realPerUnit: 123.1, source: 'LME, cash (Westmetall)' },
  au: { label: 'Or', real: '3 609 $/oz', realPerUnit: 116.0, source: 'Kitco, 01/12/2026' },
  pz: { label: 'Zinc / plomb', real: '3 677 / 1 840 $/t', realPerUnit: 27.6, source: 'LME, cash (Westmetall), moyenne des deux' },
  fe: { label: 'Minerai de fer 62 %', real: '91 $/t', realPerUnit: 1.47, source: 'Indice 62 % Fe, Chine' },
  ni: { label: 'Nickel', real: '15 745 $/t', realPerUnit: 157.5, source: 'LME, cash (Westmetall)' },
  co: { label: 'Cobalt', real: 'cours très volatil', realPerUnit: null, source: 'non relevé ; prix du jeu choisi comme ordre de grandeur' },
  ag: { label: 'Argent', real: '42,5 $/oz', realPerUnit: 1.37, source: 'cours au comptant, 24/12/2026' },
  sc: { label: 'Scandium', real: 'pas de cours public', realPerUnit: null, source: 'marché de quelques dizaines de tonnes par an' },
  pge: { label: 'Platine / palladium', real: '1 307 / 878 $/oz', realPerUnit: 35.1, source: 'Daily Metal Price, moyenne des deux' },
  cr: { label: 'Chromite', real: 'non relevé', realPerUnit: null, source: 'pas de cours public fiable' },
  li: { label: 'Lithium (carbonate Li2CO3)', real: 'environ 10 000 $/t', realPerUnit: null, source: 'ordre de grandeur, cours très volatil ; conversion en teneur minerai non établie ici' },
  sn: { label: 'Étain + tungstène', real: 'étain environ 31 000 $/t, tungstène (APT) environ 310 $/mtu', realPerUnit: null, source: 'LME (étain) et Metal Bulletin (APT), ordre de grandeur' },
  u: { label: 'Uranium (U3O8)', real: 'environ 85 $/lb', realPerUnit: null, source: 'indice spot UxC, ordre de grandeur' },
};

/** Prix du métal retenu par le jeu ($ par unité de teneur et par tonne), avant part payable et variation de cours. */
export const GAME_PRICE: Record<string, number> = { cu: 110, au: 104, pz: 25, fe: 1.5, ni: 140, co: 250, pge: 31, cr: 2.8, ag: 1.2 };

const fmtUnit = (key: string, v: number) =>
  key === 'ag' ? `${(v * 31.1035).toFixed(0)} $/oz` : key === 'au' || key === 'pge' ? `${Math.round(v * 31.1035).toLocaleString('fr-FR')} $/oz`
  : key === 'fe' || key === 'cr' ? `${(v * 100).toFixed(0)} $/t de minerai à 100 %`
  : `${Math.round(v * 100).toLocaleString('fr-FR')} $/t`;

/** Tableau HTML : cours réel, prix du jeu, écart. */
export function marketHtml(keys: string[], mult: number[], index: number[], month: number, simple = false): string {
  if (simple) return `<b>Mois ${month}</b> (un forage ou un levé = un mois). Cours du moment : ${keys.map((k, i) => MARKET[k] ? `${MARKET[k].label.toLowerCase()} ${index[i] > 1.03 ? 'en hausse ▲' : index[i] < 0.97 ? 'en baisse ▼' : 'stable ='}` : '').filter(Boolean).join(', ')}. Plus le cours est haut, plus ton minerai vaut cher.`;
  const rows = keys.map((k, i) => {
    const q = MARKET[k], g = GAME_PRICE[k];
    if (!q || g === undefined) return '';
    const game = g * mult[i] * index[i];
    const trend = index[i] > 1.03 ? '▲' : index[i] < 0.97 ? '▼' : '=';
    const gap = q.realPerUnit ? `${game >= q.realPerUnit ? '+' : ''}${Math.round(100 * (game / q.realPerUnit - 1))} %` : 'n/a';
    return `<tr><td>${q.label}</td><td>${q.real}</td><td>${k === 'fe' || k === 'cr' ? `${(game * (k === 'fe' ? 62 : 42)).toFixed(0)} $/t${k === 'fe' ? ' à 62 %' : ' à 42 %'}` : fmtUnit(k, game)}</td><td>${gap}</td><td>${trend} ${index[i] >= 1 ? '+' : ''}${Math.round(100 * (index[i] - 1))} %</td></tr>`;
  }).join('');
  return `<b>Mois ${month} d'exploration</b> (un forage ou un levé = un mois)<table class="market"><tr><th>Substance</th><th>Cours réel (${MARKET_DATE})</th><th>Prix du jeu</th><th>Écart</th><th>Depuis le début</th></tr>${rows}</table><span class="hint">Le jeu fixe ses propres cours, souvent plus prudents que le marché, comme une étude de faisabilité. Les cours du jeu bougent chaque mois : ta mine démarrera aux cours du jour de ta décision. Le score, lui, se calcule aux cours de référence, pour ne pas dépendre de la chance. Sources : LME, Kitco, indice minerai de fer 62 %.</span>`;
}
