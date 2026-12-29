import { northing, NY as NY_, CELL_M as CELL_M_ } from '../src/geology/engine';
import { describe, expect, it } from 'vitest';
import { generateWorld, NX, NY, idx } from '../src/geology/engine';
import { Rock } from '../src/geology/rocks';

const sameArr = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);

describe('moteur géologique', () => {
  const w = generateWorld(1, undefined, 'mixte');

  it('est déterministe pour une graine donnée', () => {
    const w2 = generateWorld(1, undefined, 'mixte');
    expect(sameArr(w2.rock, w.rock)).toBe(true);
    expect(sameArr(w2.grade[0], w.grade[0])).toBe(true);
  });

  it('varie selon la graine', () => {
    const w2 = generateWorld(2, undefined, 'mixte');
    expect(sameArr(w2.rock, w.rock)).toBe(false);
  });

  it('expose plusieurs lithologies en surface', () => {
    const s = new Set<number>();
    for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) s.add(w.rock[idx(x, y, w.topZ[y * NX + x])]);
    expect(s.size).toBeGreaterThanOrEqual(4);
  });

  it('contient des minéralisations sur toutes les substances', () => {
    for (let c = 0; c < 4; c++) expect(w.grade[c].some((v) => v > 80)).toBe(true);
  });

  it('ne place de teneur dans l\'air ni les alluvions, hors or de placer', () => {
    for (let i = 0; i < w.rock.length; i++) {
      if (w.rock[i] === Rock.Air) expect(w.grade[0][i] + w.grade[1][i] + w.grade[2][i] + w.grade[3][i]).toBe(0);
      if (w.rock[i] === Rock.Alluvium) expect(w.grade[0][i] + w.grade[2][i] + w.grade[3][i]).toBe(0);
    }
  });

  it('contient des placers d\'or dans les alluvions', () => {
    let n = 0;
    for (let i = 0; i < w.rock.length; i++) if (w.rock[i] === Rock.Alluvium && w.grade[1][i] > 10) n++;
    expect(n).toBeGreaterThan(0);
  });

  it('enrichit le fer près de la surface', () => {
    let top = 0, nt = 0, deep = 0, nd = 0;
    for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) for (let z = 0; z <= w.topZ[y * NX + x]; z++) {
      const i = idx(x, y, z);
      if (w.rock[i] !== Rock.Iron) continue;
      if (w.topZ[y * NX + x] - z < 6) { top += w.grade[3][i]; nt++; } else if (w.topZ[y * NX + x] - z > 25) { deep += w.grade[3][i]; nd++; }
    }
    if (nt && nd) expect(top / nt).toBeGreaterThan(deep / nd);
  });
});

it('la coordonnée N croît vers le nord, en haut de la carte', () => {
  expect(northing(0)).toBe((NY_ - 1) * CELL_M_);
  expect(northing(NY_ - 1)).toBe(0);
});
