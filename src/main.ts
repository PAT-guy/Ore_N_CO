import './style.css';
import { generateWorld, randomSeed, CELL_M, NX, NY, NZ, type World } from './geology/engine';
import { COMMODITIES, ROCK_INFO } from './geology/rocks';
import { hillshade, renderView, viewSize, VIEW_LABELS, type ViewMode } from './render';
import { bestIntercept, drillHole, holeCost, type Hole } from './drill';

const S = 4;
const START_BUDGET = 3_000_000;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const mapCv = $<HTMLCanvasElement>('map');
const logCv = $<HTMLCanvasElement>('log');
const ctx = mapCv.getContext('2d')!;
const off = document.createElement('canvas');

let world: World;
let shade: Float32Array;
let holes: Hole[] = [];
let selected = -1;
let budget = START_BUDGET;
let mode: ViewMode = 'surface';
let overlay = -1;
let god = false;
let pos = 40;

const money = (n: number) => n.toLocaleString('fr-FR') + ' $';

function fillSelects() {
  const view = $<HTMLSelectElement>('view');
  view.innerHTML = '';
  (Object.keys(VIEW_LABELS) as ViewMode[]).forEach((m) => {
    if (!god && (m === 'slice' || m === 'secEW' || m === 'secNS')) return;
    view.add(new Option(VIEW_LABELS[m], m));
  });
  view.value = mode;
  const ov = $<HTMLSelectElement>('overlay');
  ov.innerHTML = '';
  ov.add(new Option('Aucune', '-1'));
  if (god) COMMODITIES.forEach((c, i) => ov.add(new Option(c.name, String(i))));
  ov.value = String(overlay);
  const len = $<HTMLSelectElement>('holeLen');
  if (!len.options.length) {
    [10, 20, 40, 72].forEach((n) => len.add(new Option(`${n * CELL_M} m`, String(n))));
    len.value = '40';
  }
}

function updateSlider() {
  const sl = $<HTMLInputElement>('pos');
  const max = mode === 'slice' ? NZ - 1 : mode === 'secEW' ? NY - 1 : NX - 1;
  sl.max = String(max);
  pos = Math.min(pos, max);
  sl.value = String(pos);
  sl.disabled = !(mode === 'slice' || mode === 'secEW' || mode === 'secNS');
  $('posLabel').textContent = sl.disabled ? '' : mode === 'slice' ? `alt. ${pos * CELL_M} m` : `${pos * CELL_M} m`;
}

function draw() {
  const [W, H] = viewSize(mode);
  mapCv.width = W * S;
  mapCv.height = H * S;
  off.width = W;
  off.height = H;
  off.getContext('2d')!.putImageData(renderView(world, shade, { mode, pos, overlay }), 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(off, 0, 0, W * S, H * S);
  if (mode === 'surface' || mode === 'relief' || mode === 'slice') {
    holes.forEach((h) => {
      ctx.beginPath();
      ctx.arc((h.x + 0.5) * S, (h.y + 0.5) * S, h.id === selected ? 6 : 4, 0, Math.PI * 2);
      ctx.fillStyle = h.id === selected ? '#fff' : '#ffd400';
      ctx.strokeStyle = '#000';
      ctx.fill();
      ctx.stroke();
    });
  }
  const used = new Set<number>();
  if (mode === 'surface') for (let i = 0; i < world.topZ.length; i++) {
    const z = world.topZ[i];
    used.add(world.rock[(z * NY + Math.floor(i / NX)) * NX + (i % NX)]);
  }
  $('legend').innerHTML = [...(mode === 'surface' ? [...used].sort((a, b) => a - b) : ROCK_INFO.map((_, i) => i).slice(1))]
    .map((r) => `<span><i style="background:rgb(${ROCK_INFO[r].color.join(',')})"></i>${ROCK_INFO[r].name}</span>`)
    .join('');
}

function drawLog() {
  const c = logCv;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, c.width, c.height);
  g.fillStyle = '#101216';
  g.fillRect(0, 0, c.width, c.height);
  const h = holes.find((q) => q.id === selected);
  if (!h) {
    g.fillStyle = '#6c7586';
    g.font = '12px system-ui';
    g.fillText('Aucun forage sélectionné', 12, 24);
    return;
  }
  const rowH = 5, x0 = 44, lithW = 36, colW = 52;
  g.font = '10px system-ui';
  COMMODITIES.forEach((cm, ci) => {
    g.fillStyle = '#8a93a3';
    g.fillText(cm.name.split(' ')[0], x0 + lithW + 6 + ci * colW, 10);
  });
  for (let k = 0; k < h.cells; k++) {
    const y = 16 + k * rowH;
    g.fillStyle = `rgb(${ROCK_INFO[h.rock[k]].color.join(',')})`;
    g.fillRect(x0, y, lithW, rowH);
    COMMODITIES.forEach((cm, ci) => {
      const v = h.grade[ci][k];
      g.fillStyle = `rgb(${cm.color.join(',')})`;
      g.fillRect(x0 + lithW + 6 + ci * colW, y, Math.min(colW - 6, v * (colW - 6) * 1.2), rowH - 1);
    });
    if (k % 10 === 0) {
      g.fillStyle = '#8a93a3';
      g.fillText(`${k * CELL_M} m`, 4, y + 8);
    }
  }
}

