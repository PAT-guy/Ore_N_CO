import { describe, expect, it } from 'vitest';
import { generateWorld, NX, idx } from '../src/geology/engine';
import { Rock } from '../src/geology/rocks';
import { drillHole } from '../src/drill';
import { evaluate, predictionStats, provinceRocks, studyHtml, type Prediction } from '../src/study';

const w = generateWorld(1, undefined, 'mixte');

describe('étude et prédiction avant forage', () => {
  it('juge juste une prédiction qui reprend la vraie roche et la vraie minéralisation', () => {
    const h = drillHole(w, 1, 60, 67, 40);
    const k = 20;
    const truth = evaluate(h, { depthM: k * 10, rock: h.rock[k], mineral: -1, conf: 0.7 });
    expect(truth.rockOk).toBe(true);
    const min = truth.found.length ? truth.found[0] : -1;
    expect(evaluate(h, { depthM: k * 10, rock: h.rock[k], mineral: min, conf: 0.7 }).mineralOk).toBe(true);
    const wrongRock = provinceRocks(w).find((r) => r !== h.rock[k])!;
    expect(evaluate(h, { depthM: k * 10, rock: wrongRock, mineral: min, conf: 0.7 }).rockOk).toBe(false);
  });

  it('une profondeur non atteinte n\'est pas notée sur la roche', () => {
    const h = drillHole(w, 1, 60, 67, 5);
    expect(evaluate(h, { depthM: 300, rock: Rock.Limestone, mineral: -1, conf: 0.5 }).rockOk).toBeNull();
  });

  it('les statistiques comptent les forages à l\'aveugle et la calibration', () => {
    const holes = [0, 1, 2, 3, 4].map((i) => drillHole(w, i + 1, 40 + i * 8, 60, 40));
    const preds = new Map<number, Prediction>();
    holes.slice(0, 4).forEach((h) => preds.set(h.id, { depthM: 100, rock: h.rock[10], mineral: -1, conf: 0.9 }));
    const s = predictionStats(holes, preds);
    expect(s.n).toBe(4);
    expect(s.blind).toBe(1);
    expect(s.rockRate).toBe(1);
    expect(s.calibration[0].conf).toBe(0.9);
  });

  it('l\'étude ne révèle pas la roche sous la végétation dense', () => {
    let hidden = -1;
    for (let c = 0; c < w.veg.length && hidden < 0; c++) if (w.veg[c] > 240 && w.rock[idx(c % NX, Math.floor(c / NX), w.topZ[c])] !== Rock.Alluvium) hidden = c;
    if (hidden >= 0) {
      const html = studyHtml(w, [], new Map(), hidden % NX, Math.floor(hidden / NX), 30);
      expect(html).toContain('affleurement invisible');
    }
  });
});
