import { COMMODITIES, ROCK_INFO, Rock } from './geology/rocks';
import { northing, CELL_M, NX, NY, NZ, idx, type World } from './geology/engine';
import { BX, BY, BZ, bidx, NBX, NBY, NBZ, type BlockModel } from './blocks';
import type { Hole } from './drill';
import { isProcessFor, PROCESSES } from './processing';
import { misfit, UG_METHODS } from './ug-methods';
import { blockMargin, design, nominalRisk, pricePath, realRisk, revenueBreakdown, simulate, type Outcome, type Plan, isOxide } from './mine';
import { surfaceCanvas } from './map-style';
import { hillshade, renderView, type ViewMode } from './render';
import type { PredictionStats } from './study';
import { PLACER_INDICES } from './geology/province';
import { reliability, reliabilityHtml } from './reliability';
import { scoreInterp, trueFaultCells, type Measure, type Trace } from './interp';
import { readHole } from './system';

export interface DebriefInput {
  world: World;
  holes: Hole[];
  est: BlockModel;
  tru: BlockModel;
  plan: Plan;
  /** la mine a été exploitée (sinon abandon) */
  played: boolean;
  sold?: boolean;
  outcome: Outcome | null;
  potentialNpv: number;
  potentialPlan: Plan | null;
  spent: number;
  diff: number;
  /** indice des cours au moment de la décision (1 = référence) */
  start?: number[];
  /** score final (part du fondateur x VAN aux cours de référence) et part après dilution */
  score?: number;
  share?: number;
  /** justesse des prédictions avant forage et note sur 20 */
  preds?: PredictionStats;
  note?: number;
  grading?: 'decision' | 'none';
  traces?: Trace[];
  measures?: Measure[];
}

const FALLBACK: Plan = { method: 'ug', cutoff: 20, capacity: 3, rail: false };
const SEARCH_CELLS = 15;
const mt = (t: number) => (t / 1e6).toFixed(1) + ' Mt';
const mm = (v: number) => (v / 1e6).toFixed(0) + ' M$';

type TypeKey = 0 | 1 | 2 | 3 | 'placer';
const typeInfo = (w: World, k: TypeKey): { name: string; lesson: string } =>
  k === 'placer' ? { name: 'Placers d\'or', lesson: w.province.placerLesson } : w.province.types[k];

export interface Analysis {
  plan: Plan;
  ore: Uint8Array; // 0 aucun, 1 bien identifié, 2 faux minerai, 3 minerai manqué
  tonnes: Record<number, number>;
  missedValue: number;
  falseValue: number;
  bias: { name: string; est: number; tru: number; unit: string }[];
  holeSpacingM: number;
  coverage: number;
  types: { key: TypeKey; tonnes: number; margin: number; found: number; sx: number; sy: number; sd: number }[];
  waterfall: { label: string; npv: number }[] | null;
  centroid: { x: number; y: number };
  /** altitude (cellules) où se concentre le minerai réel ou estimé */
  bestLevel: number;
}

