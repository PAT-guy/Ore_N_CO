import { describe, expect, it } from 'vitest';
import { drillHole } from '../src/drill';
import { Alt, generateWorld, idx, NX, NY } from '../src/geology/engine';
import { COMMODITIES, Rock } from '../src/geology/rocks';
import { surveyField } from '../src/geophysics';
import { ATELIERS, makeClassCode, parseClassCode } from '../src/scenarios';
import { readHole } from '../src/system';

const w = generateWorld(12, 'plaine', 'vms');
const columns = (rock: number, min: number, maxDepth = 99) => {
  const out: number[] = [];
  for (let c = 0; c < NX * NY; c++) {
    let n = 0;
    for (let z = Math.max(0, w.topZ[c] - maxDepth); z <= w.topZ[c]; z++) if (w.rock[idx(c % NX, Math.floor(c / NX), z)] === rock) n++;
    if (n >= min) out.push(c);
  }
  return out;
};
const lens = columns(Rock.MassiveSulfide, 2), inLens = new Set(lens);
const mean = (f: Float32Array, l: number[]) => l.reduce((a, c) => a + f[c], 0) / l.length;

describe('amas sulfurés volcanogènes', () => {
  it('sous chaque amas, des laves altérées ; le cuivre est à la base, le zinc au sommet', () => {
    let below = 0, ok = 0, cuBase = 0, cuTop = 0, pzBase = 0, pzTop = 0;
    for (const c of columns(Rock.MassiveSulfide, 4)) {
      const zs: number[] = [];
      for (let z = 0; z <= w.topZ[c]; z++) if (w.rock[idx(c % NX, Math.floor(c / NX), z)] === Rock.MassiveSulfide) zs.push(z);
      const at = (z: number) => idx(c % NX, Math.floor(c / NX), z), lo = zs[0], hi = zs[zs.length - 1];
      if (lo > 0) { below++; if (w.rock[at(lo - 1)] === Rock.Volcanics) ok++; }
      cuBase += w.grade[0][at(lo)]; cuTop += w.grade[0][at(hi)]; pzBase += w.grade[2][at(lo)]; pzTop += w.grade[2][at(hi)];
    }
    expect(ok / below).toBeGreaterThan(.9);
    expect(cuBase).toBeGreaterThan(1.3 * cuTop);
    expect(pzTop).toBeGreaterThan(1.2 * pzBase);
    expect(w.alt.some((a) => a === Alt.Chloritic)).toBe(true);
  });

  it('le schiste noir trompe la polarisation provoquée, la gravimétrie le sépare de l’amas', () => {
    const shale = columns(Rock.CarbShale, 4, 20).filter((c) => !inLens.has(c)), all = [...w.topZ.keys()];
    const ip = surveyField(w, 'ip1'), grav = surveyField(w, 'grav');
    expect(mean(ip, shale)).toBeGreaterThan(mean(ip, all));
    expect(mean(grav, lens)).toBeGreaterThan(.4);
    expect(Math.abs(mean(grav, shale))).toBeLessThan(.2);
  });

  it('atelier : croiser les deux levés mène à l’amas, et la carotte est lue comme telle', () => {
    const a = ATELIERS.find((s) => s.id === 'a14')!;
    const g = generateWorld(a.seed, a.ctx, a.province), ip = surveyField(g, 'ip1'), grav = surveyField(g, 'grav');
    const rank = (f: Float32Array) => { const lo = Math.min(...f), hi = Math.max(...f); return f.map((v) => (v - lo) / (hi - lo)); };
    const i = rank(ip), v = rank(grav);
    let best = 0;
    for (let c = 0; c < i.length; c++) if (Math.min(i[c], v[c]) > Math.min(i[best], v[best])) best = c;
    const h = drillHole(g, 1, best % NX, Math.floor(best / NX), 40);
    expect(h.rock).toContain(Rock.MassiveSulfide);
    expect(readHole(g, h).trap.state).toBe('prouvé');
    expect(COMMODITIES[3].name).toBe('Argent');
  });

  it('code de classe', () => expect(parseClassCode(makeClassCode('vms', 1, 42))).toEqual({ province: 'vms', diff: 1, seed: 42 }));
});
