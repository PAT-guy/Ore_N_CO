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
export interface SitePoint { x: number; z: number }
export interface Link { kind: NetworkKind; from: number; to: number; via?: SitePoint[] }
export const MAX_WAYPOINTS = 24;

export function traceLink(link: Link, origin: SitePoint, destination: SitePoint, height: (x: number, z: number) => number) {
  const anchors = [origin, ...(link.via ?? []), destination];
  const points = [{ ...origin, y: height(origin.x, origin.z) }];
  let length = 0, slope = 0, minutes = 4;
  for (let i = 1; i < anchors.length; i++) {
    const a = anchors[i - 1], b = anchors[i];
    const distance = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.ceil(distance / CELL_M);
    for (let j = 1; j <= steps; j++) {
      const t = j / steps;
      const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
      const y = height(x, z), horizontal = distance / steps;
      const rise = y - points[points.length - 1].y;
      const grade = Math.abs(rise / horizontal);
      const segmentLength = Math.hypot(horizontal, rise);
      points.push({ x, y, z });
      length += segmentLength;
      slope = Math.max(slope, grade);
      // Vitesse de référence sur le plat · pénalité illustrative dans les deux sens.
      minutes += 2 * segmentLength / 250 * (1 + 5 * grade);
    }
  }
  return { points, length, slope, rotations: Math.floor(480 / minutes) };
}
export function roadTonnes(profile: { slope: number; rotations: number }) {
  return profile.slope > .15 ? 0 : profile.rotations * 15;
}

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
    const via = Array.isArray(l.via) ? l.via.slice(0, MAX_WAYPOINTS).filter(p =>
      p && Number.isFinite(p.x) && Number.isFinite(p.z)
        && p.x >= 0 && p.x < NX * CELL_M && p.z >= 0 && p.z < NY * CELL_M)
      .map(({ x, z }) => ({ x, z })) : [];
    links.push({ kind: l.kind, from: l.from, to: l.to, ...(via.length ? { via } : {}) });
  }
  return { facilities, links };
}