export function analyse(inp: DebriefInput): Analysis {
  const { world, est, tru, holes } = inp;
  const plan = inp.played ? inp.plan : inp.potentialPlan ?? FALLBACK;
  const n = NBX * NBY * NBZ;
  const ore = new Uint8Array(n);
  const tonnes: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0 };
  let missedValue = 0, falseValue = 0;
  const sumE = [0, 0, 0, 0], sumT = [0, 0, 0, 0];
  let cx = 0, cy = 0, cw = 0;
  const z0 = () => ({ tonnes: 0, margin: 0, found: 0, sx: 0, sy: 0, sd: 0 });
  const typeAcc: Record<string, { tonnes: number; margin: number; found: number; sx: number; sy: number; sd: number }> = {
    0: z0(), 1: z0(), 2: z0(), 3: z0(), placer: z0(),
  };
  const keys: TypeKey[] = [0, 1, 2, 3];
  let coveredT = 0, trueT = 0;
  const perLevel = new Float64Array(NBZ);
  for (let k = 0; k < NBZ; k++)
    for (let j = 0; j < NBY; j++)
      for (let i = 0; i < NBX; i++) {
        const b = bidx(i, j, k);
        const t = est.tonnes[b];
        if (t <= 0) continue;
        const trueMargin = blockMargin(tru, tru, b, plan);
        const trueOre = trueMargin >= plan.cutoff;
        const estOre = est.cat[b] > 0 && blockMargin(est, est, b, plan) >= plan.cutoff;
        let c = 0;
        if (trueOre && estOre) c = 1;
        else if (estOre) c = 2;
        else if (trueOre) c = 3;
        ore[b] = c;
        tonnes[c] += t;
        if (c > 0) perLevel[k] += t;
        if (c === 3) missedValue += trueMargin * t;
        if (c === 2) falseValue += blockMargin(tru, tru, b, plan) * t;
        if (c === 1 || c === 2) COMMODITIES.forEach((cm, s) => { sumE[s] += est.grade[s][b] * cm.factor * t; sumT[s] += tru.grade[s][b] * cm.factor * t; });
        if (trueOre) {
          const bx = i * BX + BX / 2, by = j * BY + BY / 2;
          cx += bx * trueMargin * t; cy += by * trueMargin * t; cw += trueMargin * t;
          trueT += t;
          if (holes.some((h) => h.px.some((px, q) => Math.hypot(px - bx, h.py[q] - by) <= SEARCH_CELLS))) coveredT += t;
          const centerRock = world.rock[idx(Math.min(NX - 1, i * BX + 1), Math.min(NY - 1, j * BY + 1), Math.min(NZ - 1, k * BZ))];
          const br = revenueBreakdown(tru, b, plan);
          const dom = br.indexOf(Math.max(...br));
          const key: TypeKey = centerRock === Rock.Alluvium && inp.world.province.placers ? 'placer' : keys[Math.max(0, dom)];
          typeAcc[key].tonnes += t;
          typeAcc[key].sx += bx * t; typeAcc[key].sy += by * t; typeAcc[key].sd += est.depthM[b] * t;
          typeAcc[key].margin += trueMargin * t;
          if (est.cat[b] > 0) typeAcc[key].found += t;
        }
      }
  const nn = holes.map((h, a) => Math.min(...holes.filter((_, b) => b !== a).map((o) => Math.hypot(o.x - h.x, o.y - h.y)), 999)).sort((a, b) => a - b);
  const spacing = nn.length > 1 ? nn[Math.floor(nn.length / 2)] * CELL_M : 0;
  let waterfall: Analysis['waterfall'] = null;
  if (inp.played) {
    const d = design(est, plan);
    const nom = nominalRisk(plan), path = pricePath(world.seed, inp.diff, inp.start), real = realRisk(plan, world.seed, inp.diff);
    const f0 = simulate(est, est, plan, d, undefined, nom).npv;
    const dipped = plan.method === 'ug' && plan.ugMethod;
    const leached = est.econ.ore === 'sulfide' && (plan.process === 'leach' || plan.process === 'both') && est.leach === undefined;
    const f1 = simulate(est, { ...tru, dipAt: est.dipAt, leach: est.leach }, plan, d, undefined, nom).npv;
    const fDip = simulate(est, { ...tru, leach: est.leach }, plan, d, undefined, nom).npv;
    const fLeach = simulate(est, tru, plan, d, undefined, nom).npv;
    const f2 = simulate(est, tru, plan, d, path, nom).npv;
    const f3 = simulate(est, tru, plan, d, path, real).npv;
    waterfall = [
      { label: 'Prévision (teneurs estimées, cours constants)', npv: f0 },
      { label: 'Avec les vraies teneurs', npv: f1 },
      ...(dipped ? [{ label: 'Avec le vrai pendage du minerai', npv: fDip }] : []),
      ...(leached ? [{ label: 'Avec la vraie réponse à la lixiviation (non testée)', npv: fLeach }] : []),
      { label: 'Avec les vrais cours', npv: f2 },
      { label: 'Avec dilution, récupération et dérapages de coûts', npv: f3 },
    ];
  }
  return {
    plan, ore, tonnes, missedValue, falseValue,
    bias: COMMODITIES.map((c, s) => ({ name: c.name, est: tonnes[1] + tonnes[2] ? sumE[s] / (tonnes[1] + tonnes[2]) : 0, tru: tonnes[1] + tonnes[2] ? sumT[s] / (tonnes[1] + tonnes[2]) : 0, unit: c.unit })),
    holeSpacingM: spacing,
    coverage: trueT ? coveredT / trueT : 0,
    types: [...keys, 'placer' as TypeKey].map((key) => ({ key, ...typeAcc[key] })).filter((t) => t.tonnes > 0).sort((a, b) => b.margin - a.margin),
    waterfall,
    bestLevel: perLevel.indexOf(Math.max(...perLevel)) * BZ + 1,
    centroid: cw ? { x: Math.round(cx / cw), y: Math.round(cy / cw) } : { x: NX / 2, y: NY / 2 },
  };
}

