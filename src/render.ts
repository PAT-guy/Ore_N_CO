import { COMMODITIES, ROCK_INFO } from './geology/rocks';
import { NX, NY, NZ, idx, type World } from './geology/engine';

export type ViewMode = 'surface' | 'slice' | 'secEW' | 'secNS' | 'relief';

export const VIEW_LABELS: Record<ViewMode, string> = {
  surface: 'Carte géologique de surface',
  relief: 'Relief ombré',
  slice: 'Tranche horizontale (omniscient)',
  secEW: 'Coupe est-ouest (omniscient)',
  secNS: 'Coupe nord-sud (omniscient)',
};

/** Ombrage du relief, lumière du nord-ouest. */
export function hillshade(w: World): Float32Array {
  const out = new Float32Array(NX * NY);
  const h = (x: number, y: number) => w.topZ[Math.min(NY - 1, Math.max(0, y)) * NX + Math.min(NX - 1, Math.max(0, x))];
  for (let y = 0; y < NY; y++) {
    for (let x = 0; x < NX; x++) {
      const dzdx = (h(x + 1, y) - h(x - 1, y)) / 2;
      const dzdy = (h(x, y + 1) - h(x, y - 1)) / 2;
      const s = 0.8 + 0.18 * (-dzdx - dzdy) ;
      out[y * NX + x] = Math.max(0.5, Math.min(1.25, s));
    }
  }
  return out;
}

function heat(c: [number, number, number], g: number, base: [number, number, number]): [number, number, number] {
  const a = Math.min(1, g * 2.2);
  return [base[0] * 0.4 * (1 - a) + c[0] * a, base[1] * 0.4 * (1 - a) + c[1] * a, base[2] * 0.4 * (1 - a) + c[2] * a];
}

export interface RenderOpts {
  mode: ViewMode;
  pos: number;
  overlay: number; // -1 aucun, sinon indice de substance
}

/** Dimensions de l'image selon la vue. */
export function viewSize(mode: ViewMode): [number, number] {
  return mode === 'secEW' || mode === 'secNS' ? [NX, NZ] : [NX, NY];
}

export function renderView(w: World, shade: Float32Array, o: RenderOpts): ImageData {
  const [W, H] = viewSize(o.mode);
  const img = new ImageData(W, H);
  const d = img.data;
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

  if (o.mode === 'surface' || o.mode === 'relief') {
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
          put(col, cellColor(i, w.rock[i]), k);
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
