/**
 * Séquence animée et schématique de la formation d'un gisement, par type de province.
 * Ce n'est pas une coupe du monde en cours : c'est un schéma de principe, dit comme tel au joueur.
 */
type Draw = (g: CanvasRenderingContext2D, W: number, H: number, t: number) => void;
interface Step { title: string; text: string; draw: Draw }

const C = {
  sky: '#1a2230', basement: '#60648a', sand: '#e6aa5a', shale: '#8c7869', lime: '#a0c3e1', volc: '#789664',
  granite: '#f09696', magma: '#ff6a3a', pot: '#d97be0', phy: '#f2f2a0', pro: '#7fbf7f', skarn: '#aa481e',
  ox: '#c8641e', water: '#3c82d7', gabbro: '#7c629c', pyx: '#28aaa5', chr: '#16161f', anor: '#ececf2', perid: '#b0a034',
};
const ease = (t: number) => t * t * (3 - 2 * t);
const clamp = (t: number) => Math.max(0, Math.min(1, t));

/** Couches horizontales empilées depuis le bas jusqu'à une fraction t de leur épaisseur. */
function layers(g: CanvasRenderingContext2D, W: number, H: number, list: [string, number][], t: number, tilt = 0) {
  let base = H;
  list.forEach(([col, th], i) => {
    const f = clamp(t * list.length - i);
    if (f <= 0) return;
    const h = th * H * f;
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(0, base + tilt * W * 0.5); g.lineTo(W, base - tilt * W * 0.5);
    g.lineTo(W, base - h - tilt * W * 0.5); g.lineTo(0, base - h + tilt * W * 0.5); g.closePath(); g.fill();
    base -= th * H;
  });
}

function sky(g: CanvasRenderingContext2D, W: number, H: number) { g.fillStyle = C.sky; g.fillRect(0, 0, W, H); }

const ARC_STACK: [string, number][] = [[C.basement, 0.25], [C.lime, 0.15], [C.shale, 0.12], [C.sand, 0.1], [C.volc, 0.16]];

function pluton(g: CanvasRenderingContext2D, W: number, H: number, t: number, col = C.granite) {
  const top = H - ease(t) * H * 0.62;
  g.fillStyle = col;
  g.beginPath();
  g.moveTo(W * 0.36, H); g.bezierCurveTo(W * 0.36, top + 40, W * 0.42, top, W * 0.5, top);
  g.bezierCurveTo(W * 0.58, top, W * 0.64, top + 40, W * 0.64, H); g.closePath(); g.fill();
}

function halos(g: CanvasRenderingContext2D, W: number, H: number, t: number) {
  const cx = W * 0.5, cy = H * 0.42;
  ([[C.pro, 0.34], [C.phy, 0.22], [C.pot, 0.13]] as [string, number][]).forEach(([col, r], i) => {
    const f = ease(clamp(t * 1.4 - i * 0.2));
    if (f <= 0) return;
    g.globalAlpha = 0.55;
    g.fillStyle = col;
    g.beginPath(); g.ellipse(cx, cy, r * W * f, r * H * 1.1 * f, 0, 0, Math.PI * 2); g.fill();
    g.globalAlpha = 1;
  });
  // skarn au contact du calcaire
  const fs = clamp(t * 1.5 - 0.6);
  if (fs > 0) { g.fillStyle = C.skarn; g.fillRect(W * 0.64, H * 0.6, W * 0.1 * fs, H * 0.12); g.fillRect(W * 0.26 - W * 0.1 * fs, H * 0.6, W * 0.1 * fs, H * 0.12); }
  // fluides qui montent
  g.fillStyle = '#ffffffcc';
  for (let k = 0; k < 14; k++) {
    const ph = (t * 3 + k / 14) % 1;
    g.beginPath(); g.arc(cx + Math.sin(k * 7.3) * W * 0.08, cy + H * 0.25 - ph * H * 0.4, 2, 0, Math.PI * 2); g.fill();
  }
}

function fault(g: CanvasRenderingContext2D, W: number, H: number, t: number) {
  const f = ease(t);
  g.strokeStyle = '#111'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(W * 0.8, H); g.lineTo(W * 0.8 - (H * 0.9) * 0.35 * f, H - H * 0.9 * f); g.stroke(); g.lineWidth = 1;
  if (t > 0.6) { g.fillStyle = '#ffeb3c'; for (let k = 0; k < 5; k++) { const y = H * 0.25 + k * H * 0.1; g.fillRect(W * 0.8 - (H - y) * 0.35 - 3, y, 6, 6); } }
}