export function lessons(inp: DebriefInput, a: Analysis): string[] {
  const out: string[] = [];
  const w = inp.world;
  const vg = inp.est.variograms;
  if (!inp.holes.length) return ['Aucun forage : aucune leçon à tirer sur l\'estimation.'];
  out.push(`${inp.holes.length} forages espacés de ${Math.round(a.holeSpacingM)} m en médiane. ${a.coverage < 0.5 ? `Seuls ${(100 * a.coverage).toFixed(0)} % du minerai réel se trouvaient à moins de 150 m d'un forage : l'essentiel du gisement est resté inexploré.` : `${(100 * a.coverage).toFixed(0)} % du minerai réel se trouvait à moins de 150 m d'un forage : la couverture était correcte.`}`);
  if (vg) {
    const c0 = vg[0], c1 = vg[1];
    out.push(`Le variogramme « ${COMMODITIES[0].name} » a une portée de ${Math.round(c0.a * CELL_M)} m : les forages plus rapprochés que cela sont redondants, plus espacés ils laissent des blocs mal contraints. Pour « ${COMMODITIES[1].name} », la portée apparente est de ${Math.round(c1.a * CELL_M)} m, mais ce type de minéralisation est étroit ou en couche mince : le variogramme peut surestimer la continuité dans la direction où elle est la plus courte.`);
  }
  if (inp.played && a.plan.method === 'ug' && a.plan.ugMethod) {
    const def = UG_METHODS[a.plan.ugMethod], ore = design(inp.est, a.plan).ore;
    let total = 0, massive = 0, bad = 0;
    const dips: { dip: number; t: number }[] = [];
    for (const b of ore) {
      const t = inp.est.tonnes[b], dip = inp.tru.dipAt?.(b);
      total += t; bad += t * misfit(a.plan.ugMethod, dip);
      if (typeof dip === 'number') dips.push({ dip, t }); else massive += t;
    }
    if (total) {
      dips.sort((p, q) => p.dip - q.dip);
      const planar = total - massive;
      let half = planar / 2, median = 0;
      for (const d of dips) { median = d.dip; half -= d.t; if (half <= 0) break; }
      const shape = [planar > .05 * total ? `${Math.round(100 * planar / total)} % en couche ou filon, pendage médian ${median}°` : '', massive > .05 * total ? `${Math.round(100 * massive / total)} % en amas` : ''].filter(Boolean).join(', ');
      const share = bad / total;
      out.push(`Méthode souterraine : ${def.name.toLowerCase()} (convient à : ${def.fit}). Minerai exploité : ${shape}. ${share > .05 ? `La méthode était inadaptée à ${Math.round(100 * share)} % : une partie du minerai est restée sur place, le reste a coûté plus cher.` : 'La méthode convenait à cette géométrie.'}`);
    }
  }
  if (inp.played && inp.est.econ.ore === 'laterite' && isProcessFor('laterite', a.plan.process)) {
    const ore = design(inp.est, a.plan).ore;
    let total = 0, limonite = 0, wrong = 0;
    for (const b of ore) {
      const t = inp.est.tonnes[b], real = isOxide(inp.tru, b);
      total += t; if (real) limonite += t;
      if (real !== isOxide(inp.est, b)) wrong += t;
    }
    if (total) out.push(`Traitement : ${PROCESSES[a.plan.process].name.toLowerCase()} (convient à : ${PROCESSES[a.plan.process].fit}). Minerai exploité : ${Math.round(100 * limonite / total)} % de limonite, ${Math.round(100 * (1 - limonite / total))} % de saprolite. ${Math.round(100 * wrong / total)} % du tonnage était mal classé d’après les teneurs en fer estimées${wrong > .15 * total ? ' : des forages plus serrés auraient mieux placé la limite entre les deux.' : '.'}`);
  }
  if (inp.played && a.plan.process && inp.est.econ.ore === 'sulfide') {
    const o = simulate(inp.est, inp.tru, a.plan, design(inp.est, a.plan), undefined, nominalRisk(a.plan)), oxide = o.oxideShare ?? 0;
    if (o.oreT) out.push(`Traitement : ${PROCESSES[a.plan.process].name.toLowerCase()}. Minerai exploité : ${Math.round(100 * oxide)} % oxydé (au-dessus de la nappe), ${Math.round(100 * (1 - oxide))} % sulfuré. ${a.plan.process === 'flotation' ? oxide > .4 ? 'Une grande part de l’oxydé est partie aux résidus : une lixiviation, ou deux circuits, méritait d’être comparée.' : 'La flottation convient à un minerai surtout sulfuré.' : `Le minerai rendait ${Math.round(100 * (inp.tru.leach ?? 1))} % d’une lixiviation idéale. ${inp.est.leach === undefined ? 'Un essai sur carotte l’aurait montré avant l’investissement.' : 'Tu le savais grâce à l’essai.'}`}`);
  }
  if (w.lenses?.length) {
    const seen = w.lenses.filter((l) => inp.holes.some((h) => h.rock.some((r, k) => {
      if (r !== Rock.MassiveSulfide) return false;
      const dx = h.px[k] - l.x, dy = h.py[k] - l.y, c = Math.cos(l.az), s = Math.sin(l.az);
      return Math.hypot((dx * c + dy * s) / l.stretch, -dx * s + dy * c) < l.r * 1.1;
    }))).length;
    out.push(`Amas sulfurés : ce fond marin en a porté ${w.lenses.length}, tous au contact entre laves et schistes noirs. Tes forages en ont touché ${seen}. ${seen && seen < w.lenses.length ? 'Les autres étaient sur le même contact, ou déjà emportés par l’érosion.' : seen ? 'Tu les as tous trouvés.' : 'Le schiste noir chargeable ressemble à un amas en polarisation provoquée ; la gravimétrie les sépare, car les sulfures massifs sont bien plus denses.'}`);
  }
  if (w.structures.length && w.province.id !== 'layered' && w.province.id !== 'laterite' && w.province.id !== 'vms') {
    const main = w.structures[0];
    const inclined = inp.holes.filter((h) => h.plunge < 89).length / inp.holes.length;
    out.push(`Failles réelles : ${w.structures.map((f) => `direction N${f.strike}°, pendage ${f.dip}° vers N${f.dipDir}°`).join(' ; ')}. ${inclined < 0.3 ? `Tes forages étaient surtout verticaux : sur une faille à ${main.dip}°, un forage vertical la longe presque. Incliné vers N${(main.dipDir + 180) % 360}° (à contre-pendage), il l'aurait recoupée franchement, avec une épaisseur apparente proche de la vraie.` : `${Math.round(100 * inclined)} % de tes forages étaient inclinés : c'est la bonne pratique pour recouper une structure à fort pendage, à condition de forer à contre-pendage (vers N${(main.dipDir + 180) % 360}° pour la faille principale).`}`);
  }
  {
    const causes: Record<string, number> = {};
    for (const h of inp.holes) { const c = readHole(w, h).barrenCause; if (c) causes[c] = (causes[c] ?? 0) + 1; }
    const barren = Object.values(causes).reduce((x, y) => x + y, 0);
    if (barren) {
      const lab: Record<string, string> = { 'hors système': 'hors du système (ni source ni fluides)', 'système sans piège': 'dans le système, mais sans piège à cet endroit', 'lessivé': 'dans le système, mais lessivé au-dessus de la nappe', 'horizon non atteint': 'trop courts pour atteindre l\'horizon porteur' };
      out.push(`${barren} forage${barren > 1 ? 's' : ''} stérile${barren > 1 ? 's' : ''} : ${Object.entries(causes).map(([k, n]) => `${n} ${lab[k]}`).join(', ')}. ${causes['hors système'] ? 'Un forage hors système n\'apporte presque rien : lis d\'abord l\'altération et les levés.' : 'Un stérile dans le système est utile : la zonation de son altération indique où est le cœur.'}`);
    }
  }
  if (inp.est.anisotropy) out.push(`Anisotropie ajustée : continuité ${inp.est.anisotropy.toFixed(1)} fois plus longue à l'horizontale qu'à la verticale. ${inp.est.anisotropy > 6 ? 'C\'est la signature d\'une minéralisation stratiforme : une couche mince mais très étendue, que le krigeage ne reconstitue bien que si l\'anisotropie est prise en compte.' : 'La minéralisation est plutôt compacte, avec une continuité proche dans toutes les directions.'}`);
  if (a.tonnes[3] > 0) out.push(`${mt(a.tonnes[3])} de minerai réel n'ont pas été identifiés (${mm(a.missedValue)} de marge laissés). Ce sont des blocs hors des zones forées ou classés trop pauvres par le lissage du krigeage.`);
  if (a.tonnes[2] > 0) out.push(`${mt(a.tonnes[2])} ont été pris pour du minerai alors que le terrain réel ne paie pas (${mm(a.falseValue)} de marge réelle). Le krigeage lisse les teneurs : un filon étroit riche est étalé sur des blocs voisins pauvres.`);
  const worst = a.bias.map((b, i) => ({ ...b, r: b.tru >= COMMODITIES[i].cutoff * 0.3 ? b.est / b.tru - 1 : 0 })).sort((x, y) => Math.abs(y.r) - Math.abs(x.r))[0];
  if (worst && Math.abs(worst.r) > 0.1) out.push(`Biais sur ${worst.name.toLowerCase()} : ${worst.est.toFixed(2)} ${worst.unit} estimés contre ${worst.tru.toFixed(2)} ${worst.unit} réels dans les blocs retenus (${worst.r > 0 ? '+' : ''}${(100 * worst.r).toFixed(0)} %). ${worst.r > 0 ? 'La sélection des blocs favorables gonfle la teneur apparente : on retient les blocs que l\'estimation voit riches, dont certains le sont moins en réalité.' : 'Les teneurs ont été sous-estimées.'}`);
  if (a.types.length) {
    out.push('Gisements présents dans ce monde, par marge réelle : ' + a.types.map((t) => `${typeInfo(inp.world, t.key).name} (${mt(t.tonnes)}, ${mm(t.margin)}, ${(100 * t.found / t.tonnes).toFixed(0)} % reconnu par tes forages)`).join(' ; ') + '.');
  }
  out.push(`Contexte : ${w.env.label}. Coûts de forage x${w.env.drill.toFixed(2)}, capex x${w.env.capex.toFixed(2)}, exploitation x${w.env.opex.toFixed(2)}. ${w.env.veg > 0.6 ? 'La végétation dense masque l\'affleurement : la cartographie de surface seule est peu fiable, la géophysique et les sondages comptent davantage.' : w.env.veg < 0.1 ? 'Le sol est nu : l\'affleurement est lisible, la carte de surface est un outil de premier ordre.' : ''}`);
  return out;
}

// ---------------------------------------------------------------- interface

const S = 3;

function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.style.cssText = `width:${w}px;max-width:100%;image-rendering:pixelated;border:1px solid #2c3039;background:#000`;
  return c;
}

