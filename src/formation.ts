import { M, INK as ink } from './litho';
/**
 * Séquence animée et schématique de la formation d'un gisement, par type de province.
 * Ce n'est pas une coupe du monde en cours : c'est un schéma de principe, dit comme tel au joueur.
 */
type Draw = (g: CanvasRenderingContext2D, W: number, H: number, t: number) => void;
interface Step { title: string; text: string; draw: Draw; labels?: Label[] }

const C = {
  sky: '#e4f0f8', basement: '#c4b2d6', sand: '#f3d98a', shale: '#bfb3a5', lime: '#a9cbe6', volc: '#a6cf8e',
  granite: '#f4a9a9', magma: '#e8572a', pot: '#d97be0', phy: '#f2f2a0', pro: '#7fbf7f', skarn: '#b0603a',
  ox: '#c8641e', water: '#4f95d6', gabbro: '#7fa078', pyx: '#5fb3a8', chr: '#222222', anor: '#f1f1ec', perid: '#9db84a',
};

/** Figurés lithologiques : couleur conventionnelle + motif, comme sur une coupe de manuel. */
const ROCK: Record<string, [string, string]> = {
  [C.basement]: ['Socle (schistes anciens)', 'ondes'], [C.sand]: ['Grès', 'points'], [C.shale]: ['Argilite', 'tirets'],
  [C.lime]: ['Calcaire', 'brique'], [C.volc]: ['Volcanites', 'v'], [C.granite]: ['Granite', 'croix'], [C.magma]: ['Magma', 'aucun'],
  [C.gabbro]: ['Gabbro', 'xx'], [C.pyx]: ['Pyroxénite', 'hachures'], [C.chr]: ['Chromitite', 'aucun'], [C.anor]: ['Anorthosite', 'points'],
  [C.perid]: ['Péridotite', 'ronds'], [C.skarn]: ['Skarn', 'xx'], [C.ox]: ['Zone oxydée', 'aucun'],
  '#dfe8ef': ['Marbre', 'brique'], '#55585a': ['Schiste noir', 'tirets'], '#d6c896': ['Alluvions (sables, graviers)', 'galets'],
  '#7a3426': ['Cuirasse ferrugineuse', 'galets'], '#d68034': ['Limonite', 'points'], '#c4c86e': ['Saprolite', 'ronds'],
  '#466e5a': ['Kimberlite', 'breche'], '#b09a70': ['Conglomérat', 'galets'], '#c8b432': ['Amas sulfuré (zinc)', 'hachures'], '#d2783c': ['Amas sulfuré (cuivre)', 'hachures'],
  '#5a7a4a': ['Volcanites anciennes', 'v'], '#6b5a3a': ['Terre végétale, découverte', 'points'], '#8fbfe6': ['Mer', 'aucun'], '#b8474a': ['Bande de fer (hématite)', 'aucun'], '#c9c3b6': ['Bande de silice (chert)', 'aucun'],
};
const patCache = new Map<string, HTMLCanvasElement>();
function tile(col: string): HTMLCanvasElement {
  let c = patCache.get(col);
  if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = 24;
  const g = c.getContext('2d')!;
  g.fillStyle = col; g.fillRect(0, 0, 24, 24);
  g.strokeStyle = ink; g.fillStyle = ink; g.lineWidth = 1;
  M[ROCK[col]?.[1] ?? 'aucun'](g, 24);
  patCache.set(col, c);
  return c;
}
let used: string[] = [];
/** Remplit avec le figuré de la roche si elle est connue (et l'inscrit dans la légende), sinon avec la couleur. */
function paint(g: CanvasRenderingContext2D, col: string) {
  if (ROCK[col]) { g.fillStyle = g.createPattern(tile(col), 'repeat')!; if (!used.includes(col)) used.push(col); }
  else g.fillStyle = col;
}
function reg(col: string) { if (ROCK[col] && !used.includes(col)) used.push(col); }
function outline(g: CanvasRenderingContext2D) { g.strokeStyle = 'rgba(30,25,25,0.8)'; g.lineWidth = 1; g.stroke(); }

/** Étiquette avec ligne de rappel. Coordonnées en fractions du canvas ; le texte se place vers l'extérieur. */
type Label = [string, number, number];
function drawLabels(g: CanvasRenderingContext2D, W: number, H: number, list: Label[], a: number) {
  if (!list.length || a <= 0) return;
  g.save(); g.globalAlpha = a;
  const fs = Math.round(H * 0.042);
  g.font = `600 ${fs}px system-ui`;
  const boxes: [number, number, number, number][] = [];
  const hit = (b: [number, number, number, number]) => boxes.some((o) => b[0] < o[0] + o[2] && o[0] < b[0] + b[2] && b[1] < o[1] + o[3] && o[1] < b[1] + b[3]);
  list.forEach(([txt, fx, fy]) => {
    const x = fx * W, y = fy * H;
    const tw = g.measureText(txt).width, bh = fs * 1.3;
    const dx = W * 0.06, dy = H * 0.08;
    const cands: [number, number][] = [];
    for (const k of [1, 1.8, 2.6]) for (const [sx, sy] of [[fx < 0.5 ? 1 : -1, -1], [fx < 0.5 ? 1 : -1, 1], [fx < 0.5 ? -1 : 1, -1], [fx < 0.5 ? -1 : 1, 1]])
      cands.push([sx > 0 ? x + dx : x - dx - tw, y + sy * dy * k]);
    let best = cands[0];
    for (const [cx, cy] of cands) {
      const lx = Math.max(4, Math.min(W - tw - 4, cx)), ly = Math.max(fs + 2, Math.min(H - 6, cy));
      if (!hit([lx - 3, ly - fs, tw + 6, bh])) { best = [lx, ly]; break; }
    }
    const lx = Math.max(4, Math.min(W - tw - 4, best[0])), ly = Math.max(fs + 2, Math.min(H - 6, best[1]));
    boxes.push([lx - 3, ly - fs, tw + 6, bh]);
    const ex = lx + tw / 2 < x ? lx + tw + 2 : lx - 2;
    g.strokeStyle = '#222'; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ly - fs * 0.35); g.stroke();
    g.fillStyle = '#222'; g.beginPath(); g.arc(x, y, 2.5, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.88)'; g.fillRect(lx - 3, ly - fs, tw + 6, bh);
    g.fillStyle = '#1b1b1b'; g.fillText(txt, lx, ly);
  });
  g.restore();
}
function legendHtml(): string {
  return used.map((c) => `<span class="lg"><img src="${tile(c).toDataURL()}" alt="">${ROCK[c][0]}</span>`).join('');
}

const ease = (t: number) => t * t * (3 - 2 * t);
const clamp = (t: number) => Math.max(0, Math.min(1, t));

/** Couches horizontales empilées depuis le bas jusqu'à une fraction t de leur épaisseur. */
function layers(g: CanvasRenderingContext2D, W: number, H: number, list: [string, number][], t: number, tilt = 0) {
  let base = H;
  list.forEach(([col, th], i) => {
    const f = clamp(t * list.length - i);
    if (f <= 0) return;
    const h = th * H * f;
    paint(g, col);
    g.beginPath();
    g.moveTo(0, base + tilt * W * 0.5); g.lineTo(W, base - tilt * W * 0.5);
    g.lineTo(W, base - h - tilt * W * 0.5); g.lineTo(0, base - h + tilt * W * 0.5); g.closePath(); g.fill(); outline(g);
    base -= th * H;
  });
}

function sky(g: CanvasRenderingContext2D, W: number, H: number) { g.fillStyle = C.sky; g.fillRect(0, 0, W, H); }

const ARC_STACK: [string, number][] = [[C.basement, 0.25], [C.lime, 0.15], [C.shale, 0.12], [C.sand, 0.1], [C.volc, 0.16]];

