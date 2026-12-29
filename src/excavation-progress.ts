import { BLOCK_DENSITY, BX, BY, BZ, NBX, NBY, bidx } from './blocks';
import { CELL_M, NX, NY } from './geology/engine';

/** Transforme les tonnes retirées en cotes de décapage horizontales par cellule. */
export function excavationProgress(topZ: Uint8Array, removed: Readonly<Record<number, number>>) {
  const floors = new Map<number, number>();
  const columns = new Set<number>();
  for (const [id, tonnes] of Object.entries(removed)) {
    if (tonnes > 0) columns.add(Number(id) % (NBX * NBY));
  }
  for (const column of columns) {
    const x0 = (column % NBX) * BX, y0 = Math.floor(column / NBX) * BY;
    const cells = [];
    for (let y = y0; y < Math.min(y0 + BY, NY); y++) {
      for (let x = x0; x < Math.min(x0 + BX, NX); x++) cells.push(y * NX + x);
    }
    const top = Math.max(...cells.map(cell => topZ[cell]));
    for (let k = Math.floor(top / BZ); k >= 0; k--) {
      let mass = removed[bidx(x0 / BX, y0 / BY, k)] ?? 0;
      if (mass <= 0) break;
      let complete = true;
      for (let z = Math.min(top, (k + 1) * BZ - 1); z >= k * BZ; z--) {
        const solid = cells.filter(cell => topZ[cell] >= z);
        const layer = solid.length * CELL_M ** 3 * BLOCK_DENSITY;
        if (!layer) continue;
        const ratio = Math.min(1, mass / layer);
        if (ratio <= 0) { complete = false; break; }
        for (const cell of solid) floors.set(cell, (z + 1 - ratio) * CELL_M);
        if (ratio < 1) { complete = false; break; }
        mass -= layer;
      }
      if (!complete) break;
    }
  }
  return floors;
}
