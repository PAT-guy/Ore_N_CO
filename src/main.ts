import { QUARRY_CONCESSIONS, readQuarryCompany, starterQuarry, type QuarryCompany } from './quarry-operations';
import { candidatesFor, effectText, JOBS, monthlyWageBill, wagePerShift, workforceEffects, type Worker as QuarryWorker } from './quarry-workers';
import { readQuarryShift } from './quarry-shift';
import { readSiteProduction } from './site-production';
import { NETWORKS, readSiteLayout, type NetworkKind } from './site-layout';
import { readFieldNotes, type FieldNote } from './field-notes';
import type { EstimateRequest } from './block-worker';
import { CAREER_CAPITAL, CAREER_MINIMUM, acceptConcession, careerConcession, careerOffers, careerProceeds, parseCareer, readCareer, settleConcession, writeCareer, type Decision } from './career';
import { drawSubsurface, ISOMETRIC_AZIMUTH, ISOMETRIC_ELEVATION, type VolumeColor } from './subsurface';
import { marketHtml } from './market';
import { SCHEMAS, playFormation } from './formation';
import { rockSwatch, rockTile } from './litho';
import { applyLevel, getLevel, LEVEL_INFO, setLevel, type Level } from './level';
import './style.css';
import type { ContextId } from './geology/environment';
import { northing, strikeOf, generateWorld, randomSeed, idx, CELL_M, NX, NY, NZ, type World } from './geology/engine';
import { COMMODITIES, ROCK_INFO } from './geology/rocks';
import { RIVER_COLOR, VEG_COLOR, surfaceCanvas } from './map-style';
import { colormap, hillshade, renderView, viewSize, VIEW_LABELS, type SurveyLayer, type ViewMode } from './render';
import { BX, BY, BZ, NBX, NBY, NBZ, estimateModel, HOUSE_BUFFER, villageFor, makeEcon, summarize, trueModel, type BlockModel, type Summary } from './blocks';
import { analyse, depositLocations, openDebrief, openSheets } from './debrief';
import { GEOMODELER_KEY, GEOMODELER_URL, toGeoModeler } from './geomodeler';
import { ATELIERS, MISSIONS, makeClassCode, parseClassCode, readProgress, saveProgress, unlocked, type Scenario } from './scenarios';
import { isProcessFor, LEACH_ASSUMED, LEACH_PRUDENT, LEACH_TEST_COST, LIMONITE_FE, PROCESS_SETS, PROCESSES, trueLeach, type Process } from './processing';
import { isUgMethod, misfit, oreEvidence, UG_METHODS, type OreEvidence, type UgMethod } from './ug-methods';
import { teacherHtml } from './teacher';
import { reportText } from './report';
import { flipNorth, readPitGeometry, design, forecast, forecastAtPrices, founderShare, marketIndex, nominalRisk, potential, prudent, realize, scoreRealize, type Outcome, type Plan, type Method } from './mine';
import { PROVINCES, type ProvinceId } from './geology/province';
import { relabelSurveys, SURVEYS, stationCount, surveyField, type SurveyKind } from './geophysics';
import { bestIntercept, BULK_COST, bulkSample, drillHole, holeCost, previewTrace, type Hole } from './drill';
import { GLOSSARY, T, glossaryHtml } from './glossary';
import { scoreInterp, type Measure, type Trace } from './interp';
import { readHole } from './system';
import { ALT_INFO } from './geology/engine';
import { bestCoreScore, playCoreQuiz } from './core-quiz';
import { watchUpdates } from './update';
import { GAME_VERSION, SAVE_FORMAT, clearSave, fingerprint, parseSave, readSave, writeSave, type SaveData, type SavedSurvey } from './save';
import { evaluate, predictionStats, provinceRocks, studyHtml, type Prediction } from './study';

const S = 4;
/** pixels du canevas par unité de dessin, pour une carte nette sur les écrans denses */
const HD = 2;
const DIFFS = [{ name: 'Facile', budget: 4_000_000, k: 0.5 }, { name: 'Normale', budget: 3_000_000, k: 1 }, { name: 'Difficile', budget: 2_000_000, k: 1.4 }];
let diffIdx = 1;
let START_BUDGET = DIFFS[diffIdx].budget;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const mapCv = $<HTMLCanvasElement>('map');
const ctx = mapCv.getContext('2d')!;
const off = document.createElement('canvas');

type Tool = 'inspect' | 'drill' | 'survey' | 'trace';
type Tab = 'explore' | 'estimate' | 'exploit' | 'world';

let world: World;
let shade: Float32Array;
let holes: Hole[] = [];
let selected = -1;
let fieldCursor: Cell | null = null;
let notes: FieldNote[] = [];
let comparison: Plan | null = null;
let budget = START_BUDGET;
let mode: ViewMode = 'surface';
let overlay = -1;
let god = false;
let pos = 40;
let survey: SurveyKind | '' = '';
let surveyData = new Map<string, Float32Array>();
interface Rect { x0: number; y0: number; x1: number; y1: number }
interface Cell { x: number; y: number }
let sel: Rect | null = null;
let corner: Cell | null = null;
let down: Cell | null = null;
let hover: Cell | null = null;
let pendingDrill: Cell | null = null;
let tool: Tool = 'inspect';
const isPlan = () => mode === 'surface' || mode === 'relief' || mode === 'slice' || mode === 'survey' || mode === 'blocks';
let estCache: { n: number; model: BlockModel } | null = null;
let estimateWorker: Worker | null = null;
let estimateWorkerAvailable = typeof Worker !== 'undefined';
let truthCache: BlockModel | null = null;
let showTruth = false;
let showUncertainty = false;
let showTargets = false;
let career = readCareer();
let inCareer = false;
let careerSaved = true;
let sold = false;
const careerMoney = (value: number) => value.toLocaleString('fr-FR') + ' $';
const careerLabels = { mine: 'Exploitation', sale: 'Vente', abandon: 'Abandon' };
let closed = false;
let mineOutcome: Outcome | null = null;
let designing = false;
let siteLayout = readSiteLayout();
let siteProduction = readSiteProduction(undefined, siteLayout);
let quarryShift = readQuarryShift(undefined, siteLayout);
let quarryCompany: QuarryCompany | null = null;
let quarryOperating = false;
let abandoned = false;
let forcedCtx: ContextId | undefined;
let forcedProv: ProvinceId | undefined;
let hideVeg = false;
/** roche surlignée depuis la légende, -1 si aucune */
let litRock = -1;
let surfaceKey = '';
let surfaceWorld: World | null = null;
let surfaceImg: HTMLCanvasElement;
let viewedBlocks = false;
let launchGuidePlanTried = false;
/** affleurements inspectés depuis le début de la partie : la première étape du guide en demande trois */
let inspections = 0;
let legendTapped = false;
let skipped = new Set<number>();
let guideHidden = false;
let guideOpen = false;
try { guideHidden = localStorage.getItem('orenco-guide') === 'off'; } catch { /* stockage indisponible */ }
let potentialNpv = 0;
let potentialPlan: Plan | null = null;
let scoreNpv = 0;
let lastLocs: Record<string, string> | null = null;
let scenario: Scenario | null = null;
let traces: Trace[] = [];
let measures: Measure[] = [];
let inspectedDip: Measure | null = null;
let showDips = true;
let visibleDips: Measure[] = [];
const samePoint = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y;
let curTrace: Trace | null = null;
let traceKind: 'contact' | 'faille' = 'contact';
let classCode: string | null = null;
let scenarioDone = false;
let started = false;
/** forages fournis au départ par l'atelier */
let givenHoles = 0;
let purchases: SavedSurvey[] = [];
let restoring = false;
let preds = new Map<number, Prediction>();
const predForm = { on: true, depth: 200, rock: -1, mineral: -1, conf: 0.7 };
/** outils et onglets déjà utilisés dans cette partie (atelier « Repérer les commandes ») */
const usedTools = new Set<Tool>();
const usedTabs = new Set<Tab>();
const defaultPlan: Plan = { method: 'pit', cutoff: 10, capacity: 2, rail: false, shallowFirst: false, enhancedProcessing: false, pitGeometry: undefined, startBySector: false, ugMethod: 'sublevel', process: 'flotation' };
/** essai de lixiviation payé dans cette partie */
let leachTested = false;
/** l'invitation à justifier la décision a déjà été affichée dans cette partie */
let reasonAsked = false;
const defaultProcess = (): Process => world.province.ore ? PROCESS_SETS[world.province.ore][0] : 'flotation';
const plan = { ...defaultPlan };

function syncPlanControls() {
  $<HTMLSelectElement>('method').value = plan.method;
  $<HTMLSelectElement>('ugMethod').value = plan.ugMethod ?? '';
  const processSelect = $<HTMLSelectElement>('process'), options = PROCESS_SETS[world.province.ore ?? 'sulfide'];
  processSelect.innerHTML = options.map(p => `<option value="${p}">${PROCESSES[p].name}</option>`).join('');
  processSelect.value = plan.process ?? '';
  $<HTMLSelectElement>('method').querySelector<HTMLOptionElement>('[value="ug"]')!.disabled = !!world.province.soft;
  $<HTMLInputElement>('cutoff').value = String(plan.cutoff);
  $<HTMLInputElement>('capacity').value = String(plan.capacity);
  $<HTMLInputElement>('rail').checked = !!plan.rail;
  $<HTMLInputElement>('shallowFirst').checked = !!plan.shallowFirst;
  $<HTMLInputElement>('enhancedProcessing').checked = !!plan.enhancedProcessing;
  $<HTMLInputElement>('pitStartBySector').checked = plan.startBySector === true;
  for (const [name, value] of Object.entries(flipNorth(readPitGeometry(plan.pitGeometry)))) {
    $<HTMLDetailsElement>('pitGeometry').querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${name}"]`)!.value = String(value);
  }
}

const cur = () => (typeof world !== 'undefined' && world?.province.currency) || '$';
/** En carrière, la géochimie des métaux n'a pas de sens : seuls magnétisme et gravimétrie restent. */
const visibleSurveys = () => (world?.province.quarry ? SURVEYS.filter((d) => d.kind === 'mag' || d.kind === 'grav') : SURVEYS);
const money = (n: number) => Math.round(n).toLocaleString('fr-FR') + ' ' + cur();
const fmtT = (t: number) => (t / 1e6).toFixed(2) + ' Mt';
const fmtM = (v: number) => (v / 1e6).toFixed(1) + ' M' + cur();
const share = (extra = 0) => founderShare(START_BUDGET - budget + extra, START_BUDGET);
const pct = (v: number) => `${Math.round(100 * v)} %`;

// ------------------------------------------------------------------ sélecteurs

function fillSelects() {
  const view = $<HTMLSelectElement>('view');
  view.replaceChildren();
  const opts: ViewMode[] = ['surface', 'relief', 'interpSec'];
  if (holes.length) opts.push('blocks', 'blocksSec');
  if (survey) opts.push('survey');
  if (god) opts.push('slice');
  if (god || closed) opts.push('secEW', 'secNS');
  // un levé par ligne : on les compare sans quitter la carte
  const shown = SURVEYS.filter((d) => d.kind === survey || surveyData.has(d.kind));
  for (const m of opts) {
    if (m === 'survey') continue;
    view.add(new Option(VIEW_LABELS[m], m));
  }
  shown.forEach((d) => view.add(new Option(d.label, `survey:${d.kind}`)));
  if (!opts.includes(mode)) mode = 'surface';
  view.value = mode === 'survey' ? `survey:${survey}` : mode;
  const sv = $<HTMLSelectElement>('survey');
  sv.replaceChildren();
  sv.add(new Option('Choisir un levé...', ''));
  visibleSurveys().forEach((d) => sv.add(new Option(`${d.label} (${d.rate} ${cur()}/station)`, d.kind)));
  sv.value = survey;
  $('svPills').innerHTML = visibleSurveys().map((d) => `<button class="pill${d.kind === survey ? ' on' : ''}" data-sv="${d.kind}" title="${d.rate} ${cur()} par station">${d.label.replace('Polarisation provoquée', 'PP').replace('Géochimie des sols', 'Géochimie').replace('Magnétisme aéroporté', 'Magnétisme').replace('Gravimétrie au sol', 'Gravimétrie')}</button>`).join('');
  document.querySelectorAll<HTMLButtonElement>('#svPills .pill').forEach((b) => (b.onclick = () => { sv.value = b.dataset.sv!; sv.dispatchEvent(new Event('change')); }));
  syncPills();
  const ov = $<HTMLSelectElement>('overlay');
  ov.replaceChildren();
  ov.add(new Option('Aucune', '-1'));
  COMMODITIES.forEach((c, i) => ov.add(new Option(c.name, String(i))));
  ov.value = String(overlay);
  $('ovWrap').style.display = god ? '' : 'none';
  const len = $<HTMLSelectElement>('holeLen');
  if (!len.options.length) {
    [10, 20, 40, 72].forEach((n) => len.add(new Option(`${n * CELL_M} m`, String(n))));
    len.value = '40';
  }
}

function updateSlider() {
  const sl = $<HTMLInputElement>('pos');
  const vertical = mode === 'slice' || mode === 'blocks';
  const show = vertical || mode === 'secEW' || mode === 'secNS' || mode === 'blocksSec' || mode === 'interpSec';
  $('posWrap').style.display = show ? '' : 'none';
  const max = vertical ? NZ - 1 : mode === 'secEW' || mode === 'blocksSec' || mode === 'interpSec' ? NY - 1 : NX - 1;
  sl.max = String(max);
  pos = Math.min(pos, max);
  sl.value = String(pos);
  $('posLabel').textContent = vertical ? ` altitude ${pos * CELL_M} m` : `${mode === 'blocksSec' || mode === 'interpSec' ? ' ligne de coupe' : ''} ${mode === 'secEW' || mode === 'blocksSec' || mode === 'interpSec' ? `N ${northing(pos)}` : `E ${pos * CELL_M}`} m`;
}

// ------------------------------------------------------------------ outils et onglets

function setTool(t: Tool) {
  usedTools.add(t);
  tool = t;
  pendingDrill = null;
  $('plan').style.display = 'none';
  corner = null;
  if (t !== 'survey') sel = null;
  document.querySelectorAll<HTMLButtonElement>('.tools button').forEach((b) => b.classList.toggle('on', b.dataset.tool === t));
  $('drillOpts').classList.toggle('show', t === 'drill');
  $('surveyOpts').classList.toggle('show', t === 'survey');
  $('inspectOpts').classList.toggle('show', t === 'inspect');
  $('traceOpts').classList.toggle('show', t === 'trace');
  if (t !== 'trace') finishTrace();
  mapCv.className = `t-${t}${t === 'survey' ? ' drag' : ''}`;
  if (t === 'survey' && survey) mode = 'survey';
  if (t === 'drill' || t === 'survey') setTab('explore', !narrow());
  hidePending();
  refresh();
}

