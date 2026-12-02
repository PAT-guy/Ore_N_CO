/** File de priorité minimale sur des couples (clé, indice). */
class MinHeap {
  private k: number[] = [];
  private v: number[] = [];
  get size() { return this.k.length; }
  push(key: number, val: number) {
    let i = this.k.length;
    this.k.push(key); this.v.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.k[p] <= this.k[i]) break;
      [this.k[p], this.k[i]] = [this.k[i], this.k[p]];
      [this.v[p], this.v[i]] = [this.v[i], this.v[p]];
      i = p;
    }
  }
  pop(): number {
    const top = this.v[0];
    const lk = this.k.pop()!, lv = this.v.pop()!;
    if (this.k.length) {
      this.k[0] = lk; this.v[0] = lv;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < this.k.length && this.k[l] < this.k[m]) m = l;
        if (r < this.k.length && this.k[r] < this.k[m]) m = r;
        if (m === i) break;
        [this.k[m], this.k[i]] = [this.k[i], this.k[m]];
        [this.v[m], this.v[i]] = [this.v[i], this.v[m]];
        i = m;
      }
    }
    return top;
  }
}

export interface Hydro {
  /** relief sans dépression fermée */
  filled: Float32Array;
  /** indice de la cellule en aval, -1 pour les sorties du modèle */
  down: Int32Array;
  /** surface drainée en cellules, la cellule comprise */
  acc: Float32Array;
  /** cellules du plus haut au plus bas (ordre d'écoulement) */
  order: Int32Array;
}

/** Remplissage des dépressions par file de priorité (Barnes et al.), directions d'écoulement et accumulation. */
export function hydrology(h: Float32Array, nx: number, ny: number): Hydro {
  const n = nx * ny;
  const filled = new Float32Array(n);
  const down = new Int32Array(n).fill(-2);
  const heap = new MinHeap();
  const eps = 1e-4;
  for (let y = 0; y < ny; y++)
    for (let x = 0; x < nx; x++) {
      if (x === 0 || y === 0 || x === nx - 1 || y === ny - 1) {
        const i = y * nx + x;
        filled[i] = h[i];
        down[i] = -1;
        heap.push(h[i], i);
      }
    }
  while (heap.size) {
    const c = heap.pop();
    const cx = c % nx, cy = (c / nx) | 0;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const x = cx + dx, y = cy + dy;
        if (x < 0 || y < 0 || x >= nx || y >= ny) continue;
        const i = y * nx + x;
        if (down[i] !== -2) continue;
        filled[i] = Math.max(h[i], filled[c] + eps);
        down[i] = c;
        heap.push(filled[i], i);
      }
  }
  const order = Int32Array.from({ length: n }, (_, i) => i).sort((a, b) => filled[b] - filled[a]);
  const acc = new Float32Array(n).fill(1);
  for (const i of order) if (down[i] >= 0) acc[down[i]] += acc[i];
  return { filled, down, acc, order };
}
