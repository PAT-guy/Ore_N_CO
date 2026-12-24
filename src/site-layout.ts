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

/** Pente maximale d'une piste dans le modèle de transport : au-delà, aucun camion chargé ne circule. */
export const MAX_SLOPE = .15;

/**
 * Profil d'une liaison. `earthwork` est la hauteur maximale de déblai ou de remblai (m) autorisée entre les deux
 * extrémités, qui restent au niveau du terrain. Le profil retenu est celui dont la pente maximale est la plus faible.
 */
export function traceLink(link: Link, origin: SitePoint, destination: SitePoint, height: (x: number, z: number) => number, earthwork = 0) {
  const anchors = [origin, ...(link.via ?? []), destination];
  const points = [{ ...origin, y: height(origin.x, origin.z) }];
  const at = [0];
  for (let i = 1; i < anchors.length; i++) {
    const a = anchors[i - 1], b = anchors[i];
    const distance = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.ceil(distance / CELL_M);
    for (let j = 1; j <= steps; j++) {
      const t = j / steps;
      const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
      points.push({ x, y: height(x, z), z });
      at.push(at[at.length - 1] + distance / steps);
    }
  }
  const steepest = () => points.reduce((max, p, i) => i ? Math.max(max, Math.abs(p.y - points[i - 1].y) / (at[i] - at[i - 1])) : 0, 0);
  const groundSlope = steepest();
  if (earthwork > 0 && points.length > 2) {
    const ground = points.map(p => p.y), last = points.length - 1;
    const margin = (i: number) => i === 0 || i === last ? 0 : earthwork;
    let grade = 0;
    for (let i = 0; i < last; i++) for (let j = i + 1; j <= last; j++) {
      grade = Math.max(grade, (Math.abs(ground[i] - ground[j]) - margin(i) - margin(j)) / (at[j] - at[i]));
    }
    // milieu des profils le plus haut et le plus bas qui respectent cette pente et cette hauteur de talus
    points.forEach((p, i) => {
      let high = Infinity, low = -Infinity;
      ground.forEach((y, j) => {
        const reach = margin(j) + grade * Math.abs(at[i] - at[j]);
        high = Math.min(high, y + reach);
        low = Math.max(low, y - reach);
      });
      p.y = (high + low) / 2;
    });
  }
  let length = 0, minutes = 4;
  for (let i = 1; i < points.length; i++) {
    const horizontal = at[i] - at[i - 1], rise = points[i].y - points[i - 1].y;
    const segmentLength = Math.hypot(horizontal, rise);
    length += segmentLength;
    // Vitesse de référence sur le plat · pénalité illustrative dans les deux sens.
    minutes += 2 * segmentLength / 250 * (1 + 5 * Math.abs(rise / horizontal));
  }
  return { points, length, slope: steepest(), groundSlope, rotations: Math.floor(480 / minutes) };
}
export function roadTonnes(profile: { slope: number; rotations: number }) {
  return profile.slope > MAX_SLOPE ? 0 : profile.rotations * 15;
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
