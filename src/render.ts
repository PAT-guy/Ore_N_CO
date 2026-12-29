import { COMMODITIES, ROCK_INFO } from './geology/rocks';
import { ALT_INFO, NX, NY, NZ, idx, type World } from './geology/engine';
import { BX, BY, BZ, CAT_INFERRED, CAT_NONE, bidx, netValue, type BlockModel } from './blocks';
import { blockMargin, type Plan } from './mine';

export type ViewMode = 'surface' | 'slice' | 'secEW' | 'secNS' | 'relief' | 'survey' | 'blocks' | 'blocksSec' | 'interpSec';

export const VIEW_LABELS: Record<ViewMode, string> = {
  surface: 'Carte géologique de surface',
  relief: 'Relief ombré',
  survey: 'Levé géophysique ou géochimique',
  blocks: 'Modèle de blocs (plan)',
  blocksSec: 'Modèle de blocs (coupe E-O)',
  interpSec: 'Coupe interprétative (E-O)',
  slice: 'Tranche horizontale (omniscient)',
  secEW: 'Coupe est-ouest (vérité)',
  secNS: 'Coupe nord-sud (vérité)',
};

/** Ombrage du relief, lumière du nord-ouest. */
export function hillshade(w: World): Float32Array {
  const out = new Float32Array(NX * NY);
  const h = (x: number, y: number) => w.topZ[Math.min(NY - 1, Math.max(0, y)) * NX + Math.min(NX - 1, Math.max(0, x))];
  for (let y = 0; y < NY; y++) {
    for (let x = 0; x < NX; x++) {
      const dzdx = (h(x + 1, y) - h(x - 1, y)) / 2;
      const dzdy = (h(x, y + 1) - h(x, y - 1)) / 2;
      // lumière du nord-ouest : une pente qui monte vers le sud-est fait face à la lumière
      const s = 0.8 + 0.18 * (dzdx + dzdy);
      out[y * NX + x] = Math.max(0.5, Math.min(1.25, s));
    }
  }
  return out;
}

function heat(c: [number, number, number], g: number, base: [number, number, number]): [number, number, number] {
  const a = Math.min(1, g * 2.2);
  return [base[0] * 0.4 * (1 - a) + c[0] * a, base[1] * 0.4 * (1 - a) + c[1] * a, base[2] * 0.4 * (1 - a) + c[2] * a];
}

export interface SurveyLayer {
  /** valeurs révélées, NaN là où rien n'a été acheté */
  data: Float32Array;
  lo: number;
  hi: number;
}

export interface RenderOpts {
  mode: ViewMode;
  pos: number;
  overlay: number; // -1 aucun, sinon indice de substance
  survey?: SurveyLayer;
  blocks?: BlockModel;
  uncertainty?: boolean;
  /** masque la végétation (debug) */
  hideVeg?: boolean;
  /** échantillons de forage connus, pour la coupe interprétative */
  samples?: { px: number[]; py: number[]; pz: number[]; rock: number[] }[];
  /** surligne les blocs inférés qui seraient rentables à ce plan : cibles pour le prochain forage */
  targets?: Plan;
}

export function uncertaintyColor(value: number): [number, number, number] {
  const v = Math.max(0, Math.min(1, value));
  return [49 + 186 * v, 163 - 26 * v, 188 - 130 * v];
}

const STOPS: [number, number, number][] = [[48, 18, 150], [30, 110, 235], [30, 200, 200], [90, 210, 80], [245, 220, 40], [240, 110, 30], [200, 20, 30]];
export function colormap(t: number): [number, number, number] {
  const u = Math.min(0.9999, Math.max(0, t)) * (STOPS.length - 1);
  const i = Math.floor(u), f = u - i;
  const a = STOPS[i], b = STOPS[i + 1];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}

/** Dimensions de l'image selon la vue. */
export function viewSize(mode: ViewMode): [number, number] {
  return mode === 'secEW' || mode === 'secNS' || mode === 'blocksSec' || mode === 'interpSec' ? [NX, NZ] : [NX, NY];
}

/** Couleur d'un bloc : vert si rentable, rouge sinon, pâle s'il est seulement inféré ;
 * orange si inféré et rentable au plan donné (cible pour le prochain forage). */
