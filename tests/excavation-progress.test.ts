import { expect, it } from 'vitest';
import { BLOCK_DENSITY, BX, BY, bidx } from '../src/blocks';
import { excavationProgress } from '../src/excavation-progress';
import { CELL_M, NX, NY } from '../src/geology/engine';

const surface = new Uint8Array(NX * NY).fill(5);
const upper = bidx(0, 0, 2), lower = bidx(0, 0, 1);
const layer = BX * BY * CELL_M ** 3 * BLOCK_DENSITY;

it('traduit une extraction partielle en hauteur sans retirer tout le gradin', () => {
  const floors = excavationProgress(surface, { [upper]: layer / 2 });
  expect(floors.size).toBe(BX * BY);
  expect(floors.get(0)).toBe(55);
  expect(floors.has(BX)).toBe(false);
});

it('n’affiche un niveau profond qu’après les niveaux qui le recouvrent', () => {
  expect(excavationProgress(surface, { [lower]: layer }).size).toBe(0);
  expect(excavationProgress(surface, { [upper]: layer, [lower]: layer }).get(0)).toBe(50);
  expect(excavationProgress(surface, { [upper]: 2 * layer, [lower]: layer }).get(0)).toBe(30);
});
