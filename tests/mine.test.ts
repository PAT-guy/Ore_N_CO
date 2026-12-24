import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/geology/engine';
import { drillHole } from '../src/drill';
import { bidx, CAT_INDICATED, estimateModel, trueModel } from '../src/blocks';
import { flipNorth, DEFAULT_PIT_GEOMETRY, design, forecast, forecastAtPrices, nominalRisk, simulate, realize, pricePath, potential, realRisk, founderShare, scoreRealize, type Plan } from '../src/mine';

const w = generateWorld(1, undefined, 'mixte');
const holes = [];
for (let y = 55; y <= 79; y += 6) for (let x = 48; x <= 72; x += 6) holes.push(drillHole(w, holes.length + 1, x, y, 72));
const est = estimateModel(w, holes);

describe('phase production', () => {
  it('la trajectoire de cours est déterministe et positive', () => {
    const a = pricePath(1), b = pricePath(1);
    expect(a).toEqual(b);
    expect(a.every((s) => s.every((v) => v > 0))).toBe(true);
  });

  it('la fosse produit du stérile, pas le souterrain', () => {
    const pit = forecast(est, { method: 'pit', cutoff: 10, capacity: 2 });
    const ug = forecast(est, { method: 'ug', cutoff: 10, capacity: 2 });
    console.log('fosse', pit.oreT / 1e6, pit.strip, pit.years, pit.npv / 1e6, 'souterrain', ug.oreT / 1e6, ug.years, ug.npv / 1e6);
    expect(ug.oreT).toBeGreaterThan(0);
    expect(ug.wasteT).toBe(0);
    expect(pit.wasteT).toBeGreaterThan(0);
  });

  it('la durée de vie suit la capacité', () => {
    const a = forecast(est, { method: 'ug', cutoff: 10, capacity: 1 });
    const b = forecast(est, { method: 'ug', cutoff: 10, capacity: 4 });
    expect(a.years).toBeGreaterThan(b.years);
  });

  it('une marge minimale plus haute réduit la fosse', () => {
    const lo = forecast(est, { method: 'pit', cutoff: 0, capacity: 2 }), hi = forecast(est, { method: 'pit', cutoff: 30, capacity: 2 });
    expect(hi.oreT).toBeLessThan(lo.oreT);
  });

  it('le résultat réel est fini', () => {
    const p: Plan = { method: 'ug', cutoff: 10, capacity: 2 };
    const r = realize(est, trueModel(w), p, w.seed);
    expect(Number.isFinite(r.npv)).toBe(true);
  });

  it('les aléas réels croissent avec la difficulté', () => {
    const e = realRisk('ug', 1, 0.5), h = realRisk('ug', 1, 1.6);
    expect(h.capexMult).toBeGreaterThanOrEqual(e.capexMult);
    expect(h.recovery).toBeLessThanOrEqual(e.recovery);
  });

  it('le potentiel est positif ou nul et se calcule en moins de 20 s', () => {
    const t = Date.now();
    const p = potential(trueModel(w), 1, 1);
    console.log('potentiel', p, Date.now() - t, 'ms');
    expect(p.npv).toBeGreaterThanOrEqual(0);
    expect(Date.now() - t).toBeLessThan(20000);
  });

  it('la dilution réduit la part du fondateur de 100 % à 50 %', () => {
    expect(founderShare(0, 3e6)).toBe(1);
    expect(founderShare(1.5e6, 3e6)).toBeCloseTo(0.75);
    expect(founderShare(3e6, 3e6)).toBe(0.5);
  });

  it('le score ignore les cours du marché mais garde les aléas d\'exploitation', () => {
    const p: Plan = { method: 'ug', cutoff: 10, capacity: 2 };
    const s = scoreRealize(est, trueModel(w), p, w.seed, 1);
    const withMarket = realize(est, trueModel(w), p, w.seed, 1);
    expect(Number.isFinite(s.npv)).toBe(true);
    expect(s.npv).not.toBeCloseTo(withMarket.npv, 0);
    expect(s.risk).toEqual(withMarket.risk);
  });

  it('commence par la fosse peu profonde en conservant tous les blocs et leur découverture', () => {
    const model = structuredClone(est);
    model.tonnes.fill(0);
    model.cat.fill(0);
    model.grade.forEach((g) => g.fill(0));
    const surfaceOre = bidx(10, 10, 10), deepOre = bidx(30, 30, 2), overburden = bidx(30, 30, 15);
    for (const [b, depth] of [[surfaceOre, 80], [deepOre, 140]] as const) {
      model.tonnes[b] = 50_000;
      model.depthM[b] = depth;
      model.cat[b] = CAT_INDICATED;
      model.grade[0][b] = 1;
    }
    model.tonnes[overburden] = 10_000;
    model.econ.rev[0] = 10_000;
    const plan: Plan = { method: 'pit', cutoff: 10, capacity: 2 };
    const standard = design(model, plan);
    const phased = design(model, { ...plan, shallowFirst: true });
    expect(standard.sequence).toEqual([overburden, surfaceOre, deepOre]);
    expect(phased.sequence).toEqual([surfaceOre, overburden, deepOre]);
    expect(phased.ore).toEqual(standard.ore);
  });

  it('applique le recul des gradins et refuse une fosse qui dépasse le périmètre', () => {
    const model = structuredClone(est);
    model.tonnes.fill(0);
    model.cat.fill(0);
    model.grade.forEach(g => g.fill(0));
    const ore = bidx(10, 10, 10), offsetWaste = bidx(12, 10, 12);
    model.tonnes[ore] = 50_000;
    model.tonnes[offsetWaste] = 2_500;
    model.depthM[ore] = 60;
    model.cat[ore] = CAT_INDICATED;
    model.grade[0][ore] = 1;
    model.econ.rev[0] = 10_000;
    const plan: Plan = { method: 'pit', cutoff: 0, capacity: .5 };
    const geometry = { ...DEFAULT_PIT_GEOMETRY, levelsPerSetback: 1 };
    expect(design(model, plan).sequence).toEqual([ore]);
    expect(design(model, { ...plan, pitGeometry: geometry }).sequence).toEqual([offsetWaste, ore]);
    expect(design(model, { ...plan, pitGeometry: { ...geometry, eastMax: 480 } }).sequence).toEqual([]);
    expect(design(model, { ...plan, pitGeometry: { ...geometry, depth: 40 } }).sequence).toEqual([]);
  });

  it('montre le compromis de traitement et simule un choc de cours sur la même séquence', () => {
    const plan: Plan = { method: 'ug', cutoff: 10, capacity: 2 };
    const standard = forecast(est, plan);
    const higherRecovery = simulate(est, est, { ...plan, enhancedProcessing: true }, design(est, plan), undefined, nominalRisk('ug'));
    expect(higherRecovery.rows[0].revenue).toBeGreaterThan(standard.rows[0].revenue);
    expect(higherRecovery.rows[0].cost).toBeGreaterThan(standard.rows[0].cost);
    expect(forecastAtPrices(est, plan, 1)).toEqual(standard);
    expect(forecastAtPrices(est, plan, 0.8).npv).toBeLessThan(standard.npv);
  });

});

it('les bornes nord affichées sont l\'inverse de celles du modèle, sans perte', () => {
  const g = { ...DEFAULT_PIT_GEOMETRY, northMin: 200, northMax: 600 };
  expect(flipNorth(g)).toMatchObject({ northMin: 1000, northMax: 1400 });
  expect(flipNorth(flipNorth(g))).toEqual(g);
  expect(flipNorth(DEFAULT_PIT_GEOMETRY)).toEqual(DEFAULT_PIT_GEOMETRY);
});
