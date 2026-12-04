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
  pge: { label: 'Platine / palladium', real: '1 307 / 878 $/oz', realPerUnit: 35.1, source: 'Daily Metal Price, moyenne des deux' },
  cr: { label: 'Chromite', real: 'non relevé', realPerUnit: null, source: 'pas de cours public fiable' },
};

/** Prix du métal retenu par le jeu ($ par unité de teneur et par tonne), avant part payable et variation de cours. */
export const GAME_PRICE: Record<string, number> = { cu: 90, au: 74, pz: 27, fe: 1.5, ni: 140, pge: 26, cr: 2.8 };

const fmtUnit = (key: string, v: number) =>
  key === 'au' || key === 'pge' ? `${Math.round(v * 31.1035).toLocaleString('fr-FR')} $/oz`
  : key === 'fe' || key === 'cr' ? `${(v * 100).toFixed(0)} $/t de minerai à 100 %`
  : `${Math.round(v * 100).toLocaleString('fr-FR')} $/t`;

/** Tableau HTML : cours réel, prix du jeu, écart. */
export function marketHtml(keys: string[], mult: number[]): string {
  const rows = keys.map((k, i) => {
    const q = MARKET[k], g = GAME_PRICE[k];
    if (!q || g === undefined) return '';
    const game = g * mult[i];
    const gap = q.realPerUnit ? `${game >= q.realPerUnit ? '+' : ''}${Math.round(100 * (game / q.realPerUnit - 1))} %` : 'n/a';
    return `<tr><td>${q.label}</td><td>${q.real}</td><td>${k === 'fe' || k === 'cr' ? `${(game * (k === 'fe' ? 62 : 42)).toFixed(0)} $/t${k === 'fe' ? ' à 62 %' : ' à 42 %'}` : fmtUnit(k, game)}</td><td>${gap}</td></tr>`;
  }).join('');
  return `<table class="market"><tr><th>Substance</th><th>Cours réel (${MARKET_DATE})</th><th>Prix du jeu</th><th>Écart</th></tr>${rows}</table><span class="hint">Le jeu fixe ses propres cours, souvent plus prudents que le marché, comme une étude de faisabilité. Sources : LME, Kitco, indice minerai de fer 62 %.</span>`;
}
