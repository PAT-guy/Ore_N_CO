import { COMMODITIES, ROCK_INFO, Rock } from './geology/rocks';
import { ALT_INFO, CELL_M, NX, NY, idx, azimuthOf, type World } from './geology/engine';
import { bestIntercept, type Hole } from './drill';
import { SURVEYS } from './geophysics';

/** Prédiction faite avant un forage, à partir de l'étude géologique. */
export interface Prediction {
  /** profondeur le long du trou, en mètres */
  depthM: number;
  /** roche attendue à cette profondeur */
  rock: number;
  /** -1 : stérile attendu ; sinon indice de la substance attendue au-dessus du seuil */
  mineral: number;
  /** confiance déclarée, en probabilité */
  conf: number;
}

export interface Verdict {
  rockOk: boolean | null; // null : profondeur non atteinte
  mineralOk: boolean;
  actualRock: number | null;
  found: number[]; // substances au-dessus du seuil
}

/** Roches possibles dans la province du monde (pile, socle, intrusions et altérations), pour la liste de prédiction. */
export function provinceRocks(w: World): number[] {
  const set = new Set<number>(w.province.strat.map((u) => u.rock));
  set.add(w.province.basement);
  set.add(Rock.Alluvium);
  if (w.province.id === 'vms') set.add(Rock.MassiveSulfide);
  if (w.province.stocks[1] > 0) [Rock.Granite, Rock.Porphyry, Rock.Skarn, Rock.Hornfels].forEach((r) => set.add(r));
  return [...set];
}

export function evaluate(h: Hole, p: Prediction): Verdict {
  const k = Math.floor(p.depthM / CELL_M);
  const actualRock = k < h.cells ? h.rock[k] : null;
  const found = COMMODITIES.map((_, c) => (bestIntercept(h, c) ? c : -1)).filter((c) => c >= 0);
  return {
    rockOk: actualRock === null ? null : actualRock === p.rock,
    mineralOk: p.mineral < 0 ? found.length === 0 : found.includes(p.mineral),
    actualRock,
    found,
  };
}

const dirName = (az: number) => ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'][Math.round(az / 45) % 8];

