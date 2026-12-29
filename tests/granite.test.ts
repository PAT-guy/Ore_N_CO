import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/geology/engine';
import { Rock } from '../src/geology/rocks';
import { makeEcon, trueModel } from '../src/blocks';
import { PERMIT, forecast } from '../src/mine';
import { surveyField } from '../src/geophysics';

const count = (w: ReturnType<typeof generateWorld>, rock: number) => w.rock.reduce((n, r) => n + (r === rock ? 1 : 0), 0);

describe('province granitique à métaux rares', () => {
  it('les roches et teneurs du granite sont finies et présentes sur plusieurs graines', () => {
    let li = 0, sn = 0, u = 0, ta = 0, greisen = 0, episyenite = 0, pegmatite = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const w = generateWorld(seed, undefined, 'granite');
      expect(w.topZ.every((v) => Number.isFinite(v))).toBe(true);
      greisen += count(w, Rock.Greisen);
      episyenite += count(w, Rock.Episyenite);
      pegmatite += count(w, Rock.Pegmatite);
      li += w.grade[0].reduce((n, v) => n + (v > 40 ? 1 : 0), 0);
      sn += w.grade[1].reduce((n, v) => n + (v > 40 ? 1 : 0), 0);
      u += w.grade[2].reduce((n, v) => n + (v > 20 ? 1 : 0), 0);
      ta += w.grade[3].reduce((n, v) => n + (v > 20 ? 1 : 0), 0);
    }
    expect(greisen).toBeGreaterThan(0);
    expect(episyenite).toBeGreaterThan(0);
    expect(pegmatite).toBeGreaterThan(0);
    expect(li).toBeGreaterThan(0);
    expect(sn).toBeGreaterThan(0);
    expect(u).toBeGreaterThan(0);
    expect(ta).toBeGreaterThan(0);
  });

  it('la province est radioactive et la surtaxe de permis uranium est bien supérieure à celle du permis mine standard', () => {
    const w = generateWorld(2, undefined, 'granite');
    expect(w.province.radioactive).toBe(true);
    const e = makeEcon(2, w.env, w.province);
    expect(e.uranium).toBe(true);
    expect(PERMIT.uranium.cost).toBeGreaterThan(PERMIT.mine.cost);
    expect(PERMIT.uranium.closurePerHa).toBeGreaterThan(PERMIT.mine.closurePerHa);
    expect(PERMIT.uranium.years).toBeGreaterThan(PERMIT.mine.years);
  });

  it('la radiométrie reste finie, positive, et varie (pas un champ plat)', () => {
    let min = Infinity, max = -Infinity;
    for (let seed = 1; seed <= 6; seed++) {
      const w = generateWorld(seed, undefined, 'granite');
      const field = surveyField(w, 'gc2');
      expect(field.every((v) => Number.isFinite(v) && v >= 0)).toBe(true);
      for (const v of field) { if (v < min) min = v; if (v > max) max = v; }
    }
    expect(max).toBeGreaterThan(min + 50);
  });

  it('la prévision économique reste finie pour la province granitique', () => {
    const w = generateWorld(5, undefined, 'granite');
    const model = trueModel(w);
    const out = forecast(model, { method: 'pit', cutoff: 10, capacity: 2 });
    expect(Number.isFinite(out.npv)).toBe(true);
    expect(out.permitCost).toBeGreaterThan(0);
  });
});
