import './style.css';
import type { ContextId } from './geology/environment';
import { strikeOf, generateWorld, randomSeed, CELL_M, NX, NY, NZ, type World } from './geology/engine';
import { COMMODITIES, ROCK_INFO } from './geology/rocks';
import { colormap, hillshade, renderView, viewSize, VIEW_LABELS, type SurveyLayer, type ViewMode } from './render';
import { estimateModel, makeEcon, summarize, trueModel, type BlockModel, type Summary } from './blocks';
import { openDebrief } from './debrief';
import { forecast, founderShare, nominalRisk, potential, prudent, realize, scoreRealize, type Outcome, type Plan, type Method } from './mine';
import type { ProvinceId } from './geology/province';
import { relabelSurveys, SURVEYS, stationCount, surveyField, type SurveyKind } from './geophysics';
import { bestIntercept, drillHole, holeCost, type Hole } from './drill';

const S = 4;
const DIFFS = [{ name: 'Facile', budget: 4_000_000, k: 0.5 }, { name: 'Normale', budget: 3_000_000, k: 1 }, { name: 'Difficile', budget: 2_000_000, k: 1.4 }];
let diffIdx = 1;
let START_BUDGET = DIFFS[diffIdx].budget;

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
let abandoned = false;
let forcedCtx: ContextId | undefined;
let forcedProv: ProvinceId | undefined;
let hideVeg = false;
let viewedBlocks = false;
let ack0 = false;
let skipped = new Set<number>();
let guideHidden = false;
try { guideHidden = localStorage.getItem('orenco-guide') === 'off'; } catch { /* stockage indisponible */ }
let potentialNpv = 0;
let potentialPlan: Plan | null = null;
let scoreNpv = 0;
const plan: Plan = { method: 'pit', cutoff: 10, capacity: 2, rail: false };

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
  const keepSurvey = sv.value;
  sv.innerHTML = '';
  sv.add(new Option('Aucun levé affiché', ''));
  SURVEYS.forEach((d) => sv.add(new Option(`${d.label} (${d.rate} $/station)`, d.kind)));
  sv.value = keepSurvey;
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
  $<HTMLButtonElement>('abandon').disabled = closed;
  for (const id of ['method', 'cutoff', 'capacity', 'rail']) $<HTMLInputElement>(id).disabled = closed;
  const f = forecast(currentEstimate(), plan);
  const pr = prudent(currentEstimate(), plan);
  $('forecast').innerHTML = f.oreT
    ? `<b>Prévision</b> (teneurs estimées, cours constants)<br>Minerai ${fmtT(f.oreT)}, stérile ${fmtT(f.wasteT)}, découverture ${f.strip.toFixed(1)}<br>Durée ${f.years} ans, capex ${fmtM(f.capex)}<br>VAN prévue : <b style="color:${f.npv > 0 ? '#7fd17f' : '#e07a7a'}">${fmtM(f.npv)}</b><br>VAN prudente (aléas défavorables) : <b style="color:${pr.npv > 0 ? '#7fd17f' : '#e07a7a'}">${fmtM(pr.npv)}</b><br>Le réel peut être pire : les cours et les coûts varient.`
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

function rating(eff: number): string {
  return eff >= 0.8 ? 'Maître géologue' : eff >= 0.5 ? 'Bon projet' : eff >= 0.2 ? 'Correct' : eff > 0 ? 'Faible' : 'Perte';
}

function finalScore(): { share: number; score: number; eff: number } {
  const share = founderShare(START_BUDGET - budget, START_BUDGET);
  const score = abandoned ? 0 : share * scoreNpv;
  const eff = potentialNpv > 0 ? score / potentialNpv : abandoned ? 1 : score > 0 ? 1 : -1;
  return { share, score, eff };
}

