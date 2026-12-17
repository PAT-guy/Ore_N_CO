import { CELL_M, NX, NY } from './geology/engine';

export const FACILITIES = {
  crusher: { name: 'Concasseur', radius: 15 },
  stock: { name: 'Stock de granulats', radius: 16 },
  workshop: { name: 'Atelier', radius: 17 },
  pond: { name: 'Bassin', radius: 17 },
  scale: { name: 'Pont-bascule', radius: 13 },
} as const;
export type FacilityKind = keyof typeof FACILITIES;
export const SIZES = [.7, 1, 1.4] as const;
export type FacilitySize = 0 | 1 | 2;
export const NETWORKS = { road: 'Piste', belt: 'Convoyeur', pipe: 'Conduite' } as const;
export type NetworkKind = keyof typeof NETWORKS;
export interface Facility { id: number; kind: FacilityKind; size: FacilitySize; x: number; z: number }
export interface Link { kind: NetworkKind; from: number; to: number }
export interface SiteLayout { facilities: Facility[]; links: Link[] }

export function readSiteLayout(saved?: SiteLayout): SiteLayout {
  const facilities: Facility[] = [];
  const links: Link[] = [];
  if (Array.isArray(saved?.facilities)) for (const f of saved.facilities.slice(0, 100)) {
    if (!f || !Object.hasOwn(FACILITIES, f.kind) || ![0, 1, 2].includes(f.size)
      || !Number.isSafeInteger(f.id) || f.id < 1 || facilities.some(item => item.id === f.id)
      || !Number.isFinite(f.x) || !Number.isFinite(f.z)
      || f.x < 0 || f.x >= NX * CELL_M || f.z < 0 || f.z >= NY * CELL_M) continue;
    facilities.push({ ...f });
  }
  if (Array.isArray(saved?.links)) for (const l of saved.links.slice(0, 200)) {
    if (!l || !Object.hasOwn(NETWORKS, l.kind) || l.from === l.to
      || !facilities.some(f => f.id === l.from) || !facilities.some(f => f.id === l.to)
      || links.some(other => other.kind === l.kind && [other.from, other.to].includes(l.from)
        && [other.from, other.to].includes(l.to))) continue;
    links.push({ ...l });
  }
  return { facilities, links };
}
