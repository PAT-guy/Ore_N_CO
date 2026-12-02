import { describe, expect, it } from 'vitest';
import { generateWorld, NX, NY } from '../src/geology/engine';
import { drillHole } from '../src/drill';
import { estimateIdw, estimateModel, summarize, trueModel, CAT_NONE } from '../src/blocks';

const w = generateWorld(1, undefined, 'mixte');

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

  it('les variogrammes par substance diffèrent et ne dégradent pas l\'estimation de l\'or', () => {
    const holes = [];
    for (let y = 30; y < 130; y += 10) for (let x = 30; x < 130; x += 10) holes.push(drillHole(w, holes.length + 1, x, y, 72));
    const tru = trueModel(w), per = estimateModel(w, holes, true), one = estimateModel(w, holes, false);
    const r = (est: ReturnType<typeof estimateModel>, c: number) => {
      let sx = 0, sy = 0, sxy = 0, sxx = 0, syy = 0, n = 0;
      for (let b = 0; b < est.cat.length; b++) {
        if (!est.cat[b]) continue;
        const a = est.grade[c][b], t = tru.grade[c][b];
        sx += a; sy += t; sxy += a * t; sxx += a * a; syy += t * t; n++;
      }
      return (n * sxy - sx * sy) / Math.sqrt((n * sxx - sx * sx) * (n * syy - sy * sy) || 1);
    };
    console.log('portées (cellules)', per.variograms?.map((v) => v.a), 'pépites', per.variograms?.map((v) => (v.c0 / (v.c0 + v.c)).toFixed(2)));
    for (let c = 0; c < 4; c++) console.log('substance', c, 'par substance', r(per, c).toFixed(3), 'composite', r(one, c).toFixed(3));
    const ranges = per.variograms!.map((v) => v.a);
    expect(new Set(ranges).size).toBeGreaterThan(1);
    expect(r(per, 1)).toBeGreaterThan(r(one, 1) - 0.02);
  });

  it('l\'anisotropie orientée améliore l\'estimation de l\'or sur la graine 1', () => {
    const holes = [];
    for (let y = 30; y < 130; y += 10) for (let x = 30; x < 130; x += 10) holes.push(drillHole(w, holes.length + 1, x, y, 72));
    const tru = trueModel(w);
    const r = (est: ReturnType<typeof estimateModel>) => {
      let sx = 0, sy = 0, sxy = 0, sxx = 0, syy = 0, n = 0;
      for (let b = 0; b < est.cat.length; b++) {
        if (!est.cat[b]) continue;
        const a = est.grade[1][b], t = tru.grade[1][b];
        sx += a; sy += t; sxy += a * t; sxx += a * a; syy += t * t; n++;
      }
      return (n * sxy - sx * sy) / Math.sqrt((n * sxx - sx * sx) * (n * syy - sy * sy) || 1);
    };
    const a = estimateModel(w, holes, true, true), b = estimateModel(w, holes, true, false);
    expect(a.goldPlane).toBeDefined();
    expect(Math.abs(a.goldPlane!.n[2])).toBeLessThanOrEqual(0.7);
    expect(r(a)).toBeGreaterThan(r(b));
  });
});
