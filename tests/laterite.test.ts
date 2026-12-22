import { describe, expect, it } from 'vitest';
import { estimateModel, trueModel } from '../src/blocks';
import { drillHole } from '../src/drill';
import { generateWorld, idx, NX, NY } from '../src/geology/engine';
import { Rock } from '../src/geology/rocks';
import { forecast, isOxide, potential, type Plan } from '../src/mine';
import { PROCESS_SETS } from '../src/processing';
import { makeClassCode, parseClassCode } from '../src/scenarios';

const w = generateWorld(2, undefined, 'laterite');

describe('latérites à nickel', () => {
  it('le profil se superpose dans l’ordre : cuirasse, limonite, saprolite, péridotite', () => {
    const order: number[] = [Rock.Ferricrete, Rock.Limonite, Rock.Saprolite, Rock.Peridotite];
    let profiles = 0;
    for (let c = 0; c < NX * NY; c += 7) {
      let last = -1, seen = false;
      for (let z = w.topZ[c]; z >= 0; z--) {
        const at = order.indexOf(w.rock[idx(c % NX, Math.floor(c / NX), z)]);
        if (at < 0) { if (seen) break; continue; } // sous une nappe mince, tout peut être altéré
        expect(at).toBeGreaterThanOrEqual(last);
        last = at; seen = true;
        if (at < 3) profiles++;
      }
    }
    expect(profiles).toBeGreaterThan(500);
  });

  it('le profil est plus épais sur les pentes douces', () => {
    const acc = { flat: [0, 0], steep: [0, 0] };
    for (let y = 3; y < NY - 3; y++) for (let x = 3; x < NX - 3; x++) {
      const t = (dx: number, dy: number) => w.topZ[(y + dy) * NX + x + dx];
      const slope = Math.hypot(t(3, 0) - t(-3, 0), t(0, 3) - t(0, -3)) / 6;
      let n = 0;
      for (let z = w.topZ[y * NX + x]; z >= 0; z--) { const r = w.rock[idx(x, y, z)]; if (r < Rock.Ferricrete) break; n++; }
      const s = slope < .1 ? acc.flat : slope > .5 ? acc.steep : null;
      if (s) { s[0] += n; s[1]++; }
    }
    expect(acc.flat[0] / acc.flat[1]).toBeGreaterThan(3 * acc.steep[0] / acc.steep[1]);
  });

  it('nickel concentré, forages facturés, tri par le fer', () => {
    const h = drillHole(w, 1, 40, 40, 10);
    expect(h.cost).toBeGreaterThan(0);
    const mean = (rock: number, s: number) => { let a = 0, n = 0; w.rock.forEach((r, i) => { if (r === rock) { a += w.grade[s][i]; n++; } }); return a / n / 255 * w.province.commodities[s].factor; };
    expect(mean(Rock.Saprolite, 0)).toBeGreaterThan(mean(Rock.Limonite, 0));
    expect(mean(Rock.Limonite, 0)).toBeGreaterThan(3 * mean(Rock.Peridotite, 0));
    expect(mean(Rock.Limonite, 1)).toBeGreaterThan(2 * mean(Rock.Saprolite, 1));
    expect(mean(Rock.Limonite, 3)).toBeGreaterThan(40);
    expect(mean(Rock.Saprolite, 3)).toBeLessThan(22);
  });

  it('chaque procédé suit son minerai et le potentiel est une fosse', () => {
    const tru = trueModel(w), plan = (process: Plan['process']): Plan => ({ method: 'pit', process, cutoff: 40, capacity: 3 });
    expect(forecast(tru, plan('hpal')).oxideShare).toBeGreaterThan(.4);
    expect(forecast(tru, plan('smelt')).oxideShare).toBeLessThan(.2);
    expect(forecast(tru, plan('export')).capex).toBeLessThan(forecast(tru, plan('smelt')).capex / 2);
    const best = potential(tru, 2, 1);
    expect(best.npv).toBeGreaterThan(0);
    expect(best.plan?.method).toBe('pit');
    expect(PROCESS_SETS.laterite).toContain(best.plan?.process);
  });

  it('une maille de trous courts retrouve la limite limonite et saprolite', () => {
    const holes = [];
    for (let y = 22; y <= 72; y += 10) for (let x = 22; x <= 72; x += 10) holes.push(drillHole(w, holes.length + 1, x, y, 10));
    const est = estimateModel(w, holes), tru = trueModel(w);
    let n = 0, ok = 0;
    for (let b = 0; b < est.tonnes.length; b++) if (est.cat[b] > 0 && est.depthM[b] < 90) { n++; if (isOxide(est, b) === isOxide(tru, b)) ok++; }
    expect(ok / n).toBeGreaterThan(.85);
  });

  it('code de classe', () => expect(parseClassCode(makeClassCode('laterite', 1, 42))).toEqual({ province: 'laterite', diff: 1, seed: 42 }));
});
