import { NX, NY, NZ, idx, faultWiggle, type World } from './geology/engine';
import { Rock } from './geology/rocks';

export interface Pt { x: number; y: number }
/** Tracé du joueur : sur la carte (vue plan) ou sur une coupe est-ouest à la ligne `line`. */
export interface Trace { kind: 'contact' | 'faille'; view: 'map' | 'sec'; line: number; pts: Pt[] }
export interface Measure { x: number; y: number; strike: number; dip: number; dipDir: number }

const TOL = 3; // tolérance en cellules (30 m)

/** Distance (en cellules, approximation chanfrein) de chaque cellule à la cellule « vraie » la plus proche. */
function distanceField(w: number, h: number, isTrue: (x: number, y: number) => boolean): Float32Array {
  const d = new Float32Array(w * h).fill(1e9);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (isTrue(x, y)) d[y * w + x] = 0;
  const pass = (xs: number[], ys: number[], nb: [number, number, number][]) => {
    for (const y of ys) for (const x of xs) {
      let v = d[y * w + x];
      for (const [dx, dy, c] of nb) {
        const xx = x + dx, yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < w && yy < h) v = Math.min(v, d[yy * w + xx] + c);
      }
      d[y * w + x] = v;
    }
  };
  const r = (n: number) => Array.from({ length: n }, (_, i) => i);
  pass(r(w), r(h), [[-1, 0, 1], [0, -1, 1], [-1, -1, 1.4], [1, -1, 1.4]]);
  pass(r(w).reverse(), r(h).reverse(), [[1, 0, 1], [0, 1, 1], [1, 1, 1.4], [-1, 1, 1.4]]);
  return d;
}

const surfRock = (w: World, x: number, y: number) => w.rock[idx(x, y, w.topZ[y * NX + x])];

/** Contacts géologiques vrais à la surface (hors alluvions). */
export function trueMapContacts(w: World): (x: number, y: number) => boolean {
  return (x, y) => {
    const r = surfRock(w, x, y);
    if (r === Rock.Alluvium) return false;
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      const xx = x + dx, yy = y + dy;
      if (xx >= NX || yy >= NY) continue;
      const q = surfRock(w, xx, yy);
      if (q !== Rock.Alluvium && q !== r) return true;
    }
    return false;
  };
}

/** Trace vraie des failles à la surface. */
export function trueFaultCells(w: World, which?: number): (x: number, y: number) => boolean {
  return (x, y) => w.faultPlanes.some((f, i) => {
    if (which !== undefined && i !== which) return false;
    const z = w.topZ[y * NX + x];
    const along = (x - f.cx) * f.sx + (y - f.cy) * f.sy;
    const s = (x - f.cx) * f.nx + (y - f.cy) * f.ny + (z - f.cz) * f.nz - faultWiggle(f.seed, along);
    return Math.abs(s) <= 0.8 && Math.abs(along) < f.halfLen;
  });
}

/** Contacts vrais dans une coupe est-ouest (ligne y), coordonnées (x, z). */
export function trueSecContacts(w: World, line: number): (x: number, z: number) => boolean {
  return (x, z) => {
    if (z > w.topZ[line * NX + x]) return false;
    const r = w.rock[idx(x, line, z)];
    if (x + 1 < NX && z <= w.topZ[line * NX + x + 1] && w.rock[idx(x + 1, line, z)] !== r) return true;
    if (z > 0 && w.rock[idx(x, line, z - 1)] !== r) return true;
    return false;
  };
}

/** Échantillonne une polyligne tous les pas d'une cellule. */
export function sample(pts: Pt[]): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < pts.length; i++) {
    if (i === 0) { out.push(pts[0]); continue; }
    const a = pts[i - 1], b = pts[i];
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)));
    for (let k = 1; k <= n; k++) out.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
  }
  return out;
}

export interface InterpScore {
  contactPts: number; contactOk: number;
  faultPts: number; faultOk: number;
  faultsFound: number; faultsTotal: number;
  secPts: number; secOk: number;
  measures: number;
  /** justesse globale des tracés (0 à 1), null sans tracé */
  accuracy: number | null;
}

export function scoreInterp(w: World, traces: Trace[], measures: Measure[]): InterpScore {
  const dC = distanceField(NX, NY, trueMapContacts(w));
  const dF = distanceField(NX, NY, trueFaultCells(w));
  const near = (d: Float32Array, wd: number, p: Pt) => d[Math.round(Math.min(NY - 1, Math.max(0, p.y))) * wd + Math.round(Math.min(wd - 1, Math.max(0, p.x)))] <= TOL;
  let contactPts = 0, contactOk = 0, faultPts = 0, faultOk = 0, secPts = 0, secOk = 0;
  const faultSamples: Pt[] = [];
  const secFields = new Map<number, Float32Array>();
  for (const t of traces) {
    const pts = sample(t.pts);
    if (t.view === 'map') {
      for (const p of pts) {
        if (t.kind === 'contact') { contactPts++; if (near(dC, NX, p)) contactOk++; }
        else { faultPts++; faultSamples.push(p); if (near(dF, NX, p)) faultOk++; }
      }
    } else {
      if (!secFields.has(t.line)) secFields.set(t.line, distanceField(NX, NZ, (x, row) => trueSecContacts(w, t.line)(x, NZ - 1 - row)));
      const d = secFields.get(t.line)!;
      for (const p of pts) { secPts++; const v = d[Math.round(Math.min(NZ - 1, Math.max(0, p.y))) * NX + Math.round(Math.min(NX - 1, Math.max(0, p.x)))]; if (v <= TOL) secOk++; }
    }
  }
  // une faille est reconnue si au moins 30 % de sa trace est à moins de 30 m d'un tracé de faille du joueur
  let faultsFound = 0;
  const dDrawn = faultSamples.length ? distanceField(NX, NY, (() => { const g = new Uint8Array(NX * NY); faultSamples.forEach((p) => { g[Math.round(p.y) * NX + Math.round(p.x)] = 1; }); return (x: number, y: number) => g[y * NX + x] === 1; })()) : null;
  w.faultPlanes.forEach((_, i) => {
    const isF = trueFaultCells(w, i);
    let n = 0, ok = 0;
    for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) if (isF(x, y)) { n++; if (dDrawn && dDrawn[y * NX + x] <= TOL) ok++; }
    if (n && ok / n >= 0.3) faultsFound++;
  });
  const tot = contactPts + faultPts + secPts;
  return { contactPts, contactOk, faultPts, faultOk, faultsFound, faultsTotal: w.faultPlanes.length, secPts, secOk, measures: measures.length, accuracy: tot ? (contactOk + faultOk + secOk) / tot : null };
}