function holeList() {
  const box = $('holes');
  box.innerHTML = '';
  holes.forEach((h) => {
    const parts: string[] = [];
    COMMODITIES.forEach((cm, ci) => {
      const ic = bestIntercept(h, ci);
      if (ic) parts.push(`${cm.name} ${ic.avg.toFixed(cm.factor > 20 ? 0 : 2)} ${cm.unit} sur ${ic.to - ic.from} m (${ic.from} m)`);
    });
    const el = document.createElement('div');
    el.className = h.id === selected ? 'sel' : '';
    el.innerHTML = `<b>F${h.id}</b> (${h.x * CELL_M}, ${h.y * CELL_M}) ${h.cells * CELL_M} m<br>${parts.length ? parts.join('<br>') : 'Stérile'}`;
    el.onclick = () => { selected = h.id; refresh(); };
    box.appendChild(el);
  });
}

function hud() {
  $('hud').innerHTML = `<span>Budget : <b>${money(budget)}</b></span><span>Forages : ${holes.length}</span><span>Dépensé : ${money(START_BUDGET - budget)}</span>`;
}

function refresh() {
  updateSlider();
  draw();
  drawLog();
  holeList();
  hud();
}

function newWorld(seed: number) {
  world = generateWorld(seed);
  shade = hillshade(world);
  holes = [];
  selected = -1;
  budget = START_BUDGET;
  $('history').innerHTML = world.history.map((l) => `<p>${l}</p>`).join('');
  refresh();
}

mapCv.addEventListener('click', (e) => {
  if (!(mode === 'surface' || mode === 'relief' || mode === 'slice')) return;
  const r = mapCv.getBoundingClientRect();
  const x = Math.floor(((e.clientX - r.left) / r.width) * NX);
  const y = Math.floor(((e.clientY - r.top) / r.height) * NY);
  const cells = Number($<HTMLSelectElement>('holeLen').value);
  const top = world.topZ[y * NX + x] + 1;
  const real = Math.min(cells, top);
  if (holeCost(real) > budget) { $('coords').textContent = 'Budget insuffisant pour ce forage.'; return; }
  const h = drillHole(world, holes.length + 1, x, y, cells);
  budget -= h.cost;
  holes.push(h);
  selected = h.id;
  refresh();
});

mapCv.addEventListener('mousemove', (e) => {
  const r = mapCv.getBoundingClientRect();
  const [W, H] = viewSize(mode);
  const x = Math.floor(((e.clientX - r.left) / r.width) * W);
  const y = Math.floor(((e.clientY - r.top) / r.height) * H);
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  if (mode === 'surface' || mode === 'relief' || mode === 'slice') {
    const z = world.topZ[y * NX + x];
    $('coords').textContent = `E ${x * CELL_M} m, N ${y * CELL_M} m, altitude ${z * CELL_M} m, coût d'un forage ${money(holeCost(Math.min(Number($<HTMLSelectElement>('holeLen').value), z + 1)))}`;
  } else $('coords').textContent = '';
});

$<HTMLSelectElement>('view').onchange = (e) => { mode = (e.target as HTMLSelectElement).value as ViewMode; refresh(); };
$<HTMLSelectElement>('overlay').onchange = (e) => { overlay = Number((e.target as HTMLSelectElement).value); refresh(); };
$<HTMLInputElement>('pos').oninput = (e) => { pos = Number((e.target as HTMLInputElement).value); refresh(); };
$<HTMLInputElement>('god').onchange = (e) => {
  god = (e.target as HTMLInputElement).checked;
  if (!god) { overlay = -1; if (mode === 'slice' || mode === 'secEW' || mode === 'secNS') mode = 'surface'; }
  fillSelects();
  refresh();
};
$('regen').onclick = () => newWorld(Number($<HTMLInputElement>('seed').value) || 1);
$('rand').onclick = () => { const s = randomSeed(); $<HTMLInputElement>('seed').value = String(s); newWorld(s); };

fillSelects();
newWorld(1);