function outcomeHtml(r: Outcome): string {
  const spent = START_BUDGET - budget;
  const { share, score, eff } = finalScore();
  const col = (v: number) => (v > 0 ? '#7fd17f' : '#e07a7a');
  if (abandoned) {
    const wise = potentialNpv <= 0;
    return `<div class="hint"><b>Projet abandonné</b><br>Score : 0 M$ (${money(spent)} d'exploration financés par les actionnaires).<br>${wise ? 'Aucune mine rentable n\'existait dans ce monde dans ces conditions : abandonner était le bon choix.' : `Une mine rentable existait (potentiel ${fmtM(potentialNpv)}). Vous êtes passé à côté.`}</div>`;
  }
  const f = forecast(currentEstimate(), plan);
  const k = r.risk;
  return `<div class="hint"><b>Exploitation terminée</b><br>${METHODS_NAME[plan.method]}, ${fmtT(r.oreT)} traités en ${r.years} ans, découverture ${r.strip.toFixed(1)}<br>Aléas : dilution ${(100 * k.dilution).toFixed(0)} %, récupération ${(100 * k.recovery).toFixed(0)} %, coûts d'exploitation x${k.opexMult.toFixed(2)}, capex x${k.capexMult.toFixed(2)}<br>VAN prévue ${fmtM(f.npv)}, VAN réelle aux cours de référence <b style="color:${col(scoreNpv)}">${fmtM(scoreNpv)}</b><br>VAN avec les cours réels du marché : ${fmtM(r.npv)} (hors score : vous ne contrôlez pas les cours)<br>Exploration ${money(spent)}, votre part ${(100 * share).toFixed(0)} %<br>Score : <b style="color:${col(score)}">${fmtM(score)}</b> (${(100 * share).toFixed(0)} % de ${fmtM(scoreNpv)})<br>Potentiel du monde (connaissance parfaite, sans dilution) : ${fmtM(potentialNpv)}<br>Efficacité : <b>${potentialNpv > 0 ? Math.max(-100, 100 * eff).toFixed(0) + ' %' : 'n/a'}</b>, ${rating(eff)}</div>`;
}

const METHODS_NAME: Record<Method, string> = { pit: 'Fosse', ug: 'Souterrain' };

function updateResources() {
  const e = makeEcon(world.seed, world.env, world.province);
  $('prices').textContent = `Cours par rapport à la référence : ${COMMODITIES.map((c, i) => `${c.name.toLowerCase()} x${e.mult[i].toFixed(2)}`).join(', ')}.${world.province.bulkSlot >= 0 ? ' Le fer n\'est exploitable qu\'avec un chemin de fer, qui se rentabilise sur de gros tonnages.' : ''}`;
  $<HTMLButtonElement>('openMine').disabled = closed || !holes.length;
  $('outcome').innerHTML = mineOutcome ? outcomeHtml(mineOutcome) : '';
  $('reopenDebrief').style.display = closed ? '' : 'none';
  let html = '<div class="hint">Aucun forage : pas d\'estimation.</div>';
  if (holes.length) {
    const model = currentEstimate();
    html = summaryHtml('Estimation par krigeage', summarize(model));
    if (model.anisotropy) html += `<div class="hint"><b>Anisotropie</b> : la continuité est ${model.anisotropy.toFixed(1)} fois plus longue à l\'horizontale qu\'à la verticale (ajustée sur tes forages). ${model.anisotropy > 6 ? 'Signature d\'une minéralisation en couche.' : ''}</div>`;
    const gp = model.goldPlane;
    if (gp) {
      const dip = Math.round((Math.acos(Math.min(1, Math.abs(gp.n[2]))) * 180) / Math.PI);
      const strike = (strikeOf(gp.n[0], gp.n[1]) + 90) % 180;
      html += `<div class="hint"><b>Filon aurifère détecté</b> : plan ajusté sur ${gp.inliers} forages, direction N${strike}°, pendage ${dip}°. L'estimation de l'or suit ce plan.</div>`;
    }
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
  off.getContext('2d')!.putImageData(renderView(world, shade, { mode, pos, overlay, survey: surveyLayer(), blocks: mode === 'blocks' ? currentModel() : undefined, hideVeg: god && hideVeg }), 0, 0);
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
      if (h.cells > 1 && h.plunge < 89) {
        ctx.strokeStyle = h.id === selected ? '#fff' : '#ffd400';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo((h.x + 0.5) * S, (h.y + 0.5) * S); ctx.lineTo(h.px[h.cells - 1] * S, h.py[h.cells - 1] * S); ctx.stroke();
        ctx.lineWidth = 1;
      }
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
    .join('') + (mode === 'surface' ? '<span><i style="background:rgb(60,130,215)"></i>Cours d\'eau</span><span><i style="background:rgb(52,96,46)"></i>Végétation</span>' : '');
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
    el.innerHTML = `<b>F${h.id}</b> (${h.x * CELL_M}, ${h.y * CELL_M}) ${h.cells * CELL_M} m, ${h.plunge >= 89 ? 'vertical' : `plongée ${h.plunge}° vers N${h.az}°`}<br>${parts.length ? parts.join('<br>') : 'Stérile'}`;
    el.onclick = () => { selected = h.id; refresh(); };
    box.appendChild(el);
  });
}