const TAB_TITLES: Record<Tab, string> = { explore: 'Explorer', estimate: 'Estimer', exploit: 'Exploiter', world: 'Monde' };
let curTab: Tab = 'explore';
function setTab(t: Tab, open = true) {
  usedTabs.add(t);
  curTab = t;
  $('flyTitle').textContent = TAB_TITLES[t];
  if (open) $('side').classList.remove('closed');
  document.querySelectorAll<HTMLButtonElement>('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
  document.querySelectorAll<HTMLElement>('.tab').forEach((el) => el.classList.toggle('on', el.id === `tab-${t}`));
  if (open && t === 'estimate') updateResources();
  if (open && t === 'exploit') {
    updateProductionIntro();
    updateProduction();
  }
}

// ------------------------------------------------------------------ modèles

let sweep: { kind: string; x0: number; y0: number; x1: number; y1: number; row: number } | null = null;
function surveyLayer(): SurveyLayer | undefined {
  if (mode !== 'survey' || !survey) return undefined;
  let data = surveyData.get(survey) ?? new Float32Array(NX * NY).fill(NaN);
  if (sweep && sweep.kind === survey) {
    data = data.slice();
    for (let y = Math.max(sweep.y0, Math.floor(sweep.row)); y <= sweep.y1; y++) for (let x = sweep.x0; x <= sweep.x1; x++) data[y * NX + x] = NaN;
  }
  const vals: number[] = [];
  for (const v of data) if (!Number.isNaN(v)) vals.push(v);
  vals.sort((a, b) => a - b);
  const lo = vals.length ? vals[Math.floor(vals.length * 0.02)] : 0;
  const hi = vals.length ? vals[Math.floor(vals.length * 0.98)] : 1;
  return { data, lo, hi };
}

function invalidateEstimate() {
  estimateWorker?.terminate();
  estimateWorker = null;
  estCache = null;
}

function currentEstimate(): BlockModel {
  if (!estCache || estCache.n !== holes.length) {
    invalidateEstimate();
    estCache = { n: holes.length, model: estimateModel(world, holes) };
  }
  attachEvidence(estCache.model);
  estCache.model.leach = leachTested ? trueLeach(world.seed) : undefined;
  return estCache.model;
}

let evidence: { model: BlockModel; key: string; value: OreEvidence } | null = null;
/** Pendage du minerai déduit des carottes et des relevés du joueur, utilisé par les prévisions. */
function attachEvidence(model: BlockModel): OreEvidence {
  const key = measures.map(m => `${m.x},${m.y}`).join(' ');
  if (evidence?.model !== model || evidence.key !== key) {
    const value = oreEvidence(model, holes, measures, world.province.id);
    evidence = { model, key, value };
    model.dipAt = () => value.dip;
  }
  return evidence.value;
}

function requestEstimate(): BlockModel | null {
  if (estCache?.n === holes.length) return estCache.model;
  if (!estimateWorkerAvailable) return currentEstimate();
  if (estimateWorker) return null;

  const n = holes.length;
  const { seed, env, topZ, river, province } = world;
  const { rev0, bulkSlot, quarry, costs, radioactive, ore, density, soft, stratiform } = province;
  const request: EstimateRequest = { terrain: { seed, env, topZ, river, province: { rev0, bulkSlot, quarry, costs, radioactive, ore, density, soft, stratiform } }, holes };
  try {
    const worker = new Worker(new URL('./block-worker.ts', import.meta.url), { type: 'module' });
    estimateWorker = worker;
    const updateIfVisible = () => {
      if (curTab === 'estimate' && !$('side').classList.contains('closed')) updateResources();
    };
    worker.onmessage = (e: MessageEvent<BlockModel>) => {
      if (estimateWorker !== worker) return;
      worker.terminate();
      estimateWorker = null;
      estCache = { n, model: e.data };
      updateIfVisible();
    };
    const fallback = () => {
      if (estimateWorker !== worker) return;
      invalidateEstimate();
      estimateWorkerAvailable = false;
      updateIfVisible();
    };
    worker.onerror = (e) => { e.preventDefault(); fallback(); };
    worker.onmessageerror = fallback;
    worker.postMessage(request);
    return null;
  } catch {
    estimateWorkerAvailable = false;
    return currentEstimate();
  }
}

function currentModel(): BlockModel {
  if (showTruth && god) return (truthCache ??= trueModel(world));
  return currentEstimate();
}

// ------------------------------------------------------------------ panneaux

function summaryHtml(title: string, s: Summary): string {
  const g = s.indicated.grades.map((v, i) => `${COMMODITIES[i].name} ${v.toFixed(COMMODITIES[i].factor > 20 ? 0 : 2)} ${COMMODITIES[i].unit}`).filter((_, i) => s.indicated.grades[i] > 0.05);
  return `<div class="hint"><b>${title}</b><br>${T('Ressource indiquée', 'Indiquées')} : ${fmtT(s.indicated.tonnes)}, marge ${fmtM(s.indicated.margin)}<br>${g.join(', ') || 'aucune teneur'}<br>${T('Ressource inférée', 'Inférées')} : ${fmtT(s.inferred.tonnes)}, marge ${fmtM(s.inferred.margin)}<br>Le chiffrage complet se fait dans l'onglet Exploiter.</div>`;
}

function launchTutorialDrill() {
  const target = scenario?.launchTarget;
  return target && !holes.some(h => h.x === target.x && h.y === target.y && h.cells > 0) ? target : undefined;
}

function offersQuarryOperation() {
  return !inCareer && (!scenario || Boolean(scenario.deliveryTutorial)) && Boolean(world.province.quarry);
}

function guideLaunch(indicated = 0, projected?: Outcome, cautious?: Outcome) {
  const target = launchTutorialDrill();
  const next = $<HTMLButtonElement>('launchNext');
  const help = $('launchHelpDrill');
  const status = $('launchInstruction');
  const set = (step: number, message: string, label: string, action?: () => void) => {
    Array.from($('launchSteps').children).forEach((item, index) => {
      if (index + 1 === step) item.setAttribute('aria-current', 'step');
      else item.removeAttribute('aria-current');
    });
    status.textContent = message;
    next.textContent = label;
    next.hidden = !action;
    next.onclick = action ?? null;
  };
  const explore = () => {
    mode = 'surface';
    setTool('drill');
    if (!target) { mapCv.focus({ preventScroll: true }); return; }
    $<HTMLSelectElement>('holeLen').value = String(target.cells);
    $<HTMLSelectElement>('plunge').value = '90';
    syncPills();
    pendingDrill = { x: target.x, y: target.y };
    showPendingDrill(pendingDrill);
    $('pdOk').focus({ preventScroll: true });
    drawOverlays();
  };
  const estimate = () => {
    mode = 'blocks';
    setTab('estimate');
    refresh();
    $('estimateContinueLaunch').focus({ preventScroll: true });
  };
  help.hidden = closed || !holes.length || Boolean(target);
  help.onclick = explore;
  if (quarryOperating) set(4, 'Le chantier est en service. Ouvre la vue 3D pour gérer les commandes et avancer d’un poste.',
    'Ouvrir le chantier', () => $('openOperations3d').click());
  else if (scenario?.deliveryTutorial) set(4, 'Le plan de la carrière école est prêt. Mets le chantier en service pour expédier la première commande.',
    'Mettre en service', () => $('activateQuarry').click());
  else if (closed) set(4, abandoned ? 'Projet clôturé. Consulte le débriefing pour revoir ta décision.'
    : 'Exploitation lancée. Le débriefing compare la prévision au résultat.', 'Lire le débriefing', showDebrief);
  else if (target) set(1, 'Prépare le dernier forage sur la cible balisée. Lis l’aperçu puis clique sur « Forer » pour confirmer.',
    'Préparer le forage repère', explore);
  else if (!holes.length) set(1, 'La conception se débloque après un forage. Choisis un point sur la carte et valide le forage.',
    'Choisir un point de forage', explore);
  else if (!viewedBlocks && !designing) set(2,
    'Affiche les blocs estimés. Les blocs pâles restent inférés. Les ressources indiquées sont celles que le plan peut retenir.',
    'Afficher les blocs estimés', estimate);
  else if (!designing) set(3, 'Ouvre le plan minier pour choisir la méthode et vérifier le tonnage exploitable.',
    'Ouvrir le plan minier', () => $('openMine').click());
  else if (!projected?.oreT) {
    if (!indicated) set(2,
      'Lancer est grisé car aucun tonnage indiqué valorisable n’est disponible. Rapproche tes forages autour d’un intervalle prometteur, puis vérifie les blocs estimés.',
      'Revenir à la carte des blocs', estimate);
    else if (launchGuidePlanTried) set(3,
      'Les variantes essayées ne trouvent aucun minerai exploitable. Observe les blocs et les contraintes du site avant de forer une autre cible.',
      'Revoir les blocs', estimate);
    else set(3, 'Le plan actuel ne retient aucun minerai. Essaie une méthode ou un seuil de marge adaptés aux données.',
      'Chercher un plan de départ', () => {
        const model = currentEstimate();
        const base = { ...defaultPlan, pitGeometry: plan.pitGeometry, startBySector: plan.startBySector, cutoff: 0, capacity: .5 };
        const candidates: Plan[] = [
          base,
          ...UG_KEYS.map(ugMethod => ({ ...base, method: 'ug' as const, ugMethod })),
          ...(model.econ.bulkSlot >= 0 ? [{ ...base, rail: true }, ...UG_KEYS.map(ugMethod => ({ ...base, method: 'ug' as const, ugMethod, rail: true }))] : []),
        ];
        const eligible = world.province.soft || (quarryCompany && offersQuarryOperation())
          ? candidates.filter(candidate => candidate.method === 'pit') : candidates;
        const choices = eligible.flatMap(candidate => model.econ.ore ? PROCESS_SETS[model.econ.ore].map(process => ({ ...candidate, process })) : [candidate]).map(candidate => ({ candidate, outcome: prudent(model, candidate) }))
          .filter(choice => choice.outcome.oreT > 0).sort((a, b) => b.outcome.npv - a.outcome.npv);
        if (choices.length) { Object.assign(plan, choices[0].candidate); syncPlanControls(); }
        launchGuidePlanTried = !choices.length;
        refresh();
      });
  } else if (offersQuarryOperation() && plan.method === 'pit') set(4,
    `Plan prêt · ${fmtT(projected.oreT)} retenues. Mets la carrière en service pour gérer les postes, les commandes et la trésorerie.`,
    'Mettre en service', () => $('activateQuarry').click());
  else set(4, `Le bouton Lancer est disponible · ${fmtT(projected.oreT)} retenues. `
    + (cautious && cautious.npv <= 0 ? 'La VAN prudente est négative. Vérifie le risque avant de confirmer.' : 'Lis la prévision et la durée d’autorisation avant de confirmer.'),
    'Aller au lancement', () => { $('launch').scrollIntoView({ block: 'center' }); $('launch').focus({ preventScroll: true }); });
}

$('estimateContinueLaunch').onclick = () => { setTab('exploit'); refresh(); $('launchNext').focus({ preventScroll: true }); };

let quarryMonthRunning = false;
let quarryMonthSelection = 0;
let openJobPicker: string | undefined;
const quarryHistory = $<HTMLSelectElement>('quarryHistory');
quarryHistory.onchange = () => {
  quarryMonthSelection = Number(quarryHistory.value);
  renderQuarryCompany();
};
function tutorialOrdersDone() {
  return !scenario?.deliveryTutorial || ((quarryShift.contractProgress?.sand ?? 0) >= 300 - 1e-6
    && (quarryShift.contractProgress?.gravel ?? 0) >= 450 - 1e-6);
}

$('quarryAdvanceMonth').onclick = async () => {
  const company = quarryCompany;
  if (!company || !canAdvanceQuarryMonth(company)) return;
  quarryMonthRunning = true;
  renderQuarryCompany();
  $('quarryMonthReport').textContent = 'Simulation des postes de chaque concession…';
  try {
    const { advanceQuarryMonth } = await import('./quarry-month');
    if (company !== quarryCompany) return;
    const { quarryCompany: _company, ...current } = snapshot();
    const result = advanceQuarryMonth({ ...company, cash: budget }, current, getLevel() === 'expert',
      difficulty => DIFFS[difficulty]?.k ?? 1);
    quarryCompany = result.company;
    budget = result.company.cash;
    if (result.current) quarryShift = result.current;
    const summary = result.company.sites.map((site, i) => {
      const { processed, shipped, waste, exportedSpoil, spoilExportCost, revenue, costs, reasons } = result.reports[i];
      const tonnes = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' t';
      const totals = `${site.name} · ${result.counts[i]} poste(s) sur ${result.days} · ${tonnes(processed)} traitées · ${tonnes(shipped)} expédiées · ${tonnes(waste)} de stériles · Recettes ${money(revenue)} · Coûts ${money(costs)} · Solde ${money(revenue - costs)}`;
      return totals + (exportedSpoil ? ` · Stériles évacués ${tonnes(exportedSpoil)} pour ${money(spoilExportCost)}` : '') + [...reasons].map(([reason, count]) => ` · ${reason} (${count} poste(s))`).join('');
    }).join('\n') + (result.wages || result.unpaidDays ? `\nÉquipe · Salaires ${money(result.wages)}` : '')
      + (result.unpaidDays ? ` · Équipe absente ${result.unpaidDays} jour(s), salaires impayés` : '');
    const month = Math.floor(result.company.shifts / 30);
    quarryCompany.monthlyReports = [...(company.monthlyReports ?? []), { month, summary }].slice(-12);
    quarryMonthSelection = month;
    refresh();
    writeSave(snapshot());
  } catch (error) {
    console.error(error);
    quarryMonthRunning = false;
    renderQuarryCompany();
    $('quarryMonthReport').textContent = 'Le mois n’a pas avancé. Vérifie les sauvegardes des concessions.';
    return;
  } finally {
    if (quarryMonthRunning) { quarryMonthRunning = false; renderQuarryCompany(); }
  }
};

function expansionBlocker(company: QuarryCompany, index: number, price: number) {
  if (!tutorialOrdersDone()) return 'Livre les deux commandes du chantier école pour ouvrir la première concession.';
  if (index > 1) {
    const previous = company.sites[index - 1];
    const shipped = company.active === index - 1 ? quarryShift.dispatched : previous?.save?.quarryShift?.dispatched ?? 0;
    if (shipped <= 1e-6) return `Expédie un premier lot depuis ${previous.name} pour débloquer cette concession.`;
  }
  if (budget < price) return `Il manque ${money(price - budget)} en trésorerie pour cet achat.`;
  return '';
}

function canAdvanceQuarryMonth(company: QuarryCompany) {
  return !quarryMonthRunning && tutorialOrdersDone() && company.sites.some((site, i) =>
    !site.monthlyPaused && (i === company.active ? quarryOperating : site.save?.quarryOperating));
}

function renderQuarryCompany() {
  $('quarryCompany').hidden = !quarryCompany;
  if (!quarryCompany) return;
  const brief = QUARRY_CONCESSIONS[quarryCompany.active - 1]?.brief;
  $('quarrySiteBrief').hidden = !brief;
  $('quarrySiteBrief').textContent = brief ?? '';
  $('quarryCompanyBalance').textContent = `Trésorerie de l’entreprise ${money(budget)} · Mois ${1 + Math.floor(quarryCompany.shifts / 30)} · ${quarryCompany.shifts} postes joués`;
  $<HTMLButtonElement>('quarryAdvanceMonth').disabled = !canAdvanceQuarryMonth(quarryCompany);
  const history = quarryCompany.monthlyReports ?? [];
  $('quarryHistoryLabel').hidden = !history.length;
  quarryHistory.replaceChildren(...history.map(report => new Option(`Mois ${report.month}`, String(report.month))).reverse());
  const selectedReport = history.find(report => report.month === quarryMonthSelection) ?? history.at(-1);
  quarryHistory.value = selectedReport ? String(selectedReport.month) : '';
  if (!quarryMonthRunning) $('quarryMonthReport').textContent = selectedReport?.summary ?? '';
  renderWorkforce();
  const list = $('quarryCompanySites');
  list.replaceChildren();
  quarryCompany.sites.forEach((site, i) => {
    const button = document.createElement('button');
    button.textContent = site.name;
    button.disabled = quarryMonthRunning || quarryCompany?.active === i;
    button.onclick = () => switchQuarrySite(i);
    list.append(button);
    if (quarryCompany?.active === i ? quarryOperating : site.save?.quarryOperating) {
      const auto = document.createElement('label');
      const toggle = document.createElement('input');
      toggle.type = 'checkbox';
      toggle.checked = !site.monthlyPaused;
      toggle.disabled = quarryMonthRunning;
      toggle.onchange = () => {
        site.monthlyPaused = !toggle.checked;
        writeSave(snapshot());
        if (quarryCompany) $<HTMLButtonElement>('quarryAdvanceMonth').disabled = !canAdvanceQuarryMonth(quarryCompany);
      };
      auto.append(toggle, ` Simuler au mois · ${site.name}`);
      list.append(auto);
    }
    if (selectedReport && (quarryCompany?.active === i ? quarryOperating : site.save?.quarryOperating)) {
      const open = document.createElement('button');
      open.textContent = `Voir le chantier · ${site.name}`;
      open.disabled = quarryMonthRunning;
      open.onclick = () => {
        if (quarryCompany?.active !== i) switchQuarrySite(i);
        if (quarryCompany?.active === i) $('openOperations3d').click();
      };
      list.append(open);
    }
  });
  const nextIndex = quarryCompany.sites.length;
  const offer = QUARRY_CONCESSIONS[nextIndex - 1];
  const blocker = offer ? expansionBlocker(quarryCompany, nextIndex, offer.price) : '';
  $('quarryExpansionStatus').hidden = !blocker;
  $('quarryExpansionStatus').textContent = blocker;
  if (offer) {
    const buy = document.createElement('button');
    buy.textContent = `Acheter une concession · ${offer.name} · ${money(offer.price)}`;
    buy.disabled = quarryMonthRunning || Boolean(blocker);
    buy.onclick = () => switchQuarrySite(nextIndex);
    list.append(buy);
  }
}

function hireWorker(job: string, worker: QuarryWorker) {
  if (!quarryCompany) return;
  quarryCompany.workforce = { ...quarryCompany.workforce, [job]: worker };
  openJobPicker = undefined;
  onWorkforceChanged();
}

function fireWorker(job: string) {
  if (!quarryCompany) return;
  const workforce = { ...quarryCompany.workforce };
  delete workforce[job];
  quarryCompany.workforce = workforce;
  onWorkforceChanged();
}

function onWorkforceChanged() {
  renderQuarryCompany();
  if (operationsView) operationsView.renderWorkers(siteLayout, quarryCompany?.workforce ?? {});
  autosave();
  writeSave(snapshot());
}

function renderWorkforce() {
  if (!quarryCompany) return;
  const host = $('quarryJobs');
  host.replaceChildren();
  const workforce = quarryCompany.workforce ?? {};
  $('quarryWageBill').textContent = `Masse salariale ${money(monthlyWageBill(workforce))} par mois, soit ${money(wagePerShift(workforce))} par poste joué, même si le poste ne produit rien.`;
  for (const job of JOBS) {
    const row = document.createElement('div');
    row.className = 'card';
    const hired = workforce[job.id];
    const head = document.createElement('div');
    head.className = 'row';
    const label = document.createElement('b');
    label.textContent = job.label;
    head.append(label);
    if (hired) {
      const info = document.createElement('span');
      info.className = 'hint';
      info.textContent = `${hired.name} · compétence ${hired.skill}/100 · ${effectText(hired)} · ${money(hired.wage)}/mois`;
      const fire = document.createElement('button');
      fire.type = 'button';
      fire.textContent = 'Licencier';
      fire.onclick = () => fireWorker(job.id);
      head.append(info, fire);
    } else {
      const info = document.createElement('span');
      info.className = 'hint';
      info.textContent = 'Vacant';
      const recruit = document.createElement('button');
      recruit.type = 'button';
      recruit.textContent = openJobPicker === job.id ? 'Masquer' : 'Recruter';
      recruit.onclick = () => { openJobPicker = openJobPicker === job.id ? undefined : job.id; renderWorkforce(); };
      head.append(info, recruit);
    }
    row.append(head);
    const lesson = document.createElement('p');
    lesson.className = 'hint';
    lesson.textContent = job.lesson;
    row.append(lesson);
    if (!hired && openJobPicker === job.id) {
      const candidates = candidatesFor(world.seed, month(), job.id);
      const picks = document.createElement('div');
      picks.className = 'row';
      for (const candidate of candidates) {
        const pick = document.createElement('button');
        pick.type = 'button';
        pick.textContent = `${candidate.name} · ${candidate.skill}/100 · ${effectText(candidate)} · ${money(candidate.wage)}/mois`;
        pick.onclick = () => hireWorker(job.id, candidate);
        picks.append(pick);
      }
      row.append(picks);
    }
    host.append(row);
  }
}

function switchQuarrySite(index: number) {
  const company = quarryCompany;
  if (!company || company.active === index || quarryMonthRunning) return;
  const purchase = !company.sites[index];
  const offer = purchase && index === company.sites.length ? QUARRY_CONCESSIONS[index - 1] : undefined;
  if (purchase && (!offer || expansionBlocker(company, index, offer.price))) return;
  $('quarryMonthReport').textContent = '';
  const { quarryCompany: _company, ...current } = snapshot();
  const sites = company.sites.slice();
  sites[company.active] = { ...sites[company.active], save: current };
  const existing = sites[index]?.save;
  const cash = budget - (offer?.price ?? 0);
  if (offer) sites.push({ name: offer.name });
  else sites[index] = { ...sites[index], save: undefined };
  const next = { ...company, cash, active: index, sites };
  if (existing) restore({ ...existing, budget: cash, quarryCompany: next });
  else if (offer) {
    startFree(offer.seed, 'carriere', offer.context, 0);
    Object.assign(plan, { cutoff: 0, capacity: .5, startBySector: true });
    syncPlanControls();
    budget = cash;
    quarryCompany = next;
  }
  setTab('exploit');
  refresh();
  writeSave(snapshot());
}

$('activateQuarry').onclick = () => {
  if (!designing || closed || quarryOperating || !offersQuarryOperation() || plan.method !== 'pit') return;
  if (!forecast(currentEstimate(), plan).oreT) return;
  quarryCompany ??= { cash: budget, shifts: 0, active: 0, sites: [{ name: 'Carrière de départ' }] };
  // Le passage en service conserve le plan, les stocks et les équipements.
  quarryOperating = true;
  refresh();
  writeSave(snapshot());
  $('openOperations3d').click();
};

/** Trois points de départ sur le plan minier, à affiner ensuite avec les réglages détaillés. */
type Suggestion = { label: string; hint: string; plan: Plan };
let suggestionCache: { model: BlockModel; key: string; list: Suggestion[] } | null = null;
function suggestPlans(model: BlockModel): Suggestion[] {
  const key = `${plan.rail}/${attachEvidence(model).dip}/${leachTested}`;
  if (suggestionCache?.model !== model || suggestionCache.key !== key) suggestionCache = { model, key, list: computeSuggestions(model) };
  return suggestionCache.list;
}

function computeSuggestions(model: BlockModel): Suggestion[] {
  const best = (method: Method, capacities: number[], processes = model.econ.ore ? PROCESS_SETS[model.econ.ore] : [plan.process]) => {
    let p: Plan = { method, ugMethod: plan.ugMethod, process: processes[0], cutoff: 0, capacity: capacities[0], rail: plan.rail };
    let v = -Infinity;
    // en souterrain, le choix se fait sur la VAN prudente : elle pénalise une méthode dont le pendage n'est pas vérifié
    for (const ugMethod of method === 'ug' ? UG_KEYS : [plan.ugMethod]) for (const process of processes) for (const cutoff of [0, 10, 20, 40]) {
      const base = { method, ugMethod, process, cutoff, rail: plan.rail }, d = design(model, { ...base, capacity: 1 });
      for (const capacity of capacities) {
        const cand = { ...base, capacity };
        const npv = method === 'ug' ? prudent(model, cand, d).npv : forecast(model, cand, d).npv;
        if (npv > v) { v = npv; p = cand; }
      }
    }
    return p;
  };
  if (model.econ.ore === 'laterite') {
    const all = [0.5, 1, 1.5, 2, 3, 4, 6, 8, 10], plant = best('pit', all, ['smelt', 'hpal']);
    return [
      { label: 'Export du brut', hint: 'Investissement le plus faible. Seule la saprolite riche se vend bien.', plan: best('pit', all, ['export']) },
      { label: `Une usine · ${PROCESSES[plant.process!].name}`, hint: 'Le procédé unique qui rapporte le plus, d’après tes teneurs en nickel et en fer.', plan: plant },
      { label: 'Deux usines', hint: 'Limonite et saprolite traitées séparément. Il faut un grand tonnage bien foré.', plan: best('pit', all, ['duo']) },
    ];
  }
  const ug = best('ug', [0.5, 1, 1.5, 2, 3]);
  return [
    { label: `Souterrain · ${UG_METHODS[ug.ugMethod!].name}`, hint: `Méthode retenue d'après tes données. ${attachEvidence(model).text}`, plan: ug },
    { label: 'Fosse mesurée', hint: 'Compromis tonnage et découverture, pour un gisement de taille moyenne.', plan: best('pit', [0.5, 1, 2, 3]) },
    { label: 'Grande fosse', hint: 'Mise de départ plus lourde, seulement si le tonnage indiqué la justifie.', plan: best('pit', [4, 6, 8, 10]) },
  ];
}

function renderPlanSuggestions() {
  const box = $('planSuggestions');
  if (closed || quarryOperating) { box.hidden = true; return; }
  const model = currentEstimate();
  const suggestions = suggestPlans(model);
  box.hidden = false;
  box.innerHTML = `<h3>Trois points de départ</h3><p class="hint">Mêmes teneurs estimées, meilleure marge et capacité trouvées pour chaque stratégie. Choisis-en un, puis affine-le dans « Ajuster le plan » si besoin.</p>` +
    suggestions.map((s, i) => {
      const f = forecast(model, s.plan), pr = prudent(model, s.plan);
      return `<div class="plan-suggestion"><b>${s.label}</b><br><span class="hint">${s.hint}</span><br>${f.oreT ? `Minerai ${fmtT(f.oreT)} · ${T('Capex', 'capex')} ${fmtM(f.capex)} · fourchette ${fmtM(pr.npv)} à ${fmtM(f.npv)}` : 'Aucun minerai retenu'}<button type="button" data-plan="${i}">Essayer</button></div>`;
    }).join('');
  box.querySelectorAll<HTMLButtonElement>('button[data-plan]').forEach((btn) => {
    btn.onclick = () => {
      Object.assign(plan, suggestions[Number(btn.dataset.plan)].plan);
      syncPlanControls();
      refresh();
    };
  });
}

/** Verdict d'abord, chiffres ensuite : étape 3 « Décider » de l'onglet Exploiter. */
function planVerdictHtml(f: Outcome, pr: Outcome, indicated: number): string {
  const mineable = `Ressource indiquée valorisée ${fmtT(indicated)} · Réserve simulée (minerai retenu) ${fmtT(f.oreT)}. Seul le tonnage retenu entre dans la prévision du projet.`;
  if (!f.oreT) {
    return `<div class="verdict warn"><b>Aucun plan retenu</b><p>Aucun bloc indiqué ne passe ce seuil avec cette méthode. Dans « Ajuster le plan », fore davantage ou baisse la marge minimale.</p><p class="hint">${mineable}</p></div>`;
  }
  const col = (v: number) => (v > 0 ? '#7fd17f' : '#e07a7a');
  const label = pr.npv > 0 ? 'Projet solide' : f.npv > 0 ? 'Projet fragile' : 'Projet perdant';
  const cls = pr.npv > 0 ? 'good' : f.npv > 0 ? 'warn' : 'bad';
  const detail = pr.npv > 0
    ? 'Le scénario prudent reste positif : la marge résiste à une teneur ou des coûts moins favorables que prévu.'
    : f.npv > 0
      ? 'La prévision est positive, mais le scénario prudent est déficitaire. La teneur réelle est rarement aussi bonne que celle estimée.'
      : 'Les deux scénarios sont déficitaires avec ce plan.';
  return `<div class="verdict ${cls}"><b>${label}</b><p>${detail}</p>
    <p>Fourchette la plus probable pour ta part : <b>${fmtM(share() * pr.npv)}</b> (prudente) à <b>${fmtM(share() * f.npv)}</b> (optimiste).</p>
    <details><summary>Pourquoi ce résultat</summary>
      <p class="hint">${mineable}</p>
      <p>Minerai ${fmtT(f.oreT)}, stérile ${fmtT(f.wasteT)}, ${T('Découverture', 'découverture')} ${f.strip.toFixed(1)}<br>Durée ${f.years} an${f.years > 1 ? 's' : ''}, ${T('Capex', 'capex')} ${fmtM(f.capex)}<br>${permitLine(f)}<br>${timelineSvg(f)}<br>${T('VAN', 'VAN prévue')} : <b style="color:${col(f.npv)}">${fmtM(f.npv)}</b><br>${T('VAN prudente')} : <b style="color:${col(pr.npv)}">${fmtM(pr.npv)}</b></p>
    </details>
  </div>`;
}

const oreHit = () => holes.some(h => h.grade.some((g, s) => s !== world.province.bulkSlot && g.some(v => v * COMMODITIES[s].factor >= COMMODITIES[s].cutoff)));

function updateProcessPanel(f: Outcome) {
  const ore = world.province.ore;
  $('processPanel').hidden = !isProcessFor(ore, plan.process);
  if (!isProcessFor(ore, plan.process)) return;
  $<HTMLSelectElement>('process').disabled = closed;
  const def = PROCESSES[plan.process], wt = world.env.wt * CELL_M, oxide = f.oxideShare ?? 0;
  $('processLesson').textContent = `Convient à : ${def.fit}. ${def.lesson}`;
  if (ore === 'laterite') {
    const warn = !f.oreT ? '' : plan.process === 'hpal' && oxide < .5 ? ' <b>Beaucoup de saprolite :</b> son magnésium consommera l’acide.'
      : (plan.process === 'smelt' || plan.process === 'export') && oxide > .3 ? ' <b>Beaucoup de limonite :</b> ce débouché la valorise mal.' : '';
    $('processEvidence').innerHTML = `<b>Tes données :</b> le tri se fait sur le fer. À partir de ${LIMONITE_FE} % c’est de la limonite, en dessous de la saprolite. ${f.oreT ? `Minerai retenu par ce plan : ${pct(oxide)} de limonite, ${pct(1 - oxide)} de saprolite.` : ''}${warn}`;
    $('leachTest').hidden = true;
    return;
  }
  const mix = f.oreT ? `Minerai retenu par ce plan : ${pct(oxide)} oxydé, ${pct(1 - oxide)} sulfuré.` : '';
  const warn = !f.oreT ? '' : plan.process === 'flotation' && oxide > .4 ? ' <b>Beaucoup d’oxydé :</b> la flottation en perdra une bonne part.'
    : plan.process === 'leach' && oxide < .6 ? ' <b>Beaucoup de sulfuré :</b> la lixiviation le dissout mal.' : '';
  const response = leachTested ? `Essai réalisé : ce minerai rend ${pct(trueLeach(world.seed))} d’une lixiviation idéale.`
    : plan.process === 'flotation' ? '' : `<b>Réponse à la lixiviation non testée :</b> la prévision suppose ${pct(LEACH_ASSUMED)}, le scénario prudent ${pct(LEACH_PRUDENT)}. Argiles, carbonates et pyrite peuvent la dégrader.`;
  $('processEvidence').innerHTML = `<b>Tes données :</b> la nappe est à ${wt} m. Au-dessus, les sulfures sont oxydés. ${mix}${warn} ${response}`;
  const test = $<HTMLButtonElement>('leachTest');
  test.hidden = leachTested;
  test.disabled = closed || budget < LEACH_TEST_COST || !oreHit();
  test.textContent = `Essai de lixiviation sur carotte · ${money(LEACH_TEST_COST)}`;
  test.title = oreHit() ? '' : 'Il faut une carotte minéralisée.';
}

function updateProduction() {
  renderQuarryCompany();
  $('activateQuarry').hidden = true;
  $('quarryOperatingStatus').hidden = !quarryOperating;
  $('quarryOperatingStatus').textContent = quarryOperating ? 'Carrière en service. Les postes joués dans la vue 3D affectent la trésorerie et l’avancement.' : '';
  $('outcome').innerHTML = mineOutcome ? outcomeHtml(mineOutcome) : '';
  $('reopenDebrief').style.display = closed ? '' : 'none';
  $('prod').style.display = designing || closed ? '' : 'none';
  $('openMine').style.display = designing || closed ? 'none' : '';
  if (!designing && !closed) { guideLaunch(); return; }
  renderPlanSuggestions();
  $('cutoffTerm').innerHTML = T('Marge minimale');
  $('cutoffLabel').textContent = `${plan.cutoff} $/t`;
  $('capLabel').textContent = `${plan.capacity} Mt/an`;
  $<HTMLButtonElement>('abandon').disabled = closed;
  $<HTMLTextAreaElement>('reason').readOnly = closed;
  $('reasonRow').hidden = quarryOperating || Boolean(scenario?.deliveryTutorial);
  $('phaseRow').hidden = plan.method !== 'pit';
  $('ugPanel').hidden = plan.method !== 'ug' || !plan.ugMethod;
  $<HTMLSelectElement>('ugMethod').disabled = closed;
  if (plan.method === 'ug' && plan.ugMethod) {
    const def = UG_METHODS[plan.ugMethod], ev = attachEvidence(currentEstimate()), bad = misfit(plan.ugMethod, ev.dip);
    $('ugLesson').textContent = `Convient à : ${def.fit}. ${def.lesson}`;
    $('ugEvidence').innerHTML = `<b>Tes données :</b> ${ev.text} ${plan.ugMethod === 'fill' ? 'Les tranches remblayées s’en accommodent.'
      : ev.dip === undefined ? '<b>Choix non vérifié :</b> la prévision suppose que la méthode convient, le scénario prudent en doute.'
      : bad > .05 ? `<b>Méthode ${bad > .6 ? 'inadaptée' : 'mal adaptée'} :</b> minerai perdu, dilution et surcoût sont déjà comptés dans la prévision.`
      : 'La méthode convient à ces données.'}`;
  }
  const geometryPanel = $<HTMLDetailsElement>('pitGeometry');
  geometryPanel.hidden = plan.method !== 'pit';
  geometryPanel.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select').forEach(field => {
    field.disabled = closed || quarryOperating;
  });
  $('treatmentRow').hidden = !!world.province.costs || !!world.province.quarry || world.province.ore === 'laterite';
  for (const id of ['method', 'cutoff', 'capacity', 'rail', 'shallowFirst', 'enhancedProcessing']) $<HTMLInputElement>(id).disabled = closed;
  if (quarryOperating) $<HTMLSelectElement>('method').disabled = true;
  const model = currentEstimate();
  const f = forecast(model, plan);
  const pr = prudent(model, plan);
  updateProcessPanel(f);
  if (!geometryPanel.hidden && geometryPanel.open) {
    const { ore, sequence } = design(model, plan);
    const columns = new Set(sequence.map(b => b % (NBX * NBY)));
    const depth = sequence.reduce((max, b) => Math.max(max, model.depthM[b]), 0);
    const oreBlocks = new Set(ore);
    let initialWaste = 0;
    for (const b of sequence) {
      if (oreBlocks.has(b)) break;
      initialWaste += model.tonnes[b];
    }
    $('pitGeometrySummary').textContent = sequence.length
      ? `Emprise excavée ${(columns.size * BX * BY * CELL_M ** 2 / 10_000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} ha · Profondeur estimée ${Math.round(depth)} m · Brut ${fmtT(f.oreT)} · Stériles ${fmtT(f.wasteT)}, dont ${fmtT(initialWaste)} avant le premier brut.`
      : 'Aucune fosse exploitable dans ces limites.';
    $<HTMLButtonElement>('pitPreview').disabled = !sequence.length;
  }
  if ($<HTMLDetailsElement>('productionReview').open) updateProductionReview(f);

  const indicated = summarize(model).indicated.tonnes;
  $('clearPlan').hidden = !comparison;
  $<HTMLButtonElement>('pinPlan').disabled = closed;
  $('planTable').innerHTML = comparison
    ? comparePlans(comparison, forecast(model, comparison), prudent(model, comparison), f, pr)
    : 'Mémorise le plan actuel puis change un réglage.';
  const offer = careerProceeds(pr.npv, 'sale');
  $('careerOffer').hidden = !inCareer || closed;
  $('careerOffer').textContent = offer > 0
    ? `Offre de rachat pour ce plan · ${careerMoney(offer)} (0,6 % de la VAN prudente, plafonné à 1,8 M$).`
    : 'Aucune offre de rachat pour ce plan. Les acheteurs exigent une VAN prudente positive.';
  const sell = $<HTMLButtonElement>('sellProject');
  sell.hidden = !inCareer;
  sell.disabled = closed || offer <= 0;
  $('verdict').innerHTML = planVerdictHtml(f, pr, indicated);
  const operatingRoute = offersQuarryOperation() && plan.method === 'pit';
  $('activateQuarry').hidden = closed || quarryOperating || !operatingRoute || !f.oreT;
  $('launch').hidden = quarryOperating || operatingRoute;
  $('abandon').hidden = quarryOperating || Boolean(scenario?.deliveryTutorial);
  $<HTMLButtonElement>('launch').disabled = closed || !f.oreT || quarryOperating;
  guideLaunch(indicated, f, pr);
}

