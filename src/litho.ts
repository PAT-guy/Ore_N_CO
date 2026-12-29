/** Figurés lithologiques conventionnels, partagés par les schémas et les vues du jeu. */
import { ROCK_INFO } from './geology/rocks';

export type Motif = (g: CanvasRenderingContext2D, s: number) => void;
export const INK = 'rgba(40,30,30,0.55)';
export const M: Record<string, Motif> = {
  brique: (g, s) => { g.beginPath(); g.moveTo(0, s / 2); g.lineTo(s, s / 2); g.moveTo(0, s); g.lineTo(s, s); g.moveTo(s / 2, 0); g.lineTo(s / 2, s / 2); g.moveTo(0, s / 2); g.lineTo(0, s); g.stroke(); },
  points: (g, s) => { for (const [x, y] of [[3, 4], [13, 9], [7, 15], [18, 19], [20, 3]]) { g.beginPath(); g.arc(x * s / 24, y * s / 24, 1.1, 0, 7); g.fill(); } },
  tirets: (g, s) => { g.beginPath(); g.moveTo(2, s / 4); g.lineTo(s / 2 - 2, s / 4); g.moveTo(s / 2 + 2, s * 3 / 4); g.lineTo(s - 2, s * 3 / 4); g.stroke(); },
  ondes: (g, s) => { g.beginPath(); for (let x = 0; x <= s; x++) { const y = s / 2 + Math.sin(x / s * Math.PI * 2) * 3; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); },
  croix: (g, s) => { for (const [x, y] of [[6, 6], [18, 18]]) { g.beginPath(); g.moveTo(x * s / 24 - 3, y * s / 24); g.lineTo(x * s / 24 + 3, y * s / 24); g.moveTo(x * s / 24, y * s / 24 - 3); g.lineTo(x * s / 24, y * s / 24 + 3); g.stroke(); } },
  v: (g, s) => { for (const [x, y] of [[6, 7], [18, 19]]) { g.beginPath(); g.moveTo(x * s / 24 - 3, y * s / 24 - 3); g.lineTo(x * s / 24, y * s / 24 + 3); g.lineTo(x * s / 24 + 3, y * s / 24 - 3); g.stroke(); } },
  xx: (g) => { for (const [x, y] of [[6, 6], [18, 18], [18, 6], [6, 18]]) { g.beginPath(); g.moveTo(x - 2, y - 2); g.lineTo(x + 2, y + 2); g.moveTo(x + 2, y - 2); g.lineTo(x - 2, y + 2); g.stroke(); } },
  ronds: (g) => { for (const [x, y] of [[6, 6], [17, 15]]) { g.beginPath(); g.arc(x, y, 2.5, 0, 7); g.stroke(); } },
  galets: (g) => { for (const [x, y, r] of [[5, 6, 3], [16, 5, 2], [11, 16, 3.5], [21, 18, 2]]) { g.beginPath(); g.ellipse(x, y, r, r * 0.7, 0.4, 0, 7); g.stroke(); } },
  hachures: (g, s) => { g.beginPath(); g.moveTo(0, s); g.lineTo(s, 0); g.stroke(); },
  breche: (g) => { for (const [x, y] of [[5, 6], [16, 14], [8, 19]]) { g.beginPath(); g.moveTo(x, y - 3); g.lineTo(x + 3, y + 2); g.lineTo(x - 3, y + 2); g.closePath(); g.stroke(); } },
  aucun: () => {},
};

/** Figuré de chaque roche du jeu, dans l'ordre de l'énumération Rock. */
export const ROCK_MOTIF = ['aucun', 'galets', 'points', 'tirets', 'brique', 'v', 'ondes', 'croix', 'croix', 'xx', 'aucun', 'tirets', 'tirets', 'ronds', 'hachures', 'xx', 'points', 'aucun', 'breche', 'croix', 'brique', 'ronds', 'breche', 'galets', 'points', 'ronds', 'hachures'];

const cache = new Map<string, HTMLCanvasElement>();
/** Tuile 24 px : couleur de la roche + motif (withColor), ou motif seul sur fond transparent. */
export function rockTile(rock: number, withColor = true): HTMLCanvasElement {
  const key = rock + (withColor ? 'c' : 'm');
  let c = cache.get(key);
  if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = 24;
  const g = c.getContext('2d')!;
  if (withColor) { g.fillStyle = `rgb(${ROCK_INFO[rock].color.join(',')})`; g.fillRect(0, 0, 24, 24); }
  g.strokeStyle = INK; g.fillStyle = INK; g.lineWidth = 1;
  M[ROCK_MOTIF[rock] ?? 'aucun'](g, 24);
  cache.set(key, c);
  return c;
}
const urls = new Map<number, string>();
/** Image CSS (data URL) de la tuile couleur + motif, pour légendes et carottes. */
export function rockSwatch(rock: number): string {
  let u = urls.get(rock);
  if (!u) { u = rockTile(rock).toDataURL(); urls.set(rock, u); }
  return u;
}