function hud() {
  const share = founderShare(START_BUDGET - budget, START_BUDGET);
  $('hud').innerHTML = `<span>Budget : <b>${money(budget)}</b></span><span>Forages : ${holes.length}</span><span>Dépensé : ${money(START_BUDGET - budget)}</span><span title="L'exploration est financée en émettant des actions : chaque dollar dépensé réduit votre part de la future mine.">Votre part : <b>${(100 * share).toFixed(0)} %</b></span>`;
}

const GUIDE: { title: string; text: string }[] = [
  { title: 'Lire la carte de surface', text: "Chaque couleur est une roche. Cherche les bandes qui se répètent (plis), les contacts décalés (failles), le disque rose ou sombre (intrusion) et les alignements en relief (dykes durs). La végétation et les alluvions masquent l'affleurement : seules les pentes raides et les roches dures percent. Les cours d'eau suivent la pente et transportent l'or vers l'aval, où il peut former des placers. Le contexte (montagne, jungle, désert...) change les coûts : lis la ligne Environnement. Quand tu as repéré une cible, clique sur « J'ai compris »." },
  { title: 'Acheter un levé', text: "Choisis un levé dans le panneau Levés, glisse sur la carte pour tracer la zone, puis achète. Le magnétisme repère le fer et les intrusions, la gravimétrie les roches denses, la polarisation provoquée les sulfures (attention : l'argilite carbonée donne un faux positif), la géochimie les minéralisations proches de la surface. Coûts à l'avance, rien n'est remboursé." },
  { title: 'Forer au moins 5 trous', text: "Un clic sur la carte implante un forage vertical. Le journal de carotte montre roches et teneurs. Resserre les forages autour de la cible, à 60 m environ : une ressource n'est « indiquée » qu'avec au moins 2 forages proches. Pour une faille ou un filon à fort pendage, incline le forage à contre-pendage : un trou vertical longe la structure au lieu de la recouper. Les roches dures coûtent plus cher à forer, et un forage s'arrête quand le budget est épuisé." },
  { title: 'Lire le modèle de blocs', text: "Clique sur « Afficher le modèle de blocs » et déplace la position pour changer d'altitude. Vert = rentable, rouge = perdant, pâle = inféré (trop peu de forages). Le panneau Ressources donne tonnages et teneurs, avec les variogrammes ajustés sur tes données." },
  { title: 'Concevoir la mine', text: "Clique sur « Concevoir la mine ». Fosse : moins chère mais elle exige de retirer du stérile. Souterrain : minerai seul, plus cher au mètre, meilleur en profondeur. Règle la marge minimale et la capacité. Le chemin de fer ouvre le fer : il exige de gros tonnages et une forte capacité pour se rentabiliser, sinon c'est un coût perdu. et compare la VAN prévue à la VAN prudente. Si la prudente est négative, ton projet est fragile." },
  { title: 'Décider', text: "Lance l'exploitation ou abandonne. Le résultat réel diffère de la prévision (teneurs vraies, cours, coûts, dilution). L'exploration est financée en émettant des actions : chaque dollar dépensé réduit ta part de la future mine (jusqu'à 50 % si tu vides le budget). Forer plus réduit l'incertitude mais coûte une part du gain : c'est l'arbitrage du métier. Le score ignore les cours du marché, que tu ne contrôles pas. Parfois, abandonner est la bonne décision." },
];

function stepDone(i: number): boolean {
  if (skipped.has(i)) return true;
  return [ack0, surveyData.size > 0, holes.length >= 5, viewedBlocks, designing || closed, closed][i];
}

