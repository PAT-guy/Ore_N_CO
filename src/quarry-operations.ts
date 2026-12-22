import { contractComplete } from './granulate-contracts';
import { SAVE_FORMAT, type SaveData } from './save';
import { MAX_SLOPE, roadTonnes, type FacilityKind, type FacilitySize, type Link, type NetworkKind, type SiteLayout } from './site-layout';
import type { ContextId } from './geology/environment';
import type { QuarryShiftState } from './quarry-shift';
import { readWorkforce, type Workforce } from './quarry-workers';

export type QuarrySiteSave = Omit<SaveData, 'quarryCompany'>;
export interface QuarryCompany {
  cash: number;
  shifts: number;
  active: number;
  monthlyReports?: { month: number; summary: string }[];
  sites: { name: string; save?: QuarrySiteSave; monthlyPaused?: boolean }[];
  /** équipe recrutée, commune à tous les sites de l'entreprise */
  workforce?: Workforce;
}
export const QUARRY_CONCESSIONS: ReadonlyArray<{ name: string; seed: number; context: ContextId; price: number; brief: string }> = [
  { name: 'Concession des Gravières', seed: 11, context: 'plaine', price: 120_000,
    brief: 'Ouvre un premier secteur peu profond, puis équilibre la découverture et la place disponible pour les stériles.' },
  { name: 'Concession du Plateau', seed: 29, context: 'plateau', price: 240_000,
    brief: 'Compare les pentes avant de placer le stock et la bascule. Un tracé trop raide peut bloquer les livraisons.' },
];
export const RESTORE_COST = 2500;
export const TRUCK_SHIFT_COST = 360;
export const TRUCK_MAX = 4;
export const SERVICE_INTERVAL = 5;
export const SERVICE_COST = 1250;
export const WASTE_REUSE = 500;
export const MOVE_RATE = .05;
const NETWORK_RATE: Record<NetworkKind, number> = { road: 24, belt: 85, pipe: 32 };
export const networkCost = (kind: NetworkKind, metres: number) => Math.ceil(Math.max(0, metres) * NETWORK_RATE[kind]);

const PRICES: Record<FacilityKind, number> = {
  crusher: 90_000, mill: 75_000, hopper: 18_000, screen: 35_000, wash: 65_000,
  stock: 6_000, waste: 8_000, silos: 45_000, scale: 24_000, gate: 9_000,
  pond: 14_000, pump: 20_000, substation: 45_000, workshop: 24_000, lab: 35_000, coreShed: 12_000,
};
export const equipmentPrice = (kind: FacilityKind, size: FacilitySize) => PRICES[kind] * [1, 2, 4][size];

export function readQuarryCompany(data?: QuarryCompany): QuarryCompany | null {
  if (!data || !Number.isFinite(data.cash) || data.cash < 0 || !Number.isSafeInteger(data.shifts) || data.shifts < 0
    || !Array.isArray(data.sites) || data.sites.length < 1 || data.sites.length > 1 + QUARRY_CONCESSIONS.length
    || !Number.isInteger(data.active) || !data.sites[data.active]) return null;
  const sites: QuarryCompany['sites'] = [];
  for (const site of data.sites) {
    if (!site || typeof site.name !== 'string' || (site.save && (
      site.save.format !== SAVE_FORMAT || !Number.isInteger(site.save.seed) || !Array.isArray(site.save.holes)
      || !Array.isArray(site.save.surveys) || !Array.isArray(site.save.preds)
      || !site.save.plan || typeof site.save.fingerprint !== 'string'))) return null;
    const save = site.save ? { ...site.save } : undefined;
    if (save && 'quarryCompany' in save) delete save.quarryCompany;
    sites.push({ name: site.name.slice(0, 60), save, monthlyPaused: site.monthlyPaused === true });
  }
  const monthlyReports = Array.isArray(data.monthlyReports) ? data.monthlyReports.filter(report =>
    report && Number.isSafeInteger(report.month) && report.month > 0 && typeof report.summary === 'string',
  ).slice(-12).map(report => ({ month: report.month, summary: report.summary.slice(0, 4000) })) : [];
  return { cash: data.cash, shifts: data.shifts, active: data.active, sites, monthlyReports, workforce: readWorkforce(data.workforce) };
}

