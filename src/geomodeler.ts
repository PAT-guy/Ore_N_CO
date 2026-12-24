import type { Hole } from './drill';
import { CELL_M, NX, NY, northing, type World } from './geology/engine';
import { COMMODITIES, ROCK_INFO } from './geology/rocks';
import { BLOCK_DENSITY } from './blocks';

/** Même origine que le jeu une fois publié : les deux pages partagent le stockage du navigateur. */
export const GEOMODELER_URL = 'https://pat-guy.github.io/modeling/';
export const GEOMODELER_KEY = 'geomodeler-echange-v1';

export interface GeoExchange {
  format: 'geomodeler-forages';
  version: 1;
  source: string;
  titre: string;
  densite: number;
  substances: { nom: string; unite: string; coupure: number; couleur: string }[];
  roches: Record<string, string>;
  /** x vers l'est, y vers le nord, z altitude, en mètres ; `m` est la distance le long du trou */
  forages: { nom: string; x: number; y: number; z: number; azimut: number; plongee: number; echantillons: { m: number; roche: string; teneurs: number[] }[] }[];
  relief: { x: number; y: number; z: number }[];
}

const hex = (c: [number, number, number]) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
const round = (v: number) => Number(v.toPrecision(4));

/** Ce que le joueur sait déjà : ses carottes et le relief. Rien d'autre du monde ne sort d'ici. */
export function toGeoModeler(w: World, holes: Hole[], titre: string): GeoExchange {
  const known = holes.filter((h) => h.cells > 0);
  // Substances atteignant leur seuil quelque part, la plus marquante en premier.
  const order = COMMODITIES
    .map((c, s) => ({ c, s, score: known.reduce((t, h) => t + h.grade[s].reduce((a, g) => a + (g * c.factor >= c.cutoff ? (g * c.factor) / c.cutoff : 0), 0), 0) }))
    .filter((o) => o.score > 0)
    .sort((a, b) => b.score - a.score);
  const roches: Record<string, string> = {};
  known.forEach((h) => h.rock.forEach((r) => { roches[ROCK_INFO[r].name] = hex(ROCK_INFO[r].color); }));
  const relief: GeoExchange['relief'] = [];
  const steps = 15;
  for (let j = 0; j <= steps; j++) for (let i = 0; i <= steps; i++) {
    const x = Math.round((i * (NX - 1)) / steps), y = Math.round((j * (NY - 1)) / steps);
    relief.push({ x: x * CELL_M, y: northing(y), z: w.topZ[y * NX + x] * CELL_M });
  }
  return {
    format: 'geomodeler-forages', version: 1, source: 'Ore N Co', titre,
    densite: w.province.density ?? BLOCK_DENSITY,
    substances: order.map(({ c }) => ({ nom: c.name, unite: c.unit, coupure: c.cutoff, couleur: hex(c.color) })),
    roches,
    forages: known.map((h) => ({
      nom: `F${h.id}`, x: h.x * CELL_M, y: northing(h.y), z: w.topZ[h.y * NX + h.x] * CELL_M, azimut: h.az, plongee: h.plunge,
      echantillons: h.rock.map((r, k) => ({ m: k * CELL_M, roche: ROCK_INFO[r].name, teneurs: order.map(({ c, s }) => round(h.grade[s][k] * c.factor)) })),
    })),
    relief,
  };
}