function updateProductionReview(base?: Outcome) {
  const model = currentEstimate();
  const nominal = base ?? forecast(model, plan);
  const change = Number($<HTMLInputElement>('priceStress').value);
  const sensitivity = change ? forecastAtPrices(model, plan, 1 + change / 100) : nominal;
  const wetOre = design(model, plan).ore.reduce((tonnes, b) =>
    tonnes + (model.depthM[b] > model.econ.wtDepthM ? model.tonnes[b] : 0), 0);
  const lines = nominal.rows.slice(0, 3).map((row) =>
    `<li>Année ${row.year} · Minerai ${fmtT(row.oreT)} · Stérile ${fmtT(row.wasteT)} · Flux ${fmtM(row.cashflow)}</li>`);
  $('productionReviewText').innerHTML = nominal.oreT
    ? `<p>Cours ${change > 0 ? '+' : ''}${change} % · VAN ${fmtM(sensitivity.npv)} contre ${fmtM(nominal.npv)} aux cours de référence. Les blocs prévus restent identiques.</p>
       <p>Instruction ${nominal.permitYears} an(s) · Emprise modélisée ${nominal.areaHa.toFixed(1)} ha · Fermeture ${fmtM(nominal.closure)}.</p>
       <p>Minerai retenu sous la nappe · ${fmtT(wetOre)}. Le coût de pompage est inclus dans la prévision.</p>
       <h3>Premières années du plan nominal</h3><ul>${lines.join('')}</ul>`
    : 'Ce plan ne retient aucun minerai. Aucun calendrier de production à comparer.';
}

function comparePlans(reference: Plan, base: Outcome, cautious: Outcome, current: Outcome, currentCautious: Outcome): string {
  const title = (p: Plan) => `${methodName(p)}, ${p.capacity} Mt/an, marge ${p.cutoff} ${cur()}/t${p.rail ? ', rail' : ''}${p.shallowFirst && p.method === 'pit' ? ', deux phases' : ''}${isProcessFor(world.province.ore, p.process) ? `, ${PROCESSES[p.process].name.toLowerCase()}` : ''}${p.enhancedProcessing ? ', traitement renforcé' : ''}`;
  const rows = [
    ['Minerai retenu', fmtT(base.oreT), fmtT(current.oreT)],
    ['Stérile', fmtT(base.wasteT), fmtT(current.wasteT)],
    ['Investissement', fmtM(base.capex), fmtM(current.capex)],
    ['Dossier et fermeture', fmtM(base.permitCost + base.closure), fmtM(current.permitCost + current.closure)],
    ['VAN prévue', fmtM(base.npv), fmtM(current.npv)],
    ['VAN prudente', fmtM(cautious.npv), fmtM(currentCautious.npv)],
  ];
  return `<p>Mêmes teneurs estimées et mêmes hypothèses de cours.</p><div class="compare-scroll"><table class="plan-compare"><thead><tr><th scope="col">Indicateur</th><th scope="col">Mémorisé<br>${title(reference)}</th><th scope="col">Actuel<br>${title(plan)}</th></tr></thead><tbody>${rows.map(([label, a, b]) => `<tr><th scope="row">${label}</th><td>${a}</td><td>${b}</td></tr>`).join('')}</tbody></table></div>`;
}