/** Ce que le joueur sait déjà autour d'un collet : affleurement, forages voisins, levés achetés. Rien de caché n'est révélé. */
export function studyHtml(w: World, holes: Hole[], surveys: Map<string, Float32Array>, x: number, y: number, targetZ: number): string {
  const out: string[] = [];
  const c = y * NX + x;
  // affleurement : visible seulement si la végétation ne le masque pas (même règle que la carte)
  const z = w.topZ[c];
  const r = w.rock[idx(x, y, z)];
  const v = w.veg[c] / 255;
  const sl = Math.abs(w.topZ[y * NX + Math.min(NX - 1, x + 1)] - w.topZ[y * NX + Math.max(0, x - 1)]) + Math.abs(w.topZ[Math.min(NY - 1, y + 1) * NX + x] - w.topZ[Math.max(0, y - 1) * NX + x]);
  const visible = 1 - v + 0.3 * sl >= 0.5;
  const al = w.alt[idx(x, y, z)];
  out.push(`<b>Au collet</b> : ${r === Rock.Alluvium ? 'alluvions, la roche en place est masquée' : visible ? `affleurement de ${ROCK_INFO[r].name.toLowerCase()}${al && al !== 6 ? `, altération ${ALT_INFO[al].name.toLowerCase()} (${ALT_INFO[al].desc})` : ''}` : 'couvert végétal, affleurement invisible'}${w.river[c] ? ', au bord d\'un cours d\'eau' : ''}.`);
  // forages voisins : roche rencontrée à l'altitude visée
  const near = holes
    .map((h) => ({ h, d: Math.hypot(h.x - x, h.y - y) }))
    .filter((o) => o.d <= 20)
    .sort((a, b) => a.d - b.d)
    .slice(0, 4);
  if (near.length) {
    out.push('<b>Forages voisins</b>, à l\'altitude visée :');
    for (const { h, d } of near) {
      let best = -1, bd = Infinity;
      h.pz.forEach((pz, k) => { const dd = Math.abs(pz - targetZ); if (dd < bd) { bd = dd; best = k; } });
      const at = best >= 0 && bd <= 2 ? ROCK_INFO[h.rock[best]].name.toLowerCase() : 'trou trop court pour cette altitude';
      const ic = COMMODITIES.map((cm, ci) => { const i = bestIntercept(h, ci); return i ? `${cm.name.toLowerCase()} ${i.avg.toFixed(cm.factor > 20 ? 0 : 2)} ${cm.unit} sur ${i.to - i.from} m` : ''; }).filter(Boolean);
      out.push(`F${h.id}, ${Math.round(d * CELL_M)} m au ${dirName(azimuthOf(h.x - x, h.y - y))} : ${at}${ic.length ? ` ; ${ic.join(', ')}` : ' ; stérile'}.`);
    }
  } else out.push('<b>Forages voisins</b> : aucun à moins de 200 m. Ta prédiction repose sur la carte et les levés.');
  // levés achetés au collet : valeur et rang parmi les valeurs mesurées
  const lev: string[] = [];
  surveys.forEach((data, kind) => {
    const val = data[c];
    if (Number.isNaN(val)) return;
    const vals: number[] = [];
    for (const q of data) if (!Number.isNaN(q)) vals.push(q);
    const rank = vals.filter((q) => q <= val).length / vals.length;
    const def = SURVEYS.find((d) => d.kind === kind)!;
    const qual = rank >= 0.9 ? 'anomalie forte' : rank >= 0.7 ? 'anomalie modérée' : rank <= 0.2 ? 'valeur basse' : 'valeur moyenne';
    lev.push(`${def.label} : ${val.toFixed(1)} ${def.unit}, ${qual} (${Math.round(rank * 100)}e centile de la zone levée)`);
  });
  out.push(lev.length ? `<b>Levés au collet</b> : ${lev.join(' ; ')}.` : '<b>Levés au collet</b> : aucun levé acheté ici.');
  return out.join('<br>');
}

export interface PredictionStats {
  n: number;
  blind: number;
  rockRate: number | null;
  mineralRate: number | null;
  /** par niveau de confiance : taux de réussite moyen des deux questions */
  calibration: { conf: number; n: number; rate: number }[];
  firstHalf: number | null;
  secondHalf: number | null;
  /** note sur 1 : moyenne des réussites, roche et minéralisation */
  accuracy: number | null;
}

export function predictionStats(holes: Hole[], preds: Map<number, Prediction>): PredictionStats {
  const scored: { ok: number; conf: number; rock: boolean | null; min: boolean }[] = [];
  for (const h of holes) {
    const p = preds.get(h.id);
    if (!p) continue;
    const v = evaluate(h, p);
    const parts = [v.mineralOk ? 1 : 0, ...(v.rockOk === null ? [] : [v.rockOk ? 1 : 0])];
    scored.push({ ok: parts.reduce((a, b) => a + b, 0) / parts.length, conf: p.conf, rock: v.rockOk, min: v.mineralOk });
  }
  const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  const rocks = scored.filter((s) => s.rock !== null).map((s) => (s.rock ? 1 : 0));
  const half = Math.floor(scored.length / 2);
  const confs = [...new Set(scored.map((s) => s.conf))].sort();
  return {
    n: scored.length,
    blind: holes.length - scored.length,
    rockRate: mean(rocks),
    mineralRate: mean(scored.map((s) => (s.min ? 1 : 0))),
    calibration: confs.map((conf) => { const g = scored.filter((s) => s.conf === conf); return { conf, n: g.length, rate: mean(g.map((s) => s.ok))! }; }),
    firstHalf: scored.length >= 4 ? mean(scored.slice(0, half).map((s) => s.ok)) : null,
    secondHalf: scored.length >= 4 ? mean(scored.slice(half).map((s) => s.ok)) : null,
    accuracy: mean(scored.map((s) => s.ok)),
  };
}
