import './style.css';
import { generateWorld, randomSeed, CELL_M, NX, NY, NZ, type World } from './geology/engine';
import { COMMODITIES, ROCK_INFO } from './geology/rocks';
import { colormap, hillshade, renderView, viewSize, VIEW_LABELS, type SurveyLayer, type ViewMode } from './render';
import { estimateModel, makeEcon, summarize, trueModel, type BlockModel, type Summary } from './blocks';
import { forecast, realize, type Outcome, type Plan, type Method } from './mine';
import { SURVEYS, stationCount, surveyField, type SurveyKind } from './geophysics';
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
let survey: SurveyKind | '' = '';
let surveyData = new Map<string, Float32Array>();
interface Rect { x0: number; y0: number; x1: number; y1: number }
let sel: Rect | null = null;
let dragStart: { x: number; y: number } | null = null;
const isPlan = () => mode === 'surface' || mode === 'relief' || mode === 'slice' || mode === 'survey' || mode === 'blocks';
let estCache: { n: number; model: BlockModel } | null = null;
let truthCache: BlockModel | null = null;
let showTruth = false;
let closed = false;
let mineOutcome: Outcome | null = null;
let designing = false;
const plan: Plan = { method: 'pit', cutoff: 10, capacity: 2 };

const money = (n: number) => n.toLocaleString('fr-FR') + ' $';

function fillSelects() {
  const view = $<HTMLSelectElement>('view');
  view.innerHTML = '';
  (Object.keys(VIEW_LABELS) as ViewMode[]).forEach((m) => {
    if (m === 'survey' || m === 'blocks') return;
    if (!god && (m === 'slice' || m === 'secEW' || m === 'secNS')) return;
    view.add(new Option(VIEW_LABELS[m], m));
  });
  if (mode !== 'survey' && mode !== 'blocks') view.value = mode;
  const sv = $<HTMLSelectElement>('survey');
  if (!sv.options.length) {
    sv.add(new Option('Aucun levé affiché', ''));
    SURVEYS.forEach((d) => sv.add(new Option(`${d.label} (${d.rate} $/station)`, d.kind)));
  }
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
  const max = mode === 'slice' || mode === 'blocks' ? NZ - 1 : mode === 'secEW' ? NY - 1 : NX - 1;
  sl.max = String(max);
  pos = Math.min(pos, max);
  sl.value = String(pos);
  sl.disabled = !(mode === 'slice' || mode === 'blocks' || mode === 'secEW' || mode === 'secNS');
  $('posLabel').textContent = sl.disabled ? '' : mode === 'slice' || mode === 'blocks' ? `alt. ${pos * CELL_M} m` : `${pos * CELL_M} m`;
}

function surveyLayer(): SurveyLayer | undefined {
  if (mode !== 'survey' || !survey) return undefined;
  const data = surveyData.get(survey) ?? new Float32Array(NX * NY).fill(NaN);
  const vals: number[] = [];
  for (const v of data) if (!Number.isNaN(v)) vals.push(v);
  vals.sort((a, b) => a - b);
  const lo = vals.length ? vals[Math.floor(vals.length * 0.02)] : 0;
  const hi = vals.length ? vals[Math.floor(vals.length * 0.98)] : 1;
  return { data, lo, hi };
}

function currentEstimate(): BlockModel {
  if (!estCache || estCache.n !== holes.length) estCache = { n: holes.length, model: estimateModel(world, holes) };
  return estCache.model;
}

function currentModel(): BlockModel {
  if (showTruth && god) return (truthCache ??= trueModel(world));
  return currentEstimate();
}

const fmtT = (t: number) => (t / 1e6).toFixed(2) + ' Mt';
const fmtM = (v: number) => (v / 1e6).toFixed(1) + ' M$';
function summaryHtml(title: string, s: Summary): string {
  const g = s.indicated.grades.map((v, i) => `${COMMODITIES[i].name} ${v.toFixed(COMMODITIES[i].factor > 20 ? 0 : 2)} ${COMMODITIES[i].unit}`).filter((_, i) => s.indicated.grades[i] > 0.05);
  return `<div class="hint"><b>${title}</b><br>Indiquées : ${fmtT(s.indicated.tonnes)}, marge ${fmtM(s.indicated.margin)}<br>${g.join(', ') || 'aucune teneur'}<br>Inférées : ${fmtT(s.inferred.tonnes)}, marge ${fmtM(s.inferred.margin)}<br>Le chiffrage complet se fait dans le panneau Production.</div>`;
}