export function starterQuarry(): SiteLayout {
  return {
    facilities: [
      { id: 1, kind: 'hopper', size: 2, x: 875, z: 440 },
      { id: 2, kind: 'crusher', size: 2, x: 815, z: 440 },
      { id: 3, kind: 'mill', size: 2, x: 755, z: 440 },
      { id: 4, kind: 'screen', size: 2, x: 755, z: 380 },
      { id: 5, kind: 'stock', size: 1, x: 815, z: 295 },
      { id: 6, kind: 'scale', size: 0, x: 855, z: 295 },
      { id: 7, kind: 'stock', size: 1, x: 890, z: 270 },
      { id: 8, kind: 'waste', size: 2, x: 915, z: 440 },
    ],
    links: [{ kind: 'road', from: 5, to: 6 }, { kind: 'road', from: 7, to: 6 }],
    process: { hopper: 1, feed: 0, apertures: { 2: 20, 3: 4, 4: 4 }, links: [
      { from: 1, to: 2, outlet: 'product' },
      { from: 2, to: 3, outlet: 'product' },
      { from: 3, to: 4, outlet: 'product' },
      { from: 4, to: 5, outlet: 'passing' },
      { from: 4, to: 7, outlet: 'oversize' },
    ] },
  };
}

export function quarryShipping(
  layout: SiteLayout, profile: (link: Link) => { slope: number; groundSlope?: number; rotations: number } | undefined,
  trucks: Record<number, number> | undefined, maintenanceDue: boolean,
  diagnostics?: Map<number, string>, selectedRoutes?: Map<number, Link>, truckMult = 1,
) {
  const shipping = new Map<number, number>();
  const ids = new Map(layout.facilities.map(f => [f.id, f]));
  const routes = new Map<number, number>();
  let graded = false;
  for (const link of layout.links.filter(link => link.kind === 'road')) {
    const endpoints = [ids.get(link.from), ids.get(link.to)];
    const depot = endpoints.find(f => f?.kind === 'stock' || f?.kind === 'silos');
    if (!depot || !endpoints.some(f => f?.kind === 'scale')) continue;
    const route = profile(link);
    if (!route) continue;
    graded ||= (route.groundSlope ?? route.slope) > route.slope + 1e-9;
    routes.set(depot.id, Math.min(routes.get(depot.id) ?? Infinity, route.slope));
    const capacity = maintenanceDue ? 0 : roadTonnes(route) * (trucks?.[depot.id] ?? 1) * truckMult;
    if (capacity > (shipping.get(depot.id) ?? 0)) selectedRoutes?.set(depot.id, link);
    shipping.set(depot.id, Math.max(shipping.get(depot.id) ?? 0, capacity));
  }
  if (diagnostics) for (const depot of layout.facilities) {
    if ((depot.kind !== 'stock' && depot.kind !== 'silos') || shipping.get(depot.id)) continue;
    const slope = routes.get(depot.id);
    const reason = slope === undefined ? 'Raccorde une piste jusqu’à une bascule.'
      : slope > MAX_SLOPE ? `Pente trop forte (${(slope * 100).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %). ${graded ? 'Les talus autorisés par le géotechnicien ne suffisent pas. Contourne le relief pour rester à 15 % ou moins.' : 'Contourne le relief pour rester à 15 % ou moins, ou confie le terrassement de la piste à un géotechnicien.'}`
      : maintenanceDue ? 'Flotte immobilisée. Lance l’entretien.'
      : trucks?.[depot.id] === 0 ? 'Aucun camion affecté à ce dépôt.'
      : 'Le trajet ne permet aucune rotation sur un poste.';
    diagnostics.set(depot.id, reason);
  }
  return shipping;
}

export function recordOperatingTicket(result: NonNullable<QuarryShiftState['lastTicket']> & { next: QuarryShiftState },
  expert: boolean): QuarryShiftState {
  const contract = result.next.contract;
  return { ...result.next,
    contract: contract && !contractComplete(contract, result.next.contractProgress) ? contract : undefined,
    serviceShifts: (result.next.serviceShifts ?? 0) + (expert && result.shipped > 0 ? 1 : 0),
    lastTicket: { processed: result.processed, shipped: result.shipped, revenue: result.revenue, costs: result.costs, waste: result.waste,
      exportedSpoil: result.exportedSpoil, spoilExportCost: result.spoilExportCost, wasteMiningCost: result.wasteMiningCost },
  };
}

export interface OperatingControls {
  cash: () => number;
  shift: () => number;
  /** salaires de l'équipe dus pour un poste */
  wages: () => number;
  marketFactor: () => number;
  pay: (amount: number) => boolean;
  canRun: (costs: number) => boolean;
  settle: (revenue: number, costs: number) => void;
  tutorial: boolean;
}