function erosion(g: CanvasRenderingContext2D, W: number, H: number, t: number, level: number) {
  const cut = H * (0.08 + ease(t) * level);
  g.fillStyle = C.sky; g.fillRect(0, 0, W, cut);
  g.strokeStyle = '#3a5a2a'; g.lineWidth = 3; g.beginPath();
  for (let x = 0; x <= W; x += 8) { const y = cut + Math.sin(x / 40) * 4; x ? g.lineTo(x, y) : g.moveTo(x, y); }
  g.stroke(); g.lineWidth = 1;
}

function waterTable(g: CanvasRenderingContext2D, W: number, H: number, t: number, top: number) {
  const f = ease(t);
  const y = H * (top + 0.12);
  g.globalAlpha = 0.6 * f; g.fillStyle = C.ox; g.fillRect(W * 0.38, H * top, W * 0.24, y - H * top); g.globalAlpha = 1;
  g.strokeStyle = C.water; g.setLineDash([6, 4]); g.lineWidth = 2; g.beginPath(); g.moveTo(0, y); g.lineTo(W * f, y); g.stroke(); g.setLineDash([]); g.lineWidth = 1;
  if (t > 0.5) { g.fillStyle = '#ff8c28'; g.fillRect(W * 0.4, y, W * 0.2, 6); }
}

const ARC: Step[] = [
  { title: '1. Dépôt des couches', text: 'Sur un socle ancien se déposent calcaire, argilite, grès, puis des volcanites crachées par l\'arc. Chaque couche est horizontale au départ.', draw: (g, W, H, t) => { sky(g, W, H); layers(g, W, H, ARC_STACK, t); } },
  { title: '2. Intrusion du pluton', text: 'Un magma issu de la subduction monte et cristallise en granite et porphyre, à 2 à 4 km sous la surface de l\'époque.', draw: (g, W, H, t) => { sky(g, W, H); layers(g, W, H, ARC_STACK, 1); pluton(g, W, H, t); } },
  { title: '3. Fluides et altération', text: 'En refroidissant, le magma libère des fluides chauds chargés de métaux. Ils fracturent le toit du pluton et altèrent la roche en coquilles : potassique au cœur, phyllique, puis propylitique. Au contact du calcaire, un skarn se forme.', draw: (g, W, H, t) => { sky(g, W, H); layers(g, W, H, ARC_STACK, 1); pluton(g, W, H, 1); halos(g, W, H, t); } },
  { title: '4. Failles et veines', text: 'Une faille draine les fluides vers le haut : l\'or épithermal se dépose dans les veines, près de la surface de l\'époque.', draw: (g, W, H, t) => { sky(g, W, H); layers(g, W, H, ARC_STACK, 1); pluton(g, W, H, 1); halos(g, W, H, 1); fault(g, W, H, t); } },
  { title: '5. Érosion', text: 'Des millions d\'années d\'érosion enlèvent le haut du système. Ce qui affleure aujourd\'hui dépend de la profondeur de cette coupe : trop d\'érosion, et le gisement a disparu.', draw: (g, W, H, t) => { sky(g, W, H); layers(g, W, H, ARC_STACK, 1); pluton(g, W, H, 1); halos(g, W, H, 1); fault(g, W, H, 1); erosion(g, W, H, t, 0.22); } },
  { title: '6. Oxydation et enrichissement', text: 'Au-dessus de la nappe, l\'eau de pluie oxyde les sulfures et lessive le cuivre (chapeau de fer). Juste sous la nappe, le cuivre se redépose : c\'est l\'enrichissement supergène, souvent la partie la plus riche.', draw: (g, W, H, t) => { sky(g, W, H); layers(g, W, H, ARC_STACK, 1); pluton(g, W, H, 1); halos(g, W, H, 1); fault(g, W, H, 1); erosion(g, W, H, 1, 0.22); waterTable(g, W, H, t, 0.32); } },
];

