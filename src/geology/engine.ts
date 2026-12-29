import { mulberry32, range, type Rng } from '../rng';
import { Noise, smoothstep } from '../noise';
import { Rock, ROCK_INFO } from './rocks';
import { contextFor, TROPICAL_PLATEAU, type ContextId, type EnvContext } from './environment';
import { activateProvince, provinceFor, VMS_FOOTWALL, type Province, type ProvinceId } from './province';
import { hydrology, type Hydro } from './hydro';

export const NX = 160;
export const NY = 160;
export const NZ = 72;
/** taille d'une cellule en mètres (cubique) */
export const CELL_M = 10;

interface Fault {
  cx: number; cy: number; cz: number;
  nx: number; ny: number; nz: number; // normale unitaire
  sx: number; sy: number; // direction de la strike
  halfLen: number;
  throw: number; // positif : compartiment supérieur descend (faille normale)
  seed: number;
}

interface Stock {
  cx: number; cy: number; cz: number;
  rx: number; ry: number; rz: number;
  meanR: number;
  top: number;
  mineralDepth: number;
  seed: number;
}

interface Dike {
  ox: number; oy: number;
  dx: number; dy: number; // direction horizontale unitaire
  length: number; halfWidth: number;
}

export interface Lens { x: number; y: number; r: number; thick: number; stretch: number; az: number }

export interface World {
  seed: number;
  nx: number; ny: number; nz: number;
  rock: Uint8Array;
  /** une grille par substance (cu, au, pz, fe), valeurs 0..255 */
  grade: Uint8Array[];
  /** zone d'altération par cellule (voir Alt) */
  alt: Uint8Array;
  /** indice de la dernière cellule solide de chaque colonne */
  topZ: Uint8Array;
  history: string[];
  env: EnvContext;
  /** couverture végétale, 0 à 255 */
  veg: Uint8Array;
  /** intensité du réseau hydrographique, 0 (aucun) à 255 (fleuve) */
  river: Uint8Array;
  province: Province;
  /** amas sulfurés (vérité, montrée au débriefing) : centre et rayon en cellules */
  lenses?: Lens[];
  /** failles du monde : direction, pendage, sens du pendage (vérité, montrée au débriefing) */
  structures: Structure[];
  /** plans de faille (vérité), pour noter les tracés du joueur */
  faultPlanes: { cx: number; cy: number; cz: number; nx: number; ny: number; nz: number; sx: number; sy: number; halfLen: number; seed: number }[];
  /** orientation du litage en un point : direction, pendage et sens du pendage (degrés), ou null hors des roches litées */
  bedding: (x: number, y: number, z: number) => { strike: number; dip: number; dipDir: number } | null;
}

/** Coordonnée N affichée, en mètres : croît vers le nord, alors que la ligne y du modèle croît vers le sud. */
export const northing = (y: number) => Math.round((NY - 1 - y) * CELL_M);
export const idx = (x: number, y: number, z: number) => (z * NY + y) * NX + x;

/** Légère sinuosité d'une faille le long de sa strike (jogs), pour éviter une trace parfaitement rectiligne : à combiner avec la distance signée au plan. */
export const faultWiggle = (seed: number, along: number) =>
  2.2 * Math.sin(along / 50 + seed * 0.618) + 1.1 * Math.sin(along / 18 + seed * 1.303 + 2);

/** Zones d'altération et d'oxydation, une par cellule. */
export const Alt = { None: 0, Potassic: 1, Phyllic: 2, Propylitic: 3, AdvArgillic: 4, Oxidized: 5, Contaminated: 6, Chloritic: 7, Graphitic: 8 } as const;
export const ALT_INFO: { name: string; color: [number, number, number]; desc: string }[] = [
  { name: 'Aucune', color: [0, 0, 0], desc: '' },
  { name: 'Potassique', color: [214, 130, 120], desc: 'feldspath potassique et biotite, cœur chaud du système, avec magnétite' },
  { name: 'Phyllique', color: [232, 224, 196], desc: 'séricite, quartz et pyrite : roche blanchie, la magnétite est détruite' },
  { name: 'Propylitique', color: [120, 170, 120], desc: 'chlorite, épidote et calcite : périphérie verte et froide du système' },
  { name: 'Argilique avancée', color: [246, 242, 232], desc: 'kaolinite et alunite : lessivage acide près de la surface, au-dessus des veines épithermales' },
  { name: 'Oxydée (chapeau de fer)', color: [168, 78, 32], desc: 'sulfures oxydés au-dessus de la nappe : limonite rouille, métal en partie lessivé' },
  { name: 'Contamination basale', color: [90, 80, 60], desc: 'roches encaissantes assimilées par le magma à la base de l\'intrusion' },
  { name: 'Chloriteuse', color: [54, 112, 72], desc: 'lave verdie par la chlorite autour du conduit d\'un amas sulfuré, avec des veinules de chalcopyrite' },
  { name: 'Graphiteuse', color: [40, 42, 48], desc: 'schiste noir très riche en graphite, sans minerai : fort signal en polarisation provoquée' },
];

const deg = (r: number) => Math.round((r * 180) / Math.PI);
/** Azimut géographique (degrés depuis le nord, sens horaire) d'un vecteur de la carte (x vers l'est, y vers le sud). */
export const azimuthOf = (vx: number, vy: number) => (((Math.atan2(vx, -vy) * 180) / Math.PI) + 360) % 360;
/** Direction d'un plan ou d'un axe, ramenée entre 0 et 180 degrés. */
export const strikeOf = (vx: number, vy: number) => Math.round(azimuthOf(vx, vy) % 180);

export interface Structure { strike: number; dip: number; dipDir: number; throwM: number; lengthM: number }