function paint(cv: HTMLCanvasElement, img: ImageData) {
  const off = document.createElement('canvas');
  off.width = img.width; off.height = img.height;
  off.getContext('2d')!.putImageData(img, 0, 0);
  const g = cv.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  g.drawImage(off, 0, 0, cv.width, cv.height);
}

/** Carte de surface nette, sans végétation ; le dessin par-dessus garde l'unité de S pixels par cellule. */
function paintSurfaceMap(cv: HTMLCanvasElement, world: World) {
  cv.width = NX * S * 2; cv.height = NY * S * 2;
  cv.style.imageRendering = 'auto';
  const g = cv.getContext('2d')!;
  g.scale(2, 2);
  g.imageSmoothingQuality = 'high';
  g.drawImage(surfaceCanvas(world, { hideVeg: true }), 0, 0, NX * S, NY * S);
}

function predHtml(p: PredictionStats): string {
  if (!p.n) return `<h3>Ton raisonnement géologique</h3><p>Aucune prédiction : ${p.blind} forage${p.blind > 1 ? 's' : ''} à l'aveugle. La moitié de la note est perdue, et surtout tu n'as pas testé ta compréhension du sous-sol avant de payer pour la voir.</p>`;
  const r = (v: number | null) => (v === null ? 'n/a' : `${Math.round(100 * v)} %`);
  const cal = p.calibration.map((c) => `confiance ${Math.round(100 * c.conf)} % : ${r(c.rate)} de réussite sur ${c.n} forage${c.n > 1 ? 's' : ''}${Math.abs(c.rate - c.conf) > 0.25 ? (c.rate < c.conf ? ' (trop sûr de toi)' : ' (trop prudent)') : ' (bien calibré)'}`).join('<br>');
  const trend = p.firstHalf !== null && p.secondHalf !== null ? `<br>Première moitié des forages : ${r(p.firstHalf)} ; seconde moitié : ${r(p.secondHalf)}. ${p.secondHalf > p.firstHalf + 0.1 ? 'Tu as appris en cours de partie.' : p.secondHalf < p.firstHalf - 0.1 ? 'Tes prédictions se sont dégradées : tu t\'es peut-être éloigné de ce que tu connaissais.' : 'Pas de progression nette.'}` : '';
  return `<h3>Ton raisonnement géologique</h3><p>${p.n} prédiction${p.n > 1 ? 's' : ''}, ${p.blind} forage${p.blind > 1 ? 's' : ''} à l'aveugle. Roche à la profondeur visée : ${r(p.rockRate)} juste. Minéralisation : ${r(p.mineralRate)} juste.${trend}</p><p>${cal}</p>`;
}

