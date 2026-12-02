import { describe, expect, it } from 'vitest';
import { generateWorld, NX, NY, idx } from '../src/geology/engine';
import { Rock } from '../src/geology/rocks';

const sameArr = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);

describe('moteur géologique', () => {
  const w = generateWorld(1);

  it('est déterministe pour une graine donnée', () => {
    const w2 = generateWorld(1);
    expect(sameArr(w2.rock, w.rock)).toBe(true);
    expect(sameArr(w2.grade[0], w.grade[0])).toBe(true);
  });

  it('varie selon la graine', () => {
    const w2 = generateWorld(2);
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

  it('ne place aucune teneur dans l\'air ni les alluvions', () => {
    for (let i = 0; i < w.rock.length; i++) {
      if (w.rock[i] === Rock.Air || w.rock[i] === Rock.Alluvium) expect(w.grade[0][i] + w.grade[1][i] + w.grade[2][i] + w.grade[3][i]).toBe(0);
    }
  });
});