function updateProduction() {
  $('prod').style.display = designing || closed ? '' : 'none';
  if (!designing && !closed) return;
  $('cutoffLabel').textContent = `${plan.cutoff} $/t`;
  $('capLabel').textContent = `${plan.capacity} Mt/an`;
  $<HTMLButtonElement>('launch').disabled = closed;
  for (const id of ['method', 'cutoff', 'capacity']) $<HTMLInputElement>(id).disabled = closed;
  const f = forecast(currentEstimate(), plan);
  $('forecast').innerHTML = f.oreT
    ? `<b>Prévision</b> (teneurs estimées, cours constants)<br>Minerai ${fmtT(f.oreT)}, stérile ${fmtT(f.wasteT)}, découverture ${f.strip.toFixed(1)}<br>Durée ${f.years} ans, capex ${fmtM(f.capex)}<br>VAN prévue : <b style="color:${f.npv > 0 ? '#7fd17f' : '#e07a7a'}">${fmtM(f.npv)}</b>`
    : 'Aucun bloc indiqué ne passe ce seuil avec cette méthode. Forez davantage ou baissez la marge minimale.';
  $<HTMLButtonElement>('launch').disabled = closed || !f.oreT;
}

function drawCash(o: Outcome) {
  const cv = $<HTMLCanvasElement>('cash');
  cv.style.display = '';
  const g = cv.getContext('2d')!;
  g.fillStyle = '#101216';
  g.fillRect(0, 0, cv.width, cv.height);
  const n = o.rows.length;
  const max = Math.max(1, ...o.rows.map((r) => Math.abs(r.cashflow)));
  const bw = (cv.width - 20) / Math.max(n, 1);
  const mid = cv.height * 0.6;
  o.rows.forEach((r, i) => {
    const h = (r.cashflow / max) * (cv.height * 0.45);
    g.fillStyle = r.cashflow >= 0 ? '#5fb85f' : '#d06060';
    g.fillRect(10 + i * bw + 1, h >= 0 ? mid - h : mid, Math.max(1, bw - 2), Math.abs(h));
  });
  g.strokeStyle = '#555';
  g.beginPath(); g.moveTo(10, mid); g.lineTo(cv.width - 10, mid); g.stroke();
  g.fillStyle = '#8a93a3';
  g.font = '10px system-ui';
  g.fillText('Flux de trésorerie annuel', 10, 12);
  g.fillText(`${n} ans`, cv.width - 44, cv.height - 6);
}

function outcomeHtml(r: Outcome): string {
  const spent = START_BUDGET - budget;
  const score = r.npv - spent;
  const col = (v: number) => (v > 0 ? '#7fd17f' : '#e07a7a');
  const f = forecast(currentEstimate(), plan);
  const verdict = score > 0 ? 'Projet rentable après déduction de l\'exploration.' : r.npv > 0 ? 'La mine est rentable, mais l\'exploration a coûté plus que le gain.' : 'La mine détruit de la valeur : teneurs ou cours plus faibles que prévu.';
  return `<div class="hint"><b>Exploitation terminée</b><br>${METHODS_NAME[plan.method]}, ${fmtT(r.oreT)} traités en ${r.years} ans, découverture ${r.strip.toFixed(1)}<br>VAN prévue ${fmtM(f.npv)}, VAN réelle <b style="color:${col(r.npv)}">${fmtM(r.npv)}</b><br>Exploration ${money(spent)}<br>Résultat final : <b style="color:${col(score)}">${fmtM(score)}</b><br>${verdict}</div>`;
}
const METHODS_NAME: Record<Method, string> = { pit: 'Fosse', ug: 'Souterrain' };