function drawHoles(g: CanvasRenderingContext2D, holes: Hole[]) {
  holes.forEach((h) => {
    if (h.cells > 1 && h.plunge < 89) {
      g.strokeStyle = '#ffd400';
      g.beginPath(); g.moveTo((h.x + 0.5) * S, (h.y + 0.5) * S); g.lineTo(h.px[h.cells - 1] * S, h.py[h.cells - 1] * S); g.stroke();
    }
    g.beginPath(); g.arc((h.x + 0.5) * S, (h.y + 0.5) * S, 3, 0, 7); g.fillStyle = '#ffd400'; g.fill(); g.strokeStyle = '#000'; g.stroke();
  });
}

/** Où se trouve chaque type de gîte dans ce monde (vérité, connue en fin de partie). */
export function depositLocations(a: Analysis): Record<string, string> {
  const out: Record<string, string> = {};
  for (const t of a.types) {
    const x = Math.round((t.sx / t.tonnes) * CELL_M / 10) * 10, y = Math.round(northing(t.sy / t.tonnes) / 10) * 10, d = Math.round(t.sd / t.tonnes / 10) * 10;
    out[String(t.key)] = `${mt(t.tonnes)} de minerai réel, centré vers E ${x} m, N ${y} m, à environ ${d} m de profondeur. Tes forages en ont reconnu ${Math.round((100 * t.found) / t.tonnes)} %.`;
  }
  return out;
}

/** Fiches de gîtes : liste à gauche, fiche détaillée à droite. */
export function openSheets(world: World, locs: Record<string, string> | null) {
  const list = document.getElementById('sheetList')!, body = document.getElementById('sheetBody')!;
  const keys: TypeKey[] = [0, 1, 2, 3, ...(world.province.placers ? ['placer' as TypeKey] : [])];
  const show = (k: TypeKey) => {
    const info = typeInfo(world, k);
    const ind = k === 'placer' ? PLACER_INDICES : world.province.types[k].indices;
    list.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.k === String(k)));
    body.innerHTML = `<div class="kicker">${world.province.label}</div><h2 class="title big">${info.name}</h2><h3>Formation</h3><p>${info.lesson}</p><h3>Indices à chercher</h3><ul>${ind.map((i) => `<li>${i}</li>`).join('')}</ul><div class="where"><b>Où le trouver dans ce monde :</b> ${locs ? locs[String(k)] ?? 'absent de ce monde, ou trop pauvre pour être rentable.' : 'révélé à la fin de la partie.'}</div>`;
  };
  list.innerHTML = keys.map((k) => `<button data-k="${k}"><b>${typeInfo(world, k).name}</b><small>${world.province.label}</small></button>`).join('');
  list.querySelectorAll<HTMLButtonElement>('button').forEach((b) => (b.onclick = () => show((b.dataset.k === 'placer' ? 'placer' : Number(b.dataset.k)) as TypeKey)));
  show(keys[0]);
  const dialog = document.querySelector<HTMLDialogElement>('#sheets')!;
  if (!dialog.open) dialog.showModal();
}

export interface DebriefActions { sheets: (locs: Record<string, string>) => void; replay: () => void }

