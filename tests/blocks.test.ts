import { describe, expect, it } from 'vitest';
import { generateWorld, NX, NY } from '../src/geology/engine';
import { drillHole } from '../src/drill';
import { openMine, estimateIdw, estimateModel, summarize, trueModel, CAT_NONE } from '../src/blocks';

const w = generateWorld(1);

const corr = (est: ReturnType<typeof estimateModel>, tru: ReturnType<typeof trueModel>, ref: ReturnType<typeof estimateModel>) => {
  let sx = 0, sy = 0, sxy = 0, sxx = 0, syy = 0, n = 0;
  for (let b = 0; b < est.cat.length; b++) {
    if (!est.cat[b] || !ref.cat[b]) continue;
    const a = est.grade[0][b], t = tru.grade[0][b];
    sx += a; sy += t; sxy += a * t; sxx += a * a; syy += t * t; n++;
  }
  return { n, r: (n * sxy - sx * sy) / Math.sqrt((n * sxx - sx * sx) * (n * syy - sy * sy) || 1) };
};

describe('modèle de blocs', () => {
  it('sans forage, aucun bloc estimé', () => {
    const m = estimateModel(w, []);
    expect(m.cat.every((c) => c === CAT_NONE)).toBe(true);
  });

  it('un maillage dense de forages corrèle avec le modèle vrai', () => {
    const holes = [];
    for (let y = 4; y < NY; y += 14) for (let x = 4; x < NX; x += 14) holes.push(drillHole(w, holes.length + 1, x, y, 72));
    const est = estimateModel(w, holes), tru = trueModel(w);
    let sx = 0, sy = 0, sxy = 0, sxx = 0, syy = 0, n = 0;
    for (let b = 0; b < est.cat.length; b++) {
      if (!est.cat[b]) continue;
      const a = est.grade[0][b], t = tru.grade[0][b];
      sx += a; sy += t; sxy += a * t; sxx += a * a; syy += t * t; n++;
    }
    const r = (n * sxy - sx * sy) / Math.sqrt((n * sxx - sx * sx) * (n * syy - sy * sy) || 1);
    expect(n).toBeGreaterThan(1000);
    expect(r).toBeGreaterThan(0.3);
  });

  it('résume des tonnages positifs', () => {
    const s = summarize(trueModel(w));
    expect(s.indicated.tonnes).toBeGreaterThan(0);
  });

  it('le krigeage est au moins aussi bon que la pondération inverse sur les mêmes blocs', () => {
    const holes = [];
    for (let y = 4; y < NY; y += 14) for (let x = 4; x < NX; x += 14) holes.push(drillHole(w, holes.length + 1, x, y, 72));
    const tru = trueModel(w), k = estimateModel(w, holes), idw = estimateIdw(w, holes);
    const rk = corr(k, tru, idw), ri = corr(idw, tru, k);
    console.log('krigeage', rk, 'idw', ri, k.variogram);
    expect(rk.n).toBeGreaterThan(500);
    expect(rk.r).toBeGreaterThan(ri.r - 0.02);
    expect(k.variogram?.fitted).toBe(true);
  });

  it('estime en moins de 5 s avec 30 forages', () => {
    const holes = [];
    for (let i = 0; i < 30; i++) holes.push(drillHole(w, i + 1, 10 + ((i * 37) % 140), 10 + ((i * 53) % 140), 40));
    const t = Date.now();
    estimateModel(w, holes);
    expect(Date.now() - t).toBeLessThan(5000);
  });

  it('l\'ouverture de la mine compare prévision et réalité', () => {
    const holes = [];
    for (let y = 40; y < 120; y += 10) for (let x = 40; x < 120; x += 10) holes.push(drillHole(w, holes.length + 1, x, y, 72));
    const r = openMine(estimateModel(w, holes), trueModel(w));
    expect(r.blocks).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(r.realNpv) && Number.isFinite(r.estimatedNpv)).toBe(true);
  });
});
