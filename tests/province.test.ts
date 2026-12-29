import { describe, expect, it } from 'vitest';
import { generateWorld, NX, NY } from '../src/geology/engine';
import { Rock, COMMODITIES } from '../src/geology/rocks';
import { PROVINCES, provinceFor } from '../src/geology/province';
import { trueModel, makeEcon, estimateModel, summarize } from '../src/blocks';
import { drillHole } from '../src/drill';
import { surveyField } from '../src/geophysics';

const count = (w: ReturnType<typeof generateWorld>, rock: number) => w.rock.reduce((n, r) => n + (r === rock ? 1 : 0), 0);

describe('provinces magmatiques', () => {
  const arc = generateWorld(4, undefined, 'arc');
  const lay = generateWorld(4, undefined, 'layered');

  it('la province dépend de la graine entre les provinces magmatiques et peut être forcée', () => {
    const ids = new Set(Array.from({ length: 40 }, (_, i) => provinceFor(i + 1).id));
    expect(ids).toEqual(new Set(['arc', 'layered', 'granite']));
    expect(provinceFor(1, 'mixte').id).toBe('mixte');
  });

  it('l\'arc ne contient ni argilite carbonée ni formation ferrifère sédimentaire', () => {
    expect(count(arc, Rock.CarbShale)).toBe(0);
    expect(count(arc, Rock.Iron)).toBe(0);
    expect(count(arc, Rock.Granite) + count(arc, Rock.Porphyry)).toBeGreaterThan(0);
  });

  it('l\'arc a de l\'or épithermal peu profond et du fer de skarn', () => {
    let shallow = 0, deep = 0, skarnFe = 0;
    for (let c = 0; c < NX * NY; c++) {
      const x = c % NX, y = Math.floor(c / NX);
      for (let z = 0; z <= arc.topZ[c]; z++) {
        const i = (z * NY + y) * NX + x;
        if (arc.rock[i] === Rock.Skarn && arc.grade[3][i] > 60) skarnFe++;
        if (arc.grade[1][i] > 100 && arc.rock[i] !== Rock.Alluvium) {
          if (arc.topZ[c] - z < 18) shallow++; else deep++;
        }
      }
    }
    expect(shallow).toBeGreaterThan(deep);
    expect(skarnFe).toBeGreaterThan(0);
  });

  it('l\'intrusion litée contient les roches du litage et aucune roche sédimentaire de la pile', () => {
    for (const r of [Rock.Peridotite, Rock.Pyroxenite, Rock.Gabbro, Rock.Anorthosite, Rock.Chromitite]) expect(count(lay, r)).toBeGreaterThan(0);
    expect(count(lay, Rock.Shale) + count(lay, Rock.Limestone) + count(lay, Rock.CarbShale)).toBe(0);
  });

  it('l\'intrusion litée a chromite, platinoïdes et sulfures de nickel', () => {
    for (let s = 0; s < 4; s++) expect(lay.grade[s].some((v) => v > 80)).toBe(true);
    expect(lay.province.placers).toBe(false);
    expect(lay.province.commodities[3].name).toContain('Chromite');
  });

  it('les substances et les prix changent avec la province, et les levés restent finis', () => {
    generateWorld(4, undefined, 'layered');
    expect(COMMODITIES[0].name).toContain('Nickel');
    const e = makeEcon(4, lay.env, lay.province);
    expect(e.bulkSlot).toBe(-1);
    for (const k of ['mag', 'grav', 'ip1', 'gc0'] as const) expect(surveyField(lay, k).every((v) => Number.isFinite(v))).toBe(true);
    expect(trueModel(lay).tonnes.some((t) => t > 0)).toBe(true);
    expect(PROVINCES.arc.commodities[0].name).toBe('Cuivre');
  });

  it('l\'anisotropie ajustée est bien plus forte dans l\'intrusion litée et le gisement est estimable', () => {
    const grid = (w: ReturnType<typeof generateWorld>) => {
      const holes = [];
      for (let y = 60; y <= 100; y += 8) for (let x = 60; x <= 100; x += 8) holes.push(drillHole(w, holes.length + 1, x, y, 72));
      return estimateModel(w, holes);
    };
    const l = grid(generateWorld(1, undefined, 'layered')), m = grid(generateWorld(1, undefined, 'mixte'));
    expect(l.anisotropy!).toBeGreaterThan(m.anisotropy! * 3);
    expect(summarize(l).indicated.tonnes).toBeGreaterThan(0);
  });
});
