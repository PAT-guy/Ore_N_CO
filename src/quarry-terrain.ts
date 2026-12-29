import { CELL_M, NX, NY } from './geology/engine';

export function quarryTerrain(topZ: Uint8Array) {
  const natural = (x: number, y: number) => {
    const a = Math.min(NX - 1, Math.max(0, x));
    const b = Math.min(NY - 1, Math.max(0, y));
    return (topZ[b * NX + a] + 1) * CELL_M;
  };
  const corner = (x: number, y: number) =>
    (natural(x, y) + natural(x - 1, y) + natural(x, y - 1) + natural(x - 1, y - 1)) / 4;
  const height = (x: number, z: number) => {
    const i = Math.floor(x / CELL_M), j = Math.floor(z / CELL_M);
    const a = x / CELL_M - i, b = z / CELL_M - j;
    const west = corner(i, j + 1), east = corner(i + 1, j);
    return a + b <= 1
      ? corner(i, j) * (1 - a - b) + west * b + east * a
      : corner(i + 1, j + 1) * (a + b - 1) + west * (1 - a) + east * (1 - b);
  };
  return { natural, corner, height };
}