function drawCash(o: Outcome, upto = o.rows.length, rehab = 0) {
  const cv = $<HTMLCanvasElement>('cash');
  cv.style.display = '';
  cv.width = cv.clientWidth || 300;
  cv.height = Math.round(cv.width / 2);
  const g = cv.getContext('2d')!;
  g.fillStyle = '#101216';
  g.fillRect(0, 0, cv.width, cv.height);
  const n = o.rows.length;
  const max = Math.max(1, ...o.rows.map((r) => Math.abs(r.cashflow)));
  const bw = (cv.width - 20) / Math.max(n, 1);
  const mid = cv.height * 0.6;
  // schéma de fosse : profondeur proportionnelle aux tonnes déjà extraites
  const tot = o.rows.reduce((a, r) => a + r.oreT + r.wasteT, 0) || 1;
  const done = o.rows.slice(0, upto).reduce((a, r) => a + r.oreT + r.wasteT, 0) / tot;
  const pw = cv.width * 0.32, px0 = cv.width - pw - 8, py0 = 18, ph = cv.height * 0.34;
  g.fillStyle = '#3a3328'; g.fillRect(px0, py0, pw, ph);
  const d = Math.sqrt(done) * ph * 0.95, half = Math.sqrt(done) * pw * 0.45;
  g.fillStyle = '#101216';
  g.beginPath(); g.moveTo(px0 + pw / 2 - half, py0); g.lineTo(px0 + pw / 2 + half, py0); g.lineTo(px0 + pw / 2 + half * 0.25, py0 + d); g.lineTo(px0 + pw / 2 - half * 0.25, py0 + d); g.closePath(); g.fill();
  if (rehab > 0) {
    // remise en état : talus adoucis, terre végétale ; une carrière sous la nappe devient un plan d'eau
    const q = !!currentEstimate().econ.quarry, e = rehab * rehab * (3 - 2 * rehab);
    const top = py0 + d * (1 - (q ? 0.55 : 0.85) * e);
    g.fillStyle = q ? '#3c82d7' : '#6b5a3a';
    const w = (yy: number) => half * (1 - 0.75 * (yy - py0) / Math.max(d, 1));
    g.beginPath(); g.moveTo(px0 + pw / 2 - w(top), top); g.lineTo(px0 + pw / 2 + w(top), top); g.lineTo(px0 + pw / 2 + half * 0.25, py0 + d); g.lineTo(px0 + pw / 2 - half * 0.25, py0 + d); g.closePath(); g.fill();
    g.fillStyle = '#4caf50';
    for (let k = 0; k < Math.round(24 * e); k++) { const x = px0 + ((k * 37) % 100) / 100 * pw; g.beginPath(); g.arc(x, py0 + 2 + (k % 3), 3, 0, Math.PI * 2); g.fill(); }
  }
  g.fillStyle = '#8a93a3'; g.font = '10px system-ui'; g.fillText(rehab > 0 ? (currentEstimate().econ.quarry ? 'Remise en état' : 'Fermeture et réhabilitation') : `Année ${Math.min(upto, n)} (schéma)`, px0, py0 + ph + 12);
  o.rows.slice(0, upto).forEach((r, i) => {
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

function finalScore(): { share: number; score: number; eff: number; note: number; acc: number } {
  const sh = share();
  const score = abandoned ? 0 : sh * scoreNpv;
  const eff = potentialNpv > 0 ? score / potentialNpv : abandoned ? 1 : score > 0 ? 1 : -1;
  const acc = predictionStats(holes, preds).accuracy ?? 0;
  // note sur 20 : moitié décision économique, moitié justesse du raisonnement géologique
  // atelier où les forages sont fournis : seule la décision compte
  const value = Math.max(0, Math.min(1, eff));
  const note = scenario?.grading === 'decision' ? 20 * value : 10 * value + 10 * acc;
  return { share: sh, score, eff, note, acc };
}

const UG_KEYS = Object.keys(UG_METHODS) as UgMethod[];
const methodName = (p: Plan) => p.method === 'pit' ? 'Fosse' : p.ugMethod ? `Souterrain (${UG_METHODS[p.ugMethod].name.toLowerCase()})` : 'Souterrain';

function outcomeHtml(r: Outcome): string {
  const spent = START_BUDGET - budget;
  const { share: sh, score, eff } = finalScore();
  const col = (v: number) => (v > 0 ? '#7fd17f' : '#e07a7a');
  if (sold) return '<div class="hint"><b>Concession vendue</b><br>Le produit de la vente a été versé à la trésorerie de la carrière.</div>';
  if (abandoned) {
    const wise = potentialNpv <= 0;
    if (scenario?.grading === 'none') return '<div class="hint"><b>Exercice terminé</b><br>Il n’est pas noté : compare ton estimation à la réalité dans le débriefing.</div>';
    return `<div class="hint"><b>Projet abandonné</b><br>Note : <b>${finalScore().note.toFixed(1)} / 20</b> (justesse des prédictions ${pct(finalScore().acc)})<br>Score : 0 M$ (${money(spent)} d'exploration financés par les actionnaires).<br>${wise ? 'Aucune mine rentable n\'existait dans ce monde dans ces conditions : abandonner était le bon choix.' : `Une mine rentable existait (potentiel ${fmtM(potentialNpv)}). Tu es passé à côté.`}</div>`;
  }
  const f = forecast(currentEstimate(), plan);
  const k = r.risk;
  return `<div class="hint"><b>Exploitation terminée</b><br>${methodName(plan)}, ${fmtT(r.oreT)} traités en ${r.years} an${r.years > 1 ? 's' : ''}, ${T('Découverture', 'découverture')} ${r.strip.toFixed(1)}<br>${permitLine(r)}<br>Aléas : ${T('Dilution minière', 'dilution')} ${pct(k.dilution)}, ${T('Récupération', 'récupération')} ${pct(k.recovery)}, coûts d'exploitation x${k.opexMult.toFixed(2)}, capex x${k.capexMult.toFixed(2)}${(r.misfit ?? 0) > .05 ? `<br>Méthode souterraine inadaptée au pendage réel à ${pct(r.misfit!)} : minerai perdu, dilution et surcoût` : ''}<br>VAN prévue ${fmtM(f.npv)}, VAN réelle aux cours de référence <b style="color:${col(scoreNpv)}">${fmtM(scoreNpv)}</b><br>VAN aux cours réels du marché : ${fmtM(r.npv)} (hors score : tu ne contrôles pas les cours)<br>Exploration ${money(spent)}, ${T('Dilution du capital', 'ta part')} ${pct(sh)}<br>Score : <b style="color:${col(score)}">${fmtM(score)}</b> (${pct(sh)} de ${fmtM(scoreNpv)})<br>Potentiel du monde (connaissance parfaite, sans dilution) : ${fmtM(potentialNpv)}<br>Efficacité : <b>${potentialNpv > 0 ? Math.max(-100, 100 * eff).toFixed(0) + ' %' : 'n/a'}</b>, ${rating(eff)}<br>Justesse de tes prédictions : <b>${pct(finalScore().acc)}</b><br>Note : <b>${finalScore().note.toFixed(1)} / 20</b> (${scenario?.grading === 'decision' ? 'la décision seule, les forages étant fournis' : '10 points pour la décision, 10 pour le raisonnement'})</div>`;
}

/** Temps de jeu : chaque forage ou levé acheté dure un mois. */
/** Un forage ou un levé dure un mois ; les trous courts des latérites se forent par maille, une maille par mois. */
const month = () => Math.floor((quarryCompany?.shifts ?? 0) / 30) + Math.ceil(holes.length / (world.province.ore === 'laterite' ? GRID_N * GRID_N : 1)) + Math.max(0, [...surveyData.keys()].length - (scenario?.freeSurveys?.length ?? 0));
const marketNow = () => marketIndex(world.seed, month(), DIFFS[diffIdx].k);

function updateProductionIntro() {
  const e = makeEcon(world.seed, world.env, world.province);
  const q = e.quarry;
  if (q) $('prices').innerHTML = `<b>Carrière</b> : la ville la plus proche est à <b>${q.townKm} km</b>. Le transport en camion coûte ${q.transport.toFixed(1).replace('.', ',')} € par tonne livrée (0,10 € par tonne et par kilomètre). Prix rendu chantier : granulat ${Math.round(e.rev[0] * 100)} €/t, sables et graviers ${Math.round(e.rev[1] * 100)} €/t, pierre de taille ${Math.round(e.rev[2] * 100)} €/t de blocs, calcaire à ciment ${Math.round(e.rev[3] * 100)} €/t. Chaque tonne part vers son meilleur débouché. Le marché local absorbe au plus 1,5 Mt par an. Une carrière est une installation classée (ICPE) : autorisation préfectorale et remise en état du site sont obligatoires. Interdit ici : le village et 200 m autour (périmètre corail), le lit des rivières principales et leurs berges.${holes.length ? '' : '<br>Fore d\'abord : sans forage, il n\'y a rien à exploiter.'}`;
  else if (world.province.nugget) $('prices').innerHTML = `<b>Gemmes</b> : il n'y a pas de cours officiel, chaque pierre est négociée selon sa taille, sa couleur et sa pureté. Valeur moyenne du carat brut retenue : diamant ${Math.round(e.rev[0] * 100 / 0.9)} $, rubis et saphir ${Math.round(e.rev[1] * 100 / 0.8)} $, émeraude ${Math.round(e.rev[2] * 100 / 0.8)} $, tourmaline et béryl ${Math.round(e.rev[3] * 100 / 0.8)} $ (moyenne d'un tout-venant : beaucoup de petites pierres, quelques belles). Traitement par milieu dense et tri optique : moins cher qu'une usine de métaux.${holes.length ? '' : '<br>Fore d\'abord : sans forage, il n\'y a rien à exploiter.'}`;
  else $('prices').innerHTML = `${marketHtml(COMMODITIES.map((c) => c.key), e.mult, marketNow(), month(), getLevel() === 'decouverte').replace('un forage ou', world.province.ore === 'laterite' ? '25 trous courts ou' : 'un forage ou')}${world.province.bulkSlot >= 0 ? ' Le fer n\'est exploitable qu\'avec un chemin de fer, qui se rentabilise sur de gros tonnages.' : ''}${holes.length ? '' : '<br>Fore d\'abord : sans forage, il n\'y a rien à exploiter.'}`;
  $<HTMLButtonElement>('openMine').disabled = closed || !holes.length;
}

function updateResources() {
  const model = holes.length ? requestEstimate() : null;
  const pending = holes.length > 0 && !model;
  for (const id of ['showBlocks', 'showBlocksSec']) $<HTMLButtonElement>(id).disabled = !model;
  $<HTMLButtonElement>('showVolume').disabled = pending;
  $<HTMLInputElement>('showUncertainty').disabled = !model;
  $<HTMLInputElement>('showTargets').disabled = !model;
  $('showBlocks').classList.toggle('on', mode === 'blocks');
  const ref = $<HTMLSelectElement>('referenceHole');
  ref.replaceChildren(new Option('Aucun', '-1'), ...holes.map((h) => new Option(`F${h.id} · E ${h.x * CELL_M} m, N ${northing(h.y)} m`, String(h.id))));
  ref.value = String(selected);
  $('uncertaintyHelp').hidden = !showUncertainty;
  $('targetsHelp').hidden = !showTargets;
  $('showBlocksSec').classList.toggle('on', mode === 'blocksSec');
  $('estimateStatus').textContent = pending ? 'Calcul de l’estimation…' : '';
  let html = pending ? '' : '<div class="hint">Aucun forage : pas d\'estimation.</div>';
  if (model) {
    html = summaryHtml(`Estimation par ${T('Krigeage', 'krigeage')}`, summarize(model));
    if (model.anisotropy) html += `<div class="hint"><b>${T('Anisotropie')}</b> : la continuité est ${model.anisotropy.toFixed(1)} fois plus longue à l'horizontale qu'à la verticale (ajustée sur tes forages). ${model.anisotropy > 6 ? 'Signature d\'une minéralisation en couche.' : ''}</div>`;
    const gp = model.goldPlane;
    if (gp) {
      const dip = Math.round((Math.acos(Math.min(1, Math.abs(gp.n[2]))) * 180) / Math.PI);
      const strike = (strikeOf(gp.n[0], gp.n[1]) + 90) % 180;
      html += `<div class="hint"><b>Filon aurifère détecté</b> : plan ajusté sur ${gp.inliers} forages, ${T('Direction', 'direction')} N${strike}°, ${T('Pendage', 'pendage')} ${dip}°. L'estimation de l'or suit ce plan.</div>`;
    }
    const vs = model.variograms;
    if (vs) html += `<div class="hint"><b>${T('Variogramme', 'Variogrammes')}</b> (${T('Effet de pépite', 'pépite')}, ${T('Portée', 'portée')})<br>${COMMODITIES.map((c, i) => `${c.name} : ${vs[i].fitted ? `${(100 * vs[i].c0 / (vs[i].c0 + vs[i].c)).toFixed(0)} %, ${Math.round(vs[i].a * CELL_M)} m` : 'données insuffisantes'}`).join('<br>')}</div>`;
  }
  if (god) html += summaryHtml('Vérité (debug)', summarize((truthCache ??= trueModel(world))));
  $('resources').innerHTML = html;
}

const SURVEY_TERM: Record<string, string> = { mag: 'Magnétisme', grav: 'Gravimétrie', ip0: 'Polarisation provoquée', ip1: 'Polarisation provoquée', ip2: 'Polarisation provoquée', gc0: 'Géochimie des sols', gc1: 'Géochimie des sols', gc2: 'Géochimie des sols' };
const termFor = (kind: string) => kind === 'gc2' && world.province.radioactive ? 'Radiométrie'
  : kind.startsWith('gc') && world.province.nugget ? 'Minéraux indicateurs' : SURVEY_TERM[kind];

function updateSurveyUi() {
  const def = SURVEYS.find((d) => d.kind === survey);
  $('surveyHelp').innerHTML = def
    ? `<b>${def.label}</b> : ${GLOSSARY[termFor(def.kind)]}<br>${def.rate} ${cur()} par station, une station tous les ${def.step * CELL_M} m. ${tool === 'survey' ? 'Trace la zone sur la carte : glisse, ou touche deux coins opposés.' : 'Choisis l\'outil « Lever » pour en acheter.'}`
    : 'Choisis l\'outil « Lever », puis un levé dans la barre console en bas. Les levés sont des indices, jamais des preuves.';
  const purchasedSurveys = SURVEYS.filter((d) => surveyData.has(d.kind));
  $('surveyCompareRow').hidden = purchasedSurveys.length < 2;
  const compare = $<HTMLSelectElement>('surveyCompare');
  compare.replaceChildren(new Option('Choisir une couche…', ''), ...purchasedSurveys.map((d) => new Option(d.label, d.kind)));
  compare.value = mode === 'survey' ? survey : '';
  const bought = [...surveyData.keys()].map((k) => SURVEYS.find((d) => d.kind === k)!.label);
  $('surveyInfo').innerHTML = bought.length ? `Levés achetés : ${bought.join(', ')}.` : '';
  const layer = surveyLayer();
  const box = $('scale');
  if (!def || !layer || mode !== 'survey') { box.replaceChildren(); return; }
  const grad = Array.from({ length: 8 }, (_, i) => `rgb(${colormap(i / 7).map(Math.round).join(',')})`).join(',');
  box.innerHTML = `<div style="height:10px;background:linear-gradient(90deg,${grad});border-radius:3px;margin-top:4px"></div><div class="hint">${def.label} : ${layer.lo.toFixed(1)} à ${layer.hi.toFixed(1)} ${def.unit}. L’intensité d’une anomalie dépend aussi du terrain et de la méthode.</div>`;
}

// ------------------------------------------------------------------ carte

function renderBase() {
  const [W, H] = viewSize(mode);
  mapCv.width = W * S * HD;
  mapCv.height = H * S * HD;
  ctx.setTransform(HD, 0, 0, HD, 0, 0);
  if (mode === 'surface' && overlay < 0) {
    const bare = god && hideVeg, key = `${bare}/${litRock}`;
    if (surfaceWorld !== world || surfaceKey !== key) {
      surfaceImg = surfaceCanvas(world, { hideVeg: bare, highlight: litRock });
      surfaceWorld = world; surfaceKey = key;
    }
    return;
  }
  off.width = W;
  off.height = H;
  const blockView = mode === 'blocks' || mode === 'blocksSec';
  off.getContext('2d')!.putImageData(renderView(world, shade, { mode, pos, overlay, survey: surveyLayer(), blocks: blockView ? (showUncertainty ? currentEstimate() : currentModel()) : undefined, uncertainty: blockView && showUncertainty, hideVeg: god && hideVeg, samples: holes, targets: blockView && showTargets ? plan : undefined }), 0, 0);
}

/** Coupe omnisciente : figurés lithologiques par-dessus les couleurs, et failles nommées. */
function drawSectionMotifs() {
  if (mode !== 'secEW' && mode !== 'secNS') return;
  const ew = mode === 'secEW', n = ew ? NX : NY, P = Math.min(NX - 1, Math.max(0, pos));
  const at = (u: number, z: number) => ew ? idx(u, P, z) : idx(P, u, z);
  const top = (u: number) => ew ? world.topZ[P * NX + u] : world.topZ[u * NX + P];
  const groups = new Map<number, Path2D>();
  for (let z = 0; z < NZ; z++) {
    let u0 = 0;
    for (let u = 1; u <= n; u++) {
      const r0 = z <= top(u0) ? world.rock[at(u0, z)] : 0;
      const r1 = u < n && z <= top(u) ? world.rock[at(u, z)] : -1;
      if (r1 === r0) continue;
      if (r0 > 0) { let pth = groups.get(r0); if (!pth) groups.set(r0, (pth = new Path2D())); pth.rect(u0 * S, (NZ - 1 - z) * S, (u - u0) * S, S); }
      u0 = u;
    }
  }
  ctx.save();
  groups.forEach((pth, r) => { const pat = ctx.createPattern(rockTile(r, false), 'repeat')!; pat.setTransform(new DOMMatrix().scale(0.75)); ctx.fillStyle = pat; ctx.fill(pth); });
  // failles : intersection de chaque plan avec la coupe, nommée à mi-profondeur
  ctx.font = '600 11px system-ui';
  world.faultPlanes.forEach((f, k) => {
    const z = Math.round(NZ * 0.45);
    const a = ew ? f.nx : f.ny;
    if (Math.abs(a) < 0.15) return;
    const u = ew ? f.cx - (f.ny * (P - f.cy) + f.nz * (z - f.cz)) / f.nx : f.cy - (f.nx * (P - f.cx) + f.nz * (z - f.cz)) / f.ny;
    if (u < 2 || u > n - 2 || Math.hypot(ew ? u - f.cx : P - f.cx, ew ? P - f.cy : u - f.cy) > f.halfLen * 1.2) return;
    const x = u * S, y = (NZ - 1 - z) * S, txt = `Faille ${k + 1}`, tw = ctx.measureText(txt).width;
    ctx.strokeStyle = '#111'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 18, y - 16); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fillRect(x + 18, y - 28, tw + 8, 16);
    ctx.fillStyle = '#111'; ctx.fillText(txt, x + 22, y - 16);
  });
  ctx.restore();
}

/** Échelle (1 cellule = 10 m) et orientation, sur toutes les vues. */
function drawFrameInfo(W: number, H: number) {
  const plan = isPlan();
  ctx.save();
  ctx.font = '600 11px system-ui';
  const tag = (t: string, x: number, y: number) => { const w = ctx.measureText(t).width; ctx.fillStyle = 'rgba(255,255,255,0.88)'; ctx.fillRect(x - 3, y - 11, w + 6, 15); ctx.fillStyle = '#111'; ctx.fillText(t, x, y); };
  const bar = (500 / CELL_M) * S, x0 = 8, y0 = H * S - 10;
  if (!plan) {
  ctx.fillStyle = 'rgba(255,255,255,0.88)'; ctx.fillRect(x0 - 4, y0 - 26, bar + 8, 32);
  ctx.fillStyle = '#111'; ctx.fillRect(x0, y0 - 4, bar / 2, 4); ctx.strokeStyle = '#111'; ctx.lineWidth = 1; ctx.strokeRect(x0, y0 - 4, bar, 4);
  ctx.fillText('500 m', x0, y0 - 9); ctx.fillText('sans exagération', x0 + 42, y0 - 9);
  }
  if (!plan) {
    const ns = mode === 'secNS';
    tag(ns ? 'N' : 'O', 6, 16); tag(ns ? 'S' : 'E', W * S - 16, 16);
  }
  ctx.restore();
}

const quarryMarker = $('quarryVillageMarker');
const quarryDim = $('quarryDim');
const quarryMapKey = $('quarryMapKey');
let dimQuarryMap = false;

function showsQuarryRestrictions() {
  return Boolean(world.province.quarry) && (mode === 'surface' || mode === 'relief' || mode === 'blocks');
}

quarryDim.onclick = () => {
  dimQuarryMap = !dimQuarryMap;
  quarryDim.setAttribute('aria-pressed', String(dimQuarryMap));
  quarryDim.textContent = dimQuarryMap ? 'Rétablir les couleurs' : 'Atténuer le fond';
  drawOverlays();
};

function drawOverlays() {
  const [W, H] = viewSize(mode);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(mode === 'surface' && overlay < 0 ? surfaceImg : off, 0, 0, W * S, H * S);
  const showRestrictions = showsQuarryRestrictions();
  quarryMarker.hidden = quarryMapKey.hidden = !showRestrictions;
  if (showRestrictions && dimQuarryMap) {
    ctx.fillStyle = 'rgba(17, 26, 34, .57)';
    ctx.fillRect(0, 0, W * S, H * S);
  }
  drawSectionMotifs();
  drawFrameInfo(W, H);
  if (mode === 'interpSec') { drawTraces('sec'); return; }
  if (mode === 'blocksSec') {
    const h = holes.find((entry) => entry.id === selected);
    if (h && Math.abs(h.y - pos) <= 1) {
      ctx.strokeStyle = '#fff';
      ctx.setLineDash([5, 3]);
      ctx.beginPath(); ctx.moveTo((h.x + .5) * S, 0); ctx.lineTo((h.x + .5) * S, H * S); ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  if (!isPlan()) return;
  drawTraces('map');
  const r = sel ?? (down && hover && tool === 'survey' ? rectOf(down, hover) : null);
  if (r) {
    ctx.strokeStyle = '#fff';
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(r.x0 * S, r.y0 * S, (r.x1 - r.x0 + 1) * S, (r.y1 - r.y0 + 1) * S);
    ctx.setLineDash([]);
  }
  if (corner) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(corner.x * S - 3, corner.y * S - 3, S + 6, S + 6);
  }
  if (showRestrictions) {
    const village = villageFor(world.seed);
    const x = village.x + .5, y = village.y + .5;
    quarryMarker.style.left = `${100 * x / W}%`;
    quarryMarker.style.top = `${100 * y / H}%`;
    // Le trait garde la même épaisseur à l’écran quand la carte change de taille.
    const pixel = W * S / (mapCv.clientWidth || W * S);
    ctx.save();
    ctx.beginPath();
    ctx.arc(x * S, y * S, (village.r + HOUSE_BUFFER) * S, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(240, 104, 85, .13)';
    ctx.fill();
    ctx.strokeStyle = '#341c22';
    ctx.lineWidth = 4 * pixel;
    ctx.stroke();
    ctx.setLineDash([6 * pixel, 4 * pixel]);
    ctx.strokeStyle = '#ffae98';
    ctx.lineWidth = 2 * pixel;
    ctx.stroke();
    ctx.restore();
  }
  drawMeasures();
  if (drilling) {
    const h = drilling.h, k = Math.max(0, Math.min(h.cells - 1, Math.floor(drilling.rows) - 1));
    const pulse = 6 + 4 * Math.sin(performance.now() / 90);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc((h.x + 0.5) * S, (h.y + 0.5) * S, pulse, 0, Math.PI * 2); ctx.stroke();
    if (h.plunge < 89) { ctx.beginPath(); ctx.moveTo((h.x + 0.5) * S, (h.y + 0.5) * S); ctx.lineTo(h.px[k] * S, h.py[k] * S); ctx.stroke(); }
    ctx.lineWidth = 1;
  }
  holes.forEach((h) => {
    if (drilling && drilling.h === h) return;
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
  ctx.save();
  ctx.strokeStyle = '#ffcf78';
  for (const target of notes) {
    const x = (target.x + .5) * S, y = (target.y + .5) * S;
    ctx.strokeRect(x - 7, y - 7, 14, 14);
  }
  if (fieldCursor && document.activeElement === mapCv) {
    const x = (fieldCursor.x + .5) * S, y = (fieldCursor.y + .5) * S;
    ctx.strokeStyle = '#fff';
    ctx.strokeRect(x - 8, y - 8, 16, 16);
  }
  ctx.restore();
  const ghost = tool === 'drill' ? pendingDrill ?? hover : null;
  if (ghost && !closed) {
    const p = previewTrace(world, ghost.x, ghost.y, Number($<HTMLSelectElement>('holeLen').value), Number($<HTMLSelectElement>('azimuth').value), Number($<HTMLSelectElement>('plunge').value));
    ctx.strokeStyle = pendingDrill ? '#fff' : '#ffffffa0';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo((ghost.x + 0.5) * S, (ghost.y + 0.5) * S);
    if (p.cells > 1) ctx.lineTo(p.px[p.cells - 1] * S, p.py[p.cells - 1] * S);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc((ghost.x + 0.5) * S, (ghost.y + 0.5) * S, 6, 0, Math.PI * 2); ctx.stroke();
  }
  // échelle graphique et nord
  const bar = 20 * S; // 200 m
  ctx.fillStyle = '#000a';
  ctx.fillRect(8, H * S - 26, bar + 66, 20);
  ctx.fillStyle = '#fff';
  ctx.fillRect(14, H * S - 15, bar / 2, 4);
  ctx.strokeStyle = '#fff';
  ctx.strokeRect(14, H * S - 15, bar, 4);
  ctx.font = '11px system-ui';
  ctx.fillText('200 m', 18 + bar, H * S - 10);
  const nx = W * S - 22, ny = 12;
  ctx.fillStyle = '#000a';
  ctx.fillRect(nx - 12, ny - 6, 24, 38);
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.moveTo(nx, ny); ctx.lineTo(nx - 6, ny + 14); ctx.lineTo(nx + 6, ny + 14); ctx.closePath(); ctx.fill();
  ctx.fillText('N', nx - 4, ny + 28);
}

function drawTraces(view: 'map' | 'sec') {
  const all = [...traces, ...(curTrace ? [curTrace] : [])].filter((t) => t.view === view && (view === 'map' || t.line === pos));
  for (const t of all) {
    const width = t.kind === 'faille' ? 3 : 2;
    ctx.beginPath();
    t.pts.forEach((p, i) => (i ? ctx.lineTo((p.x + 0.5) * S, (p.y + 0.5) * S) : ctx.moveTo((p.x + 0.5) * S, (p.y + 0.5) * S)));
    ctx.strokeStyle = '#17120d'; ctx.lineWidth = width + 3; ctx.stroke();
    ctx.strokeStyle = t.kind === 'faille' ? '#ff6b5a' : '#ffffff';
    ctx.lineWidth = width;
    ctx.setLineDash(t === curTrace ? [5, 4] : t.kind === 'contact' ? [] : [10, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
    t.pts.forEach((p) => { ctx.fillStyle = ctx.strokeStyle as string; ctx.fillRect((p.x + 0.5) * S - 2, (p.y + 0.5) * S - 2, 4, 4); });
  }
  ctx.lineWidth = 1;
}

/** Halo lisible pour un texte sur fond quelconque : contour blanc épais puis remplissage noir. */
function drawMeasures() {
  visibleDips = [];
  if (!showDips) return;
  const pixel = NX * S / (mapCv.clientWidth || NX * S);
  const half = 7 * pixel;
  const tick = 4 * pixel;
  const spacing = 22 * pixel / S;
  const used = new Map<string, Measure>();
  const drawMark = (m: Measure, active: boolean) => {
    const x = (m.x + .5) * S, y = (m.y + .5) * S;
    ctx.beginPath();
    ctx.arc(x, y, (active ? 12 : 10) * pixel, 0, Math.PI * 2);
    ctx.fillStyle = active ? '#134a47' : '#17272d';
    ctx.fill();
    if (active) {
      ctx.strokeStyle = '#b2ffdd';
      ctx.lineWidth = 1.4 * pixel;
      ctx.stroke();
    }
    const a = m.strike * Math.PI / 180, d = m.dipDir * Math.PI / 180;
    const ax = Math.sin(a) * half, ay = -Math.cos(a) * half;
    const dx = Math.sin(d) * tick, dy = -Math.cos(d) * tick;
    ctx.beginPath();
    if (m.dip < 2) {
      ctx.arc(x, y, 4 * pixel, 0, Math.PI * 2);
    } else {
      ctx.moveTo(x - ax, y - ay);
      ctx.lineTo(x + ax, y + ay);
      ctx.moveTo(x, y);
      ctx.lineTo(x + dx, y + dy);
      if (m.dip > 85) { ctx.moveTo(x, y); ctx.lineTo(x - dx, y - dy); }
    }
    ctx.strokeStyle = '#f1fff8';
    ctx.lineWidth = 1.5 * pixel;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, 1.4 * pixel, 0, Math.PI * 2);
    ctx.fillStyle = '#f1fff8';
    ctx.fill();
  };
  const bucket = (coord: number) => Math.floor(coord / spacing);
  const cellKey = (m: Measure) => `${bucket(m.x)}/${bucket(m.y)}`;
  const hasNeighbor = (m: Measure) => {
    const x = bucket(m.x), y = bucket(m.y);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const other = used.get(`${x + dx}/${y + dy}`);
      if (other && Math.hypot(m.x - other.x, m.y - other.y) < spacing) return true;
    }
    return false;
  };
  ctx.save();
  if (inspectedDip) used.set(cellKey(inspectedDip), inspectedDip);
  for (const m of measures) {
    const key = cellKey(m);
    if (used.has(key) || hasNeighbor(m)) continue;
    used.set(key, m);
    drawMark(m, false);
    visibleDips.push(m);
  }
  const current = inspectedDip;
  if (current) {
    drawMark(current, true);
    if (measures.some(m => samePoint(m, current))) visibleDips.push(current);
  }
  ctx.restore();
}

function finishTrace() {
  if (curTrace && curTrace.pts.length >= 2) traces.push(curTrace);
  curTrace = null;
}

function inspectDip(c: Cell) {
  const col = c.y * NX + c.x, z = world.topZ[col];
  const vegetation = world.veg[col] / 255;
  const slope = Math.abs(world.topZ[c.y * NX + Math.min(NX - 1, c.x + 1)] - world.topZ[c.y * NX + Math.max(0, c.x - 1)])
    + Math.abs(world.topZ[Math.min(NY - 1, c.y + 1) * NX + c.x] - world.topZ[Math.max(0, c.y - 1) * NX + c.x]);
  const rock = world.rock[idx(c.x, c.y, z)];
  const saved = measures.find(m => samePoint(m, c));
  const bedding = saved ?? world.bedding(c.x, c.y, z);
  const status = $('inspectDipStatus');
  inspectedDip = null;
  if (!saved && 1 - vegetation + .3 * slope < .5) status.textContent = 'Pendage indisponible · végétation trop dense.';
  else if (!saved && rock === 1) status.textContent = 'Pendage indisponible · la roche est masquée par les alluvions.';
  else if (!bedding) status.textContent = `${ROCK_INFO[rock].name} · aucun litage mesurable.`;
  else {
    inspectedDip = { ...bedding, x: c.x, y: c.y };
    status.textContent = `${saved ? 'Pendage relevé' : 'Pendage mesurable'} ${bedding.dip}° · `
      + (bedding.dip < 2 ? 'couches subhorizontales' : `direction N${bedding.strike}° · inclinaison vers N${bedding.dipDir}°`);
  }
  $<HTMLButtonElement>('recordDip').disabled = !inspectedDip || Boolean(saved);
  $('toggleDips').hidden = !measures.length && !inspectedDip;
}

function recordDip() {
  const measure = inspectedDip;
  if (!measure || !isPlan() || measures.some(m => samePoint(m, measure))) return;
  measures.push(measure);
  inspectDip(measure);
  refresh();
}
$('recordDip').onclick = recordDip;
$('toggleDips').onclick = () => {
  showDips = !showDips;
  $('toggleDips').setAttribute('aria-pressed', String(showDips));
  drawOverlays();
};

function updateInterpUi() {
  const sc = scoreInterp(world, traces, measures);
  $('interpInfo').innerHTML = `${measures.length} mesure${measures.length > 1 ? 's' : ''} de pendage, ${traces.filter((t) => t.view === 'map' && t.kind === 'contact').length} contact${''} et ${traces.filter((t) => t.view === 'map' && t.kind === 'faille').length} faille${''} tracés sur la carte, ${traces.filter((t) => t.view === 'sec').length} tracé${''} en coupe.<br>Pour relever un pendage, inspecte un affleurement puis clique sur « Relever le pendage ». Utilise « Tracer » pour les contacts et les failles. Pour une coupe, choisis « Coupe interprétative » dans la vue, place la ligne, puis trace les contacts que tu déduis. Ta carte est comparée à la réalité au débriefing.${sc.accuracy === null ? '' : ''}`;
}

function draw() {
  renderBase();
  drawOverlays();
  const used = new Set<number>();
  const altSeen = new Set<number>();
  if (mode === 'surface') for (let i = 0; i < world.topZ.length; i++) {
    const z = world.topZ[i];
    const c = (z * NY + Math.floor(i / NX)) * NX + (i % NX);
    used.add(world.rock[c]);
    if (world.alt[c] && world.alt[c] !== 6) altSeen.add(world.alt[c]);
  }
  const rocks = mode === 'surface' ? [...used].sort((a, b) => a - b) : ROCK_INFO.map((_, i) => i).slice(1);
  $('legend').innerHTML = mode === 'blocks' || mode === 'blocksSec'
    ? showUncertainty
      ? '<span>Variance de krigeage / palier</span><span><i style="background:#31a3bc"></i>Faible</span><span><i style="background:#ab9272"></i>Intermédiaire</span><span><i style="background:#eb893a"></i>Élevée</span><span><i style="background:#535b6b"></i>Sans estimation</span>'
      : '<span><i style="background:rgb(60,220,60)"></i>Bloc rentable</span><span><i style="background:rgb(110,40,40)"></i>Bloc perdant</span><span><i style="background:rgb(120,140,110)"></i>Pâle : inféré (peu de forages)</span>'
    : mode === 'survey' ? '' : rocks.map((r) => {
      const label = `<i style="background:url(${rockSwatch(r)}) 0 0/12px"></i>${ROCK_INFO[r].name}`;
      return mode === 'surface' && overlay < 0
        ? `<button type="button" data-rock="${r}" aria-pressed="${r === litRock}" title="Surligner sur la carte">${label}</button>` : `<span>${label}</span>`;
    }).join('') +
      (mode === 'surface' ? [...altSeen].map((a) => {
        const c = `rgb(${(a === 2 || a === 4 ? [255, 255, 255] : ALT_INFO[a].color).join(',')})`;
        return `<span><i style="background:repeating-linear-gradient(135deg,${c} 0 2px,#7c8088 2px 5px)"></i>${ALT_INFO[a].name}</span>`;
      }).join('') + `<span><i style="background:rgb(${RIVER_COLOR})"></i>Cours d'eau</span><span><i style="background:rgb(${VEG_COLOR})"></i>Végétation</span>` : '');
}

$('legend').addEventListener('click', (e) => {
  const button = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-rock]');
  if (!button) return;
  const rock = Number(button.dataset.rock);
  litRock = litRock === rock ? -1 : rock;
  legendTapped = true;
  renderGuide();
  draw();
  $('legend').querySelector<HTMLButtonElement>(`[data-rock="${rock}"]`)?.focus({ preventScroll: true });
});

function rectOf(a: Cell, b: Cell): Rect {
  return { x0: Math.min(a.x, b.x), y0: Math.min(a.y, b.y), x1: Math.max(a.x, b.x), y1: Math.max(a.y, b.y) };
}

// ------------------------------------------------------------------ fenêtres posées sur la carte

function placePop(el: HTMLElement, c: Cell) {
  const wrap = $('mapWrap');
  const k = mapCv.clientWidth / NX;
  el.style.display = '';
  const w = el.offsetWidth, h = el.offsetHeight;
  let left = (c.x + 1) * k + 14;
  if (left + w > wrap.clientWidth) left = c.x * k - w - 14;
  const top = Math.min(Math.max(0, c.y * k - 30), Math.max(0, wrap.clientHeight - h));
  el.style.left = `${Math.max(0, left)}px`;
  el.style.top = `${top}px`;
}

function hidePending() {
  $('pending').style.display = 'none';
}

function showPendingDrill(c: Cell) {
  const len = Number($<HTMLSelectElement>('holeLen').value), az = Number($<HTMLSelectElement>('azimuth').value), pl = Number($<HTMLSelectElement>('plunge').value);
  const p = previewTrace(world, c.x, c.y, len, az, pl);
  const el = $('plan');
  hidePending();
  setTab('explore');
  el.style.display = '';
  if (!p.cells) { el.innerHTML = '<h2>Préparer le forage</h2>Impossible de forer ici.'; return; }
  const expected = scenario?.freeDrill ? 0 : p.estCost;
  const afford = expected <= budget;
  const drillPrice = scenario?.freeDrill ? 'Coût facturé : gratuit' : `Coût estimé : ${money(p.estCost * 0.8)} à ${money(p.estCost * 1.5)} selon la dureté des roches`;
  const budgetLine = expected === 0
    ? 'Forage gratuit pour cette mission.'
    : `Solde estimé après le forage · ${money(Math.max(0, budget - expected))} · Environ ${pct(Math.min(1, expected / Math.max(1, budget)))} du budget restant.`;
  const maxD = (p.cells - 1) * CELL_M;
  if (predForm.depth > maxD) predForm.depth = Math.floor(maxD / 50) * 50;
  const k = Math.min(p.cells - 1, Math.floor(predForm.depth / CELL_M));
  const rocks = provinceRocks(world);
  if (!rocks.includes(predForm.rock)) predForm.rock = -1;
  const depths: number[] = [];
  for (let d = 50; d <= maxD; d += 50) depths.push(d);
  if (!depths.length) depths.push(0);
  el.innerHTML = `<div class="pophead"><h2 style="margin:0">Préparer F${holes.length + 1}</h2><button id="pdNo2" title="Annuler (Échap)">×</button></div>
    <div class="hint">E ${c.x * CELL_M} m, N ${northing(c.y)} m · ${p.cells * CELL_M} m le long du trou · ${pl === 90 ? 'vertical' : `${T('Plongée', 'plongée')} ${pl}° vers ${T('Azimut', 'N' + az + '°')}`}<br>${drillPrice} · ${T('Dilution du capital', 'ta part')} ${pct(share())} → ≈ ${pct(share(p.estCost * 1.15))}${afford ? '' : '<br><b>Budget insuffisant : le trou s\'arrêtera avant la fin.</b>'}</div>
    <p class="hint">${budgetLine}</p>
    <div class="study"><b>Étude géologique</b> (ce que tu sais déjà)<br>${studyHtml(world, holes, surveyData, c.x, c.y, p.pz[k])}</div>
    <label class="row"><input type="checkbox" id="prOn" ${predForm.on ? 'checked' : ''}/> Je fais une prédiction (notée)</label>
    <div class="pred" style="${predForm.on ? '' : 'display:none'}">
      <span>À</span><select id="prDepth">${depths.map((d) => `<option value="${d}" ${d === predForm.depth ? 'selected' : ''}>${d} m le long du trou (altitude ${p.pz[Math.min(p.cells - 1, d / CELL_M)] * CELL_M} m)</option>`).join('')}</select>
      <span>Roche</span><select id="prRock"><option value="-1">Choisir une roche…</option>${rocks.map((r) => `<option value="${r}" ${r === predForm.rock ? 'selected' : ''}>${ROCK_INFO[r].name}</option>`).join('')}</select>
      <span>Minéralisation</span><select id="prMin"><option value="-1">Stérile sur tout le trou</option>${COMMODITIES.map((cm, i) => `<option value="${i}" ${i === predForm.mineral ? 'selected' : ''}>${cm.name} au-dessus de ${cm.cutoff} ${cm.unit}</option>`).join('')}</select>
      <span>Confiance</span><select id="prConf">${[0.5, 0.7, 0.9].map((v) => `<option value="${v}" ${v === predForm.conf ? 'selected' : ''}>${pct(v)}</option>`).join('')}</select>
    </div>
    <p id="prStatus" class="hint" role="status"></p>
    <div class="row" style="margin-top:8px"><button id="pdOk" class="primary">Forer (Entrée)</button><button id="pdNo">Annuler (Échap)</button></div>
    ${world.province.ore === 'laterite' ? gridOffer(c, len) : ''}`;
  $('pdOk').parentElement!.parentElement!.querySelector<HTMLButtonElement>('#pdGrid')?.addEventListener('click', () => drillGrid(c, len));
  const cancel = () => { pendingDrill = null; el.style.display = 'none'; drawOverlays(); };
  $('pdOk').onclick = confirmDrill;
  $('pdNo').onclick = cancel;
  $('pdNo2').onclick = cancel;
  $<HTMLInputElement>('prOn').onchange = (e) => { predForm.on = (e.target as HTMLInputElement).checked; showPendingDrill(c); };
  $<HTMLSelectElement>('prDepth').onchange = (e) => { predForm.depth = Number((e.target as HTMLSelectElement).value); showPendingDrill(c); };
  $<HTMLSelectElement>('prRock').onchange = (e) => { predForm.rock = Number((e.target as HTMLSelectElement).value); };
  $<HTMLSelectElement>('prMin').onchange = (e) => { predForm.mineral = Number((e.target as HTMLSelectElement).value); };
  $<HTMLSelectElement>('prConf').onchange = (e) => { predForm.conf = Number((e.target as HTMLSelectElement).value); };
}

function showPendingSurvey() {
  const def = SURVEYS.find((d) => d.kind === survey);
  const el = $('pending');
  if (!sel) return;
  if (!def) { el.innerHTML = 'Choisis d\'abord un levé dans la barre console en bas.'; placePop(el, { x: sel.x1, y: sel.y0 }); return; }
  const n = stationCount(def, sel.x1 - sel.x0 + 1, sel.y1 - sel.y0 + 1);
  const cost = n * def.rate;
  el.innerHTML = `<b>${def.label}</b><br>Zone ${(sel.x1 - sel.x0 + 1) * CELL_M} x ${(sel.y1 - sel.y0 + 1) * CELL_M} m, ${n} stations<br>Coût : ${money(cost)}<br>Solde après achat : ${money(Math.max(0, budget - cost))} · ${pct(Math.min(1, cost / Math.max(1, budget)))} du budget<br>${T('Dilution du capital', 'Ta part')} : ${pct(share())} → ${pct(share(cost))}${cost > budget ? '<br><b>Budget insuffisant.</b>' : ''}<div class="row"><button id="psOk" class="primary" ${cost > budget ? 'disabled' : ''}>Acheter (Entrée)</button><button id="psNo">Annuler (Échap)</button></div>`;
  placePop(el, { x: sel.x1, y: sel.y0 });
  $('psOk').onclick = buySurvey;
  $('psNo').onclick = () => { sel = null; hidePending(); drawOverlays(); };
}

let coreAnim = 0;
let drilling: { h: Hole; rows: number } | null = null;
function openCore(h: Hole, animate: boolean) {
  selected = h.id;
  selectFieldPoint(h);
  $('fieldAdvice').replaceChildren();
  $('coreTitle').innerHTML = `Journal, F${h.id}`;
  $('coreSub').textContent = `${h.cells * CELL_M} m · ${h.plunge >= 89 ? 'vertical' : `plongée ${h.plunge}° vers N${h.az}°`} · E ${h.x * CELL_M} m, N ${northing(h.y)} m`;
  $('core').style.display = '';
  setTab('explore');
  $('coreText').replaceChildren();
  cancelAnimationFrame(coreAnim);
  if (!animate) { drawLog(h, h.cells); coreText(h); return; }
  let rows = 0;
  drilling = { h, rows: 0 };
  const step = () => {
    rows = Math.min(h.cells, rows + Math.max(1, h.cells / 40));
    drilling = { h, rows };
    drawLog(h, Math.floor(rows));
    drawOverlays();
    if (rows < h.cells) coreAnim = requestAnimationFrame(step);
    else { drilling = null; drawOverlays(); coreText(h); }
  };
  step();
}

function interceptsHtml(h: Hole): string {
  const parts: string[] = [];
  COMMODITIES.forEach((cm, ci) => {
    const ic = bestIntercept(h, ci);
    if (ic) parts.push(`${cm.name} : <b>${ic.avg.toFixed(cm.factor > 20 ? 0 : 2)} ${cm.unit}</b> sur ${ic.to - ic.from} m (à ${ic.from} m)`
      + (cm.crust ? ` <span class="hint">· facteur de concentration ≈ ${Math.round(ic.avg / cm.crust)}× la croûte continentale</span>` : ''));
  });
  return parts.length ? parts.join('<br>') : 'Aucun intervalle au-dessus des seuils : stérile.';
}

function verdictHtml(h: Hole): string {
  const p = preds.get(h.id);
  if (!p) return '<span class="hint">Forage à l\'aveugle : aucune prédiction.</span><br>';
  const v = evaluate(h, p);
  const mark = (ok: boolean | null) => (ok === null ? '<span class="hint">non vérifiable</span>' : ok ? '<span class="ok">juste</span>' : '<span class="ko">faux</span>');
  const exp = p.mineral < 0 ? 'stérile' : COMMODITIES[p.mineral].name.toLowerCase();
  const got = v.found.length ? v.found.map((c) => COMMODITIES[c].name.toLowerCase()).join(', ') : 'stérile';
  return `<b>Ta prédiction</b> (confiance ${pct(p.conf)})<br>Roche à ${p.depthM} m : ${ROCK_INFO[p.rock].name.toLowerCase()}, ${mark(v.rockOk)}${v.actualRock !== null && !v.rockOk ? ` (c'était ${ROCK_INFO[v.actualRock].name.toLowerCase()})` : ''}<br>Minéralisation : ${exp}, ${mark(v.mineralOk)}${v.mineralOk ? '' : ` (trouvé : ${got})`}<br>`;
}

function systemHtml(h: Hole): string {
  const r = readHole(world, h);
  const icon = (st: string) => (st === 'prouvé' ? '<span class="ok">●</span>' : st === 'probable' ? '<span class="mid">◐</span>' : st === 'absent ici' ? '<span class="ko">✕</span>' : '<span class="hint">○</span>');
  const row = (label: string, o: { state: string; text: string }) => `<div class="sysrow">${icon(o.state)}<b>${label}</b><span><em>${o.state}</em> : ${o.text}</span></div>`;
  if (getLevel() === 'decouverte') return `<h3>Ce que dit ce forage</h3><p>${r.trap.state === 'prouvé' ? 'Trouvé' : 'Rien de suffisant ici'} : ${r.trap.text}.</p><p class="vector"><b>Où chercher ensuite :</b> ${r.vector}</p>`;
  if (world.province.quarry) return `<h3>Ce que ce forage prouve (qualité de carrière)</h3><div class="sys">${row('Roche saine', r.source)}${row('Alluvions', r.transport)}${row('Produits', r.trap)}${row('Découverture', r.preservation)}</div><p class="vector"><b>Où chercher ensuite :</b> ${r.vector}</p>`;
  return `<h3>Ce que ce forage prouve (${T('Système minéral', 'système minéral')})</h3><div class="sys">${row('Source', r.source)}${row('Transport', r.transport)}${row('Piège', r.trap)}${row('Préservation', r.preservation)}</div><p class="vector"><b>Où chercher ensuite :</b> ${r.vector}</p>`;
}

function coreText(h: Hole) {
  const nug = world.province.nugget
    ? h.bulk
      ? '<div class="hint"><b>Échantillon en vrac réalisé</b> : ces teneurs sont fiables.</div>'
      : `<div class="hint"><b>Attention, effet pépite.</b> Une carotte de forage pèse quelques dizaines de kilos par mètre : elle ne contient presque jamais de pierre, même dans un gisement riche. Ces teneurs sont surtout du hasard (souvent zéro, parfois énormes). Seul un échantillon en vrac de plusieurs centaines de tonnes donne une teneur fiable.</div><div class="row"><button id="bulkBtn" ${closed || budget < BULK_COST ? 'disabled' : ''}>Échantillon en vrac le long de ce forage (${money(BULK_COST)})</button></div>`
    : '';
  $('coreText').innerHTML = `${verdictHtml(h)}${systemHtml(h)}${nug}${coreTable(h)}<br><span class="hint">Coût : ${money(h.cost)}.${h.truncated ? ' Interrompu : budget épuisé.' : ''}</span>`;
  updateFieldAdvice(h);
  const b = document.getElementById('bulkBtn');
  if (b) b.onclick = () => {
    if (closed || budget < BULK_COST || h.bulk) return;
    const k = holes.indexOf(h);
    if (k < 0) return;
    holes[k] = bulkSample(world, h);
    if (!scenario?.freeDrill) budget -= BULK_COST;
    invalidateEstimate();
    refresh();
    openCore(holes[k], false);
  };
}

function updateFieldAdvice(h: Hole) {
  const box = $('fieldAdvice');
  if (closed) return;
  const mineralised = COMMODITIES.some((c, i) => h.grade[i].some((value) => value * c.factor >= c.cutoff));
  const isAffordable = budget >= holeCost(3);
  const advice = mineralised
    ? 'Cette carotte indique une minéralisation. Pour tester sa continuité, prépare un forage voisin le long de la structure observée.'
    : 'Cette carotte ne montre aucune teneur au-dessus des seuils. Compare-la aux indices de surface et aux levés pour choisir une autre cible.';
  box.innerHTML = `<div class="study"><b>Prochaine décision</b><p>${advice}</p><p class="hint">Budget disponible · ${money(budget)}</p><div class="row"><button id="adviceDrill" ${isAffordable ? '' : 'disabled'}>Préparer un autre forage</button><button id="adviceSurvey">Revoir les indices</button></div></div>`;
  $('adviceDrill').onclick = () => { mode = 'surface'; setTool('drill'); };
  $('adviceSurvey').onclick = () => {
    const purchased = SURVEYS.find((d) => surveyData.has(d.kind));
    if (purchased) { survey = purchased.kind; mode = 'survey'; }
    else mode = 'surface';
    setTool('inspect');
  };
}

function selectFieldPoint(c: Cell) {
  fieldCursor = { x: c.x, y: c.y };
  const entry = notes.find((item) => item.x === c.x && item.y === c.y);
  $('fieldPosition').textContent = `Cible · E ${c.x * CELL_M} m, N ${northing(c.y)} m`;
  $<HTMLInputElement>('fieldTitle').value = entry?.title ?? '';
  $<HTMLTextAreaElement>('fieldNote').value = entry?.note ?? '';
  $<HTMLButtonElement>('fieldSave').disabled = closed;
  $('fieldRemove').hidden = !entry || closed;
}

function renderFieldNotes() {
  const box = $('fieldList');
  box.replaceChildren();
  for (const entry of notes) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = `${entry.title} · E ${entry.x * CELL_M} m, N ${northing(entry.y)} m`;
    button.onclick = () => { selectFieldPoint(entry); mode = 'surface'; refresh(); mapCv.focus({ preventScroll: true }); drawOverlays(); };
    box.append(button);
  }
}

$<HTMLFormElement>('fieldForm').onsubmit = (e) => {
  e.preventDefault();
  if (!fieldCursor || closed) return;
  const title = $<HTMLInputElement>('fieldTitle').value.trim();
  if (!title) return;
  const otherNotes = notes.filter((item) => item.x !== fieldCursor?.x || item.y !== fieldCursor?.y);
  if (otherNotes.length >= 40) { $('fieldStatus').textContent = 'Le carnet contient déjà 40 cibles.'; return; }
  const note = $<HTMLTextAreaElement>('fieldNote').value;
  notes = readFieldNotes([{ ...fieldCursor, title, note }, ...otherNotes]);
  selectFieldPoint(fieldCursor);
  $('fieldStatus').textContent = 'Note enregistrée.';
  renderFieldNotes();
  refresh();
};

$('fieldRemove').onclick = () => {
  if (!fieldCursor || closed) return;
  notes = notes.filter((item) => item.x !== fieldCursor?.x || item.y !== fieldCursor?.y);
  selectFieldPoint(fieldCursor);
  $('fieldStatus').textContent = 'Note supprimée.';
  renderFieldNotes();
  refresh();
};

interface Run { from: number; to: number; rock: number; g: number[] }
/** Regroupe les échantillons consécutifs de même roche en intervalles, avec leurs teneurs moyennes. */
function runsOf(h: Hole, rows = h.cells): Run[] {
  const out: Run[] = [];
  for (let k = 0; k < rows; k++) {
    const last = out[out.length - 1];
    if (last && last.rock === h.rock[k]) { last.to = k + 1; last.g.forEach((_, c) => (last.g[c] += h.grade[c][k])); }
    else out.push({ from: k, to: k + 1, rock: h.rock[k], g: COMMODITIES.map((_, c) => h.grade[c][k]) });
  }
  out.forEach((r) => (r.g = r.g.map((v) => v / (r.to - r.from))));
  return out;
}

/** Bande de carotte horizontale : lithologie proportionnelle à la longueur, graduations, minéralisation en dessous. */
function drawLog(h: Hole, rows: number) {
  const runs = runsOf(h, rows);
  const total = Math.max(1, h.cells);
  const ticks = Array.from({ length: 5 }, (_, i) => Math.round((i * total * CELL_M) / 4 / 10) * 10);
  const seg = runs.map((r) => `<div class="cseg" style="width:${(100 * (r.to - r.from)) / total}%;background:url(${rockSwatch(r.rock)}) 0 0/14px" title="${ROCK_INFO[r.rock].name}, ${r.from * CELL_M} à ${r.to * CELL_M} m">${(r.to - r.from) / total > 0.12 ? `<span>${ROCK_INFO[r.rock].name}</span>` : ''}</div>`).join('');
  const minRow = COMMODITIES.map((cm, c) => {
    const cut = cm.cutoff / cm.factor;
    const cells = Array.from({ length: rows }, (_, k) => h.grade[c][k] >= cut ? `<i style="left:${(100 * k) / total}%;width:${100 / total}%;opacity:${Math.min(1, 0.35 + h.grade[c][k] / cut / 3)}"></i>` : '').join('');
    return cells ? `<div class="cmin"><em style="--c:rgb(${cm.color.join(',')})">${cm.name.split(' ')[0]}</em><div class="ctrack" style="--c:rgb(${cm.color.join(',')})">${cells}</div></div>` : '';
  }).join('');
  const used = [...new Set(runs.map((r) => r.rock))];
  const altCells = Array.from({ length: rows }, (_, k) => h.alt[k] ? `<i style="left:${(100 * k) / total}%;width:${100 / total}%;background:rgb(${ALT_INFO[h.alt[k]].color.join(',')})" title="${ALT_INFO[h.alt[k]].name}"></i>` : '').join('');
  const altUsed = [...new Set(h.alt.slice(0, rows).filter(Boolean))];
  $('coreStrip').innerHTML = `<div class="cticks">${ticks.map((t) => `<span>${t} m</span>`).join('')}</div><div class="cbar">${seg}</div>${altUsed.length ? `<div class="cmin"><em style="--c:#c2c6cf">Altération</em><div class="ctrack alttrack">${altCells}</div></div>` : ''}${minRow || '<div class="hint">Aucune minéralisation au-dessus des seuils.</div>'}<div class="clegend">${used.map((r) => `<span><i style="background:url(${rockSwatch(r)}) 0 0/12px"></i>${ROCK_INFO[r].name}</span>`).join('')}${altUsed.map((a) => `<span><i style="background:rgb(${ALT_INFO[a].color.join(',')});outline:1px dashed #0008"></i>${T(ALT_INFO[a].name.split(' (')[0], 'Alt. ' + ALT_INFO[a].name.toLowerCase())}</span>`).join('')}</div>`;
}

/** Tableau des intervalles et interprétation générée à partir de la carotte. */
function coreTable(h: Hole): string {
  const runs = runsOf(h);
  const shown = COMMODITIES.map((cm, c) => runs.some((r) => r.g[c] * cm.factor >= cm.cutoff * 0.3) ? c : -1).filter((c) => c >= 0);
  const gcols = `style="grid-template-columns:78px 1fr repeat(${shown.length}, 56px)"`;
  const head = `<div class="trow th" ${gcols}><span>Intervalle</span><span>Roche</span>${shown.map((c) => `<span>${COMMODITIES[c].name.split(' ')[0]} ${COMMODITIES[c].unit}</span>`).join('')}</div>`;
  const body = runs.map((r) => `<div class="trow" ${gcols}><span>${r.from * CELL_M}–${r.to * CELL_M} m</span><span>${ROCK_INFO[r.rock].name}</span>${shown.map((c) => { const v = r.g[c] * COMMODITIES[c].factor; return `<span class="${v >= COMMODITIES[c].cutoff ? 'hi' : ''}">${v.toFixed(COMMODITIES[c].factor > 20 ? 0 : 2).replace('.', ',')}</span>`; }).join('')}</div>`).join('');
  // interprétation
  const names = runs.map((r) => ROCK_INFO[r.rock].name.toLowerCase());
  const seq = names.filter((n, i) => n !== names[i - 1]).join(', puis ');
  const best = COMMODITIES.map((_cm, c) => ({ c, ic: bestIntercept(h, c) })).filter((o) => o.ic).sort((x, y) => (y.ic!.to - y.ic!.from) * y.ic!.avg / COMMODITIES[y.c].cutoff - (x.ic!.to - x.ic!.from) * x.ic!.avg / COMMODITIES[x.c].cutoff)[0];
  let interp = `Le forage traverse ${seq}.`;
  if (best) {
    const ic = best.ic!, cm = COMMODITIES[best.c];
    const host = runs.find((r) => r.from * CELL_M <= ic.from && r.to * CELL_M > ic.from);
    const nearContact = runs.some((r) => r.from > 0 && Math.abs(r.from * CELL_M - ic.from) <= 20);
    interp += ` Le meilleur intervalle donne ${ic.avg.toFixed(cm.factor > 20 ? 0 : 2).replace('.', ',')} ${cm.unit} de ${cm.name.toLowerCase()} sur ${ic.to - ic.from} m${host ? `, dans ${ROCK_INFO[host.rock].name.toLowerCase()}` : ''}.`;
    interp += nearContact ? ' La minéralisation se trouve près d\'un contact entre deux roches : c\'est souvent là que circulent les fluides. Oriente le forage suivant pour suivre ce contact.' : ' Pour en mesurer l\'extension, place le forage suivant à 50 ou 60 m dans la direction où la structure se prolonge.';
  } else interp += ' Aucun intervalle n\'atteint les seuils : la cible est ailleurs, ou plus profonde. Avant de reforer à côté, vérifie qu\'un levé appuie vraiment cette zone.';
  return `<h3>Intervalles</h3><div class="ctable">${head}${body}</div><h3>Interprétation</h3><p>${interp}</p>`;
}

function holeList() {
  const box = $('holes');
  $('geoModeler').hidden = !holes.length;
  $('geoModelerStatus').textContent = '';
  box.innerHTML = holes.length ? '' : '<span class="hint">Aucun forage. Choisis l\'outil « Forer », place le trou sur la carte, puis valide.</span>';
  holes.forEach((h) => {
    const el = document.createElement('div');
    el.className = h.id === selected ? 'sel' : '';
    const pv = preds.get(h.id); const vv = pv ? evaluate(h, pv) : null;
    const tag = vv ? ` <span class="${vv.mineralOk && vv.rockOk !== false ? 'ok' : 'ko'}">${[vv.rockOk, vv.mineralOk].filter((x) => x !== null).filter(Boolean).length}/${[vv.rockOk, vv.mineralOk].filter((x) => x !== null).length}</span>` : ' <span class="hint">aveugle</span>';
    el.innerHTML = `<b>F${h.id}</b>${tag} (${h.x * CELL_M}, ${northing(h.y)}) ${h.cells * CELL_M} m, ${h.plunge >= 89 ? 'vertical' : `plongée ${h.plunge}° vers N${h.az}°`}<br>${interceptsHtml(h)}`;
    el.onclick = () => { openCore(h, false); drawOverlays(); };
    box.appendChild(el);
  });
}

function hud() {
  $('hud').innerHTML = `<span>Budget <b>${money(budget)}</b></span><span>${T('Dilution du capital', 'Part')} <b>${pct(share())}</b></span><span>Forages <b>${holes.length}</b></span><span>${scenario ? `${scenario.kind === 'mission' ? 'Mission' : 'Atelier'} <b>${scenario.title}</b>` : inCareer && career ? `Carrière <b>Concession ${career.results.length + (closed ? 0 : 1)}</b>` : classCode ? `Classe <b>${classCode}</b>` : `Graine <b>${world.seed.toLocaleString('fr-FR')}</b>`}</span>${scenario?.freeDrill ? '<span class="hint">forages gratuits</span>' : ''}`;
}

const narrow = () => window.matchMedia('(max-width: 900px)').matches;

/** Pastilles de la barre console : elles pilotent les listes cachées lues par la logique de forage. */
function syncPills() {
  const pl = $<HTMLSelectElement>('plunge').value, az = $<HTMLSelectElement>('azimuth').value;
  document.querySelectorAll<HTMLButtonElement>('#plPills .pill').forEach((b) => b.classList.toggle('on', b.dataset.pl === pl));
  document.querySelectorAll<HTMLButtonElement>('#azPills .pill').forEach((b) => b.classList.toggle('on', b.dataset.az === az));
  const azBox = $('azPills');
  azBox.style.opacity = pl === '90' ? '0.4' : '1';
  azBox.title = pl === '90' ? 'Sans effet pour un forage vertical' : '';
  const cells = Number($<HTMLSelectElement>('holeLen').value || 40);
  if (world) $('drillCost').innerHTML = `Coût ≈ <b>${money(cells * CELL_M * 150 * world.env.drill * 0.8)} à ${money(cells * CELL_M * 150 * world.env.drill * 1.5)}</b>`;
}

// ------------------------------------------------------------------ guide

const GUIDE: { title: string; short: string; text: string }[] = [
  { title: 'Observer', short: 'Inspecte 3 affleurements sur la carte et touche une roche dans la légende pour la surligner.', text: "Chaque couleur est une roche : touche son nom dans la légende pour la surligner. Les hachures marquent une altération. Cherche les bandes qui se répètent (plis), les contacts décalés (failles), le disque d'une intrusion et les alignements en relief (dykes durs). La végétation et les alluvions masquent l'affleurement : seules les pentes raides et les roches dures percent. Les cours d'eau suivent la pente et transportent l'or vers l'aval. L'outil Inspecter ne coûte rien. L'étape se valide d'elle-même après trois inspections et un appui sur la légende." },
  { title: 'Sonder', short: 'Outil « Lever », choisis un levé, trace la zone, valide.', text: "Le magnétisme repère le fer et les intrusions, la gravimétrie les roches denses, la polarisation provoquée les sulfures (le graphite donne un faux positif), la géochimie les minéralisations proches de la surface. Une anomalie n'est pas un minerai : croise au moins deux levés avec la géologie avant de forer. Chaque dollar dépensé réduit ta part de la future mine : vise une zone, pas toute la carte." },
  { title: 'Forer', short: 'Outil « Forer » : place le trou, lis l\'étude, prédis, valide. La carotte te corrige.', text: "Resserre les forages autour de la cible, à 60 m environ : une ressource n'est « indiquée » qu'avec au moins 2 forages proches. Avant chaque forage, lis l'étude géologique (affleurement, forages voisins, levés) et prédis la roche à une profondeur et la minéralisation : la moitié de ta note vient de la justesse de ces prédictions. Pour une faille à fort pendage, incline le trou à contre-pendage." },
  { title: 'Estimer', short: 'Affiche le modèle de blocs et change d\'altitude.', text: "Vert = rentable, rouge = perdant, pâle = inféré (trop peu de forages). L'onglet donne tonnages, teneurs, anisotropie et variogrammes ajustés sur tes forages." },
  { title: 'Décider', short: 'Choisis méthode, marge et capacité, puis lance l\'exploitation ou abandonne.', text: "Fosse : moins chère par tonne mais il faut retirer du stérile. Souterrain : minerai seul, meilleur en profondeur. Compare la VAN prévue à la VAN prudente : si la prudente est négative, le projet est fragile. Le résultat réel diffère de la prévision (teneurs vraies, dilution, coûts) : ton score est ta part de la VAN réelle aux cours de référence. Parfois, abandonner est la bonne décision." },
];

function stepDone(i: number): boolean {
  if (skipped.has(i)) return true;
  return [inspections >= 3 && legendTapped, surveyData.size > 0, holes.length >= 5, viewedBlocks, closed][i];
}

/** Étape du fil conducteur correspondant à l'onglet/outil affiché en ce moment. */
function currentStepIndex(): number {
  if (curTab === 'exploit') return 4;
  if (curTab === 'estimate') return 3;
  if (tool === 'drill') return 2;
  if (tool === 'survey') return 1;
  return 0;
}

/** Fait pointer la carte et les outils vers l'étape choisie dans le rail. */
function goToStep(i: number) {
  if (i === 4) setTab('exploit');
  else if (i === 3) setTab('estimate');
  else setTool(i === 0 ? (tool === 'trace' ? 'trace' : 'inspect') : i === 1 ? 'survey' : 'drill');
  renderGuide();
}

function scenarioState() {
  return {
    world, holes, surveysBought: [...surveyData.keys()].length - (scenario?.freeSurveys?.length ?? 0),
    preds: predictionStats(holes, preds), indicatedTonnes: () => summarize(currentEstimate()).indicated.tonnes,
    closed, note: closed ? finalScore().note : null,
    interp: () => scoreInterp(world, traces, measures),
    toolsUsed: usedTools.size, tabsUsed: usedTabs.size,
    deliveries: { sand: quarryShift.contractProgress?.sand ?? 0, gravel: quarryShift.contractProgress?.gravel ?? 0 },
  };
}

/** Rail unique qui remplace les anciens onglets : une étape = un onglet/outil, coche seule selon la progression réelle. */
function stepRailHtml(cur: number): string {
  return `<div class="steprail">${GUIDE.map((s, i) => {
    const done = stepDone(i);
    const cls = `step${done ? ' done' : ''}${i === cur ? ' current' : ''}`;
    const dot = done
      ? '<svg class="check" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 8.5L6.5 12L13 4.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
      : String(i + 1);
    return `<button type="button" class="${cls}" data-step="${i}" title="${s.title}"><span class="dot">${dot}</span><span class="name">${s.title}</span></button>`;
  }).join('')}</div>`;
}

function wireStepRail(box: HTMLElement) {
  box.querySelectorAll<HTMLButtonElement>('.step').forEach((b) => { b.onclick = () => goToStep(Number(b.dataset.step)); });
}

function renderScenarioInfo(): string {
  const sc = scenario!;
  const pr = sc.progress(scenarioState());
  const ok = pr.value >= 1 && (sc.endOnSuccess || closed);
  const ko = !ok && !!sc.failed?.(scenarioState());
  if (ok && !scenarioDone) { scenarioDone = true; saveProgress(sc.id, true, pr.value); }
  if (closed && !ok) saveProgress(sc.id, false, pr.value);
  const list = sc.kind === 'mission' ? MISSIONS : ATELIERS;
  const i = list.indexOf(sc);
  const next = sc.kind === 'mission' && i < list.length - 1 ? list[i + 1] : null;
  return `<div class="gline"><b>${sc.kind === 'mission' ? `Mission ${i + 1}/${list.length}` : 'Atelier'} · ${sc.title}</b><span class="sp">${sc.goal} <span class="prog"><i style="width:${Math.round(100 * pr.value)}%"></i></span> ${pr.label}${ok ? ' · <b class="okb">Réussi</b>' : ko ? ' · <b class="ko">Échoué : relis les consignes et recommence</b>' : ''}</span>${(ok || ko) && !closed ? '<button id="g-report" class="primary">Mon bilan</button>' : ''}<button id="g-more">${guideOpen ? 'Moins' : 'Consignes'}</button>${ok && next ? '<button id="g-next" class="primary">Mission suivante</button>' : ''}${ko ? '<button id="g-retry" class="primary">Recommencer</button>' : ''}<button id="g-home">Accueil</button></div>${guideOpen ? `<div class="gmore">${sc.intro}</div>` : ''}`;
}

function wireScenarioInfo() {
  const sc = scenario!;
  const list = sc.kind === 'mission' ? MISSIONS : ATELIERS;
  const i = list.indexOf(sc);
  const next = sc.kind === 'mission' && i < list.length - 1 ? list[i + 1] : null;
  $('g-more').onclick = () => { guideOpen = !guideOpen; renderGuide(); };
  $('g-home').onclick = () => showHome();
  document.getElementById('g-report')?.addEventListener('click', openReport);
  const nx = document.getElementById('g-next');
  if (nx && next) nx.onclick = () => startScenario(next);
  const rt = document.getElementById('g-retry');
  if (rt) rt.onclick = () => startScenario(sc);
}

function renderGuide() {
  const box = $('guide');
  const cur = currentStepIndex();
  const rail = stepRailHtml(cur);
  box.style.display = '';
  if (scenario) {
    box.innerHTML = rail + renderScenarioInfo();
    wireStepRail(box);
    wireScenarioInfo();
    return;
  }
  if (guideHidden) {
    box.innerHTML = rail;
    wireStepRail(box);
    return;
  }
  const allDone = GUIDE.every((_, i) => stepDone(i));
  let info: string;
  if (allDone) {
    info = '<div class="gline"><b>Guide terminé.</b><span class="sp">Lance une nouvelle partie pour rejouer.</span><button id="g-hide">×</button></div>';
  } else {
    const g = GUIDE[cur];
    info = `<div class="gline"><b>${cur + 1}/5 · ${g.title}</b><span class="sp">${g.short}${cur === 0 ? ` <b>(${Math.min(inspections, 3)}/3 inspections, légende ${legendTapped ? 'touchée' : 'à toucher'})</b>` : ''}</span><button id="g-more">${guideOpen ? 'Moins' : 'Détails'}</button>${stepDone(cur) ? '' : '<button id="g-skip">Passer</button>'}<button id="g-hide" title="Masquer le guide">×</button></div>${guideOpen ? `<div class="gmore">${g.text}</div>` : ''}`;
  }
  box.innerHTML = rail + info;
  wireStepRail(box);
  $('g-more').onclick = () => { guideOpen = !guideOpen; renderGuide(); };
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

// ------------------------------------------------------------------ cycle de partie

function snapshot(): SaveData {
  return {
    format: SAVE_FORMAT, game: GAME_VERSION, savedAt: new Date().toISOString(), fingerprint: fingerprint(world),
    seed: world.seed, province: forcedProv, ctx: forcedCtx, diff: diffIdx, scenario: scenario?.id ?? null, classCode,
    budget, holes: holes.map((h) => ({ x: h.x, y: h.y, cells: h.cells, az: h.az, plunge: h.plunge, cost: h.cost, bulk: h.bulk })),
    preds: [...preds.entries()], surveys: purchases, traces, measures, leachTest: leachTested || undefined, reason: $<HTMLTextAreaElement>('reason').value || undefined, plan: { ...plan }, designing, notes, comparison: comparison ?? undefined,
    siteLayout, siteProduction, quarryShift, quarryOperating, quarryCompany: quarryCompany ?? undefined,
  };
}

let saveTimer = 0;
/** Sauvegarde automatique de la partie en cours ; une partie terminée efface la sauvegarde. */
function autosave() {
  if (restoring || !started) return;
  clearTimeout(saveTimer);
  if (quarryCompany) quarryCompany.cash = budget;
  if (inCareer && career) {
    if (!closed) {
      career = { ...career, active: snapshot() };
      careerSaved = writeCareer(career);
    }
    return;
  }
  saveTimer = window.setTimeout(() => (closed ? clearSave() : writeSave(snapshot())), 400);
}

window.addEventListener('pagehide', () => {
  if (restoring || !started || inCareer) return;
  clearTimeout(saveTimer);
  if (closed) clearSave();
  else writeSave(snapshot());
});

/** Reprend une partie sauvegardée. Renvoie un message d'erreur, ou null si tout s'est bien passé. */
function restore(d: SaveData, careerGame = false): string | null {
  const sc = d.scenario ? [...MISSIONS, ...ATELIERS].find((s) => s.id === d.scenario) : null;
  restoring = true;
  try {
    if (sc) startScenario(sc);
    else startFree(d.seed, d.province, d.ctx, d.diff, d.classCode, careerGame);
    if (fingerprint(world) !== d.fingerprint) {
      if (careerGame && career) {
        career = { ...career, active: snapshot() };
        careerSaved = writeCareer(career);
      } else clearSave();
      return `Cette sauvegarde vient d'une autre version du jeu (${d.game}) : le monde a changé depuis et elle ne peut pas être reprise. Une nouvelle partie a été lancée sur la même graine.`;
    }
    const pre = holes.length; // forages déjà en place d'un atelier
    for (const s of d.surveys) applySurvey(s);
    purchases = d.surveys.slice();
    d.holes.slice(pre).forEach((h) => { const dh = drillHole(world, holes.length + 1, h.x, h.y, h.cells, Infinity, h.az, h.plunge); holes.push(h.bulk ? bulkSample(world, dh) : dh); });
    preds = new Map(d.preds);
    traces = d.traces ?? [];
    measures = d.measures ?? [];
    leachTested = d.leachTest === true;
    $<HTMLTextAreaElement>('reason').value = typeof d.reason === 'string' ? d.reason : '';
    $('toggleDips').hidden = !measures.length;
    notes = readFieldNotes(d.notes);
    comparison = d.comparison ?? null;
    siteLayout = readSiteLayout(d.siteLayout);
    siteProduction = readSiteProduction(d.siteProduction, siteLayout);
    quarryShift = readQuarryShift(d.quarryShift, siteLayout);
    quarryCompany = isFinite(d.budget) ? readQuarryCompany(d.quarryCompany) : null;
    quarryOperating = Boolean(d.quarryOperating && quarryCompany && world.province.quarry);
    renderFieldNotes();
    Object.assign(plan, d.plan);
    if (!isUgMethod(d.plan.ugMethod)) plan.ugMethod = 'sublevel';
    if (!isProcessFor(world.province.ore, d.plan.process)) plan.process = defaultProcess();
    syncPlanControls();
    designing = d.designing;
    budget = d.budget;
    invalidateEstimate();
  } finally {
    restoring = false;
  }
  refresh();
  return null;
}

function alertMsg(m: string) { $('coords').textContent = m; }

function updateSaveUi() {
  $('saveInfo').textContent = inCareer
    ? careerSaved ? 'Ta carrière est sauvegardée séparément dans ce navigateur.' : 'Le navigateur n’a pas pu enregistrer ta carrière.'
    : closed
    ? 'Partie terminée : rien à sauvegarder. La sauvegarde automatique reprend à la prochaine partie.'
    : 'Ta partie est sauvegardée automatiquement dans ce navigateur. Exporte-la pour la garder ou la continuer sur un autre appareil.';
  $<HTMLButtonElement>('exportBtn').disabled = closed || !started || inCareer;
  $<HTMLButtonElement>('copyBtn').disabled = closed || !started || inCareer;
}

function refresh() {
  autosave();
  updateSaveUi();
  if (mode === 'blocks' || mode === 'blocksSec') viewedBlocks = true;
  $('estimateContinueLaunch').hidden = !viewedBlocks || closed;
  fillSelects();
  renderHistory();
  renderGuide();
  renderScores();
  updateSlider();
  // L'estimation est coûteuse. Une vue de blocs ou une mission peut encore
  // en avoir besoin avant l'ouverture de l'onglet.
  if (!$('side').classList.contains('closed')) {
    if (curTab === 'estimate') updateResources();
    if (curTab === 'exploit') {
      updateProductionIntro();
      updateProduction();
    }
  }
  updateSurveyUi();
  updateInterpUi();
  draw();
  holeList();
  hud();
}

function newWorld(seed: number) {
  START_BUDGET = inCareer && career ? career.cash : DIFFS[diffIdx].budget;
  showUncertainty = false;
  showTargets = false;
  $<HTMLInputElement>('showUncertainty').checked = false;
  $<HTMLInputElement>('showTargets').checked = false;
  world = generateWorld(seed, forcedCtx, forcedProv);
  relabelSurveys(world);
  survey = '';
  mode = 'surface';
  overlay = -1;
  $('railRow').style.display = world.province.bulkSlot >= 0 ? '' : 'none';
  const e = world.env;
  $('envInfo').innerHTML = `Graine ${seed}, difficulté ${DIFFS[diffIdx].name.toLowerCase()}<br><b>${world.province.label}</b><br>${world.province.summary}<br><b>${e.label}</b><br>Forages x${e.drill.toFixed(2)}, capex x${e.capex.toFixed(2)}, exploitation x${e.opex.toFixed(2)}, nappe à ${e.wt * CELL_M} m, végétation ${Math.round(e.veg * 100)} %`;
  shade = hillshade(world);
  litRock = -1;
  holes = [];
  givenHoles = 0;
  purchases = [];
  traces = [];
  measures = [];
  leachTested = false;
  $<HTMLTextAreaElement>('reason').value = '';
  $('reasonStatus').textContent = '';
  reasonAsked = false;
  inspectedDip = null;
  $('inspectDipStatus').textContent = 'Choisis un point pour examiner le terrain.';
  $<HTMLButtonElement>('recordDip').disabled = true;
  $('toggleDips').hidden = true;
  curTrace = null;
  preds = new Map();
  usedTools.clear();
  usedTabs.clear();
  $('plan').style.display = 'none';
  selected = -1;
  fieldCursor = null;
  notes = [];
  comparison = null;
  $<HTMLInputElement>('priceStress').value = '0';
  renderFieldNotes();
  $('fieldStatus').textContent = '';
  $('fieldPosition').textContent = 'Inspecte un point sur la carte ou sélectionne un forage.';
  $<HTMLButtonElement>('fieldSave').disabled = true;
  $('fieldRemove').hidden = true;
  $<HTMLFormElement>('fieldForm').reset();
  budget = START_BUDGET;
  surveyData = new Map();
  sel = null;
  corner = null;
  pendingDrill = null;
  invalidateEstimate();
  truthCache = null;
  closed = false;
  mineOutcome = null;
  designing = false;
  siteLayout = readSiteLayout();
  siteProduction = readSiteProduction(undefined, siteLayout);
  quarryShift = readQuarryShift(undefined, siteLayout);
  quarryCompany = null;
  quarryOperating = false;
  $('quarryMonthReport').textContent = '';
  abandoned = false;
  sold = false;
  lastLocs = null;
  $<HTMLDialogElement>('debrief').close();
  $('core').style.display = 'none';
  $('cash').style.display = 'none';
  hidePending();
  Object.assign(plan, defaultPlan, { process: defaultProcess() });
  syncPlanControls();
  viewedBlocks = false;
  launchGuidePlanTried = false;
  inspections = 0;
  legendTapped = false;
  skipped = new Set();
  setTab('explore', !narrow());
  if (narrow()) $('side').classList.add('closed');
  setTool('inspect');
}

const cellAt = (e: PointerEvent): Cell => {
  const r = mapCv.getBoundingClientRect();
  const [W, H] = viewSize(mode);
  return {
    x: Math.min(W - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * W))),
    y: Math.min(H - 1, Math.max(0, Math.floor(((e.clientY - r.top) / r.height) * H))),
  };
};
const canAct = () => isPlan() || (tool === 'trace' && mode === 'interpSec');

const GRID_N = 5, GRID_STEP = 10;
/** Collets libres d'une maille verticale de 5 × 5 trous centrée sur un point. */
const gridCollars = (c: Cell): Cell[] => Array.from({ length: GRID_N * GRID_N }, (_, k) => ({
  x: c.x + (k % GRID_N - (GRID_N - 1) / 2) * GRID_STEP, y: c.y + (Math.floor(k / GRID_N) - (GRID_N - 1) / 2) * GRID_STEP,
})).filter(p => p.x >= 0 && p.y >= 0 && p.x < NX && p.y < NY && !holes.some(h => Math.hypot(h.x - p.x, h.y - p.y) < GRID_STEP / 2));

function gridOffer(c: Cell, cells: number): string {
  const n = gridCollars(c).length, cost = scenario?.freeDrill ? 0 : n * holeCost(cells) * world.env.drill;
  return `<p class="hint" style="margin-top:10px">Une latérite s’étale sur de grandes surfaces, à faible profondeur : on la reconnaît par une maille régulière de trous courts, pas par quelques trous isolés.${predForm.on ? ' Ta prédiction portera sur le trou central.' : ''}</p>
    <div class="row"><button id="pdGrid" type="button" ${!n || cost * .6 > budget ? 'disabled' : ''}>Forer une maille · ${n} trous de ${cells * CELL_M} m, tous les ${GRID_STEP * CELL_M} m · ${cost ? `${money(cost * .6)} à ${money(cost * 1.3)} selon les roches` : 'gratuit'}</button></div>`;
}

function drillGrid(c: Cell, cells: number) {
  if (closed || !rockChosen()) return;
  let last: Hole | null = null, hits = 0;
  const collars = gridCollars(c);
  for (const p of collars) {
    const h = drillHole(world, holes.length + 1, p.x, p.y, cells, budget);
    if (!h.cells) break;
    if (!scenario?.freeDrill) budget -= h.cost;
    holes.push(h);
    last = h;
    if (predForm.on && predForm.rock >= 0 && p.x === c.x && p.y === c.y) preds.set(h.id, { depthM: predForm.depth, rock: predForm.rock, mineral: predForm.mineral, conf: predForm.conf });
    if (bestIntercept(h, 0)) hits++;
  }
  if (!last) return;
  launchGuidePlanTried = false;
  invalidateEstimate();
  pendingDrill = null;
  hidePending();
  $('plan').style.display = 'none';
  $('coords').textContent = `Maille forée : ${hits} trous sur ${collars.length} recoupent du nickel au-dessus du seuil.`;
  refresh();
}

/** Aucune roche n'est présélectionnée : une prédiction doit être un choix. Le tutoriel de lancement n'en demande pas. */
function rockChosen(): boolean {
  if (!predForm.on || predForm.rock >= 0 || scenario?.launchTarget) return true;
  $('prStatus').textContent = 'Choisis la roche que tu attends à cette profondeur, ou décoche la prédiction.';
  $('prRock').focus();
  return false;
}

function confirmDrill() {
  const c = pendingDrill;
  if (!c || closed) return;
  if (budget < holeCost(3)) { $('coords').textContent = 'Budget insuffisant pour forer.'; return; }
  if (!rockChosen()) return;
  const cells = Number($<HTMLSelectElement>('holeLen').value);
  const az = Number($<HTMLSelectElement>('azimuth').value), pl = Number($<HTMLSelectElement>('plunge').value);
  const h = drillHole(world, holes.length + 1, c.x, c.y, cells, budget, az, pl);
  if (!scenario?.freeDrill) budget -= h.cost;
  holes.push(h);
  launchGuidePlanTried = false;
  invalidateEstimate();
  if (predForm.on && predForm.rock >= 0) preds.set(h.id, { depthM: predForm.depth, rock: predForm.rock, mineral: predForm.mineral, conf: predForm.conf });
  predForm.rock = -1;
  predForm.mineral = -1;
  pendingDrill = null;
  hidePending();
  $('plan').style.display = 'none';
  $('coords').textContent = h.truncated ? 'Forage interrompu : budget épuisé.' : h.cells < cells && pl < 90 ? 'Le forage est ressorti à flanc de relief ou a atteint le bord du modèle.' : '';
  refresh();
  openCore(h, true);
}

/** Révèle les valeurs d'un levé sur une zone, station par station (sans coût : utilisé aussi à la reprise). */
function applySurvey(p: SavedSurvey) {
  const def = SURVEYS.find((d) => d.kind === p.kind);
  if (!def) return;
  const field = surveyField(world, def.kind);
  let data = surveyData.get(def.kind);
  if (!data) surveyData.set(def.kind, (data = new Float32Array(NX * NY).fill(NaN)));
  for (let by = p.y0; by <= p.y1; by += def.step) {
    for (let bx = p.x0; bx <= p.x1; bx += def.step) {
      const cx = Math.min(p.x1, bx + (def.step >> 1)), cy = Math.min(p.y1, by + (def.step >> 1));
      const v = field[cy * NX + cx];
      for (let y = by; y < Math.min(by + def.step, p.y1 + 1); y++)
        for (let x = bx; x < Math.min(bx + def.step, p.x1 + 1); x++) data[y * NX + x] = v;
    }
  }
}

function buySurvey() {
  const def = SURVEYS.find((d) => d.kind === survey);
  if (!def || !sel || closed) return;
  const w = sel.x1 - sel.x0 + 1, h = sel.y1 - sel.y0 + 1;
  const cost = stationCount(def, w, h) * def.rate;
  if (cost > budget) return;
  const p = { x0: sel.x0, y0: sel.y0, x1: sel.x1, y1: sel.y1 };
  applySurvey({ kind: def.kind, x0: sel.x0, y0: sel.y0, x1: sel.x1, y1: sel.y1 });
  purchases.push({ kind: def.kind, x0: sel.x0, y0: sel.y0, x1: sel.x1, y1: sel.y1 });
  budget -= cost;
  sel = null;
  mode = 'survey';
  hidePending();
  sweep = { kind: def.kind, x0: p.x0, y0: p.y0, x1: p.x1, y1: p.y1, row: p.y0 };
  refresh();
  // le levé se dévoile ligne par ligne, comme un passage d'avion
  const t0 = performance.now(), dur = 1400;
  const anim = (now: number) => {
    if (!sweep) return;
    sweep.row = p.y0 + ((p.y1 - p.y0 + 1) * Math.min(1, (now - t0) / dur));
    draw();
    if (now - t0 < dur) requestAnimationFrame(anim); else { sweep = null; draw(); }
  };
  requestAnimationFrame(anim);
}

function inspectAt(c: Cell) {
  selectFieldPoint(c);
  inspectDip(c);
  const near = holes.find((h) => Math.hypot(h.x - c.x, h.y - c.y) <= 2);
  if (near) { openCore(near, false); drawOverlays(); return; }
  const z = world.topZ[c.y * NX + c.x];
  $('coords').innerHTML = `E ${c.x * CELL_M} m, N ${northing(c.y)} m, altitude ${z * CELL_M} m, couvert végétal ${Math.round((100 * world.veg[c.y * NX + c.x]) / 255)} %${world.river[c.y * NX + c.x] ? ', cours d\'eau' : ''}. L'inspection est gratuite.`;
}

mapCv.addEventListener('pointerdown', (e) => {
  if (!canAct() || (closed && tool !== 'trace' && tool !== 'inspect')) return;
  down = cellAt(e);
  if (tool === 'survey') mapCv.setPointerCapture(e.pointerId);
});
mapCv.addEventListener('pointermove', (e) => {
  if (!canAct()) return;
  hover = cellAt(e);
  if (mode === 'interpSec') { $('coords').textContent = `E ${hover.x * CELL_M} m, altitude ${(NZ - 1 - hover.y) * CELL_M} m`; return; }
  if (e.pointerType === 'mouse') {
    const z = world.topZ[hover.y * NX + hover.x];
    $('coords').textContent = `E ${hover.x * CELL_M} m, N ${northing(hover.y)} m, altitude ${z * CELL_M} m`;
  }
  if (tool === 'drill' || (tool === 'survey' && down)) drawOverlays();
});
mapCv.addEventListener('dblclick', () => { if (tool === 'trace') { finishTrace(); $('trHint').textContent = ''; refresh(); } });
mapCv.addEventListener('pointerleave', () => { hover = null; if (tool === 'drill') drawOverlays(); });
function useMapTool(c: Cell, origin = c) {
  if (!canAct() || (closed && tool !== 'trace' && tool !== 'inspect')) return;
  const moved = Math.abs(c.x - origin.x) >= 2 || Math.abs(c.y - origin.y) >= 2;
  if (tool === 'survey') {
    if (moved) { sel = rectOf(origin, c); corner = null; }
    else if (corner) { sel = rectOf(corner, c); corner = null; }
    else { corner = c; sel = null; hidePending(); }
    if (sel) showPendingSurvey();
  } else if (tool === 'drill' && !moved) {
    if (pendingDrill && pendingDrill.x === c.x && pendingDrill.y === c.y) confirmDrill();
    else { pendingDrill = c; showPendingDrill(c); }
  } else if (tool === 'inspect' && !moved) { inspections++; inspectAt(c); renderGuide(); }
  else if (tool === 'trace' && !moved) {
    const view = mode === 'interpSec' ? 'sec' : 'map';
    if (!curTrace || curTrace.view !== view || curTrace.kind !== traceKind) { finishTrace(); curTrace = { kind: traceKind, view, line: pos, pts: [] }; }
    curTrace.pts.push(c);
    $('trHint').textContent = `${curTrace.pts.length} point${curTrace.pts.length > 1 ? 's' : ''}`;
  }
  drawOverlays();
}

mapCv.addEventListener('pointerup', (e) => {
  const origin = down;
  down = null;
  if (!origin) return;
  const point = cellAt(e);
  if (tool === 'inspect' && isPlan() && Math.abs(point.x - origin.x) < 2 && Math.abs(point.y - origin.y) < 2) {
    const rect = mapCv.getBoundingClientRect();
    let closest: Measure | undefined;
    let distance = 10;
    for (const mark of visibleDips) {
      const px = rect.left + rect.width * (mark.x + .5) / NX;
      const py = rect.top + rect.height * (mark.y + .5) / NY;
      const current = Math.hypot(e.clientX - px, e.clientY - py);
      if (current < distance) { distance = current; closest = mark; }
    }
    useMapTool(closest ?? point);
  } else useMapTool(point, origin);
});

mapCv.addEventListener('keydown', (e) => {
  if (!isPlan() || e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
  const delta: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  const move = delta[e.key];
  if (!move && e.key !== 'Enter' && e.key !== ' ') return;
  e.preventDefault();
  e.stopPropagation();
  const point = fieldCursor ?? { x: NX >> 1, y: NY >> 1 };
  if (!move) { useMapTool(point); return; }
  const step = e.shiftKey ? 10 : 1;
  fieldCursor = { x: Math.max(0, Math.min(NX - 1, point.x + move[0] * step)), y: Math.max(0, Math.min(NY - 1, point.y + move[1] * step)) };
  $('coords').textContent = `Curseur E ${fieldCursor.x * CELL_M} m, N ${northing(fieldCursor.y)} m · Entrée pour utiliser l’outil.`;
  drawOverlays();
});

document.addEventListener('keydown', (e) => {
  if (e.isComposing || e.keyCode === 229 || document.querySelector('dialog:modal')) return;
  const tag = (document.activeElement?.tagName ?? '').toLowerCase();
  const inPlan = !!document.activeElement?.closest('#plan');
  if (e.key === 'Enter' && inPlan && pendingDrill) { e.preventDefault(); confirmDrill(); return; }
  if ((tag === 'input' || tag === 'select' || tag === 'textarea') && e.key !== 'Escape') return;
  if (e.key === 'Escape') { curTrace = null; pendingDrill = null; sel = null; corner = null; hidePending(); $('plan').style.display = 'none'; $('core').style.display = 'none'; drawOverlays(); }
  else if (e.key === 'Enter') { if (curTrace) { finishTrace(); refresh(); } else if (pendingDrill) confirmDrill(); else if (sel) buySurvey(); }
  else if (e.key === 'm' || e.key === 'M') {
    if (tool === 'inspect' && isPlan() && inspectedDip) recordDip();
    else { setTool('inspect'); mapCv.focus({ preventScroll: true }); }
  }
  else if (e.key === 't' || e.key === 'T') setTool('trace');
  else if (e.key === 'i' || e.key === 'I') setTool('inspect');
  else if (e.key === 'f' || e.key === 'F') setTool('drill');
  else if (e.key === 'l' || e.key === 'L') setTool('survey');
});

document.querySelectorAll<HTMLButtonElement>('.tools button').forEach((b) => (b.onclick = () => setTool(b.dataset.tool as Tool)));
document.querySelectorAll<HTMLButtonElement>('#tabs button').forEach((b) => (b.onclick = () => {
  const t = b.dataset.tab as Tab;
  if (t === curTab && !$('side').classList.contains('closed')) $('flyClose').click();
  else setTab(t);
  renderGuide();
}));
for (const id of ['holeLen', 'plunge', 'azimuth']) $<HTMLSelectElement>(id).onchange = () => { syncPills(); if (pendingDrill) showPendingDrill(pendingDrill); drawOverlays(); };
const pickSelect = (id: string, v: string) => { const el = $<HTMLSelectElement>(id); el.value = v; el.dispatchEvent(new Event('change')); };
document.querySelectorAll<HTMLButtonElement>('#plPills .pill').forEach((b) => (b.onclick = () => pickSelect('plunge', b.dataset.pl!)));
document.querySelectorAll<HTMLButtonElement>('#azPills .pill').forEach((b) => (b.onclick = () => pickSelect('azimuth', b.dataset.az!)));
$('flyClose').onclick = () => { $('side').classList.add('closed'); document.querySelectorAll<HTMLButtonElement>('#tabs button').forEach((b) => b.classList.remove('on')); };
document.querySelectorAll<HTMLButtonElement>('[data-tk]').forEach((b) => (b.onclick = () => { finishTrace(); traceKind = b.dataset.tk as 'contact' | 'faille'; document.querySelectorAll('[data-tk]').forEach((x) => x.classList.toggle('on', x === b)); refresh(); }));
$('trEnd').onclick = () => { finishTrace(); $('trHint').textContent = ''; refresh(); };
$('trUndo').onclick = () => { if (curTrace) curTrace = null; else traces.pop(); refresh(); };
$('coreClose').onclick = () => { $('core').style.display = 'none'; };

$('showBlocks').onclick = () => { mode = 'blocks'; refresh(); };
$('showBlocksSec').onclick = () => {
  mode = 'blocksSec';
  // ligne de coupe par défaut : au milieu des forages
  pos = holes.find((h) => h.id === selected)?.y ?? (holes.length ? Math.round(holes.reduce((a, h) => a + h.y, 0) / holes.length) : NY >> 1);
  refresh();
};
$<HTMLInputElement>('showTargets').onchange = (e) => {
  showTargets = (e.target as HTMLInputElement).checked;
  if (showTargets && mode !== 'blocksSec') mode = 'blocks';
  refresh();
};

$<HTMLInputElement>('showUncertainty').onchange = (e) => {
  showUncertainty = (e.target as HTMLInputElement).checked;
  if (showUncertainty && mode !== 'blocksSec') mode = 'blocks';
  refresh();
};

$<HTMLSelectElement>('referenceHole').onchange = (e) => {
  selected = Number((e.target as HTMLSelectElement).value);
  const h = holes.find((entry) => entry.id === selected);
  if (h) {
    selectFieldPoint(h);
    if (mode === 'blocksSec') pos = h.y;
  }
  refresh();
};
$<HTMLSelectElement>('surveyCompare').onchange = (e) => {
  const key = (e.target as HTMLSelectElement).value as SurveyKind;
  if (!surveyData.has(key)) return;
  survey = key;
  mode = 'survey';
  refresh();
};
$('pinPlan').onclick = () => { if (!closed) { comparison = { ...plan }; refresh(); } };
$('clearPlan').onclick = () => { comparison = null; refresh(); };
$('productionReview').addEventListener('toggle', () => {
  if ($<HTMLDetailsElement>('productionReview').open && designing) updateProductionReview();
});
$('priceStress').oninput = () => updateProductionReview();


const volume = $<HTMLDialogElement>('volume');
const ceiling = $<HTMLInputElement>('volumeCeiling');
const volumeCut = $<HTMLInputElement>('volumeCut');
const volumeColor = $<HTMLSelectElement>('volumeColor');
const volumeHole = $<HTMLSelectElement>('volumeHole');
const volumeNumber = (id: string) => $<HTMLInputElement>(id).valueAsNumber;
ceiling.max = String(NBZ);
volumeCut.max = String(NBY);
let volumeFrame = 0;

function resetVolumeCamera() {
  $<HTMLInputElement>('volumeAz').value = String(ISOMETRIC_AZIMUTH);
  $<HTMLInputElement>('volumeTilt').value = String(ISOMETRIC_ELEVATION);
  $<HTMLInputElement>('volumeZoom').value = '1';
  $<HTMLInputElement>('volumeExag').value = '1';
}

function currentVolumeColor(): VolumeColor {
  const value = volumeColor.value;
  return value === 'margin' || value === 'uncertainty' || value === 'rock' ? value : Number(value);
}

function updateVolume() {
  cancelAnimationFrame(volumeFrame);
  volumeFrame = requestAnimationFrame(() => {
    if (!volume.open) return;
    const k = ceiling.valueAsNumber, cut = volumeCut.valueAsNumber;
    const color = currentVolumeColor();
    const model = holes.length && color !== 'rock' ? currentEstimate() : null;
    const zoom = volumeNumber('volumeZoom'), exaggeration = volumeNumber('volumeExag');
    const displayedTraces = $<HTMLInputElement>('volumeTraces').checked ? traces : [];
    const count = drawSubsurface($('volumeCanvas'), world, model, holes, {
      azimuth: volumeNumber('volumeAz'), elevation: volumeNumber('volumeTilt'), zoom, exaggeration,
      opacity: volumeNumber('volumeOpacity') / 100, ceiling: k, cut, color, selectedHole: selected, traces: displayedTraces,
    });
    $('volumeAltitude').textContent = `${k * BZ * CELL_M} m`;
    $('volumeCutValue').textContent = cut === NBY ? 'Bloc entier' : `N ${northing(cut * BY - 1)} m`;
    $('volumeZoomValue').textContent = pct(zoom);
    $('volumeExagValue').textContent = `×${exaggeration.toLocaleString('fr-FR')}`;
    const bands = (stops: string[]) => `<span class="volume-band" aria-hidden="true" style="background:linear-gradient(90deg,${stops.join(',')})"></span>`;
    const palette = (n: number) => `rgb(${colormap(n).map(Math.round).join(',')})`;
    const rockLegend = () => {
      const shown = selected > 0 ? holes.filter((h) => h.id === selected) : holes;
      const rocks = [...new Set(shown.flatMap((h) => h.rock))];
      return rocks.length ? rocks.map((id) => {
        const { name, color: rgb } = ROCK_INFO[id];
        return `<span class="volume-key"><span class="volume-swatch" style="background:rgb(${rgb.join(',')})"></span>${name}</span>`;
      }).join(' ') : 'Roches observées disponibles après forage.';
    };
    $('volumeLegend').innerHTML = color === 'uncertainty'
      ? `${bands(['#31a3bc', '#eb893a'])} Variance relative au palier · faible (0) à élevée (1). Les zones sans estimation restent vides.`
      : typeof color === 'number'
        ? `${bands([palette(0), palette(1 / 3), palette(2 / 3), palette(1)])} ${COMMODITIES[color].name} · 0 à ${COMMODITIES[color].factor} ${COMMODITIES[color].unit}.`
        : color === 'rock'
          ? `Grille grise · relief. ${selected > 0 ? `Lithologie de F${selected} · ` : ''}${rockLegend()}`
          : '<span class="volume-swatch" style="background:#51bc48"></span> Valeur nette positive <span class="volume-swatch" style="background:#6e2828"></span> Valeur nette négative ou nulle. Pâle · ressource inférée.';
    $('volumeStatus').textContent = [
      count ? `${count.toLocaleString('fr-FR')} blocs visibles` :
        color === 'rock' || !holes.length ? 'Vue du relief et des observations disponibles' : 'Aucun bloc visible dans la découpe actuelle',
      `${holes.length} forage(s)${selected > 0 ? ` · Repère F${selected}` : ''}`,
      cut === NBY ? '' : 'Cadre bleu · coupe est-ouest',
      displayedTraces.length ? 'Interprétation · contacts blancs, failles orange' : '',
    ].filter(Boolean).join(' · ');
    $<HTMLButtonElement>('volumePlan2D').disabled = !holes.length || color === 'rock';
  });
}

$('volumeIso').onclick = () => { resetVolumeCamera(); updateVolume(); };
$('showVolume').onclick = () => {
  resetVolumeCamera();
  ceiling.value = String(mode === 'blocks' ? Math.floor(pos / BZ) + 1 : NBZ);
  volumeCut.value = String(mode === 'blocksSec' || mode === 'interpSec' ? Math.floor(pos / BY) + 1 : NBY);
  volumeColor.replaceChildren(
    ...(holes.length ? [new Option('Valeur nette des blocs', 'margin'), new Option('Incertitude', 'uncertainty'),
      ...COMMODITIES.map((c, i) => new Option(`Teneur · ${c.name}`, String(i)))] : []),
    new Option('Relief et roches observées', 'rock'),
  );
  if (holes.length && showUncertainty) volumeColor.value = 'uncertainty';
  volumeHole.replaceChildren(new Option('Aucun', '-1'), ...holes.map((h) => new Option(`F${h.id}`, String(h.id))));
  volumeHole.value = String(selected);
  volumeHole.disabled = !holes.length;
  $<HTMLInputElement>('volumeTraces').disabled = !traces.length;
  volume.showModal();
  updateVolume();
};
volumeHole.onchange = () => {
  selected = Number(volumeHole.value);
  const h = holes.find((entry) => entry.id === selected);
  if (h) selectFieldPoint(h);
  updateVolume();
};
$('volumePlan2D').onclick = () => {
  if (!holes.length || currentVolumeColor() === 'rock') return;
  mode = 'blocks';
  pos = ceiling.valueAsNumber * BZ - 1;
  showUncertainty = currentVolumeColor() === 'uncertainty';
  volume.close();
};
$('volumeSection2D').onclick = () => {
  mode = holes.length && currentVolumeColor() !== 'rock' ? 'blocksSec' : 'interpSec';
  const h = holes.find((entry) => entry.id === selected);
  pos = volumeCut.valueAsNumber === NBY ? h?.y ?? Math.floor(NY / 2) : volumeCut.valueAsNumber * BY - 1;
  showUncertainty = mode === 'blocksSec' && currentVolumeColor() === 'uncertainty';
  volume.close();
};
volume.addEventListener('close', () => {
  cancelAnimationFrame(volumeFrame);
  $<HTMLInputElement>('showUncertainty').checked = showUncertainty;
  refresh();
});
for (const id of ['volumeAz', 'volumeTilt', 'volumeZoom', 'volumeExag', 'volumeOpacity', 'volumeCeiling', 'volumeCut', 'volumeTraces']) $(id).oninput = updateVolume;
volumeColor.onchange = updateVolume;
$<HTMLInputElement>('truth').onchange = (e) => { showTruth = (e.target as HTMLInputElement).checked; refresh(); };
$('openMine').onclick = () => {
  if (!holes.length) return;
  if (scenario?.launchTarget && !launchTutorialDrill()) {
    Object.assign(plan, defaultPlan, { cutoff: 0, capacity: .5 });
    syncPlanControls();
  } else if (getLevel() === 'decouverte' && !plan.startBySector) {
    // niveau Découverte : marge minimale et capacité choisies par l'ingénieur, à partir de ta seule estimation
    const best = potential(currentEstimate(), world.seed, DIFFS[diffIdx].k, true).plan;
    if (best) { Object.assign(plan, defaultPlan, best); syncPlanControls(); }
  }
  designing = true; refresh();
};
const pitGeometryPanel = $<HTMLDetailsElement>('pitGeometry');
$<HTMLInputElement>('pitStartBySector').onchange = event => {
  plan.startBySector = (event.target as HTMLInputElement).checked;
  refresh();
};
pitGeometryPanel.ontoggle = () => { if (pitGeometryPanel.open && designing) updateProduction(); };
pitGeometryPanel.onchange = event => {
  const field = event.target as HTMLInputElement | HTMLSelectElement;
  if (!field.name || !field.value || field.disabled || quarryOperating || closed) return;
  plan.pitGeometry = flipNorth(readPitGeometry({ ...flipNorth(readPitGeometry(plan.pitGeometry)), [field.name]: Number(field.value) }));
  syncPlanControls();
  refresh();
};
$('pitPreview').onclick = async () => {
  await $('openOperations3d').onclick?.(new PointerEvent('click'));
  if (operationsView && !operationsPreview.disabled) chooseOperationsTerrain('project');
};
$<HTMLSelectElement>('method').onchange = (e) => { plan.method = (e.target as HTMLSelectElement).value as Method; refresh(); };
$<HTMLSelectElement>('ugMethod').onchange = (e) => { plan.ugMethod = (e.target as HTMLSelectElement).value as UgMethod; refresh(); };
$<HTMLSelectElement>('process').onchange = (e) => { plan.process = (e.target as HTMLSelectElement).value as Process; refresh(); };
$('leachTest').onclick = () => {
  if (closed || leachTested || budget < LEACH_TEST_COST || !oreHit()) return;
  budget -= LEACH_TEST_COST;
  leachTested = true;
  hud();
  refresh();
  autosave();
};
$<HTMLInputElement>('cutoff').oninput = (e) => { plan.cutoff = Number((e.target as HTMLInputElement).value); refresh(); };
$<HTMLInputElement>('shallowFirst').onchange = (e) => { plan.shallowFirst = (e.target as HTMLInputElement).checked; refresh(); };
$<HTMLInputElement>('enhancedProcessing').onchange = (e) => { plan.enhancedProcessing = (e.target as HTMLInputElement).checked; refresh(); };
$<HTMLInputElement>('rail').onchange = (e) => { plan.rail = (e.target as HTMLInputElement).checked; refresh(); };
$<HTMLInputElement>('capacity').oninput = (e) => { plan.capacity = Number((e.target as HTMLInputElement).value); refresh(); };

function finish(o: Outcome, decision: Decision = 'mine', saleNpv = 0) {
  if (inCareer && career) {
    career = settleConcession(career, decision, budget, decision === 'sale' ? saleNpv : o.npv);
    careerSaved = writeCareer(career);
  }
  mineOutcome = o;
  closed = true;
  pendingDrill = null;
  hidePending();
  const tru = (truthCache ??= trueModel(world));
  const pot = potential(tru, world.seed, DIFFS[diffIdx].k);
  potentialNpv = pot.npv;
  potentialPlan = pot.plan;
  scoreNpv = abandoned ? 0 : scoreRealize(currentEstimate(), tru, plan, world.seed, DIFFS[diffIdx].k).npv;
  const fs = finalScore();
  if (!sold && scenario?.grading !== 'none') saveScore(fs.score, fs.eff, fs.note);
  refresh();
  fillSelects();
  if (abandoned) { showDebrief(); return; }
  // animation : la mine se creuse année par année, puis le débriefing s'ouvre
  const n = o.rows.length, per = Math.max(60, Math.min(250, 4000 / Math.max(n, 1)));
  let k = 0;
  let r = 0;
  const reh = () => { if (mineOutcome !== o) return; r = Math.min(1, r + 0.05); drawCash(o, n, r); if (r < 1) setTimeout(reh, 70); else setTimeout(() => { if (mineOutcome === o) showDebrief(); }, 700); };
  const tick = () => { if (mineOutcome !== o) return; drawCash(o, k); if (k++ < n) setTimeout(tick, per); else setTimeout(reh, 300); };
  tick();
}

function debriefInput() {
  return {
    world, holes, est: currentEstimate(), tru: (truthCache ??= trueModel(world)), plan: { ...plan }, played: !abandoned, sold,
    outcome: mineOutcome, potentialNpv, potentialPlan, spent: START_BUDGET - budget, diff: DIFFS[diffIdx].k, start: marketNow(),
    score: finalScore().score, share: finalScore().share, preds: predictionStats(holes, preds), note: sold || scenario?.grading === 'none' ? undefined : finalScore().note, grading: scenario?.grading,
    traces, measures,
  };
}

function showDebrief() {
  const result = inCareer ? career?.results.at(-1) : undefined;
  $('careerResult').hidden = !result;
  if (result && career) {
    $('careerResult').innerHTML = `<b>${careerLabels[result.decision]}</b> · Exploration ${careerMoney(result.spent)} · Recettes ${careerMoney(result.proceeds)}<br>Trésorerie ${careerMoney(career.cash)}<br><button id="careerNext" class="primary">Retour à la carrière</button>${careerSaved ? '' : '<p class="hint">Le navigateur n’a pas pu sauvegarder ce résultat.</p>'}`;
    $('careerNext').onclick = () => { $<HTMLDialogElement>('debrief').close(); showHome('career'); };
  }
  const dIn = debriefInput();
  lastLocs = depositLocations(analyse(dIn));
  $('exportDebrief').onclick = () => downloadJson({
    jeu: GAME_VERSION, graine: world.seed, province: world.province.id, contexte: world.env.id,
    mission: scenario?.id ?? null, classe: classCode, difficulte: DIFFS[diffIdx].name,
    decision: sold ? 'vente' : abandoned ? 'abandon' : 'exploitation',
    note: dIn.note ?? null, previsions: dIn.preds ?? null, forages: holes.length, coutExploration: dIn.spent,
    devise: cur(), plan: dIn.plan, vanReelle: abandoned ? null : mineOutcome?.npv ?? null,
    ...(result ? { recettesCarriere: result.proceeds, tresorerie: career?.cash } : {}),
  }, `ore-n-co-bilan-${world.seed}.json`);
  openDebrief($('dcontent'), dIn, {
    sheets: (locs) => { lastLocs = locs; openSheets(world, locs); },
    replay: () => { $<HTMLDialogElement>('debrief').close(); if (scenario) startScenario(scenario); else newWorld(world.seed); },
  });
  $('dReplay').hidden = inCareer;
  const dialog = $<HTMLDialogElement>('debrief');
  if (!dialog.open) {
    // Après une décision, le bouton d'origine est désactivé.
    // Le navigateur mémorise le contrôle permettant de rouvrir le débriefing.
    const active = document.activeElement;
    if (active === document.body && $('reopenDebrief').getClientRects().length) $('reopenDebrief').focus();
    dialog.showModal();
  }
}
$('dclose').onclick = () => { $<HTMLDialogElement>('debrief').close(); };
$('reopenDebrief').onclick = showDebrief;

/** En atelier ou en classe, invite une fois à justifier la décision ; un second clic passe outre. */
function reasonGiven(): boolean {
  const field = $<HTMLTextAreaElement>('reason');
  const guided = classCode || (scenario && !scenario.launchTarget && !scenario.deliveryTutorial);
  if (!guided || reasonAsked || field.value.trim()) return true;
  reasonAsked = true;
  $('reasonStatus').textContent = 'Écris d’abord pourquoi tu fais ce choix. Pour continuer sans justification, clique de nouveau sur le bouton.';
  field.focus();
  return false;
}
$<HTMLTextAreaElement>('reason').onchange = () => autosave();

function buildReport(): string {
  const est = currentEstimate();
  const waterfall = closed && !abandoned ? analyse(debriefInput()).waterfall : null;
  return reportText({
    version: GAME_VERSION, activity: scenario ? scenario.title : classCode ? `Classe ${classCode}` : 'Partie libre',
    province: world.province.label, seed: world.seed, holes, given: givenHoles, surveys: purchases.length,
    preds, stats: predictionStats(holes, preds), leachTest: leachTested,
    decision: !closed ? undefined : {
      kind: sold ? 'vente' : abandoned ? 'abandon' : 'mine', reason: $<HTMLTextAreaElement>('reason').value,
      ...(abandoned ? {} : {
        plan: `${methodName(plan).toLowerCase()}${est.econ.ore ? `, ${PROCESSES[plan.process ?? defaultProcess()].name.toLowerCase()}` : ''}, ${plan.capacity} Mt/an`,
        prudent: prudent(est, plan).npv, forecast: forecast(est, plan).npv, real: scoreNpv, causes: waterfall ?? undefined,
      }),
      note: sold || scenario?.grading === 'none' ? undefined : finalScore().note,
    },
  });
}
function openReport() {
  $<HTMLTextAreaElement>('reportText').value = buildReport();
  $('reportStatus').textContent = '';
  $<HTMLDialogElement>('report').showModal();
}
$('openReport').onclick = openReport;
$('reportClose').onclick = () => $<HTMLDialogElement>('report').close();
$('reportCopy').onclick = async () => {
  const field = $<HTMLTextAreaElement>('reportText');
  try { await navigator.clipboard.writeText(field.value); $('reportStatus').textContent = 'Bilan copié.'; }
  catch { field.focus(); field.select(); $('reportStatus').textContent = 'Copie automatique refusée : le texte est sélectionné, utilise Ctrl+C.'; }
};

$('launch').onclick = () => {
  if (closed || !designing || $<HTMLButtonElement>('launch').disabled || !reasonGiven()) return;
  finish(realize(currentEstimate(), (truthCache ??= trueModel(world)), plan, world.seed, DIFFS[diffIdx].k, marketNow()));
};
function closeWithoutMine(decision: 'sale' | 'abandon', npv = 0) {
  abandoned = true;
  sold = decision === 'sale';
  finish({ risk: nominalRisk('ug'), oreT: 0, wasteT: 0, strip: 0, years: 0, capex: 0, npv: 0, rows: [], permitYears: 0, permitCost: 0, closure: 0, areaHa: 0, nearVillage: 0 }, decision, npv);
}
$('abandon').onclick = () => { if (!closed && reasonGiven()) closeWithoutMine('abandon'); };
$('sellProject').onclick = () => {
  if (closed || !inCareer) return;
  const npv = prudent(currentEstimate(), plan).npv;
  if (careerProceeds(npv, 'sale') > 0) closeWithoutMine('sale', npv);
};

/** Frise du projet : instruction, construction, production, fermeture, flux d'argent par année. */
function timelineSvg(o: Outcome): string {
  if (!o.rows.length) return '';
  const q = !!currentEstimate().econ.quarry;
  const bars: { v: number; c: string }[] = [];
  for (let y = 1; y <= o.permitYears; y++) bars.push({ v: (y === 1 ? -o.permitCost : 0) + (y === o.permitYears ? -o.capex : 0), c: y === o.permitYears ? '#f28b82' : '#fdd663' });
  o.rows.forEach((r) => bars.push({ v: r.cashflow, c: r.cashflow >= 0 ? '#81c995' : '#d06060' }));
  bars.push({ v: -o.closure, c: '#a8865a' });
  const n = bars.length, W = 300, H = 96, mid = 52, bw = W / n;
  const max = Math.max(1, ...bars.map((b) => Math.abs(b.v)));
  const rect = bars.map((b, i) => { const h = Math.max(1, Math.abs(b.v) / max * 40); return `<rect x="${(i * bw + 0.5).toFixed(1)}" y="${(b.v >= 0 ? mid - h : mid).toFixed(1)}" width="${Math.max(1, bw - 1).toFixed(1)}" height="${h.toFixed(1)}" fill="${b.c}"/>`; }).join('');
  const band = (x0: number, x1: number, c: string, t: string) => `<rect x="${x0 * bw}" y="0" width="${(x1 - x0) * bw}" height="9" fill="${c}" opacity="0.8"/><text x="${x0 * bw + 2}" y="7.5" font-size="7" fill="#101216">${t}</text>`;
  const P = o.permitYears, R = o.rows.length;
  return `<svg class="frise" viewBox="0 0 ${W} ${H}" role="img" aria-label="Frise du projet">${band(0, P, '#fdd663', 'Instruction')}${band(P, P + R, '#81c995', 'Production')}<rect x="${(P + R) * bw}" y="0" width="${W - (P + R) * bw}" height="9" fill="#a8865a" opacity="0.8"/><line x1="0" x2="${W}" y1="${mid}" y2="${mid}" stroke="#555"/>${rect}<text x="0" y="${H - 2}" font-size="7" fill="#8a93a3">Année 1</text><text x="${W}" y="${H - 2}" font-size="7" fill="#8a93a3" text-anchor="end">Année ${n}</text></svg><span class="hint">Jaune : dossier ; rouge : construction (capex) ; vert : années de production ; brun : ${q ? 'remise en état' : 'fermeture'}.</span>`;
}

function permitLine(o: Outcome): string {
  if (!o.permitYears) return '';
  const q = !!currentEstimate().econ.quarry;
  return `${q ? 'Autorisation préfectorale (ICPE)' : 'Titre minier et autorisation de travaux'} : ${o.permitYears} an${o.permitYears > 1 ? 's' : ''} d'instruction sans revenu, dossier ${fmtM(o.permitCost)}<br>${q ? 'Remise en état' : 'Fermeture et réhabilitation'} en fin d'exploitation : ${fmtM(o.closure)}${o.areaHa ? ` (${o.areaHa.toFixed(0)} ha touchés)` : ''}${o.nearVillage > 0 ? `<br>Nuisances : ${o.nearVillage < 0.01 ? 'moins de 1 %' : pct(o.nearVillage)} des blocs à moins de 200 m de la zone protégée du village, coûts +15 % sur ces blocs et un an d'instruction en plus` : ''}`;
}

const SCORE_KEY = 'orenco-scores';
function readScores(): Record<string, { best: number; eff: number; runs: number; note?: number }> {
  try { return JSON.parse(localStorage.getItem(SCORE_KEY) || '{}'); } catch { return {}; }
}
function saveScore(score: number, eff: number, note: number) {
  try {
    const all = readScores();
    const key = `${world.seed}|${DIFFS[diffIdx].name}`;
    const e = all[key] ?? { best: -1e12, eff: -1, runs: 0 };
    e.runs++;
    if (score > e.best) { e.best = score; e.eff = eff; }
    e.note = Math.max(e.note ?? 0, note);
    all[key] = e;
    localStorage.setItem(SCORE_KEY, JSON.stringify(all));
  } catch { /* stockage indisponible */ }
}
function renderScores() {
  const rows = Object.entries(readScores()).sort((a, b) => b[1].eff - a[1].eff).slice(0, 5);
  $('scores').innerHTML = rows.length
    ? rows.map(([k, v]) => { const [sd, df] = k.split('|'); return `graine ${sd} (${df}) : ${v.note !== undefined ? `${v.note.toFixed(1)}/20, ` : ''}${fmtM(v.best)}, efficacité ${Math.max(-100, 100 * v.eff).toFixed(0)} % (${v.runs} essai${v.runs > 1 ? 's' : ''})`; }).join('<br>')
    : 'Aucune partie terminée.';
}

// ------------------------------------------------------------------ nouvelle partie, glossaire, options

$<HTMLInputElement>('seed').value = String(randomSeed());
$('newGameBtn').onclick = () => { $('newGame').style.display = ''; };
$('ngClose').onclick = () => { $('newGame').style.display = 'none'; };
$('regen').onclick = () => {
  forcedProv = ((document.querySelector('input[name=prov]:checked') as HTMLInputElement | null)?.value || undefined) as ProvinceId | undefined;
  forcedCtx = ($<HTMLSelectElement>('ctx').value || undefined) as ContextId | undefined;
  diffIdx = Number($<HTMLSelectElement>('diff').value);
  $('newGame').style.display = 'none';
  inCareer = false;
  scenario = null;
  classCode = null;
  started = true;
  newWorld(Number($<HTMLInputElement>('seed').value) || 1);
};
$('rand').onclick = () => { $<HTMLInputElement>('seed').value = String(randomSeed()); };
$('daily').onclick = () => {
  const d = new Date();
  $<HTMLInputElement>('seed').value = String(d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate());
};
$('glossBtn').onclick = () => {
  const dialog = $<HTMLDialogElement>('gloss');
  if (dialog.open) return;
  $<HTMLInputElement>('glossSearch').value = '';
  $('glossBody').innerHTML = glossaryHtml();
  dialog.showModal();
};
$<HTMLInputElement>('glossSearch').oninput = (e) => { $('glossBody').innerHTML = glossaryHtml((e.target as HTMLInputElement).value); };
$('sheetsClose').onclick = () => { $<HTMLDialogElement>('sheets').close(); };
$('sheetsBtn').onclick = () => openSheets(world, closed ? lastLocs : null);
document.querySelectorAll<HTMLElement>('.modal').forEach((m) => m.addEventListener('click', (e) => { if (e.target === m && m.id !== 'newGame') m.style.display = 'none'; }));
// Conserve la fermeture au clic extérieur dans les navigateurs sans closedby.
if (!('closedBy' in HTMLDialogElement.prototype)) {
  document.querySelectorAll<HTMLDialogElement>('dialog[closedby="any"]').forEach((dialog) => {
    const outside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let outsidePointer: number | null = null;
    dialog.addEventListener('pointerdown', (e) => { outsidePointer = outside(e) ? e.pointerId : null; });
    dialog.addEventListener('pointercancel', () => { outsidePointer = null; });
    dialog.addEventListener('pointerup', (e) => {
      if (outsidePointer === e.pointerId && outside(e)) dialog.close();
      outsidePointer = null;
    });
  });
}
let formation: ReturnType<typeof playFormation> | null = null;
function openSchema(id: string) {
  $('formModal').style.display = '';
  const sel = $<HTMLSelectElement>('formSel');
  if (!sel.options.length) {
    const groups = [...new Set(SCHEMAS.map((e) => e.group))];
    sel.innerHTML = groups.map((gr) => `<optgroup label="${gr}">${SCHEMAS.filter((e) => e.group === gr).map((e) => `<option value="${e.id}">${e.label}</option>`).join('')}</optgroup>`).join('');
    sel.onchange = () => openSchema(sel.value);
  }
  sel.value = id;
  const steps = (SCHEMAS.find((e) => e.id === id) ?? SCHEMAS[0]).steps;
  let cur = 0;
  formation?.stop();
  formation = playFormation($<HTMLCanvasElement>('formCv'), $('formCap'), steps, (i) => { cur = i; $('formStep').textContent = `${i + 1} / ${steps.length}`; });
  $('formPrev').onclick = () => formation!.goto(cur - 1);
  $('formNext').onclick = () => formation!.goto(cur + 1);
  $('formReplay').onclick = () => formation!.goto(cur);
}
$('formBtn').onclick = () => openSchema(world.province.id);
$('schemaBtn').onclick = () => openSchema(world ? world.province.id : 'vie');
$('formClose').onclick = () => { formation?.stop(); $('formModal').style.display = 'none'; };
$('glossClose').onclick = () => { $<HTMLDialogElement>('gloss').close(); };
$('helpBtn').onclick = () => setGuide(!guideHidden);
$('worldBtn').onclick = () => { setTab('world'); renderGuide(); };
$<HTMLInputElement>('noveg').onchange = (e) => { hideVeg = (e.target as HTMLInputElement).checked; refresh(); };
$<HTMLSelectElement>('view').onchange = (e) => {
  const [m, kind] = (e.target as HTMLSelectElement).value.split(':');
  mode = m as ViewMode;
  if (kind) survey = kind as SurveyKind;
  refresh();
};
$<HTMLSelectElement>('survey').onchange = (e) => {
  survey = (e.target as HTMLSelectElement).value as SurveyKind | '';
  mode = survey ? 'survey' : 'surface';
  if (sel) showPendingSurvey();
  refresh();
};
$<HTMLSelectElement>('overlay').onchange = (e) => { overlay = Number((e.target as HTMLSelectElement).value); refresh(); };
$<HTMLInputElement>('pos').oninput = (e) => { pos = Number((e.target as HTMLInputElement).value); refresh(); };
$<HTMLInputElement>('god').onchange = (e) => {
  god = (e.target as HTMLInputElement).checked;
  if (!god) { overlay = -1; if (mode === 'slice' || mode === 'secEW' || mode === 'secNS') mode = 'surface'; }
  refresh();
};

// ------------------------------------------------------------------ accueil et modes de jeu

function startScenario(sc: Scenario) {
  inCareer = false;
  scenario = sc;
  scenarioDone = false;
  classCode = null;
  guideOpen = true;
  forcedProv = sc.province;
  forcedCtx = sc.ctx;
  diffIdx = sc.diff;
  $('home').style.display = 'none';
  started = true;
  newWorld(sc.seed);
  if (sc.freeSurveys) {
    for (const k of sc.freeSurveys) surveyData.set(k, Float32Array.from(surveyField(world, k)));
    survey = sc.freeSurveys[0];
    mode = 'survey';
  }
  if (sc.preHoles) {
    const g = sc.preHoles;
    for (let y = g.y0; y <= g.y1; y += g.step) for (let x = g.x0; x <= g.x1; x += g.step) {
      if (x === sc.launchTarget?.x && y === sc.launchTarget.y) continue;
      holes.push(drillHole(world, holes.length + 1, x, y, g.len));
    }
  }
  givenHoles = holes.length;
  if (sc.deliveryTutorial) {
    Object.assign(plan, defaultPlan, { cutoff: 0, capacity: .5 });
    syncPlanControls();
    designing = true;
    siteLayout = starterQuarry();
    quarryShift = readQuarryShift(undefined, siteLayout);
    quarryShift.stocks[5] = 300;
    quarryShift.fractions = { 5: { 3: 300 } };
    quarryShift.stockValue[5] = 4500;
    const model = currentEstimate(), project = design(model, plan);
    const ore = new Set(project.ore);
    // Le premier front du chantier école est déjà dégagé.
    for (const block of project.sequence) {
      if (ore.has(block)) break;
      quarryShift.removed[block] = Math.floor(model.tonnes[block]);
    }
  }
  refresh();
}

function startFree(seed: number, prov: ProvinceId | undefined, ctx: ContextId | undefined, diff: number, code: string | null = null, careerGame = false) {
  inCareer = careerGame;
  scenario = null;
  classCode = code;
  forcedProv = prov;
  forcedCtx = ctx;
  diffIdx = diff;
  $('home').style.display = 'none';
  started = true;
  newWorld(seed);
}

const todaySeed = () => { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };

function showHome(view: 'main' | 'campaign' | 'ateliers' | 'class' | 'career' | 'teacher' | 'flash' = 'main') {
  const el = $('home');
  el.style.display = '';
  const prog = readProgress();
  const back = '<button class="hback" data-go="main">← Accueil</button>';
  const card = (go: string, title: string, sub: string, meta: string, reco = false) => `<button class="hcard${reco ? ' reco' : ''}" data-go="${go}">${reco ? '<span class="tag">Commence ici</span>' : ''}<b>${title}</b><span>${sub}</span><small>${meta}</small></button>`;
  const doneM = MISSIONS.filter((m) => prog[m.id]?.done).length;
  const saved = readSave();
  const linked = [...MISSIONS, ...ATELIERS].find((item) => item.id === new URLSearchParams(location.search).get('mission'));
  let body = '';
  if (view === 'main') {
    body = `<div class="hhero"><svg width="46" height="46" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 2 L22 8 L22 16 L12 22 L2 16 L2 8 Z" stroke="#c87f4a" stroke-width="1.4"></path></svg><h1>Ore N Co</h1><p>Un jeu d'exploration minière pour apprendre à lire le sous-sol : carte géologique, levés, forages, estimation, décision.</p></div>
<div class="hlevel"><span>Niveau :</span>${(['decouverte', 'etudiant', 'expert'] as Level[]).map((l) => `<button class="${getLevel() === l ? 'primary' : ''}" data-lvl="${l}" title="${LEVEL_INFO[l].text}">${LEVEL_INFO[l].name}</button>`).join('')}<small class="hint">${LEVEL_INFO[getLevel()].text}</small></div>
      ${linked ? `<div class="hfoot"><button class="primary" data-go="linked">Mission partagée · ${linked.title}</button><p class="hint">${linked.goal}</p></div>`
        : !started && !saved && doneM === 0 ? '<div class="hfoot"><button class="primary" data-go="first">Commencer la première mission</button></div>' : ''}
      <div class="hsteps"><div><b data-n="1">Observer</b>Lis la carte : roches, failles, rivières. C'est gratuit.</div><div><b data-n="2">Lever</b>Achète des levés pour voir sous la surface, sans certitude.</div><div><b data-n="3">Forer</b>Seul le forage prouve. Chaque mètre coûte.</div><div><b data-n="4">Décider</b>Estime, puis ouvre une mine ou abandonne à temps.</div></div>
      <div class="hgrid">
        ${card('delivery-tutorial', 'Entreprise de granulats', 'Commence par deux commandes guidées, puis développe ton entreprise et achète de nouvelles concessions.', 'Chantier équipé · progression sauvegardée')}
        ${card('launch-tutorial', 'Tutoriel · Lancer une carrière', 'Un forage guidé, une estimation et un premier lancement.', 'Atelier · forages gratuits')}
        ${card('campaign', 'Campagne', `${MISSIONS.length} missions courtes, de la lecture de carte à la décision de mine. Chacune enseigne une compétence.`, `${doneM} / ${MISSIONS.length} réussies`, doneM === 0 && !saved)}
        ${card('career', 'Carrière', 'Fais grandir ta société en explorant plusieurs concessions. Exploite, vends ou abandonne chaque projet.', career ? careerMoney(career.cash) + ' en trésorerie' : 'Capital de départ · 3 M$')}
        ${card('free', 'Partie libre', 'La partie complète, avec tous les réglages : graine, province, contexte, difficulté.', 'Note sur 20')}
        ${card('ateliers', 'Ateliers', 'Exercices ciblés sur une seule compétence, forages gratuits : prédire, interpréter, estimer, décider.', `${ATELIERS.length} ateliers`)}
        ${card('flash', 'Carotte flash', 'Dix carottes à reconnaître à la loupe, avec les minerais et les roches qui les accompagnent.', bestCoreScore() ? `Meilleur résultat : ${bestCoreScore()} / 20` : 'Environ cinq minutes')}
        ${card('class', 'Défi du jour et classe', 'Le même monde pour tous : celui du jour, ou celui d\'un code donné par l\'enseignant.', `Défi du ${new Date().toLocaleDateString('fr-FR')}`)}
      </div>${started && !inCareer ? '<div class="hfoot"><button data-go="resume">Reprendre la partie en cours</button></div>' : saved ? `<div class="hfoot"><button class="primary" data-go="restore">Reprendre ta partie sauvegardée</button><div class="hint">${saved.scenario ? 'Mission ou atelier' : saved.classCode ? `Classe ${saved.classCode}` : `Graine ${saved.seed}`}, ${saved.holes.length} forage${saved.holes.length > 1 ? 's' : ''}, ${new Date(saved.savedAt).toLocaleString('fr-FR')}</div><div id="restoreMsg" class="hint"></div></div>` : ''}`;
  } else if (view === 'campaign' || view === 'ateliers') {
    const list = view === 'campaign' ? MISSIONS : ATELIERS;
    body = `${back}<h2 class="title big">${view === 'campaign' ? 'Campagne' : 'Ateliers'}</h2><p class="hint">${view === 'campaign' ? 'Chaque mission débloque la suivante. Les consignes s\'affichent au-dessus de la carte.' : 'Forages gratuits : seule la compétence travaillée compte.'}</p><div class="hlist">${list.map((sc, i) => {
      const open = view === 'ateliers' || unlocked(i, prog);
      const st = prog[sc.id];
      return `<div class="hrow${open ? '' : ' locked'}"><div class="hnum">${view === 'campaign' ? i + 1 : '◆'}</div><div class="htxt"><b>${sc.title}</b><span>${sc.skill}. ${sc.goal}</span></div><div class="hst">${st?.done ? '<span class="okb">Réussi</span>' : open ? '' : 'Verrouillé'}</div><button class="primary" data-sc="${sc.id}" ${open ? '' : 'disabled'}>${st?.done ? 'Rejouer' : 'Jouer'}</button></div>`;
    }).join('')}</div>`;
  } else if (view === 'career') {
    const history = career?.results ?? [];
    const exhausted = !!career && career.cash < CAREER_MINIMUM;
    const offers = career && !career.active && !exhausted ? careerOffers(career) : [];
    const label = career?.active ? 'Reprendre la concession' : career ? 'Choisir la concession proposée' : 'Créer une société';
    body = `${back}<h2 class="title big">Carrière</h2>
      <p>Trésorerie <b>${careerMoney(career?.cash ?? CAREER_CAPITAL)}</b> · ${history.length} concession(s) terminée(s)</p>
      <p class="hint">Les dépenses d’exploration sont imputées à ta trésorerie. L’exploitation rapporte 1 % de la VAN réelle positive (maximum 3 M$). La vente garantit 0,6 % de la VAN prudente positive (maximum 1,8 M$). L’abandon préserve la trésorerie restante.</p>
      ${exhausted ? '<p>La trésorerie est inférieure aux 300 000 $ nécessaires pour ouvrir une concession.</p><button data-go="career-reset">Repartir avec une nouvelle société</button>' : `<button class="primary" data-go="career-play">${label}</button>`}
      ${offers.length ? `<h3>Autres concessions</h3><div class="hlist">${offers.map((offer) => `<div class="hpanel"><b>${PROVINCES[offer.province].label}</b><p class="hint">${offer.brief}</p><p>Droits d’entrée ${careerMoney(offer.fee)} · Budget après ouverture ${careerMoney(Math.max(0, career!.cash - offer.fee))}</p><button data-go="career-offer-${offer.option}" ${career!.cash - offer.fee < CAREER_MINIMUM ? 'disabled' : ''}>Ouvrir cette concession</button></div>`).join('')}</div>` : ''}
      <div class="row"><button id="careerExport" ${career ? '' : 'disabled'}>Exporter la carrière</button><label class="filebtn">Importer la carrière<input id="careerImport" type="file" accept=".json,application/json" hidden /></label></div>
      <p class="hint" id="careerFileStatus" role="status"></p>
      <div class="hlist">${history.map((r, i) => `<div class="hpanel"><b>Concession ${i + 1} · ${careerLabels[r.decision]}</b><br>${r.fee ? `Entrée ${careerMoney(r.fee)} · ` : ''}Exploration ${careerMoney(r.spent)} · Recettes ${careerMoney(r.proceeds)} · Solde net ${careerMoney(r.proceeds - r.spent - (r.fee ?? 0))}</div>`).reverse().join('')}</div>
      ${careerSaved ? '' : '<p class="hint">Le navigateur n’a pas pu sauvegarder la carrière.</p>'}`;
  } else if (view === 'class') {
    body = `${back}<h2 class="title big">Défi du jour et classe</h2>
      <div class="hpanel"><h3>Enseignant : préparer une séance</h3><p class="hint">Un déroulé de deux heures, les objectifs, les prérequis, les liens à distribuer et les limites du jeu.</p><button data-go="teacher">Ouvrir le guide de séance</button></div>
      <div class="hpanel"><h3>Défi du jour</h3><p class="hint">Le même monde pour tous les joueurs aujourd'hui, en difficulté normale.</p><button class="primary" data-go="daily">Jouer le défi du ${new Date().toLocaleDateString('fr-FR')}</button></div>
      <div class="hpanel"><h3>Partager une mission ou un atelier</h3><div class="row"><select id="sharedMission" aria-label="Mission à partager">${[...MISSIONS, ...ATELIERS].map((s) => `<option value="${s.id}">${s.title}</option>`).join('')}</select><button data-go="share-mission">Préparer le lien</button></div><div id="missionShare" class="hint"></div><p class="hint">Les élèves jouent la même mission et peuvent exporter leur bilan en fin de partie.</p></div>
      <div class="hpanel"><h3>Rejoindre une classe</h3><p class="hint">Saisis le code donné par ton enseignant. Tout le monde joue le même monde, avec les mêmes règles : comparez vos notes et vos stratégies.</p><div class="row"><input id="hcode" placeholder="Exemple : AN-48213" /><button class="primary" data-go="join">Rejoindre</button></div><div id="hcodeErr" class="hint"></div></div>
      <div class="hpanel"><h3>Enseignant : créer un code</h3><div class="row"><select id="tprov"><option value="arc">Arc magmatique</option><option value="layered">Intrusion litée</option><option value="granite">Granite à métaux rares</option><option value="laterite">Latérites à nickel</option><option value="vms">Amas sulfurés</option><option value="carriere">Carrière</option><option value="gemmes">Pierres précieuses</option><option value="">Selon la graine</option></select><select id="tdiff"><option value="0">Facile</option><option value="1" selected>Normale</option><option value="2">Difficile</option></select><button data-go="mkcode">Créer</button></div><div id="tcode" class="hcodebox"></div></div>`;
  } else if (view === 'teacher') {
    body = `${back}${teacherHtml([...MISSIONS, ...ATELIERS])}`;
  } else if (view === 'flash') {
    body = `${back}<h2 class="title big">Carotte flash</h2><p class="hint">Dessins de principe : une vraie roche varie bien davantage. Fie-toi à la description autant qu’à l’image.</p><div id="flash"></div>`;
  }
  el.innerHTML = `<div class="hbox">${body}</div>`;
  if (view === 'flash') playCoreQuiz($('flash'));
  el.querySelectorAll<HTMLButtonElement>('[data-lvl]').forEach((b) => (b.onclick = () => { setLevel(b.dataset.lvl as Level); showHome('main'); }));
  el.querySelectorAll<HTMLButtonElement>('[data-go]').forEach((b) => (b.onclick = () => {
    const g = b.dataset.go!;
    if (g === 'main' || g === 'campaign' || g === 'ateliers' || g === 'class' || g === 'career' || g === 'teacher' || g === 'flash') showHome(g);
    else if (g === 'launch-tutorial' || g === 'delivery-tutorial') {
      if ((saved || (started && !closed)) && !window.confirm('Lancer le tutoriel à la place de la partie en cours ?')) return;
      startScenario(ATELIERS.find(item => item.id === (g === 'delivery-tutorial' ? 'a12' : 'a11'))!);
    }
    else if (g === 'first') startScenario(MISSIONS[0]);
    else if (g === 'linked' && linked) {
      if ((saved || (started && !closed)) && !window.confirm('Lancer cette mission à la place de la partie en cours ?')) return;
      startScenario(linked);
    } else if (g === 'share-mission') {
      const id = $<HTMLSelectElement>('sharedMission').value;
      const item = [...MISSIONS, ...ATELIERS].find((s) => s.id === id);
      if (!item) return;
      const url = new URL(location.href);
      url.search = '';
      url.hash = '';
      url.searchParams.set('mission', id);
      const input = document.createElement('input');
      input.readOnly = true;
      input.value = url.href;
      input.setAttribute('aria-label', 'Lien à copier');
      const instructions = document.createElement('p');
      instructions.textContent = item.goal;
      $('missionShare').replaceChildren(input, instructions);
      input.focus();
      input.select();
    }
    else if (g === 'career-play' || g === 'career-reset' || g.startsWith('career-offer-')) {
      if (started && !closed && !inCareer) writeSave(snapshot());
      if (g === 'career-reset' && !window.confirm('Créer une nouvelle société effacera l’historique de cette carrière. Continuer ?')) return;
      if (!career || g === 'career-reset') career = { seed: randomSeed(), cash: CAREER_CAPITAL, results: [], active: null };
      if (career.active) {
        if (inCareer && !closed) $('home').style.display = 'none';
        else {
          const err = restore(career.active, true);
          if (err) alertMsg(err);
        }
      } else {
        const option = g.startsWith('career-offer-') ? Number(g.slice('career-offer-'.length)) : 0;
        const next = acceptConcession(career, option);
        if (!next) return;
        career = next;
        const { seed, province } = careerConcession(career);
        startFree(seed, province, undefined, 1, null, true);
      }
    }
    else if (g === 'free') { $('home').style.display = 'none'; $('newGame').style.display = ''; if (getLevel() === 'decouverte') $<HTMLSelectElement>('diff').value = '0'; }
    else if (g === 'resume') $('home').style.display = 'none';
    else if (g === 'restore' && saved) { const err = restore(saved); if (err) { $('saveMsg').textContent = err; alertMsg(err); } }
    else if (g === 'daily') startFree(todaySeed(), undefined, undefined, 1);
    else if (g === 'join') {
      const raw = (document.getElementById('hcode') as HTMLInputElement).value;
      const c = parseClassCode(raw);
      if (!c) { $('hcodeErr').textContent = 'Code non reconnu. Format attendu : deux lettres, un tiret, un nombre (AN-48213).'; return; }
      startFree(c.seed, c.province, undefined, c.diff, raw.trim().toUpperCase());
    } else if (g === 'mkcode') {
      const prov = ((document.getElementById('tprov') as HTMLSelectElement).value || undefined) as ProvinceId | undefined;
      const code = makeClassCode(prov, Number((document.getElementById('tdiff') as HTMLSelectElement).value), randomSeed());
      $('tcode').innerHTML = `Code à donner aux élèves : <b>${code}</b><br><span class="hint">Chaque élève le saisit dans « Rejoindre une classe ».</span>`;
    }
  }));
  if (view === 'career') {
    $('careerExport').onclick = () => {
      if (career) downloadJson(career, 'ore-n-co-carriere.json');
    };
    $<HTMLInputElement>('careerImport').onchange = async (e) => {
      const input = e.target as HTMLInputElement;
      const file = input.files?.[0];
      if (!file) return;
      input.value = '';
      const imported = parseCareer(await file.text());
      if (!imported) { $('careerFileStatus').textContent = 'Ce fichier de carrière est illisible ou incompatible.'; return; }
      if (career && !window.confirm('Remplacer la carrière enregistrée dans ce navigateur ?')) return;
      if (!writeCareer(imported)) { $('careerFileStatus').textContent = 'Le navigateur n’a pas pu enregistrer ce fichier.'; return; }
      career = imported;
      careerSaved = true;
      if (inCareer) { inCareer = false; started = false; }
      showHome('career');
      $('careerFileStatus').textContent = 'Carrière importée.';
    };
  }
  el.querySelectorAll<HTMLButtonElement>('[data-sc]').forEach((b) => (b.onclick = () => startScenario([...MISSIONS, ...ATELIERS].find((s) => s.id === b.dataset.sc)!)));
}

$('homeBtn').onclick = () => showHome();
function downloadJson(value: unknown, name: string) {
  const blob = new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

$('openGeoModeler').onclick = () => {
  const data = toGeoModeler(world, holes, scenario?.title ?? `Monde ${world.seed}`);
  const byFile = (why: string) => {
    downloadJson(data, `forages-geomodeler-${world.seed}.json`);
    $('geoModelerStatus').textContent = `${why} Le fichier de tes forages est téléchargé : glisse-le dans GeoModeler (${GEOMODELER_URL}).`;
  };
  // Hors du site publié, les deux pages ne partagent pas leur stockage.
  if (location.origin !== new URL(GEOMODELER_URL).origin) return byFile('Transfert direct impossible depuis cette adresse.');
  try { localStorage.setItem(GEOMODELER_KEY, JSON.stringify(data)); } catch { return byFile('Le navigateur a refusé le transfert direct.'); }
  if (!window.open(`${GEOMODELER_URL}#forages`, 'geomodeler')) { localStorage.removeItem(GEOMODELER_KEY); byFile('Le navigateur a bloqué l’ouverture de l’onglet.'); }
};
$('exportBtn').onclick = () => {
  downloadJson(snapshot(), `ore-n-co-${world.seed}-${new Date().toISOString().slice(0, 10)}.json`);
  $('saveMsg').textContent = 'Fichier exporté. Si rien n’est téléchargé, utilise « Copier » et colle le texte dans un fichier.';
};
$('copyBtn').onclick = async () => {
  try { await navigator.clipboard.writeText(JSON.stringify(snapshot())); $('saveMsg').textContent = 'Partie copiée dans le presse-papiers.'; }
  catch { $('saveMsg').textContent = 'Copie refusée par le navigateur : utilise « Exporter la partie ».'; }
};
$<HTMLInputElement>('importFile').onchange = async (e) => {
  const f = (e.target as HTMLInputElement).files?.[0];
  if (!f) return;
  const d = parseSave(await f.text());
  (e.target as HTMLInputElement).value = '';
  if (!d) { $('saveMsg').textContent = 'Fichier non reconnu : ce n\'est pas une partie Ore N Co, ou elle vient d\'un format plus ancien.'; return; }
  const err = restore(d);
  $('saveMsg').textContent = err ?? 'Partie importée.';
};
// application installable : hors ligne après une première visite (pas dans un aperçu intégré)
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost') && window.top === window.self) {
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => { /* hors ligne indisponible : le jeu fonctionne quand même */ });
  watchUpdates(GAME_VERSION, () => {
    if (!started) return '';
    if (closed && !inCareer) return 'Copie d’abord ton bilan : une partie terminée n’est pas conservée.';
    return 'Ta partie est sauvegardée : tu pourras la reprendre depuis l’accueil.';
  }, () => location.reload());
}

newWorld(1);
applyLevel();
showHome(new URLSearchParams(location.search).has('carotte') ? 'flash' : 'main');

// ------------------------------------------------------------------ poignées : taille de la carte, largeur du volet
(() => {
  const root = document.documentElement;
  const load = (k: string, d: number) => { const v = parseFloat(localStorage.getItem(k) ?? ''); return Number.isFinite(v) ? v : d; };
  let mapz = load('orenco-mapz', 1), sidew = load('orenco-sidew', 360);
  const area = $('mapArea');
  const apply = () => {
    root.style.setProperty('--sidew', `${sidew}px`);
    // à 1, la carte remplit la zone disponible ; la poignée multiplie cette taille
    const W = area.getBoundingClientRect().width - 32, H = window.innerHeight - 290, ar = mapCv.width / mapCv.height;
    const width = `${Math.max(120, Math.round((narrow() ? Math.min(W + 16, window.innerHeight * 0.58) : Math.min(W, H * ar)) * mapz))}px`;
    if (mapCv.style.width !== width) {
      mapCv.style.width = width;
      if (started && (showsQuarryRestrictions() || (isPlan() && (measures.length || inspectedDip)))) drawOverlays();
    }
  };
  let resizeFrame = 0;
  const scheduleResize = () => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(apply);
  };
  apply();
  new ResizeObserver(scheduleResize).observe(area);
  new MutationObserver(scheduleResize).observe(mapCv, { attributes: true, attributeFilter: ['width', 'height'] });
  $('mapMinus').onclick = () => changeZoom(1 / 1.25);
  $('mapPlus').onclick = () => changeZoom(1.25);
  function changeZoom(factor: number) {
    mapz = Math.max(0.6, Math.min(3, mapz * factor));
    apply();
    localStorage.setItem('orenco-mapz', String(mapz));
  }
  const drag = (el: HTMLElement, onMove: (dx: number, dy: number) => void, onReset: () => void) => {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      el.setPointerCapture(e.pointerId); el.classList.add('on');
      let x = e.clientX, y = e.clientY;
      const mv = (ev: PointerEvent) => { onMove(ev.clientX - x, ev.clientY - y); x = ev.clientX; y = ev.clientY; apply(); };
      const up = () => { el.classList.remove('on'); el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); localStorage.setItem('orenco-mapz', String(mapz)); localStorage.setItem('orenco-sidew', String(sidew)); };
      el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up);
    });
    el.addEventListener('dblclick', () => { onReset(); apply(); localStorage.setItem('orenco-mapz', String(mapz)); localStorage.setItem('orenco-sidew', String(sidew)); });
  };
  drag($('sideGrip'), (dx) => { sidew = Math.max(260, Math.min(Math.round(window.innerWidth * 0.6), sidew - dx)); }, () => { sidew = 360; });
  drag($('mapGrip'), (dx, dy) => { const h = mapCv.getBoundingClientRect().height || 500; mapz = Math.max(0.4, Math.min(3, mapz * (1 + (dx + dy) / 2 / h))); }, () => { mapz = 1; });
})();