export function blockColor(m: BlockModel, b: number, targets?: Plan): [number, number, number] {
  if (targets && m.cat[b] === CAT_INFERRED && blockMargin(m, m, b, targets) >= targets.cutoff) return [235, 155, 40];
  const nv = netValue(m, b);
  const pale = m.cat[b] === CAT_INFERRED ? 0.55 : 1;
  const c: [number, number, number] = nv > 0
    ? [40 + 60 * (1 - Math.min(1, nv / 80)), 120 + 135 * Math.min(1, nv / 80), 60]
    : [110 - Math.min(60, -nv), 40, 40];
  return [c[0] * pale + 90 * (1 - pale), c[1] * pale + 90 * (1 - pale), c[2] * pale + 90 * (1 - pale)];
}

export function renderView(w: World, shade: Float32Array, o: RenderOpts): ImageData {
  const [W, H] = viewSize(o.mode);
  const img = new ImageData(W, H);
  const d = img.data;
  const data = d;
  const put = (p: number, c: [number, number, number], k = 1) => {
    d[p * 4] = Math.min(255, c[0] * k);
    d[p * 4 + 1] = Math.min(255, c[1] * k);
    d[p * 4 + 2] = Math.min(255, c[2] * k);
    d[p * 4 + 3] = 255;
  };
  const cellColor = (i: number, r: number): [number, number, number] => {
    const base = ROCK_INFO[r].color;
    if (o.overlay < 0) return base;
    return heat(COMMODITIES[o.overlay].color, w.grade[o.overlay][i] / 255, base);
  };

  if (o.mode === 'survey' && o.survey) {
    const { data, lo, hi } = o.survey;
    for (let y = 0; y < NY; y++) {
      for (let x = 0; x < NX; x++) {
        const col = y * NX + x;
        const z = w.topZ[col];
        const i = idx(x, y, z);
        const v = data[col];
        if (Number.isNaN(v)) put(col, ROCK_INFO[w.rock[i]].color, shade[col] * 0.32);
        else put(col, colormap((v - lo) / (hi - lo || 1)), 0.55 + 0.45 * shade[col]);
      }
    }
  } else if (o.uncertainty && o.blocks) {
    const model = o.blocks;
    const section = o.mode === 'blocksSec';
    for (let row = 0; row < H; row++) for (let x = 0; x < NX; x++) {
      const y = section ? o.pos : row;
      const z = section ? NZ - 1 - row : o.pos;
      const p = row * NX + x;
      if (z > w.topZ[y * NX + x]) { put(p, [24, 31, 44]); continue; }
      const b = bidx(Math.floor(x / BX), Math.floor(y / BY), Math.floor(z / BZ));
      const color: [number, number, number] = model.hasEstimate[b] ? uncertaintyColor(model.relVar[b]) : [83, 91, 107];
      put(p, color, x % BX === 0 || (section ? z % BZ === 0 : y % BY === 0) ? 0.82 : 1);
    }
  } else if (o.mode === 'blocks' && o.blocks) {
    const m = o.blocks;
    const k = Math.min(NZ - 1, Math.max(0, o.pos)) / BZ | 0;
    for (let y = 0; y < NY; y++) {
      for (let x = 0; x < NX; x++) {
        const col = y * NX + x;
        const b = bidx((x / BX) | 0, (y / BY) | 0, k);
        const zc = Math.min(NZ - 1, k * BZ);
        const i = idx(x, y, Math.min(zc, w.topZ[col]));
        if (m.cat[b] === CAT_NONE || m.tonnes[b] <= 0) { put(col, ROCK_INFO[w.rock[i]].color, shade[col] * 0.3); continue; }
        put(col, blockColor(m, b, o.targets), x % BX === 0 || y % BY === 0 ? 0.85 : 1);
      }
    }
  } else if (o.mode === 'interpSec') {
    // coupe interprétative : seulement ce que le joueur sait (relief, affleurements visibles, forages proches)
    const y = Math.min(NY - 1, Math.max(0, o.pos));
    for (let z = 0; z < NZ; z++)
      for (let x = 0; x < NX; x++) {
        const p = (NZ - 1 - z) * NX + x;
        const top = w.topZ[y * NX + x];
        if (z > top) { put(p, [150 - z, 190 - z, 230 - z / 2]); continue; }
        put(p, (x + z) % 8 === 0 ? [58, 62, 72] : [44, 48, 56]);
        if (z === top) {
          const c = y * NX + x;
          const v = w.veg[c] / 255;
          const sl = Math.abs(w.topZ[y * NX + Math.min(NX - 1, x + 1)] - w.topZ[y * NX + Math.max(0, x - 1)]);
          if (1 - v + 0.3 * sl >= 0.5) put(p, ROCK_INFO[w.rock[idx(x, y, z)]].color);
        }
      }
    for (const h of o.samples ?? []) h.px.forEach((px, q) => {
      if (Math.abs(h.py[q] - 0.5 - y) > 3) return;
      const x = Math.floor(px);
      put((NZ - 1 - h.pz[q]) * NX + x, ROCK_INFO[h.rock[q]].color);
    });
  } else if (o.mode === 'blocksSec' && o.blocks) {
    // coupe est-ouest du modèle de blocs, à la ligne y = pos
    const m = o.blocks;
    const y = Math.min(NY - 1, Math.max(0, o.pos));
    for (let z = 0; z < NZ; z++)
      for (let x = 0; x < NX; x++) {
        const p = (NZ - 1 - z) * NX + x;
        if (z > w.topZ[y * NX + x]) { put(p, [150 - z, 190 - z, 230 - z / 2]); continue; }
        const b = bidx((x / BX) | 0, (y / BY) | 0, (z / BZ) | 0);
        if (m.cat[b] === CAT_NONE || m.tonnes[b] <= 0) { put(p, ROCK_INFO[w.rock[idx(x, y, z)]].color, 0.3); continue; }
        put(p, blockColor(m, b, o.targets), x % BX === 0 || z % BZ === 0 ? 0.85 : 1);
      }
  } else if (o.mode === 'surface' || o.mode === 'relief') {
    for (let y = 0; y < NY; y++) {
      for (let x = 0; x < NX; x++) {
        const col = y * NX + x;
        const z = w.topZ[col];
        const k = shade[col];
        if (o.mode === 'relief') {
          const e = 0.35 + 0.65 * (z / NZ);
          put(col, [110 * e, 140 * e, 90 * e], k * 1.1);
        } else {
          const i = idx(x, y, z);
          let c = cellColor(i, w.rock[i]);
          // altération visible à l'affleurement : roches blanchies, chapeau de fer, auréole verte
          const al = w.alt[i];
          if (al && al !== 6 && o.overlay < 0) {
            const t = al === 5 ? 0.7 : al === 4 || al === 2 ? 0.55 : 0.35;
            const ac = ALT_INFO[al].color;
            c = [c[0] * (1 - t) + ac[0] * t, c[1] * (1 - t) + ac[1] * t, c[2] * (1 - t) + ac[2] * t];
          }
          if (!o.hideVeg && o.overlay < 0) {
            const v = w.veg[col] / 255;
            const sl = Math.abs(w.topZ[y * NX + Math.min(NX - 1, x + 1)] - w.topZ[y * NX + Math.max(0, x - 1)]) + Math.abs(w.topZ[Math.min(NY - 1, y + 1) * NX + x] - w.topZ[Math.max(0, y - 1) * NX + x]);
            const vis = Math.min(1, Math.max(0.1, 1 - v + 0.3 * sl));
            const vc: [number, number, number] = [48 + 20 * (1 - v), 92 + 10 * (1 - v), 46];
            c = [vc[0] * (1 - vis) + c[0] * vis, vc[1] * (1 - vis) + c[1] * vis, vc[2] * (1 - vis) + c[2] * vis];
          }
          put(col, c, k);
        }
        if (w.river[col] > 0) {
          const a = Math.min(0.95, w.river[col] / 190);
          const d = data[col * 4], g2 = data[col * 4 + 1], b2 = data[col * 4 + 2];
          data[col * 4] = d * (1 - a) + 60 * a;
          data[col * 4 + 1] = g2 * (1 - a) + 130 * a;
          data[col * 4 + 2] = b2 * (1 - a) + 215 * a;
        }
      }
    }
  } else if (o.mode === 'slice') {
    const z = Math.min(NZ - 1, Math.max(0, o.pos));
    for (let y = 0; y < NY; y++) {
      for (let x = 0; x < NX; x++) {
        const col = y * NX + x;
        const i = idx(x, y, z);
        if (z > w.topZ[col]) put(col, [30, 34, 40], shade[col] * 0.9);
        else put(col, cellColor(i, w.rock[i]));
      }
    }
  } else {
    const ew = o.mode === 'secEW';
    const fixed = Math.min((ew ? NY : NX) - 1, Math.max(0, o.pos));
    for (let z = 0; z < NZ; z++) {
      for (let u = 0; u < NX; u++) {
        const x = ew ? u : fixed, y = ew ? fixed : u;
        const p = (NZ - 1 - z) * NX + u;
        const i = idx(x, y, z);
        const r = w.rock[i];
        if (z > w.topZ[y * NX + x]) put(p, [150 - z, 190 - z, 230 - z / 2]);
        else put(p, cellColor(i, r));
      }
    }
  }
  return img;
}
