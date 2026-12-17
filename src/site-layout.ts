import { CELL_M, NX, NY } from './geology/engine';

export const FACILITY_GROUPS = ['Traitement', 'Stocks et expédition', 'Eau et énergie', 'Atelier et géologie'] as const;

export const FACILITIES = {
  crusher: { name: 'Concasseur', radius: 15, group: 'Traitement', role: 'Réduit la taille des blocs de roche.' },
  hopper: { name: 'Trémie de réception', radius: 14, group: 'Traitement', role: 'Reçoit le brut des engins et alimente la ligne de traitement.' },
  mill: { name: 'Broyeur', radius: 16, group: 'Traitement', role: 'Réduit les granulats concassés en fractions plus fines.' },
  screen: { name: 'Crible', radius: 15, group: 'Traitement', role: 'Sépare les granulats selon leur taille.' },
  wash: { name: 'Unité de lavage', radius: 18, group: 'Traitement', role: 'Élimine les fines et les argiles des granulats par lavage.' },
  stock: { name: 'Stock de granulats', radius: 16, group: 'Stocks et expédition', role: 'Conserve les granulats avant chargement.' },
  waste: { name: 'Dépôt de stériles', radius: 22, group: 'Stocks et expédition', role: 'Reçoit les matériaux non valorisés issus du décapage ou de l’extraction.' },
  silos: { name: 'Silos de chargement', radius: 18, group: 'Stocks et expédition', role: 'Stockent des produits triés et permettent de charger les camions.' },
  scale: { name: 'Pont-bascule', radius: 13, group: 'Stocks et expédition', role: 'Pèse les camions pour mesurer le tonnage expédié.' },
  pond: { name: 'Bassin', radius: 17, group: 'Eau et énergie', role: 'Recueille les eaux et laisse décanter les matières en suspension.' },
  pump: { name: 'Station de pompage', radius: 12, group: 'Eau et énergie', role: 'Transfère l’eau entre les points de collecte, de stockage et d’utilisation.' },
  substation: { name: 'Poste électrique', radius: 13, group: 'Eau et énergie', role: 'Distribue l’électricité aux installations du chantier.' },
  workshop: { name: 'Atelier', radius: 17, group: 'Atelier et géologie', role: 'Abrite l’entretien et les réparations des engins.' },
  lab: { name: 'Laboratoire', radius: 16, group: 'Atelier et géologie', role: 'Analyse les échantillons de roche et contrôle les produits.' },
  coreShed: { name: 'Carothèque', radius: 18, group: 'Atelier et géologie', role: 'Conserve les carottes et leur repérage pour les études ultérieures.' },
  gate: { name: 'Poste de contrôle', radius: 11, group: 'Stocks et expédition', role: 'Contrôle les entrées et les sorties du site.' },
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

export type ProcessOutlet = 'product' | 'passing' | 'oversize';
export interface ProcessLink { from: number; to: number; outlet: ProcessOutlet }
export interface SiteLayout {
  facilities: Facility[];
  links: Link[];
  process?: { links: ProcessLink[]; apertures: Record<number, number>; feed: number; hopper: number };
}

export const APERTURES = {
  crusher: [20, 32, 63, 100],
  mill: [2, 4, 8, 16],
  screen: [2, 4, 6, 8, 10, 14, 16, 20, 31.5, 40, 63],
} as const;

export const processOutlets = (kind: FacilityKind): readonly ProcessOutlet[] => {
  if (kind === 'screen' || kind === 'wash') return ['passing', 'oversize'];
  return kind === 'hopper' || kind === 'crusher' || kind === 'mill' ? ['product'] : [];
};
export const isProcessEnd = (kind: FacilityKind) => ['stock', 'waste', 'silos'].includes(kind);
export const isProcessFacility = (kind: FacilityKind) => processOutlets(kind).length > 0 || isProcessEnd(kind);
export const apertureOptions = (kind: FacilityKind): readonly number[] =>
  Object.hasOwn(APERTURES, kind) ? APERTURES[kind as keyof typeof APERTURES] : [];
export const defaultAperture = (kind: FacilityKind) => apertureOptions(kind)[kind === 'screen' ? 4 : 1];

export function readProcess(saved: SiteLayout['process'], facilities: Facility[]): NonNullable<SiteLayout['process']> {
  const links: ProcessLink[] = [];
  const apertures: Record<number, number> = {};
  if (Array.isArray(saved?.links)) for (const link of saved.links.slice(0, 200)) {
    if (!link || link.from === link.to || links.some(l => l.from === link.from && l.outlet === link.outlet)) continue;
    const from = facilities.find(f => f.id === link.from), to = facilities.find(f => f.id === link.to);
    if (!from || !to || to.kind === 'hopper' || !isProcessFacility(to.kind) || !processOutlets(from.kind).includes(link.outlet)) continue;
    links.push({ from: link.from, to: link.to, outlet: link.outlet });
  }
  for (const f of facilities) {
    const mm = saved?.apertures?.[f.id];
    if (mm !== undefined && apertureOptions(f.kind).includes(mm)) apertures[f.id] = mm;
  }
  return { links, apertures,
    feed: Number.isFinite(saved?.feed) ? Math.min(500, Math.max(0, saved!.feed)) : 100,
    hopper: facilities.find(f => f.id === saved?.hopper && f.kind === 'hopper')?.id ?? 0,
  };
}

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
  return { facilities, links, ...(saved?.process ? { process: readProcess(saved.process, facilities) } : {}) };
}