let operationsEditor: (() => void) | undefined;
const operationsDialog = $<HTMLDialogElement>('operations3d');
const operationsProgress = $<HTMLInputElement>('operationsProgress');
const operationsProgressStatus = $('operationsProgressStatus');
const operationsLithologies = $('operationsLithologies');
const operationsPreview = $<HTMLInputElement>('operationsPreview');
const operationsFlow = $<HTMLInputElement>('operationsFlow');
const operationsNetwork = $<HTMLSelectElement>('operationsNetwork');
const operationsHoles = $<HTMLInputElement>('operationsHoles');
let operationsView: ReturnType<typeof import('./operations3d').showOperations3d> | undefined;
$('openOperations3d').onclick = async () => {
  operationsProgress.checked = operationsPreview.checked = operationsHoles.checked = false;
  operationsFlow.checked = true;
  operationsNetwork.value = '';
  updateOperationsNetwork();
  $('operationsFlowKey').hidden = false;
  operationsProgressStatus.hidden = operationsLithologies.hidden = true;
  operationsProgress.disabled = operationsPreview.disabled = operationsHoles.disabled = true;
  $('operationsStatus').textContent = 'Chargement du terrain…';
  operationsDialog.showModal();
  try {
    const [{ showOperations3d }, { mountSiteEditor }] = await Promise.all([
      import('./operations3d'), import('./operations-editor'),
    ]);
    if (!operationsDialog.open || operationsView) return;
    const model = holes.length && plan.method === 'pit' ? currentEstimate() : null;
    const project = model ? design(model, plan) : null;
    const quarryPlan = project?.shell && model?.econ.quarry ? {
      model, sequence: project.sequence, ore: new Set(project.ore),
      marketFactor: marketNow()[0], pricePerGrade: model.econ.rev[0] * COMMODITIES[0].factor,
      gravelPricePerGrade: model.econ.rev[1] * COMMODITIES[1].factor,
      sectorSetback: quarryCompany?.active === 1 ? readPitGeometry(plan.pitGeometry).levelsPerSetback : undefined,
    } : undefined;
    operationsView = showOperations3d($('operationsScene'), world, holes, project?.shell ?? null, workforceEffects(quarryCompany?.workforce ?? {}).earthwork);
    updateOperationsProgress();
    operationsEditor = mountSiteEditor($('operationsEditor'), operationsView, siteLayout, siteProduction,
      quarryShift, quarryPlan, closed, quarryOperating && quarryCompany ? {
        cash: () => budget,
        shift: () => quarryCompany!.shifts,
        wages: () => wagePerShift(quarryCompany!.workforce ?? {}),
        marketFactor: () => marketNow()[0],
        canRun: costs => budget + 1e-6 >= costs,
        pay: amount => {
          if (budget + 1e-6 < amount) return false;
          budget = Math.max(0, budget - amount);
          hud();
          return true;
        },
        settle: (revenue, costs) => {
          budget = Math.max(0, budget + revenue - costs);
          quarryCompany!.shifts++;
          hud();
        },
        tutorial: Boolean(scenario?.deliveryTutorial),
      } : undefined, (layout, production, projected) => {
      siteLayout = layout;
      siteProduction = production;
      operationsView?.renderWorkers(layout, quarryCompany?.workforce ?? {});
      const previous = quarryShift;
      quarryShift = projected;
      if (projected.removed !== previous.removed || projected.restored !== previous.restored) {
        const first = operationsProgress.disabled;
        updateOperationsProgress();
        if (first && !operationsProgress.disabled) {
          operationsProgress.checked = true;
          chooseOperationsTerrain('progress');
        }
      }
      autosave();
      if (quarryOperating) { renderQuarryCompany(); renderGuide(); writeSave(snapshot()); }
    }, workforceEffects(quarryCompany?.workforce ?? {}));
    operationsView.renderWorkers(siteLayout, quarryCompany?.workforce ?? {});
    operationsPreview.disabled = operationsView.columns === 0;
    operationsHoles.disabled = holes.length === 0;
    const message = operationsView.columns
      ? 'Fosse calculée à partir des ressources indiquées. Les parois projetées apparaissent en gris.'
      : plan.method === 'ug' ? 'Le plan actuel est souterrain. La vue affiche le relief de surface.'
      : 'Le plan ne retient aucune fosse. Explore le terrain ou ajuste ton étude.';
    $('operationsStatus').textContent = message + ' Repères turquoise · sondages réalisés.';
  } catch (error) {
    console.error(error);
    $('operationsStatus').textContent = 'La vue 3D est indisponible sur cet appareil.';
  }
};
function updateOperationsProgress() {
  const available = operationsView?.setExcavation(quarryShift.removed, quarryShift.restored) ?? false;
  operationsProgress.disabled = !available;
  operationsProgressStatus.hidden = !available;
  if (available) {
    const total = Object.values(quarryShift.removed).reduce((sum, tonnes) => sum + tonnes, 0);
    operationsProgressStatus.textContent = `Après ${quarryShift.shifts} poste(s) · ${fmtT(total)} retirées. Les couleurs des fronts indiquent la lithologie et le vert uni indique les secteurs réaménagés. Le relief traduit les tonnes retirées en hauteur moyenne.`;
  }
  updateOperationsLithologies();
}
function updateOperationsLithologies() {
  const rocks = operationsView?.exposedLithologies() ?? [];
  operationsLithologies.hidden = rocks.length === 0;
  operationsLithologies.replaceChildren(...rocks.map(({ name, color }) => {
    const item = document.createElement('li');
    const swatch = document.createElement('span');
    swatch.style.backgroundColor = `rgb(${color.join(', ')})`;
    swatch.setAttribute('aria-hidden', 'true');
    item.append(swatch, name);
    return item;
  }));
}
function chooseOperationsTerrain(mode: 'initial' | 'project' | 'progress') {
  operationsPreview.checked = mode === 'project';
  operationsProgress.checked = mode === 'progress';
  operationsView?.setTerrain(mode);
  updateOperationsLithologies();
  operationsView?.focus(mode !== 'initial');
}
operationsProgress.onchange = () => chooseOperationsTerrain(operationsProgress.checked ? 'progress' : 'initial');
operationsPreview.onchange = () => chooseOperationsTerrain(operationsPreview.checked ? 'project' : 'initial');
function updateOperationsNetwork() {
  const filter = operationsNetwork.value as NetworkKind | '';
  operationsView?.filterNetwork(filter);
  const key = $('operationsNetworkKey');
  const kinds = filter ? [filter] : Object.keys(NETWORKS) as NetworkKind[];
  key.replaceChildren(...kinds.map(kind => {
    const label = document.createElement('span');
    label.dataset.networkColor = kind;
    label.textContent = NETWORKS[kind];
    return label;
  }));
}
operationsNetwork.onchange = updateOperationsNetwork;
operationsFlow.onchange = () => {
  operationsView?.showFlow(operationsFlow.checked);
  $('operationsFlowKey').hidden = !operationsFlow.checked;
};
operationsHoles.onchange = () => operationsView?.showTraces(operationsHoles.checked);
$('operationsFocus').onclick = () => operationsView?.focus(operationsPreview.checked || operationsProgress.checked);
$('operationsTop').onclick = () => operationsView?.topView();
operationsDialog.onclose = () => {
  operationsEditor?.();
  operationsEditor = undefined;
  operationsView?.dispose();
  operationsView = undefined;
};
