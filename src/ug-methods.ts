import { bidx, BX, BY, BZ, NBX, NBY, type BlockModel } from './blocks';
import type { Hole } from './drill';
import { idx, NX, type World } from './geology/engine';
import { COMMODITIES, Rock } from './geology/rocks';
import type { Measure } from './interp';

export type UgMethod = 'rooms' | 'sublevel' | 'fill' | 'caving';

export interface UgMethodDef {
  name: string;
  /** multiplicateurs du coût minier par tonne et de l'investissement fixe d'une mine souterraine */
  mine: number;
  fixed: number;
  dilution: number;
  recovery: number;
  /** part du minerai réellement extraite ; le reste, laissé en piliers, ne coûte ni ne rapporte */
  extraction: number;
  fit: string;
  lesson: string;
}

/** Ordres de grandeur relatifs entre méthodes, choisis pour le jeu. */
export const UG_METHODS: Record<UgMethod, UgMethodDef> = {
  rooms: { name: 'Chambres et piliers', mine: .6, fixed: .8, dilution: .05, recovery: .95, extraction: .75,
    fit: 'couche inclinée de 25° au plus',
    lesson: 'On creuse des chambres dans la couche et on laisse des piliers de minerai pour tenir le toit. Peu coûteux, mais un quart du minerai reste en place. Sur une forte pente, les engins ne circulent plus.' },
  sublevel: { name: 'Sous-niveaux abattus', mine: 1, fixed: 1, dilution: .08, recovery: .92, extraction: 1,
    fit: 'filon incliné de 55° au moins, ou amas',
    lesson: 'On abat le minerai depuis des galeries superposées et il descend par gravité jusqu’au soutirage. Productif, mais si la pente est trop faible, le minerai abattu ne glisse pas et reste sur place.' },
  fill: { name: 'Tranches remblayées', mine: 1.35, fixed: 1, dilution: .04, recovery: .96, extraction: 1,
    fit: 'toutes les géométries, minerai riche',
    lesson: 'On extrait une tranche, on la remblaie, puis on passe à la suivante. Précis et peu dépendant du pendage, mais cher : il faut un minerai riche.' },
  caving: { name: 'Foudroyage par blocs', mine: .25, fixed: 1.6, dilution: .2, recovery: .92, extraction: 1,
    fit: 'amas massif d’au moins 100 m de haut et 1 ha de base',
    lesson: 'On sape la base de l’amas et la roche s’effondre sous son poids. Très bon marché par tonne, mais on prend tout, pauvre compris, et le sol s’affaisse au-dessus.' },
};
export const isUgMethod = (v: unknown): v is UgMethod => typeof v === 'string' && Object.hasOwn(UG_METHODS, v);

/** Pendage d'un corps minéralisé en degrés ; null pour un amas sans plan ; undefined si inconnu. */
export type OreDip = number | null | undefined;

const ramp = (v: number) => Math.min(1, Math.max(0, v));
/** 0 si la méthode convient à la géométrie, 1 si elle est inadaptée. Géométrie inconnue : 0. */
export function misfit(method: UgMethod | undefined, dip: OreDip): number {
  if (!method || method === 'fill' || dip === undefined) return 0;
  if (method === 'rooms') return dip === null ? .5 : ramp((dip - 25) / 20);
  if (method === 'sublevel') return dip === null ? 0 : ramp((55 - dip) / 15);
  return dip === null ? 0 : dip >= 60 ? .5 : 1;
}

type Shape = 'couche' | 'filon' | 'amas';
const MASSIVE: ReadonlySet<number> = new Set([Rock.Granite, Rock.Porphyry, Rock.Skarn, Rock.Hornfels, Rock.Greisen, Rock.Kimberlite]);

/** Forme attendue du minerai d'après sa roche hôte et la substance. */
function shapeOf(rock: number, slot: number, province: string): Shape {
  if (rock === Rock.Pegmatite || rock === Rock.Episyenite) return 'filon';
  if (province === 'gemmes' && rock === Rock.CarbShale) return 'filon';
  if (slot === 1 && (province === 'arc' || province === 'mixte') && rock !== Rock.Alluvium && rock !== Rock.Skarn) return 'filon';
  if (province === 'vms' && rock === Rock.Volcanics) return 'amas'; // stockwork
  return MASSIVE.has(rock) ? 'amas' : 'couche';
}

/** Pendage réel du minerai, bloc par bloc, pour le modèle vrai. */
export function trueDip(world: World, model: BlockModel): (b: number) => number | null {
  const cache = new Map<number, number | null>();
  return b => {
    const known = cache.get(b);
    if (known !== undefined) return known;
    const i = b % NBX, j = Math.floor(b / NBX) % NBY, k = Math.floor(b / (NBX * NBY));
    let best = -1, bx = 0, by = 0, bz = 0, slot = 0;
    for (let z = k * BZ; z < (k + 1) * BZ; z++) for (let y = j * BY; y < (j + 1) * BY; y++) for (let x = i * BX; x < (i + 1) * BX; x++) {
      if (z > world.topZ[y * NX + x]) continue;
      for (let s = 0; s < 4; s++) {
        const value = world.grade[s][idx(x, y, z)] * model.econ.rev[s] * COMMODITIES[s].factor;
        if (value > best) { best = value; bx = x; by = y; bz = z; slot = s; }
      }
    }
    const rock = world.rock[idx(bx, by, bz)];
    const shape = shapeOf(rock, slot, world.province.id);
    let dip: number | null = null;
    if (shape === 'couche') dip = world.bedding(bx, by, bz)?.dip ?? 0;
    else if (shape === 'filon') {
      dip = 90; // les dykes de pegmatite sont verticaux
      let near = Infinity;
      if (rock !== Rock.Pegmatite) world.faultPlanes.forEach((f, n) => {
        const d = Math.abs((bx - f.cx) * f.nx + (by - f.cy) * f.ny + (bz - f.cz) * f.nz);
        if (d < near) { near = d; dip = world.structures[n].dip; }
      });
    }
    cache.set(b, dip);
    return dip;
  };
}