function renderGuide() {
  const box = $('guide');
  if (guideHidden) { box.style.display = 'none'; return; }
  box.style.display = '';
  const cur = GUIDE.findIndex((_, i) => !stepDone(i));
  const items = GUIDE.map((g, i) => `<li class="${stepDone(i) ? 'done' : i === cur ? 'cur' : ''}">${g.title}</li>`).join('');
  const detail = cur < 0
    ? '<div class="step"><b>Guide terminé.</b> Change de graine ou de difficulté pour rejouer, ou lance le défi du jour.</div>'
    : `<div class="step"><b>${cur + 1}. ${GUIDE[cur].title}</b><br>${GUIDE[cur].text}</div>`;
  box.innerHTML = `<h2>Guide</h2><div class="hint">Objectif : trouver un gisement rentable avec le moins de dépenses possible, puis décider d'ouvrir une mine ou d'abandonner.</div><ol>${items}</ol>${detail}<div class="row">${cur === 0 ? '<button id="g-ack">J\'ai compris</button>' : ''}${cur >= 0 ? '<button id="g-skip">Passer cette étape</button>' : ''}<button id="g-hide">Masquer</button></div>`;
  const ack = document.getElementById('g-ack');
  if (ack) ack.onclick = () => { ack0 = true; renderGuide(); };
  const skip = document.getElementById('g-skip');
  if (skip) skip.onclick = () => { skipped.add(cur); renderGuide(); };
  $('g-hide').onclick = () => setGuide(true);
}

function setGuide(hidden: boolean) {
  guideHidden = hidden;
  try { localStorage.setItem('orenco-guide', hidden ? 'off' : 'on'); } catch { /* stockage indisponible */ }
  renderGuide();
}

function renderHistory() {
  $('history').innerHTML = god || closed
    ? world.history.map((l) => `<p>${l}</p>`).join('')
    : '<p>L\'histoire géologique de ce monde (failles, plis, intrusions) sera révélée au débriefing. À toi de la reconstituer à partir de la carte, des levés et des forages.</p>';
}