/** Placers : l'or des affleurements est transporté vers l'aval par les cours d'eau et se dépose dans les alluvions. */
function addPlacers(rock: Uint8Array, grade: Uint8Array[], topZ: Uint8Array, noise: Noise, hydro: Hydro) {
  const val = new Float32Array(NX * NY);
  for (let c = 0; c < val.length; c++) {
    const x = c % NX, y = Math.floor(c / NX);
    let m = 0;
    for (let z = Math.max(0, topZ[c] - 14); z <= topZ[c]; z++) {
      const i = idx(x, y, z);
      if (rock[i] !== Rock.Alluvium) m = Math.max(m, grade[1][i] / 255);
    }
    val[c] = m;
  }
  // propagation de l'amont vers l'aval avec une décroissance par cellule parcourue
  for (const c of hydro.order) {
    const d = hydro.down[c];
    if (d >= 0) val[d] = Math.max(val[d], val[c] * 0.95);
  }
  for (let c = 0; c < val.length; c++) {
    const x = c % NX, y = Math.floor(c / NX);
    for (let z = topZ[c]; z >= 0; z--) {
      const i = idx(x, y, z);
      if (rock[i] !== Rock.Alluvium) break;
      const pay = 0.6 + 0.8 * noise.value(x * 0.2, y * 0.2, z * 0.5 + 7);
      grade[1][i] = Math.min(255, Math.round(255 * Math.min(0.35, 0.8 * val[c] * pay)));
    }
  }
}

/** Résistance à l'érosion par roche (0 tendre, 1 dur). */
const HARDNESS = [0, 0, 0.7, 0.1, 0.3, 0.9, 0.6, 1, 0.95, 1, 1, 0.9, 0.1, 0.45, 0.8, 0.9, 0.8, 1, 0.05, 0.9, 0.5, 0.95, 0.35, 0.9, 0.55, 0.55, 0.7]; // kimberlite tendre : petite dépression ; épisyénite poreuse : s'érode plus vite que le granite sain

function surfaceHardness(w: World): Float32Array {
  const raw = new Float32Array(NX * NY);
  for (let c = 0; c < raw.length; c++) raw[c] = HARDNESS[w.rock[(w.topZ[c] * NY + Math.floor(c / NX)) * NX + (c % NX)]];
  let a = raw;
  for (let pass = 0; pass < 3; pass++) {
    const b = new Float32Array(a.length);
    for (let y = 0; y < NY; y++)
      for (let x = 0; x < NX; x++) {
        let sum = 0, n = 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx, yy = y + dy;
            if (xx >= 0 && yy >= 0 && xx < NX && yy < NY) { sum += a[yy * NX + xx]; n++; }
          }
        b[y * NX + x] = sum / n;
      }
    a = b;
  }
  return a;
}

/** Deux passes : la première donne la géologie de surface, la seconde sculpte le relief selon la dureté. */
export function generateWorld(seed: number, forced?: ContextId, forcedProvince?: ProvinceId): World {
  const prov = provinceFor(seed, forcedProvince);
  // une latérite se forme sous un climat tropical humide ; un autre contexte, demandé par le joueur, donne une latérite fossile
  const env = prov.id === 'laterite' && (!forced || forced === 'jungle') ? TROPICAL_PLATEAU : contextFor(seed, forced);
  activateProvince(prov);
  const first = build(seed, env, prov);
  const w = build(seed, env, prov, surfaceHardness(first));
  if (prov.id !== 'laterite') w.history.push('Érosion différentielle : crêtes sur les roches dures (granite, cornéenne, volcanites), dépressions sur argilites et calcaires tendres.');
  return w;
}