function updateResources() {
  const e = makeEcon(world.seed);
  $('prices').textContent = `Cours : cuivre ${Math.round(9000 * e.mult[0]).toLocaleString('fr-FR')} $/t, or ${Math.round(74 * 31.1 * e.mult[1]).toLocaleString('fr-FR')} $/oz, plomb + zinc ${Math.round(2700 * e.mult[2]).toLocaleString('fr-FR')} $/t. Le fer ne couvre pas le coût minier.`;
  $<HTMLButtonElement>('openMine').disabled = closed || !holes.length;
  $('outcome').innerHTML = mineOutcome ? outcomeHtml(mineOutcome) : '';
  let html = '<div class="hint">Aucun forage : pas d\'estimation.</div>';
  if (holes.length) {
    const model = currentEstimate();
    html = summaryHtml('Estimation par krigeage', summarize(model));
    const vs = model.variograms;
    if (vs) html += `<div class="hint"><b>Variogrammes</b> (pépite, portée)<br>${COMMODITIES.map((c, i) => `${c.name} : ${vs[i].fitted ? `${(100 * vs[i].c0 / (vs[i].c0 + vs[i].c)).toFixed(0)} %, ${Math.round(vs[i].a * CELL_M)} m` : 'défaut (données insuffisantes)'}`).join('<br>')}</div>`;
  }
  if (god) html += summaryHtml('Vérité (debug)', summarize((truthCache ??= trueModel(world))));
  $('resources').innerHTML = html;
}

function updateSurveyUi() {
  const def = SURVEYS.find((d) => d.kind === survey);
  const buy = $<HTMLButtonElement>('buy');
  if (!def || !sel) {
    buy.disabled = true;
    $('surveyInfo').textContent = def ? 'Aucune zone' : '';
  } else {
    const w = sel.x1 - sel.x0 + 1, h = sel.y1 - sel.y0 + 1;
    const n = stationCount(def, w, h);
    buy.disabled = false;
    $('surveyInfo').textContent = `${n} stations, ${money(n * def.rate)}`;
  }
  const layer = surveyLayer();
  const box = $('scale');
  if (!def || !layer) { box.innerHTML = ''; return; }
  const grad = Array.from({ length: 8 }, (_, i) => `rgb(${colormap(i / 7).map(Math.round).join(',')})`).join(',');
  box.innerHTML = `<div style="height:10px;background:linear-gradient(90deg,${grad});border-radius:3px"></div><div class="hint">${layer.lo.toFixed(1)} à ${layer.hi.toFixed(1)} ${def.unit}</div>`;
}

function draw() {
  const [W, H] = viewSize(mode);
  mapCv.width = W * S;
  mapCv.height = H * S;
  off.width = W;
  off.height = H;
  off.getContext('2d')!.putImageData(renderView(world, shade, { mode, pos, overlay, survey: surveyLayer(), blocks: mode === 'blocks' ? currentModel() : undefined }), 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(off, 0, 0, W * S, H * S);
  if (sel) {
    ctx.strokeStyle = '#fff';
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(sel.x0 * S, sel.y0 * S, (sel.x1 - sel.x0 + 1) * S, (sel.y1 - sel.y0 + 1) * S);
    ctx.setLineDash([]);
  }
  if (isPlan()) {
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
  updateResources();
  updateProduction();
  updateSurveyUi();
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
  surveyData = new Map();
  sel = null;
  estCache = null;
  truthCache = null;
  closed = false;
  mineOutcome = null;
  designing = false;
  $('history').innerHTML = world.history.map((l) => `<p>${l}</p>`).join('');
  refresh();
}

const cellAt = (e: MouseEvent) => {
  const r = mapCv.getBoundingClientRect();
  return {
    x: Math.min(NX - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * NX))),
    y: Math.min(NY - 1, Math.max(0, Math.floor(((e.clientY - r.top) / r.height) * NY))),
  };
};

function drillAt(x: number, y: number) {
  if (closed) { $('coords').textContent = 'La mine est ouverte : l\'exploration est terminée.'; return; }
  const cells = Number($<HTMLSelectElement>('holeLen').value);
  const real = Math.min(cells, world.topZ[y * NX + x] + 1);
  if (holeCost(real) > budget) { $('coords').textContent = 'Budget insuffisant pour ce forage.'; return; }
  const h = drillHole(world, holes.length + 1, x, y, cells);
  budget -= h.cost;
  holes.push(h);
  selected = h.id;
  refresh();
}