function refresh() {
  if (mode === 'blocks') viewedBlocks = true;
  renderHistory();
  renderGuide();
  renderScores();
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
  world = generateWorld(seed, forcedCtx, forcedProv);
  relabelSurveys(world);
  survey = '';
  if (mode === 'survey') mode = 'surface';
  overlay = -1;
  fillSelects();
  $('railRow').style.display = world.province.bulkSlot >= 0 ? '' : 'none';
  const e = world.env;
  $('envInfo').innerHTML = `<b>${world.province.label}</b><br>${world.province.summary}<br><b>${e.label}</b><br>Forages x${e.drill.toFixed(2)}, capex x${e.capex.toFixed(2)}, exploitation x${e.opex.toFixed(2)}, nappe à ${e.wt * CELL_M} m, végétation ${Math.round(e.veg * 100)} %`;
  shade = hillshade(world);
  holes = [];
  selected = -1;
  budget = START_BUDGET;
  surveyData = new Map();
  sel = null;
  estCache = null;
  truthCache = null;
  START_BUDGET = DIFFS[diffIdx].budget;
  budget = START_BUDGET;
  closed = false;
  mineOutcome = null;
  designing = false;
  abandoned = false;
  $('debrief').style.display = 'none';
  plan.rail = false;
  $<HTMLInputElement>('rail').checked = false;
  viewedBlocks = false;
  ack0 = false;
  skipped = new Set();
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
  if (closed) { $('coords').textContent = 'Le projet est clos : l\'exploration est terminée.'; return; }
  const cells = Number($<HTMLSelectElement>('holeLen').value);
  if (budget < holeCost(3)) { $('coords').textContent = 'Budget insuffisant pour forer.'; return; }
  const az = Number($<HTMLSelectElement>('azimuth').value), pl = Number($<HTMLSelectElement>('plunge').value);
  const h = drillHole(world, holes.length + 1, x, y, cells, budget, az, pl);
  budget -= h.cost;
  holes.push(h);
  selected = h.id;
  $('coords').textContent = h.truncated ? 'Forage interrompu : budget épuisé.' : h.cells < cells && pl < 90 ? 'Le forage est ressorti à flanc de relief ou a atteint le bord du modèle.' : '';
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
$<HTMLInputElement>('rail').onchange = (e) => { plan.rail = (e.target as HTMLInputElement).checked; refresh(); };
$<HTMLInputElement>('capacity').oninput = (e) => { plan.capacity = Number((e.target as HTMLInputElement).value); refresh(); };
function finish(o: Outcome) {
  mineOutcome = o;
  closed = true;
  const tru = (truthCache ??= trueModel(world));
  const pot = potential(tru, world.seed, DIFFS[diffIdx].k);
  potentialNpv = pot.npv;
  potentialPlan = pot.plan;
  scoreNpv = abandoned ? 0 : scoreRealize(currentEstimate(), tru, plan, world.seed, DIFFS[diffIdx].k).npv;
  const fs = finalScore();
  saveScore(fs.score, fs.eff);
  refresh();
  if (!abandoned) drawCash(o);
  showDebrief();
}

function showDebrief() {
  $('debrief').style.display = '';
  openDebrief($('dcontent'), {
    world, holes, est: currentEstimate(), tru: (truthCache ??= trueModel(world)), plan: { ...plan }, played: !abandoned,
    outcome: mineOutcome, potentialNpv, potentialPlan, spent: START_BUDGET - budget, diff: DIFFS[diffIdx].k,
    score: finalScore().score, share: finalScore().share,
  });
}
$('dclose').onclick = () => { $('debrief').style.display = 'none'; };
$('reopenDebrief').onclick = showDebrief;

$('launch').onclick = () => {
  if (closed) return;
  finish(realize(currentEstimate(), (truthCache ??= trueModel(world)), plan, world.seed, DIFFS[diffIdx].k));
};
$('abandon').onclick = () => {
  if (closed) return;
  abandoned = true;
  finish({ risk: nominalRisk('ug'), oreT: 0, wasteT: 0, strip: 0, years: 0, capex: 0, npv: 0, rows: [] });
};

const SCORE_KEY = 'orenco-scores';
function readScores(): Record<string, { best: number; eff: number; runs: number }> {
  try { return JSON.parse(localStorage.getItem(SCORE_KEY) || '{}'); } catch { return {}; }
}
function saveScore(score: number, eff: number) {
  try {
    const all = readScores();
    const key = `${world.seed}|${DIFFS[diffIdx].name}`;
    const e = all[key] ?? { best: -1e12, eff: -1, runs: 0 };
    e.runs++;
    if (score > e.best) { e.best = score; e.eff = eff; }
    all[key] = e;
    localStorage.setItem(SCORE_KEY, JSON.stringify(all));
  } catch { /* stockage indisponible */ }
}
function renderScores() {
  const rows = Object.entries(readScores()).sort((a, b) => b[1].eff - a[1].eff).slice(0, 5);
  $('scores').innerHTML = rows.length
    ? '<b>Meilleurs scores</b><br>' + rows.map(([k, v]) => { const [sd, df] = k.split('|'); return `graine ${sd} (${df}) : ${fmtM(v.best)}, efficacité ${Math.max(-100, 100 * v.eff).toFixed(0)} % (${v.runs} essai${v.runs > 1 ? 's' : ''})`; }).join('<br>')
    : '';
}
$<HTMLSelectElement>('prov').onchange = (e) => {
  forcedProv = ((e.target as HTMLSelectElement).value || undefined) as ProvinceId | undefined;
  newWorld(world.seed);
};
$<HTMLSelectElement>('ctx').onchange = (e) => {
  forcedCtx = ((e.target as HTMLSelectElement).value || undefined) as ContextId | undefined;
  newWorld(world.seed);
};
$<HTMLInputElement>('noveg').onchange = (e) => { hideVeg = (e.target as HTMLInputElement).checked; refresh(); };
$<HTMLSelectElement>('diff').onchange = (e) => {
  diffIdx = Number((e.target as HTMLSelectElement).value);
  newWorld(world.seed);
};
$('daily').onclick = () => {
  const d = new Date();
  const s = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  $<HTMLInputElement>('seed').value = String(s);
  newWorld(s);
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

$('helpBtn').onclick = () => setGuide(!guideHidden);
fillSelects();
newWorld(1);