export function openDebrief(root: HTMLElement, inp: DebriefInput, actions?: DebriefActions) {
  const a = analyse(inp);
  const shade = hillshade(inp.world);
  root.replaceChildren();
  const section = (title: string, extra = '') => {
    const sec = document.createElement('section');
    sec.className = 'dsec';
    sec.innerHTML = `<div class="dsechead"><h2>${title}</h2>${extra}</div>`;
    const inner = document.createElement('div');
    sec.appendChild(inner);
    root.appendChild(sec);
    return inner;
  };
  const hero = document.createElement('div');
  hero.className = 'dhero';
  hero.innerHTML = `<div class="dsub">Graine ${inp.world.seed.toLocaleString('fr-FR')} · ${inp.world.province.label} · ${inp.world.env.label}</div>${inp.note !== undefined ? `<div class="dnote">Note finale : <b>${inp.note.toFixed(1)} / 20</b></div>` : ''}`;
  const decision = inp.sold ? 'Vente de la concession' : inp.played ? 'Exploitation du gisement' : 'Abandon du projet';
  const changes = a.waterfall?.slice(1).map((entry, i) => ({ label: entry.label, delta: entry.npv - a.waterfall![i].npv })) ?? [];
  const mainChange = changes.reduce<(typeof changes)[number] | null>((largest, item) =>
    !largest || Math.abs(item.delta) > Math.abs(largest.delta) ? item : largest, null);
  const takeaway = !inp.holes.length
    ? 'Lors d’une prochaine partie, vérifie au moins une cible par forage avant de décider.'
    : a.tonnes[3] > a.tonnes[2]
      ? 'Lors d’une prochaine partie, compare les indices autour des zones peu forées pour vérifier si la minéralisation se prolonge.'
      : 'Lors d’une prochaine partie, vérifie les limites du minerai avec un forage ciblé avant d’engager l’investissement.';
  const tested = inp.preds?.accuracy != null
    ? `${Math.round(100 * inp.preds.accuracy)} % de justesse sur les prédictions faites avant forage.`
    : `${inp.holes.length} forage(s) pour vérifier tes hypothèses de terrain.`;
  hero.innerHTML += `<div class="dsec"><h2>L’essentiel</h2><p><b>${decision}</b> · ${tested}</p>${mainChange ? `<p>Plus grand écart dans la simulation · ${mainChange.label} (${mainChange.delta >= 0 ? '+' : ''}${mm(mainChange.delta)}).</p>` : ''}<p>${takeaway}</p></div>`;
  root.appendChild(hero);

  // prévision contre réalité : modèle estimé et modèle vrai côte à côte
  const pv = section('Prévision contre réalité', '<div class="seg"><button data-v="plan" class="on">Carte</button><button data-v="sec">Coupe</button></div>');
  pv.className = 'pvgrid';
  const mk = (label: string) => { const d = document.createElement('div'); d.className = 'pvcell'; d.innerHTML = `<span>${label}</span>`; const c = canvas(NX * 3, NY * 3); d.appendChild(c); pv.appendChild(d); return c; };
  const cvE = mk('Ton estimation'), cvT = mk('Réalité (connaissance parfaite)');
  const drawPv = (v: string) => {
    const mode: ViewMode = v === 'plan' ? 'blocks' : 'blocksSec';
    const pos = v === 'plan' ? a.bestLevel : a.centroid.y;
    for (const [cv, m] of [[cvE, inp.est], [cvT, inp.tru]] as const) {
      const [W, H] = v === 'plan' ? [NX, NY] : [NX, NZ];
      cv.width = W * 3; cv.height = H * 3; cv.style.width = `${W * 3}px`;
      paint(cv, renderView(inp.world, shade, { mode, pos, overlay: -1, blocks: m }));
      if (v === 'plan') { const g = cv.getContext('2d')!; inp.holes.forEach((h) => { g.fillStyle = '#ffd400'; g.fillRect((h.x + 0.5) * 3 - 2, (h.y + 0.5) * 3 - 2, 4, 4); }); }
    }
  };
  pv.parentElement!.querySelectorAll<HTMLButtonElement>('.seg button').forEach((b) => (b.onclick = () => { pv.parentElement!.querySelectorAll('.seg button').forEach((x) => x.classList.toggle('on', x === b)); drawPv(b.dataset.v!); }));
  drawPv('plan');
  const pvNote = document.createElement('p');
  pvNote.className = 'hint';
  pvNote.textContent = `Vert : bloc rentable ; rouge : perdant ; pâle : inféré. Carte à l'altitude où se concentre le minerai (${a.bestLevel * CELL_M} m), coupe est-ouest par son centre (N ${northing(a.centroid.y)} m).`;
  pv.parentElement!.appendChild(pvNote);

  let body = section('De la prévision au résultat');
  bilan();

  const rel = reliability(inp.est, inp.tru);
  if (rel) {
    const sec = section('Fiabilité annoncée contre erreur réelle');
    const txt = document.createElement('div');
    txt.innerHTML = reliabilityHtml(rel);
    sec.appendChild(txt);
    const cv = canvas(NX * 3, NY * 3), g = cv.getContext('2d')!;
    cv.setAttribute('role', 'img');
    cv.setAttribute('aria-label', 'Carte des blocs dans l’intervalle annoncé, plus pauvres ou plus riches');
    sec.appendChild(cv);
    for (let j = 0; j < NBY; j++) for (let i = 0; i < NBX; i++) {
      g.fillStyle = ['#1a1e26', '#3f7f88', '#d24646', '#f0a028'][rel.state[bidx(i, j, rel.level)]];
      g.fillRect(i * BX * 3, j * BY * 3, BX * 3 - 1, BY * 3 - 1);
    }
    g.fillStyle = '#fff';
    inp.holes.forEach((h) => g.fillRect((h.x + .5) * 3 - 2, (h.y + .5) * 3 - 2, 4, 4));
    const leg = document.createElement('p');
    leg.className = 'hint';
    leg.textContent = `Couche à ${rel.level * BZ * CELL_M} m d’altitude, celle qui compte le plus de surprises. Bleu-vert : dans l’intervalle. Rouge : plus pauvre qu’annoncé. Orange : plus riche. Sombre : non estimé ou stérile. Points blancs : tes forages.`;
    sec.appendChild(leg);
  }

  const two = document.createElement('div');
  two.className = 'dtwo';
  two.innerHTML = `<section class="dsec"><div class="dsechead"><h2>Écarts bloc par bloc</h2></div>
    <div class="erow"><i style="background:#f0a028"></i><span>Minerai manqué (réel, non identifié)</span><b>${mt(a.tonnes[3])}</b></div>
    <div class="erow"><i style="background:#d24646"></i><span>Faux minerai (estimé, stérile en réalité)</span><b>${mt(a.tonnes[2])}</b></div>
    <div class="erow"><i style="background:#46aa50"></i><span>Bien classé</span><b>${mt(a.tonnes[1])}</b></div></section>
    <section class="dsec"><div class="dsechead"><h2>Leçons de cette partie</h2></div><ul class="lessons">${lessons(inp, a).map((l) => `<li>${l}</li>`).join('')}</ul></section>`;
  root.appendChild(two);

  // carte interprétative du joueur contre la réalité
  const tr = inp.traces ?? [], ms = inp.measures ?? [];
  {
    const sc = scoreInterp(inp.world, tr, ms);
    const sec = section('Ta carte interprétative');
    const pc = (a2: number, b2: number) => (b2 ? `${Math.round((100 * a2) / b2)} %` : 'aucun tracé');
    const info = document.createElement('p');
    info.innerHTML = tr.length || ms.length
      ? `Contacts tracés : ${pc(sc.contactOk, sc.contactPts)} à moins de 30 m d'un vrai contact. Failles tracées : ${pc(sc.faultOk, sc.faultPts)} justes ; ${sc.faultsFound} faille${sc.faultsFound > 1 ? 's' : ''} sur ${sc.faultsTotal} reconnue${sc.faultsFound > 1 ? 's' : ''}. Coupes : ${pc(sc.secOk, sc.secPts)}. Mesures de pendage : ${sc.measures}. ${sc.faultsTotal > sc.faultsFound ? 'Une faille non tracée est une structure que tu n\'as pas vue : cherche les contacts décalés et les alignements de vallées.' : ''}`
      : 'Tu n\'as rien interprété sur la carte. Relève les pendages avec « Inspecter » et dessine les contacts avec « Tracer ». Ta carte géologique t’aide ensuite à choisir les forages.';
    sec.appendChild(info);
    const cv = canvas(NX * 3, NY * 3);
    sec.appendChild(cv);
    paintSurfaceMap(cv, inp.world);
    const g = cv.getContext('2d')!;
    const isF = trueFaultCells(inp.world);
    g.fillStyle = 'rgba(255,60,60,.55)';
    for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) if (isF(x, y)) g.fillRect(x * 3, y * 3, 3, 3);
    for (const t of tr.filter((q) => q.view === 'map')) {
      g.strokeStyle = t.kind === 'faille' ? '#ffb020' : '#ffffff'; g.lineWidth = 2;
      g.beginPath(); t.pts.forEach((p, i) => (i ? g.lineTo((p.x + 0.5) * 3, (p.y + 0.5) * 3) : g.moveTo((p.x + 0.5) * 3, (p.y + 0.5) * 3))); g.stroke();
    }
    ms.forEach((m) => { g.fillStyle = '#fff'; g.fillRect(m.x * 3, m.y * 3, 3, 3); });
    const leg = document.createElement('p');
    leg.className = 'hint';
    leg.textContent = 'Géologie réelle sans végétation. Rouge : vraies failles. Blanc : tes contacts. Orange : tes failles. Points blancs : tes mesures.';
    sec.appendChild(leg);
  }

  const det = (title: string) => { const d = document.createElement('details'); d.className = 'dsec'; d.innerHTML = `<summary>${title}</summary>`; const inner = document.createElement('div'); d.appendChild(inner); root.appendChild(d); return inner; };
  body = det('Géologie réelle détaillée : carte, coupes et histoire');
  geologie();
  body = det('Écarts par altitude');
  ecarts();

  const bar = document.createElement('div');
  bar.className = 'dactions';
  bar.innerHTML = '<button id="dSheets">Voir les fiches de gîtes</button><button id="dReplay" class="primary">Rejouer cette graine</button>';
  root.appendChild(bar);
  const locs = depositLocations(a);
  (bar.querySelector('#dSheets') as HTMLButtonElement).onclick = () => (actions ? actions.sheets(locs) : openSheets(inp.world, locs));
  (bar.querySelector('#dReplay') as HTMLButtonElement).onclick = () => actions?.replay();

  function bilan() {
    const score = inp.score ?? 0;
    const share = inp.share ?? 1;
    const parts: string[] = [];
    if (inp.note !== undefined) parts.push(inp.grading === 'decision'
      ? '<p class="hint">Note : 20 points pour la décision économique (efficacité par rapport au potentiel du monde). Les forages étaient fournis, il n’y avait rien à prédire.</p>'
      : '<p class="hint">Note : 10 points pour la décision économique (efficacité par rapport au potentiel du monde), 10 pour la justesse de tes prédictions avant forage.</p>');
    if (inp.preds && (!inp.grading || inp.preds.n)) parts.push(predHtml(inp.preds));
    if (inp.sold) parts.push('<p>Concession vendue à partir de la VAN prudente du plan étudié.</p>');
    else if (!inp.played) parts.push(`<p>Projet abandonné après ${(inp.spent / 1e6).toFixed(2)} M$ d'exploration. ${inp.potentialNpv > 0 ? `Une mine rentable existait : le meilleur plan avec connaissance parfaite valait ${mm(inp.potentialNpv)}.` : 'Aucune mine rentable n\'existait : abandonner était la bonne décision.'}</p>`);
    if (a.waterfall) {
      const max = Math.max(...a.waterfall.map((s) => Math.abs(s.npv)), 1);
      parts.push('<h3>Pourquoi le résultat diffère de la prévision</h3>' + a.waterfall.map((s, i) => {
        const delta = i ? s.npv - a.waterfall![i - 1].npv : null;
        const wd = Math.round((Math.abs(s.npv) / max) * 100);
        return `<div class="wf"><div class="wl">${s.label}</div><div class="bar"><i style="width:${wd}%;background:${s.npv >= 0 ? '#4f9e4f' : '#b85a5a'}"></i></div><div class="wv">${mm(s.npv)}${delta !== null ? ` <span style="color:${delta >= 0 ? '#7fd17f' : '#e07a7a'}">(${delta >= 0 ? '+' : ''}${mm(delta)})</span>` : ''}</div></div>`;
      }).join(''));
      parts.push(`<p>La cascade inclut les cours réels pour expliquer l'écart, mais le score utilise les cours de référence : la chance sur le marché n'est pas récompensée.</p><p>Exploration : ${(inp.spent / 1e6).toFixed(2)} M$, financée par émission d'actions : ta part tombe à ${(100 * share).toFixed(0)} %. VAN réelle aux cours de référence : <b>${mm(share > 0 ? score / share : score)}</b>. Score, soit ta part de cette VAN : <b>${mm(score)}</b>. Potentiel du monde : ${mm(inp.potentialNpv)}${inp.potentialNpv > 0 ? ` (efficacité ${Math.max(-100, (100 * score) / inp.potentialNpv).toFixed(0)} %)` : ''}.</p>`);
    }
    body.innerHTML = parts.join('');
  }

  function geologie() {
    const opt = document.createElement('div');
    opt.className = 'row';
    opt.innerHTML = '<label>Teneurs <select id="dOv"><option value="-1">Lithologie seule</option>' + COMMODITIES.map((c, i) => `<option value="${i}">${c.name}</option>`).join('') + '</select></label>';
    body.appendChild(opt);
    const info = document.createElement('div');
    info.className = 'hint';
    info.textContent = 'Géologie vraie, sans végétation. Les points jaunes sont tes forages.';
    body.appendChild(info);
    const wrap = document.createElement('div');
    wrap.className = 'dgrid';
    body.appendChild(wrap);
    const cvMap = canvas(NX * S, NY * S), cvEW = canvas(NX * S, NZ * S), cvNS = canvas(NX * S, NZ * S);
    wrap.append(cvMap, cvEW, cvNS);
    const draw = () => {
      const overlay = Number((document.getElementById('dOv') as HTMLSelectElement).value);
      if (overlay < 0) paintSurfaceMap(cvMap, inp.world);
      else {
        cvMap.width = NX * S; cvMap.height = NY * S; cvMap.style.imageRendering = 'pixelated';
        paint(cvMap, renderView(inp.world, shade, { mode: 'surface', pos: 0, overlay, hideVeg: true }));
      }
      const g = cvMap.getContext('2d')!;
      drawHoles(g, inp.holes);
      g.strokeStyle = '#fff';
      g.setLineDash([4, 3]);
      g.beginPath(); g.moveTo(0, a.centroid.y * S); g.lineTo(NX * S, a.centroid.y * S); g.moveTo(a.centroid.x * S, 0); g.lineTo(a.centroid.x * S, NY * S); g.stroke();
      g.setLineDash([]);
      for (const [cv, mode, pos] of [[cvEW, 'secEW', a.centroid.y], [cvNS, 'secNS', a.centroid.x]] as [HTMLCanvasElement, ViewMode, number][]) {
        paint(cv, renderView(inp.world, shade, { mode, pos, overlay }));
        const gg = cv.getContext('2d')!;
        gg.fillStyle = '#ffd400';
        inp.holes.forEach((h) => h.px.forEach((px, q) => {
          const across = mode === 'secEW' ? h.py[q] : px;
          if (Math.abs(across - 0.5 - pos) > 3) return;
          const u = mode === 'secEW' ? px : h.py[q];
          gg.fillRect(u * S - 1, (NZ - 1 - h.pz[q]) * S + 1, 2, S - 1);
        }));
      }
    };
    (document.getElementById('dOv') as HTMLSelectElement).onchange = draw;
    draw();
    const hist = document.createElement('div');
    hist.className = 'hint';
    hist.innerHTML = '<b>Histoire géologique de ce monde</b><br>' + inp.world.history.join('<br>');
    body.appendChild(hist);
    const present = new Set(inp.world.rock);
    const leg = document.createElement('div');
    leg.className = 'hint';
    leg.innerHTML = ROCK_INFO.slice(1).map((r, i) => [r, i + 1] as const).filter(([, i]) => present.has(i)).map(([r]) => `<span style="margin-right:10px;white-space:nowrap"><i style="display:inline-block;width:10px;height:10px;background:rgb(${r.color.join(',')})"></i> ${r.name}</span>`).join('');
    body.appendChild(leg);
  }

  function ecarts() {
    const info = document.createElement('div');
    info.className = 'hint';
    info.innerHTML = `Comparaison par bloc, avec le plan ${inp.played ? 'que tu as choisi' : 'optimal'} (${a.plan.method === 'pit' ? 'fosse' : 'souterrain'}, marge minimale ${a.plan.cutoff} $/t). Vert : minerai bien identifié (${mt(a.tonnes[1])}). Rouge : faux minerai (${mt(a.tonnes[2])}). Orange : minerai manqué (${mt(a.tonnes[3])}).`;
    body.appendChild(info);
    const row = document.createElement('div');
    row.className = 'row';
    row.innerHTML = `<label>Altitude <input id="dAlt" type="range" min="0" max="${NZ - 1}" value="${a.bestLevel}" /></label><span id="dAltL"></span>`;
    body.appendChild(row);
    const cv = canvas(NX * S, NY * S);
    body.appendChild(cv);
    const draw = () => {
      const z = Number((document.getElementById('dAlt') as HTMLInputElement).value);
      (document.getElementById('dAltL') as HTMLElement).textContent = `${z * CELL_M} m`;
      const k = Math.floor(z / BZ);
      const img = new ImageData(NX, NY);
      for (let y = 0; y < NY; y++)
        for (let x = 0; x < NX; x++) {
          const p = (y * NX + x) * 4;
          const solid = z <= inp.world.topZ[y * NX + x];
          const c = a.ore[bidx(Math.floor(x / BX), Math.floor(y / BY), k)];
          const col = !solid ? [24, 26, 30] : c === 1 ? [70, 170, 80] : c === 2 ? [210, 70, 70] : c === 3 ? [240, 160, 40] : [58, 62, 70];
          img.data[p] = col[0]; img.data[p + 1] = col[1]; img.data[p + 2] = col[2]; img.data[p + 3] = 255;
        }
      paint(cv, img);
      const g = cv.getContext('2d')!;
      drawHoles(g, inp.holes);
    };
    (document.getElementById('dAlt') as HTMLInputElement).oninput = draw;
    draw();
  }

}