function pluton(g: CanvasRenderingContext2D, W: number, H: number, t: number, col = C.granite) {
  const top = H - ease(t) * H * 0.62;
  paint(g, col);
  g.beginPath();
  g.moveTo(W * 0.36, H); g.bezierCurveTo(W * 0.36, top + 40, W * 0.42, top, W * 0.5, top);
  g.bezierCurveTo(W * 0.58, top, W * 0.64, top + 40, W * 0.64, H); g.closePath(); g.fill(); outline(g);
  if (t < 1) { // magma encore liquide : bulles qui montent et bordure chaude
    g.strokeStyle = `rgba(232,87,42,${0.5 + 0.4 * Math.sin(t * 20)})`; g.lineWidth = 3; g.stroke(); g.lineWidth = 1;
    g.fillStyle = '#e8572a';
    for (let k = 0; k < 10; k++) { const ph = (t * 4 + k / 10) % 1; g.beginPath(); g.arc(W * (0.42 + 0.16 * ((k * 0.37) % 1)), H - ph * (H - top - 10), 3, 0, 7); g.fill(); }
  }
}

function halos(g: CanvasRenderingContext2D, W: number, H: number, t: number) {
  const cx = W * 0.5;
  g.save(); g.beginPath(); g.rect(0, H * 0.22, W, H); g.clip(); // rien au-dessus de la surface du sol
  // propylitique (large, verticale), potassique (cœur sur la coupole), phyllique en coiffe qui recoupe le haut du cœur
  ([[C.pro, 0.27, 0.36, 0.5], [C.pot, 0.11, 0.17, 0.5], [C.phy, 0.15, 0.1, 0.36]] as [string, number, number, number][]).forEach(([col, rx, ry, cy], i) => {
    const f = ease(clamp(t * 1.4 - i * 0.2));
    if (f <= 0) return;
    g.globalAlpha = 0.6; paint(g, col);
    g.beginPath();
    // contour irrégulier
    for (let k = 0; k <= 40; k++) { const a = k / 40 * Math.PI * 2, r = 1 + 0.08 * Math.sin(a * 5 + i) + 0.05 * Math.sin(a * 9); const x = cx + Math.cos(a) * rx * W * f * r, y = H * cy + Math.sin(a) * ry * H * 1.6 * f * r; k ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.closePath(); g.fill(); g.globalAlpha = 1; outline(g);
  });
  g.restore();
  // skarn : liseré dans le calcaire, collé au contact du pluton
  const fs = clamp(t * 1.5 - 0.6);
  if (fs > 0) {
    paint(g, C.skarn);
    for (const sd of [-1, 1]) {
      const x0 = cx + sd * W * 0.135;
      g.beginPath(); g.moveTo(x0, H * 0.6);
      for (let k = 0; k <= 6; k++) g.lineTo(x0 + sd * W * (0.035 + 0.02 * Math.sin(k * 2.1)) * fs, H * (0.6 + k * 0.025));
      g.lineTo(x0 + sd * W * 0.01, H * 0.75); g.closePath(); g.fill(); outline(g);
    }
  }
  g.fillStyle = '#ffffffcc';
  for (let k = 0; k < 14; k++) {
    const ph = (t * 3 + k / 14) % 1;
    g.beginPath(); g.arc(cx + Math.sin(k * 7.3) * W * 0.06, H * 0.7 - ph * H * 0.4, 2, 0, Math.PI * 2); g.fill();
  }
}

function fault(g: CanvasRenderingContext2D, W: number, H: number, t: number) {
  const f = ease(t);
  g.strokeStyle = '#111'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(W * 0.8, H); g.lineTo(W * 0.8 - (H * 0.9) * 0.35 * f, H - H * 0.9 * f); g.stroke(); g.lineWidth = 1;
  if (t > 0.6) { paint(g, '#ffeb3c'); for (let k = 0; k < 5; k++) { const y = H * 0.25 + k * H * 0.1; g.fillRect(W * 0.8 - (H - y) * 0.35 - 3, y, 6, 6); } }
}

function erosion(g: CanvasRenderingContext2D, W: number, H: number, t: number, level: number) {
  const cut = H * (0.08 + ease(t) * level);
  g.fillStyle = C.sky; g.fillRect(0, 0, W, cut);
  g.strokeStyle = '#3a5a2a'; g.lineWidth = 3; g.beginPath();
  for (let x = 0; x <= W; x += 8) { const y = cut + Math.sin(x / 40) * 4; x ? g.lineTo(x, y) : g.moveTo(x, y); }
  g.stroke(); g.lineWidth = 1;
  if (t < 1) { g.fillStyle = '#8a7a5a'; for (let k = 0; k < 18; k++) { const ph = (t * 5 + k / 18) % 1; g.beginPath(); g.arc(W * ((k * 0.13) % 1) + ph * 40, cut - 6 - Math.sin(ph * Math.PI) * 20, 2, 0, 7); g.fill(); } }
}

function waterTable(g: CanvasRenderingContext2D, W: number, H: number, t: number, top: number) {
  const f = ease(t);
  const y = H * (top + 0.12);
  g.globalAlpha = 0.6 * f; paint(g, C.ox); g.fillRect(W * 0.38, H * top, W * 0.24, y - H * top); g.globalAlpha = 1;
  g.strokeStyle = C.water; g.setLineDash([6, 4]); g.lineWidth = 2; g.beginPath(); g.moveTo(0, y); g.lineTo(W * f, y); g.stroke(); g.setLineDash([]); g.lineWidth = 1;
  if (t > 0.5) { paint(g, '#ff8c28'); g.fillRect(W * 0.4, y, W * 0.2, 6); }
}

const ARC: Step[] = [
  { title: '1. Dépôt des couches', text: 'Sur un socle ancien se déposent calcaire, argilite, grès, puis des volcanites crachées par l\'arc. Chaque couche est horizontale au départ.', draw: (g, W, H, t) => { sky(g, W, H); layers(g, W, H, ARC_STACK, t); } },
  { title: '2. Intrusion du pluton', text: 'Un magma issu de la subduction monte et cristallise en granite et porphyre, à 2 à 4 km sous la surface de l\'époque.', draw: (g, W, H, t) => { sky(g, W, H); layers(g, W, H, ARC_STACK, 1); pluton(g, W, H, t); } },
  { title: '3. Fluides et altération', text: 'En refroidissant, le magma libère des fluides chauds chargés de métaux. Ils fracturent le toit du pluton et altèrent la roche : potassique au cœur, sur la coupole ; phyllique en coiffe, qui recoupe le haut du cœur ; propylitique sur une large enveloppe. Au contact du calcaire, un skarn se forme.', draw: (g, W, H, t) => { sky(g, W, H); layers(g, W, H, ARC_STACK, 1); pluton(g, W, H, 1); halos(g, W, H, t); } },
  { title: '4. Failles et veines', text: 'Une faille draine les fluides vers le haut : l\'or épithermal se dépose dans les veines, près de la surface de l\'époque.', draw: (g, W, H, t) => { sky(g, W, H); layers(g, W, H, ARC_STACK, 1); pluton(g, W, H, 1); halos(g, W, H, 1); fault(g, W, H, t); } },
  { title: '5. Érosion', text: 'Des millions d\'années d\'érosion enlèvent le haut du système. Ce qui affleure aujourd\'hui dépend de la profondeur de cette coupe : trop d\'érosion, et le gisement a disparu.', draw: (g, W, H, t) => { sky(g, W, H); layers(g, W, H, ARC_STACK, 1); pluton(g, W, H, 1); halos(g, W, H, 1); fault(g, W, H, 1); erosion(g, W, H, t, 0.22); } },
  { title: '6. Oxydation et enrichissement', text: 'Au-dessus de la nappe, l\'eau de pluie oxyde les sulfures et lessive le cuivre (chapeau de fer). Juste sous la nappe, le cuivre se redépose : c\'est l\'enrichissement supergène, souvent la partie la plus riche.', draw: (g, W, H, t) => { sky(g, W, H); layers(g, W, H, ARC_STACK, 1); pluton(g, W, H, 1); halos(g, W, H, 1); fault(g, W, H, 1); erosion(g, W, H, 1, 0.22); waterTable(g, W, H, t, 0.32); } },
];

const LAY_STACK: [string, number][] = [[C.perid, 0.1], [C.pyx, 0.08], [C.chr, 0.02], [C.gabbro, 0.12], [C.anor, 0.08], [C.gabbro, 0.1]];

function chamber(g: CanvasRenderingContext2D, W: number, H: number, fill: number, tilt: number) {
  g.save();
  g.beginPath(); g.ellipse(W * 0.5, H * 0.62, W * 0.42, H * 0.3, -tilt * 0.6, 0, Math.PI * 2); g.clip();
  paint(g, C.magma); g.fillRect(0, 0, W, H);
  layers(g, W, H * 0.92, LAY_STACK, fill, tilt);
  g.restore();
}

const LAYERED: Step[] = [
  { title: '1. Un socle ancien', text: 'Des schistes anciens forment la croûte. Un magma mafique venu du manteau va s\'y loger.', draw: (g, W, H, t) => { sky(g, W, H); paint(g, C.basement); g.fillRect(0, H * (1 - 0.8 * ease(t)), W, H); } },
  { title: '2. Remplissage de la chambre', text: 'Le magma, très chaud et pauvre en silice, remplit une vaste chambre horizontale.', draw: (g, W, H, t) => { sky(g, W, H); paint(g, C.basement); g.fillRect(0, H * 0.2, W, H); g.globalAlpha = ease(t); chamber(g, W, H, 0, 0); g.globalAlpha = 1; } },
  { title: '3. Cristallisation en couches', text: 'Les cristaux lourds (olivine, pyroxène, chromite) tombent au fond et s\'empilent : ce sont des cumulats. Une fine couche de chromitite et un récif à platinoïdes se forment à des niveaux précis. C\'est le modèle classique : on sait aujourd\'hui qu\'une partie des cristaux se forme aussi sur place, au plancher de la chambre.', draw: (g, W, H, t) => { sky(g, W, H); paint(g, C.basement); g.fillRect(0, H * 0.2, W, H); chamber(g, W, H, t, 0); } },
  { title: '4. Sulfures au contact de base', text: 'Là où le magma a assimilé des sédiments soufrés du socle, des gouttes de sulfures riches en nickel et cuivre coulent au fond de la chambre.', draw: (g, W, H, t) => { sky(g, W, H); paint(g, C.basement); g.fillRect(0, H * 0.2, W, H); chamber(g, W, H, 1, 0); paint(g, '#3cdc8c'); for (let k = 0; k < 10; k++) { const x = W * (0.2 + k * 0.06), y = H * 0.55 + ease(t) * H * 0.33; g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill(); } } },
  { title: '5. Basculement et érosion', text: 'Les mouvements tectoniques basculent l\'intrusion, puis l\'érosion la recoupe : chaque couche affleure en bande. En suivant le pendage, la même couche s\'enfonce.', draw: (g, W, H, t) => { sky(g, W, H); paint(g, C.basement); g.fillRect(0, H * 0.2, W, H); chamber(g, W, H, 1, 0.35 * ease(t)); erosion(g, W, H, t, 0.3); } },
];

/** Profil d'altération : la surface du plateau, et l'épaisseur de latérite qui diminue sur les versants. */
function lateriteSection(g: CanvasRenderingContext2D, W: number, H: number, grow: number, valley: number, zones: boolean) {
  sky(g, W, H);
  const plateau = (x: number) => 0.3 + 0.3 * valley * Math.exp(-(((x - 0.72) / 0.09) ** 2));
  const thick = (x: number) => grow * 0.34 * (1 - valley * Math.min(1, 1.6 * Math.exp(-(((x - 0.72) / 0.13) ** 2))));
  const band = (col: string, a: number, b: number) => {
    paint(g, col); g.beginPath();
    for (let k = 0; k <= 60; k++) { const x = k / 60, y = plateau(x) + a * thick(x); if (k) g.lineTo(x * W, y * H); else g.moveTo(0, y * H); }
    for (let k = 60; k >= 0; k--) { const x = k / 60; g.lineTo(x * W, (b > 1 ? 1 : plateau(x) + b * thick(x)) * H); }
    g.closePath(); g.fill();
  };
  band(C.perid, 1, 2);
  if (grow <= 0) return;
  if (!zones) { band('#d68034', 0, 1); return; }
  band('#7a3426', 0, 0.15); band('#d68034', 0.15, 0.5); band('#c4c86e', 0.5, 1);
}
const LATERITE: Step[] = [
  { title: '1. Une tranche de manteau en surface', text: 'Une collision pousse une nappe de péridotite, roche du manteau, par-dessus la croûte océanique et des sédiments. Elle ne contient que 0,25 % de nickel, dispersé dans l\'olivine.', draw: (g, W, H, t) => { sky(g, W, H); paint(g, C.basement); g.fillRect(0, H * 0.75, W, H); paint(g, C.volc); g.fillRect(0, H * 0.62, W, H * 0.13); paint(g, C.perid); g.fillRect(W * (1 - ease(t)), H * 0.3, W, H * 0.32); } },
  { title: '2. La pluie dissout la roche', text: 'Sous un climat chaud et humide, l\'eau de pluie s\'infiltre et dissout l\'olivine. Le magnésium et la silice partent vers les rivières. Le fer, insoluble, reste sur place et colore le sol en rouge.', draw: (g, W, H, t) => { lateriteSection(g, W, H, 0.6 * ease(t), 0, false); dots(g, C.water, 26, 0, W, H * 0.03, H * 0.26, 2.5, 3 + Math.floor(t * 8)); } },
  { title: '3. Le nickel descend et se concentre', text: 'En millions d\'années, le profil s\'épaissit : cuirasse, limonite à nickel et cobalt, saprolite. Une partie du nickel descend et se fixe dans la saprolite, en garniérite verte dans les fractures.', draw: (g, W, H, t) => { lateriteSection(g, W, H, 0.6 + 0.4 * ease(t), 0, true); dots(g, '#1fa463', Math.round(34 * ease(t)), 0, W, H * 0.49, H * 0.62, 3, 5); } },
  { title: '4. L\'érosion découpe les plateaux', text: 'Les rivières entaillent la nappe. Le profil disparaît sur les versants et dans les vallées, il reste sur les plateaux et les pentes douces. C\'est là qu\'il faut forer, avec des trous courts et serrés.', draw: (g, W, H, t) => lateriteSection(g, W, H, 1, ease(t), true) },
];

const GEM_STACK: [string, number][] = [[C.basement, 0.2], ['#dfe8ef', 0.15], ['#55585a', 0.12], ['#dfe8ef', 0.12], [C.basement, 0.15]];

function kimberlite(g: CanvasRenderingContext2D, W: number, H: number, t: number) {
  const top = H - ease(t) * H;
  paint(g, '#466e5a');
  g.beginPath(); g.moveTo(W * 0.74, H); g.lineTo(W * 0.66, Math.max(top, H * 0.27)); g.lineTo(W * 0.9, Math.max(top, H * 0.27)); g.lineTo(W * 0.78, H); g.closePath(); g.fill();
  paint(g, '#d2f0ff');
  for (let k = 0; k < 12; k++) { const y = H - ((t * 2 + k / 12) % 1) * (H - Math.max(top, H * 0.27)); g.fillRect(W * (0.72 + 0.08 * Math.sin(k * 3.1)), y, 3, 3); }
}

function pegmatites(g: CanvasRenderingContext2D, W: number, H: number, t: number) {
  g.strokeStyle = '#ffe1f0'; g.lineWidth = 4;
  [[-0.2, -0.28], [0.18, -0.3], [-0.04, -0.33]].forEach(([dx, dy]) => { g.beginPath(); g.moveTo(W * 0.4, H * 0.62); g.lineTo(W * (0.4 + dx * ease(t)), H * (0.62 + dy * ease(t))); g.stroke(); });
  g.lineWidth = 1;
}

function corundum(g: CanvasRenderingContext2D, W: number, H: number) {
  g.fillStyle = '#d0213f';
  for (let k = 0; k < 9; k++) { const x = W * (0.05 + ((k * 0.37) % 1) * 0.22), y = H * (0.68 + ((k * 0.61) % 1) * 0.1); g.beginPath(); g.moveTo(x, y - 4); g.lineTo(x + 4, y); g.lineTo(x, y + 4); g.lineTo(x - 4, y); g.fill(); }
}
function emerald(g: CanvasRenderingContext2D, W: number, H: number, t: number) {
  fault(g, W * 0.3, H, t);
  if (t > 0.5) { g.fillStyle = '#1fa463'; for (let k = 0; k < 6; k++) { const y = H * (0.54 + k * 0.018), x = W * 0.24 - (H - y) * 0.35; g.fillRect(x - 3, y, 7, 5); } }
}
function gravels(g: CanvasRenderingContext2D, W: number, H: number, t: number) {
  paint(g, '#d6c896'); g.fillRect(0, H * 0.24, W * 0.35 * ease(t), H * 0.04);
  paint(g, '#e62850'); for (let k = 0; k < 8; k++) g.fillRect(W * 0.03 * k * ease(t) + 6, H * 0.25, 3, 3);
}

const GEMS: Step[] = [
  { title: '1. Une pile sédimentaire', text: 'Argiles, calcaires et vases riches en matière organique se déposent sur un socle ancien.', draw: (g, W, H, t) => { sky(g, W, H); layers(g, W, H, [[C.basement, 0.2], [C.lime, 0.15], ['#55585a', 0.12], [C.lime, 0.12], [C.shale, 0.15]], t); } },
  { title: '2. Métamorphisme et granite', text: 'La collision de deux plaques enfouit et chauffe la pile : les argiles deviennent des schistes, les calcaires des marbres, les vases des schistes noirs. Dans les marbres impurs, pauvres en silice et riches en alumine, le métamorphisme lui-même fait cristalliser le corindon (rubis, saphir), loin de tout granite : c\'est le type Mogok, en Birmanie. Plus tard, un granite se met en place.', draw: (g, W, H, t) => { sky(g, W, H); layers(g, W, H, GEM_STACK, 1); corundum(g, W, H); pluton(g, W * 0.8, H, t); corundum(g, W, H); } },
  { title: '3. Pegmatites et émeraudes', text: 'Les derniers liquides du granite, riches en eau, en bore et en béryllium, forment des pegmatites à cristaux géants : tourmaline, béryl. L\'émeraude suit ici un autre modèle, le type colombien : des saumures de bassin très chaudes circulent le long d\'une faille dans les schistes noirs et y prennent béryllium et chrome. Aucun granite n\'intervient.', draw: (g, W, H, t) => { sky(g, W, H); layers(g, W, H, GEM_STACK, 1); corundum(g, W, H); pluton(g, W * 0.8, H, 1); pegmatites(g, W, H, t); emerald(g, W, H, t); } },
  { title: '4. La kimberlite', text: 'Bien plus tard, un magma venu de plus de 150 km de profondeur remonte en quelques heures par une cheminée étroite. Il arrache au manteau des diamants formés des milliards d\'années plus tôt.', draw: (g, W, H, t) => { sky(g, W, H); layers(g, W, H, GEM_STACK, 1); corundum(g, W, H); pluton(g, W * 0.8, H, 1); pegmatites(g, W, H, 1); kimberlite(g, W, H, t); } },
  { title: '5. Érosion et graviers', text: 'L\'érosion décape le relief. Les gemmes, dures et denses, résistent : les rivières les transportent et les concentrent dans les graviers. La kimberlite, tendre, laisse une petite dépression.', draw: (g, W, H, t) => { sky(g, W, H); layers(g, W, H, GEM_STACK, 1); corundum(g, W, H); pluton(g, W * 0.8, H, 1); pegmatites(g, W, H, 1); kimberlite(g, W, H, 1); erosion(g, W, H, t, 0.15); gravels(g, W, H, t); } },
];

const QUARRY: Step[] = [
  { title: '1. Un socle granitique', text: 'Un vieux granite, arasé par l\'érosion, forme une surface plane.', draw: (g, W, H, t) => { sky(g, W, H); paint(g, C.granite); g.fillRect(0, H * (1 - 0.3 * ease(t)), W, H); } },
  { title: '2. Une mer peu profonde', text: 'La mer recouvre le socle. Sables, vases, puis coquilles et boues carbonatées s\'accumulent : grès, argilite, puis calcaire épais.', draw: (g, W, H, t) => { sky(g, W, H); paint(g, C.granite); g.fillRect(0, H * 0.7, W, H); layers(g, W, H * 0.7, [[C.sand, 0.15], [C.lime, 0.25], [C.shale, 0.08], [C.lime, 0.35]], t); } },
  { title: '3. Failles', text: 'Des failles cassent le plateau. Près d\'elles, la roche est broyée et fracturée : elle fera un mauvais granulat et aucune pierre de taille.', draw: (g, W, H, t) => { sky(g, W, H); paint(g, C.granite); g.fillRect(0, H * 0.7, W, H); layers(g, W, H * 0.7, [[C.sand, 0.15], [C.lime, 0.25], [C.shale, 0.08], [C.lime, 0.35]], 1); fault(g, W, H, t); } },
  { title: '4. La vallée', text: 'Une rivière entaille le plateau et dépose sables et graviers au fond de sa vallée. En surface, la roche s\'altère sur quelques mètres : il faudra la décaper.', draw: (g, W, H, t) => { sky(g, W, H); paint(g, C.granite); g.fillRect(0, H * 0.7, W, H); layers(g, W, H * 0.7, [[C.sand, 0.15], [C.lime, 0.25], [C.shale, 0.08], [C.lime, 0.35]], 1); fault(g, W, H, 1); g.fillStyle = C.sky; g.beginPath(); g.moveTo(W * 0.3, H * 0.13); g.lineTo(W * 0.4, H * (0.13 + 0.25 * ease(t))); g.lineTo(W * 0.55, H * (0.13 + 0.25 * ease(t))); g.lineTo(W * 0.65, H * 0.13); g.fill(); paint(g, '#d6c896'); g.fillRect(W * 0.4, H * (0.13 + 0.25 * ease(t)) - 8, W * 0.15, 8); } },
];


// ---------- Autres types de gisements ----------

function sea(g: CanvasRenderingContext2D, W: number, H: number, level: number) { paint(g, '#8fbfe6'); g.fillRect(0, H * 0.08, W, H * (level - 0.08)); }
function dots(g: CanvasRenderingContext2D, col: string, n: number, x0: number, x1: number, y0: number, y1: number, r = 2, seed = 1) {
  paint(g, col);
  for (let k = 0; k < n; k++) { const a = Math.sin(k * 12.9898 + seed) * 43758.5453, b = Math.sin(k * 78.233 + seed) * 12543.13; g.beginPath(); g.arc(x0 + (a - Math.floor(a)) * (x1 - x0), y0 + (b - Math.floor(b)) * (y1 - y0), r, 0, Math.PI * 2); g.fill(); }
}

const BIF: Step[] = [
  { title: '1. Un océan sans oxygène', text: 'Il y a plus de 2 milliards d\'années, l\'atmosphère contient très peu d\'oxygène. Le fer dissous (Fe2+) s\'accumule dans l\'océan, rejeté par les dorsales.', draw: (g, W, H, t) => { sky(g, W, H); sea(g, W, H, 0.75); paint(g, C.basement); g.fillRect(0, H * 0.75, W, H); dots(g, '#9be3a0', Math.round(40 * ease(t)), 0, W, H * 0.12, H * 0.72, 2); } },
  { title: '2. Les premières algues', text: 'Des cyanobactéries produisent de l\'oxygène. Le fer s\'oxyde, devient insoluble et précipite sur le fond en boue rouge.', draw: (g, W, H, t) => { sky(g, W, H); sea(g, W, H, 0.75); paint(g, C.basement); g.fillRect(0, H * 0.75, W, H); dots(g, '#9be3a0', 40, 0, W, H * 0.12, H * 0.3, 2); dots(g, '#c8641e', Math.round(60 * ease(t)), 0, W, H * 0.3 + t * H * 0.3, H * 0.74, 2, 7); } },
  { title: '3. Des bandes alternées', text: 'Selon les saisons et les apports, couches riches en fer (hématite, magnétite) et couches de silice (chert) alternent : c\'est le fer rubané, sur des centaines de mètres. Ici les bandes sont très exagérées : en vrai, elles vont du millimètre au mètre.', draw: (g, W, H, t) => { sky(g, W, H); sea(g, W, H, 0.4); paint(g, C.basement); g.fillRect(0, H * 0.75, W, H); const n = Math.round(14 * ease(t)); for (let k = 0; k < n; k++) { g.fillStyle = k % 2 ? '#b8474a' : '#c9c3b6'; g.fillRect(0, H * 0.75 - (k + 1) * H * 0.025, W, H * 0.025); } } },
  { title: '4. Plissement et enrichissement', text: 'Les bandes sont plissées. Plus tard, l\'eau de pluie dissout la silice et laisse un minerai à plus de 60 % de fer : c\'est lui qu\'on exploite en priorité.', draw: (g, W, H, t) => { sky(g, W, H); paint(g, C.basement); g.fillRect(0, H * 0.3, W, H); for (let k = 0; k < 14; k++) { g.strokeStyle = k % 2 ? '#b8474a' : '#c9c3b6'; reg('#b8474a'); reg('#c9c3b6'); g.lineWidth = H * 0.025; g.beginPath(); for (let x = 0; x <= W; x += 6) { const y = H * (0.42 + k * 0.025) + Math.sin(x / W * Math.PI * 2) * H * 0.12 * ease(t); x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); } g.lineWidth = 1; if (t > 0.5) { g.globalAlpha = (t - 0.5) * 1.6; paint(g, '#5a1e1e'); g.beginPath(); g.ellipse(W * 0.75, H * 0.38, W * 0.09, H * 0.1, 0, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1; } } },
];

const PLACER: Step[] = [
  { title: '1. Des veines d\'or dans la montagne', text: 'Des filons de quartz aurifère recoupent les roches d\'un relief.', draw: (g, W, H, t) => { sky(g, W, H); paint(g, C.basement); g.beginPath(); g.moveTo(0, H); g.lineTo(0, H * 0.4); g.lineTo(W * 0.35, H * 0.15); g.lineTo(W * 0.6, H * 0.7); g.lineTo(W, H * 0.75); g.lineTo(W, H); g.fill(); g.strokeStyle = '#ffeb3c'; g.lineWidth = 3; g.beginPath(); g.moveTo(W * 0.2, H); g.lineTo(W * 0.2 + W * 0.1 * ease(t), H - H * 0.7 * ease(t)); g.stroke(); g.lineWidth = 1; } },
  { title: '2. L\'érosion libère l\'or', text: 'Le quartz se casse, les roches s\'altèrent. L\'or, inaltérable et très dense (19 fois l\'eau), est libéré en paillettes et pépites.', draw: (g, W, H, t) => { sky(g, W, H); paint(g, C.basement); g.beginPath(); g.moveTo(0, H); g.lineTo(0, H * 0.45); g.lineTo(W * 0.35, H * (0.15 + 0.1 * t)); g.lineTo(W * 0.6, H * 0.7); g.lineTo(W, H * 0.75); g.lineTo(W, H); g.fill(); dots(g, '#ffeb3c', 20, W * 0.25, W * 0.25 + W * 0.35 * ease(t), H * 0.3, H * 0.3 + H * 0.4 * ease(t), 3); } },
  { title: '3. La rivière trie', text: 'Dans la rivière, sables et galets roulent, l\'or reste au fond : au pied des cascades, à l\'intérieur des méandres, sur le socle. C\'est un placer.', draw: (g, W, H, t) => { sky(g, W, H); paint(g, C.basement); g.fillRect(0, H * 0.75, W, H); paint(g, '#d6c896'); g.fillRect(0, H * 0.6, W, H * 0.15); paint(g, C.water); g.fillRect(0, H * 0.52, W, H * 0.08); dots(g, '#8a7a5a', 30, 0, W, H * 0.6, H * 0.73, 3, 3); dots(g, '#ffeb3c', 18, 0, W * ease(t), H * 0.72, H * 0.75, 3, 5); } },
  { title: '4. Le placer fossile', text: 'Les graviers peuvent être enfouis et devenir des conglomérats : le Witwatersrand, en Afrique du Sud, a fourni 30 à 40 % de tout l\'or extrait dans l\'histoire. Son origine reste débattue : placer pur, ou placer remanié ensuite par des fluides chauds.', draw: (g, W, H, t) => { sky(g, W, H); paint(g, C.basement); g.fillRect(0, H * 0.75, W, H); paint(g, '#b09a70'); g.fillRect(0, H * 0.65, W, H * 0.1); dots(g, '#ffeb3c', 18, 0, W, H * 0.72, H * 0.75, 3, 5); layers(g, W, H * 0.65, [[C.sand, 0.2], [C.shale, 0.2], [C.sand, 0.2]], t); } },
];

const VMS: Step[] = [
  { title: '1. Une dorsale ou un arc sous la mer', text: 'Sous la mer, la croûte s\'étire et du magma monte près du fond. L\'eau de mer s\'infiltre dans les fractures.', draw: (g, W, H, t) => { sky(g, W, H); sea(g, W, H, 0.45); paint(g, C.volc); g.fillRect(0, H * 0.45, W, H); pluton(g, W, H, t * 0.6, C.magma); } },
  { title: '2. La circulation hydrothermale', text: 'Chauffée à 350 °C, l\'eau lessive le cuivre, le zinc et le plomb des laves puis remonte par une cheminée.', draw: (g, W, H, t) => { sky(g, W, H); sea(g, W, H, 0.45); paint(g, C.volc); g.fillRect(0, H * 0.45, W, H); pluton(g, W, H, 0.6, C.magma); g.strokeStyle = '#ffffffaa'; g.setLineDash([5, 5]); g.lineDashOffset = -t * 60; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(W * (0.5 + s * 0.35), H * 0.47); g.quadraticCurveTo(W * (0.5 + s * 0.3), H * 0.85, W * 0.5, H * 0.75); g.lineTo(W * 0.5, H * 0.45); g.stroke(); } g.setLineDash([]); } },
  { title: '3. Les fumeurs noirs', text: 'Au contact de l\'eau froide, les sulfures précipitent en fumée noire et s\'empilent en amas : un amas sulfuré volcanogène, riche en cuivre au cœur et en zinc en bordure. Sous l\'amas, le conduit d\'alimentation laisse un stockwork : un réseau de veinules riches en cuivre.', draw: (g, W, H, t) => { sky(g, W, H); sea(g, W, H, 0.45); paint(g, C.volc); g.fillRect(0, H * 0.45, W, H); pluton(g, W, H, 0.6, C.magma); paint(g, '#c8b432'); g.beginPath(); g.ellipse(W * 0.5, H * 0.45, W * 0.12 * ease(t), H * 0.08 * ease(t), 0, Math.PI, 0); g.fill(); paint(g, '#d2783c'); g.beginPath(); g.ellipse(W * 0.5, H * 0.45, W * 0.05 * ease(t), H * 0.05 * ease(t), 0, Math.PI, 0); g.fill(); stockwork(g, W, H, t); dots(g, '#111', 25, W * 0.46, W * 0.54, H * 0.1, H * 0.4, 4, Math.floor(t * 10)); } },
  { title: '4. Enfoui et conservé', text: 'De nouvelles laves et des sédiments recouvrent l\'amas et le protègent de l\'eau de mer. Le gisement de Neves-Corvo, au Portugal, est de ce type.', draw: (g, W, H, t) => { sky(g, W, H); paint(g, '#5a7a4a'); g.fillRect(0, H * 0.45, W, H); layers(g, W, H * 0.45, [[C.volc, 0.4], [C.shale, 0.3], [C.sand, 0.2]], t); stockwork(g, W, H, 1); paint(g, '#c8b432'); g.beginPath(); g.ellipse(W * 0.5, H * 0.45, W * 0.12, H * 0.08, 0, Math.PI, 0); g.fill(); paint(g, '#d2783c'); g.beginPath(); g.ellipse(W * 0.5, H * 0.45, W * 0.05, H * 0.05, 0, Math.PI, 0); g.fill(); } },
];

// ---------- Schémas pédagogiques : l'exploitation ----------

function stockwork(g: CanvasRenderingContext2D, W: number, H: number, t: number) {
  g.strokeStyle = '#d2783c'; g.lineWidth = 2;
  for (let k = 0; k < 14; k++) { const a = (k / 13 - 0.5) * 0.9, l = H * 0.25 * ease(t) * (0.6 + 0.4 * ((k * 0.53) % 1)); g.beginPath(); g.moveTo(W * 0.5, H * 0.46); g.lineTo(W * 0.5 + Math.sin(a) * l, H * 0.46 + Math.cos(a) * l); g.stroke(); }
  g.lineWidth = 1;
}
function box(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, col: string, label: string, on: number) {
  g.globalAlpha = 0.25 + 0.75 * clamp(on); paint(g, col); g.fillRect(x, y, w, h);
  paint(g, '#101216'); g.textAlign = 'center'; g.textBaseline = 'middle';
  const lines = label.split('\n');
  let fs = Math.round(h * 0.26);
  g.font = `bold ${fs}px system-ui`;
  const wide = Math.max(...lines.map((l) => g.measureText(l).width));
  if (wide > w * 0.9) { fs = Math.floor(fs * w * 0.9 / wide); g.font = `bold ${fs}px system-ui`; }
  lines.forEach((l, i, a) => g.fillText(l, x + w / 2, y + h / 2 + (i - (a.length - 1) / 2) * fs * 1.15));
  g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.globalAlpha = 1;
}
const LIFE = [['Exploration', '#8ab4f8', '2-10 ans'], ['Études', '#c58af9', '2-4 ans'], ['Autorisation', '#fdd663', '2-5 ans'], ['Construction', '#f28b82', '1-3 ans'], ['Exploitation', '#81c995', '10-40 ans'], ['Fermeture', '#a8865a', '2-10 ans']];
function lifeDraw(k: number): Draw {
  return (g, W, H, t) => {
    g.fillStyle = C.sky; g.fillRect(0, 0, W, H);
    const bw = W / LIFE.length;
    LIFE.forEach(([n, c, d], i) => {
      box(g, i * bw + 4, H * 0.18, bw - 8, H * 0.22, c, n, i < k ? 1 : i === k ? ease(t) : 0);
      paint(g, '#4a5262'); g.font = `${Math.round(H * 0.045)}px system-ui`; g.fillText(d, i * bw + 8, H * 0.48);
    });
    // courbe de trésorerie cumulée : creux jusqu'à la construction, remontée en exploitation
    const pts = [0, -0.05, -0.12, -0.18, -0.6, 0.7, 0.62];
    const upto = k + ease(t);
    g.strokeStyle = '#333'; g.lineWidth = 3; g.beginPath();
    for (let x = 0; x <= upto && x <= LIFE.length; x += 0.05) { const i = Math.floor(x), f = x - i; const v = pts[i] + (pts[Math.min(i + 1, pts.length - 1)] - pts[i]) * f; const px = x * bw, py = H * 0.76 - v * H * 0.2; x ? g.lineTo(px, py) : g.moveTo(px, py); }
    g.stroke(); g.lineWidth = 1;
    g.strokeStyle = '#555'; g.beginPath(); g.moveTo(0, H * 0.76); g.lineTo(W, H * 0.76); g.stroke();
    paint(g, '#4a5262'); g.font = `${Math.round(H * 0.045)}px system-ui`; g.fillText('Trésorerie cumulée', 6, H * 0.6);
  };
}
const LIFE_STEPS: Step[] = [
  { title: '1. Exploration', text: 'Cartographie, géophysique, forages : c\'est ce que tu fais dans le jeu. Sur cent prospects, un ou deux deviennent une mine.', draw: lifeDraw(0) },
  { title: '2. Études', text: 'Estimation des ressources, essais de traitement, étude de faisabilité. On calcule la VAN pour convaincre les banques.', draw: lifeDraw(1) },
  { title: '3. Autorisation', text: 'Étude d\'impact, enquête publique, titre minier ou autorisation préfectorale. Rien ne rapporte pendant ces années : la VAN baisse par l\'actualisation.', draw: lifeDraw(2) },
  { title: '4. Construction', text: 'Usine, routes, digues à résidus : c\'est le capex, la dépense la plus lourde, avant la première tonne vendue.', draw: lifeDraw(3) },
  { title: '5. Exploitation', text: 'La mine produit et rembourse l\'investissement. Les cours et les coûts décident chaque année si elle reste rentable.', draw: lifeDraw(4) },
  { title: '6. Fermeture', text: 'Démantèlement, mise en sécurité, traitement des eaux, revégétalisation. La loi impose de provisionner ce coût dès le départ.', draw: lifeDraw(5) },
];

const ICPE = [['Dossier\nde demande', '#8ab4f8'], ['Étude\nd\'impact', '#c58af9'], ['Avis des\nservices', '#fdd663'], ['Enquête\npublique', '#f28b82'], ['Arrêté\npréfectoral', '#81c995'], ['Garanties\nfinancières', '#a8865a']];
function icpeDraw(k: number): Draw {
  return (g, W, H, t) => {
    g.fillStyle = C.sky; g.fillRect(0, 0, W, H);
    const bw = W * 0.27, bh = H * 0.26;
    ICPE.forEach(([n, c], i) => {
      const x = (i % 3) * (bw + W * 0.07) + W * 0.04, y = i < 3 ? H * 0.12 : H * 0.55;
      box(g, x, y, bw, bh, c, n, i < k ? 1 : i === k ? ease(t) : 0);
      if (i < ICPE.length - 1 && i !== 2) { paint(g, '#4a5262'); g.fillText('→', x + bw + 4, y + bh / 2); }
    });
    g.strokeStyle = '#4a5262'; g.beginPath(); g.moveTo(W * 0.9, H * 0.38); g.lineTo(W * 0.9, H * 0.47); g.lineTo(W * 0.15, H * 0.47); g.lineTo(W * 0.15, H * 0.55); g.stroke();
  };
}
const ICPE_STEPS: Step[] = [
  { title: '1. La demande', text: 'L\'exploitant dépose en préfecture un dossier : périmètre, durée (souvent 30 ans), volumes, plan de phasage et de remise en état.', draw: icpeDraw(0) },
  { title: '2. L\'étude d\'impact', text: 'Bruit, poussières, vibrations des tirs, eaux, faune, flore, paysage, trafic des camions. Chaque impact doit être évité, réduit ou compensé.', draw: icpeDraw(1) },
  { title: '3. L\'instruction', text: 'Les services de l\'État (DREAL), l\'autorité environnementale et les communes donnent leur avis. Le dossier est souvent complété.', draw: icpeDraw(2) },
  { title: '4. L\'enquête publique', text: 'Pendant un mois, les habitants consultent le dossier et donnent leur avis à un commissaire enquêteur. Un village proche pèse lourd.', draw: icpeDraw(3) },
  { title: '5. L\'arrêté', text: 'Le préfet autorise ou refuse. L\'arrêté fixe les règles : horaires, distances, niveaux de bruit, cote du fond de fouille. Il faut compter 1 à 3 ans au total.', draw: icpeDraw(4) },
  { title: '6. Les garanties', text: 'Avant d\'extraire, l\'exploitant constitue des garanties financières : si l\'entreprise disparaît, l\'État a de quoi remettre le site en état.', draw: icpeDraw(5) },
];

function quarryCut(g: CanvasRenderingContext2D, W: number, H: number, depth: number, rehab: number) {
  sky(g, W, H);
  paint(g, '#6b5a3a'); g.fillRect(0, H * 0.3, W, H * 0.05); // terre végétale et découverte
  paint(g, C.lime); g.fillRect(0, H * 0.35, W, H);
  paint(g, '#3a5a2a'); g.fillRect(0, H * 0.28, W, H * 0.02);
  const steps = 4, x0 = W * 0.15, x1 = W * 0.85, sw = W * 0.06;
  g.fillStyle = C.sky; g.beginPath(); g.moveTo(x0, H * 0.3);
  for (let s = 0; s < steps; s++) { const y = H * (0.3 + 0.12 * (s + 1) * depth); g.lineTo(x0 + s * sw, y); g.lineTo(x0 + (s + 1) * sw, y); }
  for (let s = steps - 1; s >= 0; s--) { const y = H * (0.3 + 0.12 * (s + 1) * depth); g.lineTo(x1 - (s + 1) * sw, y); g.lineTo(x1 - s * sw, y); }
  g.lineTo(x1, H * 0.3); g.closePath(); g.fill();
  if (rehab > 0) {
    const wy = H * (0.3 + 0.48 * depth) - H * 0.3 * depth * ease(rehab);
    paint(g, C.water); g.globalAlpha = 0.85; g.fillRect(x0 + sw * 2, wy, x1 - x0 - sw * 4, H * (0.3 + 0.48 * depth) - wy); g.globalAlpha = 1;
    dots(g, '#4caf50', Math.round(30 * rehab), x0, x1, H * 0.27, H * 0.31, 4, 2);
  }
}
const CUT_STEPS: Step[] = [
  { title: '1. Le décapage', text: 'On retire la terre végétale, stockée à part pour la remise en état, puis la découverte : roche altérée ou argile, sans valeur.', draw: (g, W, H, t) => { quarryCut(g, W, H, 0, 0); g.fillStyle = C.sky; g.fillRect(W * 0.15, H * 0.28, W * 0.7 * ease(t), H * 0.07); } },
  { title: '2. Les gradins', text: 'On exploite par gradins de 10 à 15 m de haut. Les banquettes assurent la stabilité et le passage des engins.', draw: (g, W, H, t) => quarryCut(g, W, H, ease(t), 0) },
  { title: '3. Tir et chargement', text: 'Des explosifs abattent un front de roche. Pelles et tombereaux portent les blocs au concasseur primaire, souvent sur place.', draw: (g, W, H, t) => { quarryCut(g, W, H, 1, 0); dots(g, '#ffcc66', Math.round(30 * (1 - t)), W * 0.62, W * 0.75, H * 0.42, H * 0.6, 3 + 4 * t, 4); } },
  { title: '4. Concassage et criblage', text: 'La roche est broyée puis triée par taille : sables 0/4, gravillons 4/10, 10/20, ballast. Chaque coupure a son prix et son client.', draw: (g, W, H, t) => { quarryCut(g, W, H, 1, 0); [[0.05, 6], [0.12, 4], [0.19, 2.5], [0.26, 1.2]].forEach(([x, r], i) => { paint(g, '#c9c3b6'); g.beginPath(); g.moveTo(W * x, H * 0.27); g.lineTo(W * x + 20 * clamp(t * 4 - i), H * 0.27); g.lineTo(W * x + 10, H * 0.27 - 24 * clamp(t * 4 - i)); g.fill(); dots(g, '#888', 4, W * x, W * x + 20, H * 0.2, H * 0.26, r, i); }); } },
  { title: '5. La remise en état', text: 'Elle se fait au fur et à mesure (phasage). Les fronts sont talutés, la terre végétale remise en place. Sous la nappe, la fosse devient souvent un plan d\'eau.', draw: (g, W, H, t) => quarryCut(g, W, H, 1, t) },
];

/** Étiquettes : [texte, x, y] en fractions du schéma, posées sur l'objet désigné. */
const LBL: [Step[], Label[][]][] = [
  [ARC, [[['Surface de l\'époque', 0.85, 0.22]], [['Pluton (granite, porphyre)', 0.5, 0.6], ['Surface de l\'époque', 0.85, 0.22]], [['Potassique (cœur)', 0.5, 0.55], ['Phyllique (coiffe)', 0.5, 0.3], ['Propylitique', 0.73, 0.45], ['Skarn au contact', 0.67, 0.68]], [['Faille', 0.73, 0.6], ['Veines d\'or épithermal', 0.69, 0.35]], [['Partie érodée', 0.5, 0.15], ['Surface actuelle', 0.2, 0.3]], [['Nappe phréatique', 0.12, 0.44], ['Chapeau de fer (oxydé)', 0.45, 0.38], ['Enrichissement supergène', 0.55, 0.45]]]],
  [LAYERED, [[], [['Chambre magmatique', 0.5, 0.62]], [['Cumulats (cristaux tombés au fond)', 0.3, 0.82], ['Chromitite', 0.7, 0.745]], [['Gouttes de sulfures Ni-Cu', 0.5, 0.86]], [['Couches basculées', 0.5, 0.6], ['Surface actuelle', 0.15, 0.38]]]],
  [LATERITE, [[['Nappe de péridotite', 0.6, 0.45]], [['Pluie', 0.2, 0.12], ['Altération', 0.5, 0.38]], [['Limonite', 0.3, 0.41], ['Saprolite à garniérite', 0.6, 0.56]], [['Plateau : profil conservé', 0.25, 0.4], ['Versant décapé', 0.72, 0.66]]]],
  [GEMS, [[['Futur marbre', 0.2, 0.72], ['Vases noires', 0.8, 0.59]], [['Granite', 0.4, 0.7], ['Corindon (métamorphisme du marbre)', 0.15, 0.72]], [['Pegmatites (tourmaline, béryl)', 0.32, 0.45], ['Émeraude : saumures le long d\'une faille', 0.17, 0.59]], [['Cheminée de kimberlite (diamants)', 0.78, 0.5]], [['Graviers à gemmes', 0.12, 0.26], ['Dépression sur la kimberlite', 0.78, 0.27]]]],
  [QUARRY, [[['Surface arasée', 0.5, 0.7]], [['Calcaire épais', 0.5, 0.35]], [['Roche broyée, mauvais granulat', 0.73, 0.6]], [['Alluvions (sables et graviers)', 0.47, 0.36], ['Vallée', 0.5, 0.25]]]],
  [BIF, [[['Fer dissous (Fe²⁺)', 0.5, 0.45], ['Océan sans oxygène', 0.2, 0.2]], [['Cyanobactéries', 0.5, 0.2], ['Boue ferrugineuse', 0.5, 0.68]], [['Bande de fer (hématite)', 0.3, 0.56], ['Bande de silice (chert)', 0.7, 0.53]], [['Minerai enrichi > 60 % Fe', 0.75, 0.38], ['Pli', 0.25, 0.55]]]],
  [PLACER, [[['Filon de quartz aurifère', 0.25, 0.6]], [['Paillettes et pépites libérées', 0.42, 0.5]], [['Rivière', 0.5, 0.56], ['Or piégé au fond, sur le socle', 0.5, 0.735]], [['Conglomérat aurifère', 0.5, 0.7]]]],
  [VMS, [[['Magma', 0.5, 0.85], ['Mer', 0.5, 0.3]], [['Eau de mer infiltrée', 0.2, 0.6], ['Remontée chaude', 0.5, 0.6]], [['Fumeurs noirs', 0.5, 0.25], ['Amas : zinc en bordure', 0.6, 0.42], ['Cœur riche en cuivre', 0.48, 0.43], ['Stockwork (veinules à cuivre)', 0.56, 0.62]], [['Amas enfoui et protégé', 0.5, 0.42], ['Stockwork', 0.55, 0.62]]]],
  [CUT_STEPS, [[['Terre végétale, stockée à part', 0.1, 0.29], ['Découverte', 0.9, 0.32]], [['Banquette', 0.18, 0.42], ['Front de gradin', 0.21, 0.48]], [['Front de tir', 0.7, 0.5]], [['Stocks par coupure granulométrique', 0.15, 0.22]], [['Plan d\'eau', 0.5, 0.7], ['Revégétalisation', 0.12, 0.27]]]],
];
LBL.forEach(([steps, ls]) => ls.forEach((l, i) => { if (steps[i]) steps[i].labels = l; }));

/** Échelle, exagération verticale et âges : ordres de grandeur, pour lire la coupe comme une vraie. */
const META: [Step[], string, string, string[]][] = [
  [ARC, '1 km', 'sans exagération', ['≈ −300 Ma', '≈ −290 Ma', '≈ −290 Ma (≈ 1 Ma de fluides)', '≈ −290 Ma', '−290 à −5 Ma', '−5 Ma à aujourd\'hui']],
  [LAYERED, '10 km', 'exagération verticale ×3', ['≈ −2 100 Ma', '≈ −2 055 Ma', '≈ −2 055 Ma', '≈ −2 055 Ma', '−2 000 Ma à aujourd\'hui']],
  [LATERITE, '100 m', 'exagération verticale ×5', ['≈ −35 Ma', '−30 Ma', '−25 à −5 Ma', '−5 Ma à aujourd\'hui']],
  [GEMS, '1 km', 'sans exagération', ['≈ −700 Ma', '≈ −550 Ma', '≈ −540 Ma', '≈ −100 Ma', '−100 Ma à aujourd\'hui']],
  [QUARRY, '500 m', 'exagération verticale ×5', ['≈ −300 Ma', '≈ −160 Ma', '≈ −30 Ma', '−2 Ma à aujourd\'hui']],
  [BIF, '100 m', 'bandes très exagérées', ['≈ −2 500 Ma', '≈ −2 450 Ma', '≈ −2 450 Ma', '−2 000 Ma à aujourd\'hui']],
  [PLACER, '100 m', 'exagération verticale ×10', ['des millions d\'années', 'des milliers à des millions d\'années', 'actuel', '≈ −2 900 Ma (Witwatersrand)']],
  [VMS, '500 m', 'exagération verticale ×2', ['≈ −360 Ma', '≈ −360 Ma', '≈ −360 Ma (quelques milliers d\'années)', '−360 Ma à aujourd\'hui']],
  [CUT_STEPS, '50 m', 'exagération verticale ×2', ['année 0', 'années 1 à 20', 'chaque semaine', 'en continu', 'en fin de phase']],
];
function drawMeta(g: CanvasRenderingContext2D, W: number, H: number, steps: Step[], i: number) {
  const m = META.find((x) => x[0] === steps);
  if (!m) return;
  const fs = Math.round(H * 0.036);
  g.font = `600 ${fs}px system-ui`;
  const tag = (txt: string, x: number, y: number) => { const w = g.measureText(txt).width; g.fillStyle = 'rgba(255,255,255,0.9)'; g.fillRect(x - 4, y - fs, w + 8, fs * 1.35); g.fillStyle = '#1b1b1b'; g.fillText(txt, x, y); };
  tag('O', 8, fs + 6); tag('E', W - fs - 8, fs + 6);
  const age = m[3][i]; if (age) { const w = g.measureText(age).width; tag(age, (W - w) / 2, fs + 6); }
  const bw = W * 0.12, y = H - 10;
  g.fillStyle = 'rgba(255,255,255,0.9)'; g.fillRect(4, y - fs * 2.6, Math.max(bw, g.measureText(m[2]).width) + 12, fs * 2.6 + 6);
  g.fillStyle = '#1b1b1b'; g.fillRect(10, y - 4, bw / 2, 4); g.strokeStyle = '#1b1b1b'; g.strokeRect(10, y - 4, bw, 4);
  g.fillText(m[1], 10, y - fs * 0.5 - 4); g.font = `${Math.round(fs * 0.85)}px system-ui`; g.fillText(m[2], 10 + bw + 6 > W ? 10 : 10, y - fs * 1.6 - 2);
}

export interface SchemaEntry { id: string; label: string; group: string; steps: Step[] }
/** Catalogue de toutes les séquences, pour le sélecteur. */
export const SCHEMAS: SchemaEntry[] = [
  { id: 'arc', label: 'Porphyre, skarn et or épithermal', group: 'Formation des gisements', steps: ARC },
  { id: 'layered', label: 'Intrusion litée : chrome, platinoïdes, nickel', group: 'Formation des gisements', steps: LAYERED },
  { id: 'laterite', label: 'Latérite à nickel et cobalt', group: 'Formation des gisements', steps: LATERITE },
  { id: 'mixte', label: 'Province mixte', group: 'Formation des gisements', steps: [] },
  { id: 'gemmes', label: 'Gemmes : diamant, corindon, émeraude', group: 'Formation des gisements', steps: GEMS },
  { id: 'carriere', label: 'Roches de carrière', group: 'Formation des gisements', steps: QUARRY },
  { id: 'bif', label: 'Fer rubané', group: 'Formation des gisements', steps: BIF },
  { id: 'placer', label: 'Placer aurifère', group: 'Formation des gisements', steps: PLACER },
  { id: 'vms', label: 'Amas sulfuré volcanogène', group: 'Formation des gisements', steps: VMS },
  { id: 'vie', label: 'Cycle de vie d\'une mine', group: 'Exploiter', steps: LIFE_STEPS },
  { id: 'icpe', label: 'Autoriser une carrière (ICPE)', group: 'Exploiter', steps: ICPE_STEPS },
  { id: 'coupe', label: 'Coupe d\'une carrière', group: 'Exploiter', steps: CUT_STEPS },
];

export const FORMATION: Record<string, Step[]> = {
  gemmes: GEMS, carriere: QUARRY, arc: ARC, laterite: LATERITE, vms: VMS, layered: LAYERED, mixte: [...ARC.slice(0, 3), ...LAYERED.slice(2, 3), ...ARC.slice(4)] };
SCHEMAS.find((e) => e.id === 'mixte')!.steps = FORMATION.mixte;

/** Lance la séquence dans un canvas, étape par étape. Renvoie une fonction d'arrêt. */
export function playFormation(cv: HTMLCanvasElement, caption: HTMLElement, steps: Step[], onStep: (i: number) => void): { stop: () => void; goto: (i: number) => void } {
  const g = cv.getContext('2d')!;
  let i = 0, t0 = performance.now(), raf = 0;
  const DUR = 3400;
  const frame = (now: number) => {
    const t = clamp((now - t0) / DUR);
    used = [];
    steps[i].draw(g, cv.width, cv.height, t);
    drawMeta(g, cv.width, cv.height, steps, i);
    drawLabels(g, cv.width, cv.height, steps[i].labels ?? [], clamp(t * 2.5 - 1.5));
    const lg = legendHtml(), el = caption.querySelector('.legend');
    if (el && el.innerHTML !== lg) el.innerHTML = lg;
    if (t < 1) raf = requestAnimationFrame(frame);
  };
  const goto = (k: number) => {
    i = Math.max(0, Math.min(steps.length - 1, k));
    caption.innerHTML = `<b>${steps[i].title}</b><br>${steps[i].text}<br><span class="hint">Schéma de principe${steps === LIFE_STEPS || steps === ICPE_STEPS ? '' : ', pas la coupe exacte de ce monde'}.</span><div class="legend"></div>`;
    onStep(i);
    cancelAnimationFrame(raf); t0 = performance.now(); raf = requestAnimationFrame(frame);
  };
  goto(0);
  return { stop: () => cancelAnimationFrame(raf), goto };
}