const LAY_STACK: [string, number][] = [[C.perid, 0.1], [C.pyx, 0.08], [C.chr, 0.02], [C.gabbro, 0.12], [C.anor, 0.08], [C.gabbro, 0.1]];

function chamber(g: CanvasRenderingContext2D, W: number, H: number, fill: number, tilt: number) {
  g.save();
  g.beginPath(); g.ellipse(W * 0.5, H * 0.62, W * 0.42, H * 0.3, -tilt * 0.6, 0, Math.PI * 2); g.clip();
  g.fillStyle = C.magma; g.fillRect(0, 0, W, H);
  layers(g, W, H * 0.92, LAY_STACK, fill, tilt);
  g.restore();
}

const LAYERED: Step[] = [
  { title: '1. Un socle ancien', text: 'Des schistes anciens forment la croûte. Un magma mafique venu du manteau va s\'y loger.', draw: (g, W, H, t) => { sky(g, W, H); g.fillStyle = C.basement; g.fillRect(0, H * (1 - 0.8 * ease(t)), W, H); } },
  { title: '2. Remplissage de la chambre', text: 'Le magma, très chaud et pauvre en silice, remplit une vaste chambre horizontale.', draw: (g, W, H, t) => { sky(g, W, H); g.fillStyle = C.basement; g.fillRect(0, H * 0.2, W, H); g.globalAlpha = ease(t); chamber(g, W, H, 0, 0); g.globalAlpha = 1; } },
  { title: '3. Cristallisation en couches', text: 'Les cristaux lourds (olivine, pyroxène, chromite) tombent au fond et s\'empilent : ce sont des cumulats. Une fine couche de chromitite et un récif à platinoïdes se forment à des niveaux précis.', draw: (g, W, H, t) => { sky(g, W, H); g.fillStyle = C.basement; g.fillRect(0, H * 0.2, W, H); chamber(g, W, H, t, 0); } },
  { title: '4. Sulfures au contact de base', text: 'Là où le magma a assimilé des sédiments soufrés du socle, des gouttes de sulfures riches en nickel et cuivre coulent au fond de la chambre.', draw: (g, W, H, t) => { sky(g, W, H); g.fillStyle = C.basement; g.fillRect(0, H * 0.2, W, H); chamber(g, W, H, 1, 0); g.fillStyle = '#3cdc8c'; for (let k = 0; k < 10; k++) { const x = W * (0.2 + k * 0.06), y = H * 0.55 + ease(t) * H * 0.33; g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill(); } } },
  { title: '5. Basculement et érosion', text: 'Les mouvements tectoniques basculent l\'intrusion, puis l\'érosion la recoupe : chaque couche affleure en bande. En suivant le pendage, la même couche s\'enfonce.', draw: (g, W, H, t) => { sky(g, W, H); g.fillStyle = C.basement; g.fillRect(0, H * 0.2, W, H); chamber(g, W, H, 1, 0.35 * ease(t)); erosion(g, W, H, t, 0.3); } },
];

export const FORMATION: Record<string, Step[]> = { arc: ARC, layered: LAYERED, mixte: [...ARC.slice(0, 3), ...LAYERED.slice(2, 3), ...ARC.slice(4)] };

/** Lance la séquence dans un canvas, étape par étape. Renvoie une fonction d'arrêt. */
export function playFormation(cv: HTMLCanvasElement, caption: HTMLElement, steps: Step[], onStep: (i: number) => void): { stop: () => void; goto: (i: number) => void } {
  const g = cv.getContext('2d')!;
  let i = 0, t0 = performance.now(), raf = 0;
  const DUR = 2600;
  const frame = (now: number) => {
    const t = clamp((now - t0) / DUR);
    steps[i].draw(g, cv.width, cv.height, t);
    if (t < 1) raf = requestAnimationFrame(frame);
  };
  const goto = (k: number) => {
    i = Math.max(0, Math.min(steps.length - 1, k));
    caption.innerHTML = `<b>${steps[i].title}</b><br>${steps[i].text}<br><span class="hint">Schéma de principe, pas la coupe exacte de ce monde.</span>`;
    onStep(i);
    cancelAnimationFrame(raf); t0 = performance.now(); raf = requestAnimationFrame(frame);
  };
  goto(0);
  return { stop: () => cancelAnimationFrame(raf), goto };
}