function build(seed: number, env: EnvContext, prov: Province, hard?: Float32Array): World {
  const rng: Rng = mulberry32(seed * 7919 + 13);
  const nTopo = new Noise(seed + 101);
  const nWarp = new Noise(seed + 202);
  const nMin = new Noise(seed + 303);
  const nSedex = new Noise(seed + 404);
  const history: string[] = [];

  // ---- 1. Sédimentation : empilement stratigraphique -------------------
  const tops: number[] = []; // profondeur cumulée de la base de chaque unité
  let acc = 0;
  const thick: number[] = [];
  for (const u of prov.strat) {
    const t = Math.round(range(rng, u.min, u.max));
    acc += t;
    tops.push(acc);
    thick.push(t);
  }
  const pileThickness = acc;
  const S0 = prov.s0 + Math.round(range(rng, -3, 5));
  history.push(prov.history.deposit(prov.strat.length, pileThickness * CELL_M));

  // ---- 2. Plissement ---------------------------------------------------
  const foldAz = range(rng, 0, Math.PI);
  const foldL1 = range(rng, prov.fold.L1[0], prov.fold.L1[1]);
  const foldA1 = range(rng, prov.fold.a1[0], prov.fold.a1[1]);
  const foldL2 = range(rng, 60, 90);
  const foldA2 = range(rng, prov.fold.a2[0], prov.fold.a2[1]);
  const foldPh1 = range(rng, 0, Math.PI * 2);
  const foldPh2 = range(rng, 0, Math.PI * 2);
  const tilt = range(rng, prov.fold.tilt[0], prov.fold.tilt[1]);
  const ca = Math.cos(foldAz), sa = Math.sin(foldAz);
  history.push(
    `Plissement : axes N${strikeOf(-sa, ca)}°, longueur d'onde ${Math.round(foldL1 * CELL_M)} m, amplitude ${Math.round(foldA1 * CELL_M)} m, plis croisés secondaires.`,
  );
  const fold = (x: number, y: number) => {
    const u = x * ca + y * sa;
    const v = -x * sa + y * ca;
    return (
      foldA1 * Math.sin((2 * Math.PI * u) / foldL1 + foldPh1) +
      foldA2 * Math.sin((2 * Math.PI * v) / foldL2 + foldPh2) +
      tilt * u +
      3 * (nWarp.fbm(x / 40, y / 40, 0, 3) - 0.5)
    );
  };

  // ---- 3. Failles ------------------------------------------------------
  const faults: Fault[] = [];
  const structures: Structure[] = [];
  const nFaults = prov.faults.n[0] + Math.floor(rng() * (prov.faults.n[1] - prov.faults.n[0] + 1));
  const mainAz = foldAz + Math.PI / 2 + range(rng, -0.5, 0.5);
  for (let i = 0; i < nFaults; i++) {
    const az = i === 0 ? mainAz : mainAz + range(rng, -1.0, 1.0);
    const dip = range(rng, 55, 82) * (Math.PI / 180);
    const sx = Math.cos(az), sy = Math.sin(az);
    const hx = -sy, hy = sx;
    const f: Fault = {
      cx: range(rng, 30, NX - 30), cy: range(rng, 30, NY - 30), cz: 40,
      nx: hx * Math.sin(dip), ny: hy * Math.sin(dip), nz: Math.cos(dip),
      sx, sy,
      halfLen: range(rng, 30, 60),
      throw: range(rng, prov.faults.throw[0], prov.faults.throw[1]) * (rng() < 0.85 ? 1 : -1),
      seed: Math.floor(rng() * 1e6),
    };
    faults.push(f);
    structures.push({ strike: strikeOf(sx, sy), dip: deg(dip), dipDir: Math.round(azimuthOf(hx, hy)), throwM: Math.abs(f.throw) * CELL_M, lengthM: Math.round(f.halfLen * 2 * CELL_M) });
    history.push(
      `Faille ${i + 1} : direction N${strikeOf(sx, sy)}°, pendage ${deg(dip)}° vers N${Math.round(azimuthOf(hx, hy))}°, rejet ${(Math.abs(f.throw) * CELL_M).toFixed(0)} m, longueur ${Math.round(f.halfLen * 2 * CELL_M)} m.`,
    );
  }

  // ---- 4. Intrusions ---------------------------------------------------
  const stocks: Stock[] = [];
  const nStocks = prov.stocks[0] + Math.floor(rng() * (prov.stocks[1] - prov.stocks[0] + 1));
  for (let i = 0; i < nStocks; i++) {
    const rx = range(rng, 9, 17), ry = range(rng, 9, 17), rz = range(rng, 28, 40);
    const top = range(rng, 34, 50);
    const s: Stock = {
      cx: range(rng, 35, NX - 35), cy: range(rng, 35, NY - 35),
      cz: top - rz, rx, ry, rz, meanR: (rx + ry + rz) / 3, top,
      mineralDepth: range(rng, 14, 24), seed: Math.floor(rng() * 1e6),
    };
    stocks.push(s);
    history.push(
      `Intrusion ${i + 1} : stock granitique de ${Math.round(rx * 2 * CELL_M)} x ${Math.round(ry * 2 * CELL_M)} m, toit vers ${Math.round(top * CELL_M)} m d'altitude relative.`,
    );
  }
  const dikes: Dike[] = [];
  for (const s of stocks) {
    const nd = 2 + Math.floor(rng() * 3);
    for (let i = 0; i < nd; i++) {
      const a = range(rng, 0, Math.PI * 2);
      dikes.push({
        ox: s.cx, oy: s.cy, dx: Math.cos(a), dy: Math.sin(a),
        length: range(rng, 30, 60), halfWidth: range(rng, 0.8, 1.8),
      });
    }
  }
  if (stocks.length) history.push(prov.id === 'gemmes' ? `Pegmatites : ${dikes.length} filons rayonnants autour du granite.` : `Dykes de porphyre : ${dikes.length} injections rayonnantes autour des stocks.`);
  // cheminée de kimberlite (province des gemmes) : carotte verticale qui s'amincit en profondeur
  const pipe = prov.id === 'gemmes' ? { x: range(rng, 30, NX - 30), y: range(rng, 30, NY - 30), r: range(rng, 13, 20), rich: range(rng, 0.35, 1) } : null;
  if (pipe) history.push(`Cheminée de kimberlite de ${Math.round(pipe.r * 2 * CELL_M)} m de diamètre en surface.`);

  // ---- 5. Hydrothermalisme et altération (grades) ----------------------
  history.push(
    prov.id === 'laterite'
      ? 'Altération tropicale : la péridotite se transforme de haut en bas en cuirasse, limonite puis saprolite. Profil épais sur les plateaux, décapé sur les pentes, plus profond et plus riche le long des failles.'
      : prov.id === 'granite'
      ? 'Minéralisation granitique : pegmatites à lithium et tantale, greisen et skarn à étain-tungstène au toit de la coupole, filons et épisyénites uranifères sur les failles tardives.'
      : prov.id === 'vms'
      ? 'Sources chaudes sous-marines : des amas de sulfures se construisent sur les laves, puis sont enfouis sous les schistes noirs. Cuivre dans le conduit et à la base, zinc, plomb et argent au sommet et en bordure.'
      : 'Hydrothermalisme : porphyre cuprifère autour des toits, skarn aux contacts calcaires, or orogénique sur les failles, Pb-Zn stratiforme dans l\'argilite carbonée.',
  );

  // amas sulfurés : alignés sur une fracture du fond marin, chacun avec son conduit
  const lenses: Lens[] = [];
  if (prov.id === 'vms') {
    const lr = mulberry32(seed * 71 + 29), az = lr() * Math.PI, n = 3 + Math.floor(lr() * 3);
    const ox = NX / 2 + range(lr, -20, 20), oy = NY / 2 + range(lr, -20, 20);
    for (let guard = 0; lenses.length < n && guard < 200; guard++) {
      const along = range(lr, -65, 65), off = range(lr, -18, 18);
      const l: Lens = { x: ox + along * Math.cos(az) - off * Math.sin(az), y: oy + along * Math.sin(az) + off * Math.cos(az), r: range(lr, 10, 17), thick: range(lr, 4, 6), stretch: range(lr, 1, 1.6), az: az + range(lr, -0.4, 0.4) };
      if (l.x < 16 || l.y < 16 || l.x > NX - 16 || l.y > NY - 16 || lenses.some((o) => Math.hypot(o.x - l.x, o.y - l.y) < (o.r + l.r) * 1.25)) continue;
      lenses.push(l);
    }
    history.push(`Amas sulfurés : ${lenses.length} lentilles alignées sur une fracture du fond marin, longues de ${Math.round(Math.min(...lenses.map((l) => 2 * l.r * l.stretch)) * CELL_M)} à ${Math.round(Math.max(...lenses.map((l) => 2 * l.r * l.stretch)) * CELL_M)} m.`);
  }

  // ---- 6. Érosion : topographie ----------------------------------------
  const topo = new Float32Array(NX * NY);
  for (let y = 0; y < NY; y++) {
    for (let x = 0; x < NX; x++) {
      const relief = nTopo.fbm(x / 55, y / 55, 0, 5);
      let h: number;
      if (env.plateau) {
        const t = smoothstep(0.38, 0.55, relief);
        h = env.base - env.amp * 0.5 + env.amp * t + 2 * (nTopo.fbm(x / 12, y / 12, 3, 2) - 0.5);
      } else {
        h = env.base + env.amp * (relief - 0.5) * 2 + 1.5 * (nTopo.fbm(x / 14, y / 14, 3, 2) - 0.5);
      }
      h -= 10 * (y / NY - 0.5); // pente régionale : le drainage converge vers le sud, peu de dépressions fermées
      if (hard) h += 18 * (hard[y * NX + x] - 0.5);
      topo[y * NX + x] = Math.max(8, Math.min(NZ - 2, h));
    }
  }
  // réseau hydrographique : écoulement sur le relief sans dépression, incision proportionnelle à la surface drainée
  let smooth = Float32Array.from(topo);
  for (let pass = 0; pass < 3; pass++) {
    const out = new Float32Array(smooth.length);
    for (let y = 0; y < NY; y++)
      for (let x = 0; x < NX; x++) {
        let sum = 0, cnt = 0;
        for (let dy = -2; dy <= 2; dy++)
          for (let dx = -2; dx <= 2; dx++) {
            const xx = x + dx, yy = y + dy;
            if (xx >= 0 && yy >= 0 && xx < NX && yy < NY) { sum += smooth[yy * NX + xx]; cnt++; }
          }
        out[y * NX + x] = sum / cnt;
      }
    smooth = out;
  }
  const hydro = hydrology(smooth, NX, NY);
  const river = new Uint8Array(NX * NY);
  const carved = Float32Array.from(topo);
  for (let c = 0; c < topo.length; c++) {
    if (hydro.acc[c] < env.riverArea) continue;
    const k = Math.log2(hydro.acc[c] / env.riverArea);
    river[c] = Math.min(255, Math.round(150 + 35 * k));
    const depth = Math.min(env.carve, env.carve * (0.35 + 0.25 * k));
    carved[c] = Math.min(carved[c], topo[c] - depth);
    const x = c % NX, y = Math.floor(c / NX);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= NX || yy >= NY) continue;
      const i = yy * NX + xx;
      carved[i] = Math.min(carved[i], topo[i] - depth * 0.45);
      if (hydro.acc[c] >= env.riverArea * 4) river[i] = Math.max(river[i], 150);
    }
  }
  // adoucit les vallées incisées
  for (let y = 0; y < NY; y++)
    for (let x = 0; x < NX; x++) {
      let sum = 0, cnt = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx >= 0 && yy >= 0 && xx < NX && yy < NY) { sum += carved[yy * NX + xx]; cnt++; }
        }
      topo[y * NX + x] = Math.max(6, 0.5 * carved[y * NX + x] + 0.5 * (sum / cnt));
    }
  // plaines d'inondation : épaisseur d'alluvions selon la proximité d'un cours d'eau important
  let flood = Float32Array.from(river, (v) => v / 255);
  for (let pass = 0; pass < 4; pass++) {
    const out = new Float32Array(flood.length);
    for (let y = 0; y < NY; y++)
      for (let x = 0; x < NX; x++) {
        let sum = 0, cnt = 0;
        for (let dy = -2; dy <= 2; dy++)
          for (let dx = -2; dx <= 2; dx++) {
            const xx = x + dx, yy = y + dy;
            if (xx >= 0 && yy >= 0 && xx < NX && yy < NY) { sum += flood[yy * NX + xx]; cnt++; }
          }
        out[y * NX + x] = sum / cnt;
      }
    flood = out;
  }
  const alluArr = Float32Array.from(flood, (f) => Math.min(4, env.allu * 7 * f));
  // végétation : base du contexte, modulée par le bruit et l'humidité près des cours d'eau
  const veg = new Uint8Array(NX * NY);
  for (let y = 0; y < NY; y++)
    for (let x = 0; x < NX; x++) {
      const c = y * NX + x;
      const v = env.veg * (0.65 + 0.7 * nWarp.fbm(x / 22, y / 22, 11, 3)) + 0.5 * flood[c] * (1 - env.veg) * env.wet;
      veg[c] = Math.round(255 * Math.max(0, Math.min(1, v)));
    }
  history.push(`Environnement : ${env.label}. Relief, réseau hydrographique incisé selon la pente, couverture végétale ${Math.round(env.veg * 100)} %, nappe à ${env.wt * CELL_M} m.`);
  history.push('Érosion : cours d\'eau issus de l\'écoulement sur le relief, alluvions dans les plaines d\'inondation.');

  // latérite : épaisseur du profil d'altération en cellules, forte sur les replats, nulle sur les pentes et dans les vallées
  const profile = new Float32Array(NX * NY);
  // propres au monde : durée d'altération (épaisseur), part du profil au-dessus de la saprolite, richesse en garniérite
  const lr = mulberry32(seed * 67 + 5), age = 0.95 + 0.55 * lr(), split = 0.35 + 0.35 * lr(), garnierite = 0.8 + 0.5 * lr();
  if (prov.id === 'laterite') for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
    const at = (dx: number, dy: number) => topo[Math.max(0, Math.min(NY - 1, y + dy)) * NX + Math.max(0, Math.min(NX - 1, x + dx))];
    const slope = Math.hypot(at(3, 0) - at(-3, 0), at(0, 3) - at(0, -3)) / 6;
    profile[y * NX + x] = 8 * age * Math.exp(-((slope / 0.35) ** 2)) * (0.6 + 0.8 * nMin.fbm(x / 26, y / 26, 21, 3)) * (1 - Math.min(1, 1.5 * flood[y * NX + x]));
  }

  const rock = new Uint8Array(NX * NY * NZ);
  const grade = [0, 1, 2, 3].map(() => new Uint8Array(NX * NY * NZ));
  const alt = new Uint8Array(NX * NY * NZ);
  const topZ = new Uint8Array(NX * NY);

  const stratIdx = (depth: number): number => {
    if (depth <= 0) return 0;
    for (let i = 0; i < tops.length; i++) if (depth < tops[i]) return i;
    return -1;
  };
  const stratAt = (depth: number): number => {
    const i = stratIdx(depth);
    return i < 0 ? prov.basement : prov.strat[i].rock;
  };
  const aureole = 7;

  for (let y = 0; y < NY; y++) {
    for (let x = 0; x < NX; x++) {
      const col = y * NX + x;
      const h = topo[col];
      const zTop = Math.floor(h);
      topZ[col] = zTop;
      const alluT = alluArr[col];
      const warp = 2 * (nWarp.value(x / 30, y / 30, 5) - 0.5);
      const fOff = fold(x, y);
      const wt = h - env.wt; // toit de la nappe

      for (let z = 0; z <= zTop; z++) {
        // inversion de la déformation : failles (récentes) puis plis
        let zz = z;
        let minFaultDist = Infinity;
        let faultAu = 0;
        for (const f of faults) {
          const along = (x - f.cx) * f.sx + (y - f.cy) * f.sy;
          const s = (x - f.cx) * f.nx + (y - f.cy) * f.ny + (z - f.cz) * f.nz - faultWiggle(f.seed, along);
          const taper = Math.max(0, 1 - (along / f.halfLen) ** 2);
          if (s > 0) zz += f.throw * taper;
          const ad = Math.abs(s);
          if (taper > 0 && ad < minFaultDist) minFaultDist = ad;
          if (taper > 0 && ad < 4) {
            const shoot = smoothstep(0.5, 0.72, nMin.fbm(x * 0.09 + f.seed, y * 0.09, z * 0.09, 2));
            faultAu = Math.max(faultAu, Math.exp(-((ad / 1.0) ** 2)) * taper * shoot);
          }
        }
        zz = zz - fOff + warp;
        let r = stratAt(S0 - zz);

        // intrusions
        let sdMin = Infinity;
        let best: Stock | null = null;
        for (const s of stocks) {
          const ex = (x - s.cx) / s.rx, ey = (y - s.cy) / s.ry, ez = (z - s.cz) / s.rz;
          let e = Math.sqrt(ex * ex + ey * ey + ez * ez);
          if (e < 2.2) {
            e += 0.22 * (nMin.fbm(x * 0.07 + s.seed, y * 0.07, z * 0.07, 3) - 0.5);
            const sd = (e - 1) * s.meanR;
            if (sd < sdMin) { sdMin = sd; best = s; }
          }
        }
        let inDike = false;
        if (!best || sdMin > 0) {
          for (const d of dikes) {
            const rx = x - d.ox, ry = y - d.oy;
            const along = rx * d.dx + ry * d.dy;
            if (along < 0 || along > d.length) continue;
            const perp = Math.abs(-rx * d.dy + ry * d.dx);
            if (perp < d.halfWidth * (1 - (along / d.length) * 0.5) && z < 55) { inDike = true; break; }
          }
        }

        const host = r;
        if (best && sdMin < 0) {
          r = sdMin > -5 && z > best.top - 22 && prov.id !== 'gemmes' && prov.id !== 'granite' ? Rock.Porphyry : Rock.Granite;
          // greisen : auréole apicale de la coupole, quartz et muscovite, porteuse d'étain-tungstène
          if (prov.id === 'granite' && sdMin > -6 && z > best.top - 10) r = Rock.Greisen;
        } else if (inDike) {
          r = prov.id === 'gemmes' || prov.id === 'granite' ? Rock.Pegmatite : Rock.Porphyry;
        } else if (best && sdMin < aureole && host !== Rock.Iron) {
          if (host === Rock.Limestone) r = prov.id === 'gemmes' ? Rock.Limestone : Rock.Skarn;
          else if (sdMin < aureole * 0.7) r = Rock.Hornfels;
        }
        const alluvial = z > h - alluT && z > 0;
        if (alluvial) r = Rock.Alluvium;

        const i = idx(x, y, z);
        rock[i] = r;
        if (pipe && Math.hypot(x - pipe.x, y - pipe.y) < pipe.r * (0.35 + 0.65 * z / NZ) && r !== Rock.Alluvium) { r = Rock.Kimberlite; rock[i] = r; }
        if (prov.id === 'gemmes') {
          // socle métamorphique : les calcaires sont devenus des marbres
          if (r === Rock.Limestone) { r = Rock.Marble; rock[i] = r; }
          // gemmes : vraies teneurs (moyennes locales) ; la carotte d'un forage ne les mesure presque pas (voir drill.ts)
          const n = nMin.fbm(x * 0.12, y * 0.12, z * 0.12, 3);
          if (r === Rock.Kimberlite) grade[0][i] = Math.round(255 * Math.min(1, pipe!.rich * (0.6 + 0.8 * n)));
          if (r === Rock.Marble && best && sdMin < aureole * 1.6) grade[1][i] = Math.round(255 * 0.5 * smoothstep(0.45, 0.75, n));
          if (r === Rock.CarbShale && minFaultDist < 4) grade[2][i] = Math.round(255 * 0.7 * (1 - minFaultDist / 4) * smoothstep(0.35, 0.7, n));
          if (r === Rock.Pegmatite) grade[3][i] = Math.round(255 * (0.15 + 0.5 * smoothstep(0.4, 0.8, n)));
          alt[i] = Alt.None;
          continue;
        }
        if (prov.id === 'carriere') {
          // qualité des produits de carrière : roche, fracturation près des failles, altération de surface
          const d = h - z;
          const n = nMin.fbm(x * 0.12, y * 0.12, z * 0.12, 3);
          const frac = minFaultDist < 5 ? minFaultDist / 5 : 1;
          const weath = d < 1 ? 0.45 : d < 2 ? 0.85 : 1;
          const hard = r === Rock.Granite ? 0.95 : r === Rock.Limestone ? 0.8 : r === Rock.Sandstone ? 0.55 : r === Rock.Porphyry || r === Rock.Volcanics || r === Rock.Hornfels ? 0.9 : r === Rock.Schist ? 0.45 : 0.1;
          if (r === Rock.Alluvium) grade[1][i] = Math.round(255 * (0.55 + 0.4 * n));
          else {
            grade[0][i] = Math.round(255 * Math.min(1, hard * frac * weath * (0.82 + 0.25 * n)));
            if ((r === Rock.Limestone || r === Rock.Granite) && minFaultDist > 12 && d >= 2 && n > 0.55) grade[2][i] = Math.round(255 * (0.08 + 0.3 * smoothstep(0.55, 0.75, n)));
            if (r === Rock.Limestone) {
              const marl = Math.max(0, 1 - Math.abs(nWarp.value(x / 25, y / 25, z / 6) - 0.5) * 4);
              grade[3][i] = Math.round(255 * Math.min(0.98, 0.84 + 0.14 * n - 0.15 * marl));
            }
          }
          alt[i] = Alt.None;
          continue;
        }
        if (prov.id === 'granite') {
          // lithium : pegmatites zonées, étain-tungstène : greisen apical et skarn à scheelite, uranium : filons et épisyénites le long des failles
          const n = nMin.fbm(x * 0.12, y * 0.12, z * 0.12, 3);
          let li = 0, sn = 0, ta = 0;
          if (r === Rock.Pegmatite) {
            li = 0.35 + 0.55 * n;
            ta = li * (0.45 + 0.4 * nMin.value(x * 0.2, y * 0.2, z * 0.2 + 70));
          }
          if (r === Rock.Greisen) sn = 0.55 + 0.4 * n;
          if (best && sdMin > -14 && sdMin < 10) sn = Math.max(sn, 0.5 * Math.exp(-(((sdMin + 2) / 7) ** 2)) * n);
          if (r === Rock.Skarn) sn = Math.max(sn, 0.5 * smoothstep(0.4, 0.7, n));
          let u = 0;
          if (faultAu > 0 && (r === Rock.Granite || r === Rock.Greisen)) {
            r = Rock.Episyenite; rock[i] = r;
            u = faultAu * (0.55 + 0.5 * nMin.value(x * 0.2, y * 0.2, z * 0.2 + 140));
          }
          grade[0][i] = Math.min(255, Math.round(li * 255));
          grade[1][i] = Math.min(255, Math.round(sn * 255));
          grade[2][i] = Math.min(255, Math.round(u * 255));
          grade[3][i] = Math.min(255, Math.round(ta * 255));
          alt[i] = Alt.None;
          continue;
        }
        if (prov.id === 'laterite') {
          alt[i] = Alt.None;
          if (r !== Rock.Peridotite) continue;
          // teneurs en unités réelles : Ni %, Co %, Sc g/t, Fe %
          const d = h - z, crack = minFaultDist < 5 ? 1 - minFaultDist / 5 : 0;
          const T = profile[col] > 1.5 ? profile[col] * (1 + 0.3 * crack) : 0;
          const n = nMin.fbm(x * 0.045, y * 0.045, z * 0.08, 3), n2 = nMin.value(x * 0.1, y * 0.1, z * 0.2 + 90);
          let ni = 0.22 + 0.08 * n, co = 0.01, sc = 8, fe = 6;
          if (d < T) {
            const u = d / T;
            if (u < 0.15 && T > 3) { r = Rock.Ferricrete; ni = 0.4 + 0.3 * n; co = 0.02; sc = 50; fe = 50 + 5 * n2; }
            else if (u < split) {
              r = Rock.Limonite; const low = smoothstep(0.15, split, u);
              ni = 1.0 + 0.5 * low + 0.4 * (n - 0.5); co = 0.05 + 0.12 * low * (0.5 + n2); sc = 60 + 40 * n2; fe = 48 - 6 * low + 4 * n2;
            } else {
              r = Rock.Saprolite; const deep = (u - split) / (1 - split);
              ni = 1.3 + 2.1 * garnierite * smoothstep(0.35, 0.65, n) * (1 - 0.5 * deep) + 0.7 * crack; co = 0.03; sc = 18; fe = 19 - 9 * deep + 3 * n2;
            }
            rock[i] = r;
          }
          [ni, co, sc, fe].forEach((v, s) => { grade[s][i] = Math.min(255, Math.round(255 * v / prov.commodities[s].factor)); });
          continue;
        }
        if (prov.id === 'vms') {
          if (r === Rock.Alluvium) continue;
          // distance au contact entre les laves (dessous) et les schistes noirs (dessus), en cellules, positive vers le haut
          const up = tops[VMS_FOOTWALL - 1] - (S0 - zz);
          // teneurs en unités réelles : Cu %, Au g/t, Zn + Pb %, Ag g/t
          let cu = 0, au = 0, pz = 0, ag = 0, a: number = Alt.None;
          if (r === Rock.CarbShale && nSedex.fbm(x / 26, y / 26, 9, 3) > 0.54) a = Alt.Graphitic;
          for (const l of lenses) {
            const dx = x - l.x, dy = y - l.y, c = Math.cos(l.az), s = Math.sin(l.az);
            const d = Math.hypot((dx * c + dy * s) / l.stretch, -dx * s + dy * c) / l.r;
            if (d > 1.6) continue;
            const n = 0.55 + 0.9 * nMin.fbm(x * 0.12, y * 0.12, z * 0.12, 3);
            const roof = l.thick * Math.sqrt(Math.max(0, 1 - d * d));
            if (up >= 0 && up < roof) {
              const cool = Math.max(up / l.thick, d); // 0 au débouché du conduit, 1 au sommet et en bordure
              cu = 3.4 * (1 - 0.85 * cool) * n; pz = (1 + 10 * cool) * n; au = (0.7 + 1.5 * cool) * n; ag = (15 + 85 * cool) * n;
              r = Rock.MassiveSulfide; rock[i] = r; a = Alt.None;
            } else if (up < 0 && r === Rock.Volcanics) {
              const pipe = d / (0.6 - 0.02 * -up), depth = Math.exp(up / 7);
              if (-up < 18 && pipe < 1) { cu = 1.7 * depth * (1 - 0.6 * pipe) * n; au = 0.3 * depth * n; pz = 0.4 * depth * n; ag = 5 * depth; a = Alt.Chloritic; }
              else if (-up < 14 && pipe < 1.9) a = Alt.Phyllic;
            }
          }
          if (cu + pz > 0.5) {
            // au-dessus de la nappe : zinc et cuivre lessivés, or resté dans le chapeau de fer ; juste dessous, cuivre enrichi
            if (z > wt) { cu *= 0.35; pz *= 0.3; au *= 1.4; a = Alt.Oxidized; }
            else if (z > wt - 3) cu *= 1.5;
          }
          [cu, au, pz, ag].forEach((v, s) => { grade[s][i] = Math.min(255, Math.round(255 * v / prov.commodities[s].factor)); });
          alt[i] = a;
          continue;
        }
        if (r === Rock.Alluvium) continue;

        // ---- teneurs ----
        let cu = 0, au = 0, pz = 0, fe = 0;
        if (best && sdMin > -14 && sdMin < 22) {
          const shell = Math.exp(-(((sdMin + 2) / 7) ** 2));
          const roof = Math.exp(-Math.max(0, best.top - z) / best.mineralDepth);
          const n1 = 0.5 + 0.5 * nMin.fbm(x * 0.15, y * 0.15, z * 0.15, 3);
          cu += 0.95 * shell * roof * n1;
          au += 0.3 * shell * roof * (0.4 + 0.6 * nMin.value(x * 0.2, y * 0.2, z * 0.2));
        }
        if (r === Rock.Skarn) {
          const n2 = nMin.fbm(x * 0.12, y * 0.12, z * 0.12 + 50, 3);
          cu += 0.6 * smoothstep(0.35, 0.6, n2);
          pz += 0.55 * smoothstep(0.4, 0.65, 1 - n2);
          if (prov.id === 'arc') fe += 0.78 * smoothstep(0.45, 0.68, nMin.fbm(x * 0.1, y * 0.1, z * 0.1 + 200, 3));
        }
        if (prov.id === 'layered') {
          // slots : 0 nickel (var cu), 1 platinoïdes (var au), 2 cuivre (var pz), 3 chromite (var fe)
          const dep = S0 - zz;
          const ui = stratIdx(dep);
          if (ui >= 0) {
            const dTop = dep - (ui > 0 ? tops[ui - 1] : 0);
            const dFloor = tops[tops.length - 1] - dep;
            const lat = 0.6 + 0.4 * nMin.fbm(x / 40, y / 40, 5, 2);
            if (ui === 2 && dTop < 1.5) { au += 0.34 * lat * (1 - dTop / 2); pz += 0.12 * lat; cu += 0.07 * lat; }
            if (ui === 3) { fe += 0.84 + 0.12 * nMin.value(x * 0.1, y * 0.1, z * 0.3); au += 0.1 * lat; }
            if ((ui === 4 || ui === 5) && dFloor < 8) {
              const pod = smoothstep(0.5, 0.72, nMin.fbm(x / 16, y / 16, 3, 3)) * Math.exp(-Math.max(0, dFloor) / 3.5);
              cu += 0.85 * pod; pz += 0.5 * pod; au += 0.18 * pod;
            }
            if (ui === 5) cu += 0.08 + 0.05 * nMin.value(x * 0.2, y * 0.2, z * 0.2);
          }
        }
        if (faultAu > 0 && ROCK_INFO[r].competent) {
          if (prov.id === 'arc') {
            // épithermal : veines peu profondes dans les volcanites et porphyres
            if ((r === Rock.Volcanics || r === Rock.Porphyry) && h - z < 18) au += 0.85 * faultAu * (1 - (h - z) / 22);
          } else au += 0.6 * faultAu;
        }
        if (r === Rock.CarbShale) {
          let m = smoothstep(0.5, 0.65, nSedex.fbm(x / 28, y / 28, 0, 3));
          if (minFaultDist < 10) m = Math.max(m, 0.6 * (1 - minFaultDist / 10));
          pz += 0.85 * m * (0.7 + 0.3 * nMin.value(x * 0.2, y * 0.2, z * 0.2));
        }
        if (r === Rock.Iron) {
          fe += 0.7 + 0.25 * nMin.fbm(x * 0.1, y * 0.1, z * 0.1 + 99, 3);
          // enrichissement supergène : lessivage de la silice près de la surface
          const depthBelow = h - z;
          if (depthBelow < 14) fe = Math.min(0.97, fe + 0.22 * (1 - depthBelow / 14));
        }

        // altération hydrothermale zonée (système porphyrique et épithermal) ; contamination basale (intrusion litée)
        let a: number = Alt.None;
        if (prov.id !== 'layered') {
          if (best && sdMin > -12 && sdMin < 20 && z > best.top - 34) {
            if (sdMin < -1) a = Alt.Potassic;
            else if (sdMin < 6) a = Alt.Phyllic;
            else if (sdMin < 18) a = Alt.Propylitic;
          }
          if (prov.id === 'arc' && minFaultDist < 2.5 && h - z < 16 && (r === Rock.Volcanics || r === Rock.Porphyry || r === Rock.Sandstone)) a = Alt.AdvArgillic;
        } else {
          const ui = stratIdx(S0 - zz);
          if ((ui === 4 || ui === 5) && tops[tops.length - 1] - (S0 - zz) < 3) a = Alt.Contaminated;
        }
        // chapeau de fer : sulfures oxydés au-dessus de la nappe
        if (z > wt && (cu > 0.08 || pz > 0.08) && r !== Rock.Iron) a = Alt.Oxidized;
        alt[i] = a;

        // oxydation et enrichissement supergène du cuivre
        if (cu > 0 && prov.id !== 'layered') {
          if (z > wt) cu *= 0.35;
          else if (z > wt - 5) cu *= 1.7;
        }
        grade[0][i] = Math.min(255, Math.round(cu * 255));
        grade[1][i] = Math.min(255, Math.round(au * 255));
        grade[2][i] = Math.min(255, Math.round(pz * 255));
        grade[3][i] = Math.min(255, Math.round(fe * 255));
      }
    }
  }

  if (prov.placers) addPlacers(rock, grade, topZ, nMin, hydro);
  if (prov.id === 'vms') history.push('Oxydation : là où un amas affleure, il forme un chapeau de fer rouille, appauvri en zinc et en cuivre, où l\'or est resté.');
  else if (prov.id !== 'laterite') history.push('Altération supergène du fer près de la surface et placers d\'or dans les alluvions en aval des failles minéralisées.');
  // profondeur stratigraphique continue : même inversion de la déformation que pour les roches
  const stratDepth = (x: number, y: number, z: number) => {
    let zz = z;
    for (const f of faults) {
      const along = (x - f.cx) * f.sx + (y - f.cy) * f.sy;
      const sd = (x - f.cx) * f.nx + (y - f.cy) * f.ny + (z - f.cz) * f.nz - faultWiggle(f.seed, along);
      if (sd > 0) zz += f.throw * Math.max(0, 1 - (along / f.halfLen) ** 2);
    }
    return S0 - (zz - fold(x, y) + 2 * (nWarp.value(x / 30, y / 30, 5) - 0.5));
  };
  const layered = new Set(prov.strat.map((u) => u.rock));
  if (prov.id === 'gemmes') layered.add(Rock.Marble);
  if (prov.id === 'vms') layered.add(Rock.MassiveSulfide);
  const bedding = (x: number, y: number, z: number) => {
    const r = rock[idx(x, y, Math.max(0, Math.min(NZ - 1, z)))];
    if (!layered.has(r)) return null;
    const gx = (stratDepth(x + 1, y, z) - stratDepth(x - 1, y, z)) / 2;
    const gy = (stratDepth(x, y + 1, z) - stratDepth(x, y - 1, z)) / 2;
    const gz = (stratDepth(x, y, z + 1) - stratDepth(x, y, z - 1)) / 2;
    const n = Math.hypot(gx, gy, gz) || 1;
    const dip = Math.round((Math.acos(Math.min(1, Math.abs(gz) / n)) * 180) / Math.PI);
    // en descendant le pendage, à altitude constante, on rencontre des couches plus jeunes : la profondeur diminue
    const dipDir = Math.round(azimuthOf(-gx, -gy));
    return { strike: (dipDir + 270) % 180, dip, dipDir };
  };
  const faultPlanes = faults.map((f) => ({ cx: f.cx, cy: f.cy, cz: f.cz, nx: f.nx, ny: f.ny, nz: f.nz, sx: f.sx, sy: f.sy, halfLen: f.halfLen, seed: f.seed }));
  return { seed, nx: NX, ny: NY, nz: NZ, rock, grade, alt, topZ, history, env, veg, river, province: prov, structures, faultPlanes, bedding, lenses: lenses.length ? lenses : undefined };
}

/** Utilitaire pour les tests et l'interface : tire une graine aléatoire. */
export const randomSeed = () => 1 + Math.floor(Math.random() * 99999);