mapCv.addEventListener('mousedown', (e) => {
  if (!isPlan()) return;
  dragStart = cellAt(e);
});
mapCv.addEventListener('mouseup', (e) => {
  if (!isPlan() || !dragStart) return;
  const c = cellAt(e);
  const moved = Math.abs(c.x - dragStart.x) >= 2 || Math.abs(c.y - dragStart.y) >= 2;
  if (moved) {
    sel = { x0: Math.min(c.x, dragStart.x), y0: Math.min(c.y, dragStart.y), x1: Math.max(c.x, dragStart.x), y1: Math.max(c.y, dragStart.y) };
    refresh();
  } else drillAt(c.x, c.y);
  dragStart = null;
});

$('showBlocks').onclick = () => { mode = 'blocks'; survey = ''; $<HTMLSelectElement>('survey').value = ''; refresh(); };
$<HTMLInputElement>('truth').onchange = (e) => { showTruth = (e.target as HTMLInputElement).checked; refresh(); };
$('openMine').onclick = () => { if (!holes.length) return; designing = true; refresh(); };
$<HTMLSelectElement>('method').onchange = (e) => { plan.method = (e.target as HTMLSelectElement).value as Method; refresh(); };
$<HTMLInputElement>('cutoff').oninput = (e) => { plan.cutoff = Number((e.target as HTMLInputElement).value); refresh(); };
$<HTMLInputElement>('capacity').oninput = (e) => { plan.capacity = Number((e.target as HTMLInputElement).value); refresh(); };
$('launch').onclick = () => {
  if (closed) return;
  mineOutcome = realize(currentEstimate(), (truthCache ??= trueModel(world)), plan, world.seed);
  closed = true;
  refresh();
  drawCash(mineOutcome);
};
$('buy').onclick = () => {
  const def = SURVEYS.find((d) => d.kind === survey);
  if (!def || !sel || closed) return;
  const w = sel.x1 - sel.x0 + 1, h = sel.y1 - sel.y0 + 1;
  const cost = stationCount(def, w, h) * def.rate;
  if (cost > budget) { $('surveyInfo').textContent = 'Budget insuffisant.'; return; }
  const field = surveyField(world, def.kind);
  let data = surveyData.get(def.kind);
  if (!data) surveyData.set(def.kind, (data = new Float32Array(NX * NY).fill(NaN)));
  for (let by = sel.y0; by <= sel.y1; by += def.step) {
    for (let bx = sel.x0; bx <= sel.x1; bx += def.step) {
      const cx = Math.min(sel.x1, bx + (def.step >> 1)), cy = Math.min(sel.y1, by + (def.step >> 1));
      const v = field[cy * NX + cx];
      for (let y = by; y < Math.min(by + def.step, sel.y1 + 1); y++)
        for (let x = bx; x < Math.min(bx + def.step, sel.x1 + 1); x++) data[y * NX + x] = v;
    }
  }
  budget -= cost;
  sel = null;
  refresh();
};

mapCv.addEventListener('mousemove', (e) => {
  const r = mapCv.getBoundingClientRect();
  const [W, H] = viewSize(mode);
  const x = Math.floor(((e.clientX - r.left) / r.width) * W);
  const y = Math.floor(((e.clientY - r.top) / r.height) * H);
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  if (isPlan()) {
    const z = world.topZ[y * NX + x];
    $('coords').textContent = `E ${x * CELL_M} m, N ${y * CELL_M} m, altitude ${z * CELL_M} m, coût d'un forage ${money(holeCost(Math.min(Number($<HTMLSelectElement>('holeLen').value), z + 1)))}`;
  } else $('coords').textContent = '';
});

$<HTMLSelectElement>('view').onchange = (e) => {
  mode = (e.target as HTMLSelectElement).value as ViewMode;
  survey = '';
  $<HTMLSelectElement>('survey').value = '';
  refresh();
};
$<HTMLSelectElement>('survey').onchange = (e) => {
  survey = (e.target as HTMLSelectElement).value as SurveyKind | '';
  if (survey) mode = 'survey';
  else if (mode === 'survey') mode = 'surface';
  fillSelects();
  refresh();
};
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
