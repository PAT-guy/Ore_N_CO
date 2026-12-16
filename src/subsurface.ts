import { BX, BY, BZ, NBX, NBY, bidx, type BlockModel } from './blocks';
import type { Hole } from './drill';
import { NX, NY, NZ, type World } from './geology/engine';
import { blockColor } from './render';

type Point = [number, number, number];

/** Projection orthographique des blocs estimés et des trajectoires connues. */
export function drawSubsurface(canvas: HTMLCanvasElement, world: World, model: BlockModel, holes: Hole[], azimuth: number, elevation: number, ceiling: number, selectedHole = -1) {
  const ctx = canvas.getContext('2d')!;
  const scale = Math.min(canvas.width / 245, canvas.height / 220);
  const a = azimuth * Math.PI / 180, e = elevation * Math.PI / 180;
  const cos = Math.cos(a), sin = Math.sin(a), tilt = Math.sin(e), rise = Math.cos(e);
  const project = ([x, y, z]: Point) => {
    const u = x - NX / 2, v = y - NY / 2, h = z - NZ / 2;
    const depth = u * sin + v * cos;
    return [canvas.width / 2 + scale * (u * cos - v * sin), canvas.height / 2 + scale * (depth * tilt - h * rise), depth * rise + h * tilt];
  };
  const path = (points: Point[]) => {
    ctx.beginPath();
    points.forEach((point, i) => {
      const [x, y] = project(point);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
  };

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#75849c60';
  for (let line = 0; line < NX; line += 16) {
    path(Array.from({ length: 11 }, (_, n): Point => {
      const x = Math.min(NX - 1, n * 16);
      return [x, line, world.topZ[line * NX + x]];
    }));
    ctx.stroke();
  }
  for (let line = 0; line < NY; line += 16) {
    path(Array.from({ length: 11 }, (_, n): Point => {
      const y = Math.min(NY - 1, n * 16);
      return [line, y, world.topZ[y * NX + line]];
    }));
    ctx.stroke();
  }

  const faces: { points: Point[]; depth: number; color: string }[] = [];
  const visible = (i: number, j: number, k: number) => i >= 0 && i < NBX && j >= 0 && j < NBY && k < ceiling
    && model.cat[bidx(i, j, k)] > 0 && model.tonnes[bidx(i, j, k)] > 0;
  let count = 0;
  for (let k = 0; k < ceiling; k++) for (let j = 0; j < NBY; j++) for (let i = 0; i < NBX; i++) {
    if (!visible(i, j, k)) continue;
    count++;
    const color = blockColor(model, bidx(i, j, k));
    const x = i * BX, y = j * BY, z = k * BZ;
    const X = x + BX, Y = y + BY, Z = z + BZ;
    const addFace = (points: Point[], shade: number) => {
      const depth = points.reduce((sum, p) => sum + project(p)[2], 0) / points.length;
      faces.push({ points, depth, color: `rgb(${color.map((v) => Math.round(v * shade)).join(',')})` });
    };
    if (!visible(i, j, k + 1)) addFace([[x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z]], 1);
    const sx = sin >= 0 ? 1 : -1, sy = cos >= 0 ? 1 : -1;
    const fx = sx > 0 ? X : x, fy = sy > 0 ? Y : y;
    if (!visible(i + sx, j, k)) addFace([[fx, y, z], [fx, Y, z], [fx, Y, Z], [fx, y, Z]], 0.63);
    if (!visible(i, j + sy, k)) addFace([[x, fy, z], [X, fy, z], [X, fy, Z], [x, fy, Z]], 0.81);
  }
  faces.sort((a, b) => a.depth - b.depth);
  ctx.strokeStyle = '#11172260';
  for (const face of faces) {
    path(face.points);
    ctx.closePath();
    ctx.fillStyle = face.color;
    ctx.fill();
    ctx.stroke();
  }
  for (const h of holes) {
    ctx.strokeStyle = ctx.fillStyle = h.id === selectedHole ? '#fff' : '#f6d575';
    ctx.lineWidth = h.id === selectedHole ? 2 : 1;
    if (!h.px.length) continue;
    path(h.px.map((x, i): Point => [x, h.py[i], h.pz[i]]));
    ctx.stroke();
    const [x, y] = project([h.px[0], h.py[0], h.pz[0]]);
    ctx.fillRect(x - 2, y - 2, 4, 4);
    if (h.id === selectedHole) {
      ctx.font = 'bold 14px system-ui';
      ctx.fillText(`F${h.id}`, x + 7, y - 5);
    }
  }
  ctx.lineWidth = 1;
  return count;
}