export interface OreEvidence { shape?: Shape; dip: OreDip; text: string }

/** Ce que les données du joueur disent de la géométrie : carottes, plan de filon ajusté et pendages relevés. */
export function oreEvidence(model: BlockModel, holes: Hole[], measures: Measure[], province: string): OreEvidence {
  const hits: { shape: Shape; rock: number; x: number; y: number }[] = [];
  for (const h of holes) {
    let best = 0, at = -1, slot = 0;
    for (let q = 0; q < h.cells; q++) for (let s = 0; s < 4; s++) {
      const grade = h.grade[s][q] * COMMODITIES[s].factor, value = grade * model.econ.rev[s];
      if (grade >= COMMODITIES[s].cutoff && value > best) { best = value; at = q; slot = s; }
    }
    if (at >= 0) hits.push({ shape: shapeOf(h.rock[at], slot, province), rock: h.rock[at], x: h.px[at], y: h.py[at] });
  }
  if (!hits.length) return { dip: undefined, text: 'Aucun intervalle minéralisé dans tes carottes : la forme du gisement est inconnue.' };
  const count = (shape: Shape) => hits.filter(h => h.shape === shape).length;
  const shape = (['couche', 'filon', 'amas'] as const).reduce((a, b) => count(b) > count(a) ? b : a);
  const kept = hits.filter(h => h.shape === shape);
  const seen = `Forages minéralisés : ${kept.length} sur ${hits.length}`;
  if (shape === 'amas') return { shape, dip: null, text: `${seen} dans une roche massive (granite, porphyre, skarn, kimberlite ou stockwork) : le gisement ressemble à un amas, sans pendage à mesurer.` };
  if (shape === 'filon') {
    if (kept.filter(h => h.rock === Rock.Pegmatite).length * 2 > kept.length)
      return { shape, dip: 90, text: `${seen} dans une pegmatite : filons supposés proches de la verticale.` };
    const plane = model.goldPlane;
    if (!plane) return { shape, dip: undefined, text: `${seen} sur une structure de type filon, de pendage encore inconnu. Il faut au moins 4 forages alignés sur le même plan pour le calculer.` };
    const dip = Math.round(Math.acos(Math.min(1, Math.abs(plane.n[2]))) * 180 / Math.PI);
    return { shape, dip, text: `${seen} sur un filon incliné de ${dip}°, d’après ${plane.inliers} forages alignés.` };
  }
  if (province === 'laterite') return { shape, dip: 0, text: `${seen} dans le profil d’altération : le minerai suit la surface, comme une couverture posée sur le relief.` };
  if (!measures.length) return { shape, dip: undefined, text: `${seen} dans des couches, de pendage non mesuré. Outil « Inspecter », puis « Relever le pendage » sur un affleurement.` };
  const cx = kept.reduce((s, h) => s + h.x, 0) / kept.length, cy = kept.reduce((s, h) => s + h.y, 0) / kept.length;
  const near = [...measures].sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy)).slice(0, 3)
    .map(m => m.dip).sort((a, b) => a - b);
  const dip = near[Math.floor(near.length / 2)];
  return { shape, dip, text: `${seen} dans des couches inclinées de ${dip}°, d’après ${near.length === 1 ? 'ton seul relevé' : `tes ${near.length} relevés les plus proches`}.` };
}

const CAVE_LEVELS = 5, CAVE_COLUMNS = 6;
/** Foudroyage : colonnes continues d'au moins 100 m, groupées sur 1 ha au moins. Le pauvre pris dans la colonne est extrait aussi. */
export function cavingColumns(model: BlockModel, levels: number, usable: (b: number) => boolean, margin: (b: number) => number, cutoff: number): number[] {
  const columns = new Map<number, { blocks: number[]; mean: number }>();
  for (let c = 0; c < NBX * NBY; c++) {
    let best = 0, from = 0, to = -1;
    for (let k = 0; k < levels; k++) {
      let sum = 0;
      for (let q = k; q < levels; q++) {
        const b = q * NBX * NBY + c;
        if (!usable(b)) break;
        sum += model.tonnes[b] * (margin(b) - cutoff);
        if (q - k + 1 >= CAVE_LEVELS && sum > best) { best = sum; from = k; to = q; }
      }
    }
    if (to >= from) columns.set(c, { blocks: Array.from({ length: to - from + 1 }, (_, q) => (from + q) * NBX * NBY + c), mean: best / (to - from + 1) });
  }
  const done = new Set<number>(), kept: { blocks: number[]; mean: number }[] = [];
  for (const start of columns.keys()) {
    if (done.has(start)) continue;
    const group = [start];
    done.add(start);
    for (let n = 0; n < group.length; n++) {
      const i = group[n] % NBX, j = Math.floor(group[n] / NBX);
      for (const [x, y] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]) {
        const c = bidx(x, y, 0);
        if (x < 0 || y < 0 || x >= NBX || y >= NBY || done.has(c) || !columns.has(c)) continue;
        done.add(c); group.push(c);
      }
    }
    if (group.length >= CAVE_COLUMNS) kept.push(...group.map(c => columns.get(c)!));
  }
  return kept.sort((a, b) => b.mean - a.mean).flatMap(c => c.blocks);
}
