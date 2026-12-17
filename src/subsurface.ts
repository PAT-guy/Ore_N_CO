import { BX, BY, BZ, NBX, NBY, bidx, type BlockModel } from './blocks';
import type { Hole } from './drill';
import type { Trace } from './interp';
import { CELL_M, NX, NY, NZ, type World } from './geology/engine';
import { ROCK_INFO } from './geology/rocks';
import { blockColor, colormap, uncertaintyColor } from './render';

export type VolumeColor = 'margin' | 'uncertainty' | 'rock' | number;
type Point = [number, number, number];

export const ISOMETRIC_AZIMUTH = 45;
export const ISOMETRIC_ELEVATION = Math.atan(1 / Math.sqrt(2)) * 180 / Math.PI;

export interface VolumeOptions {
  azimuth: number;
  elevation: number;
  zoom: number;
  exaggeration: number;
  opacity: number;
  // Limites supérieures exprimées en lignes et niveaux de blocs.
  ceiling: number;
  cut: number;
  color: VolumeColor;
  selectedHole: number;
  traces: readonly Trace[];
}

export function makeVolumeProjection(azimuth: number, elevation: number, exaggeration: number) {
  const a = azimuth * Math.PI / 180, e = elevation * Math.PI / 180;
  const cos = Math.cos(a), sin = Math.sin(a), tilt = Math.sin(e), rise = Math.cos(e);
  return ([x, y, z]: Point): Point => {
    const depth = x * sin + y * cos;
    const height = z * exaggeration;
    return [x * cos - y * sin, depth * tilt - height * rise, depth * rise + height * tilt];
  };
}

/** Projection orthographique des blocs estimés et des trajectoires connues. */
export function drawSubsurface(canvas: HTMLCanvasElement, world: World, model: BlockModel | null, holes: Hole[], options: VolumeOptions) {
  const { azimuth, elevation, zoom, exaggeration, opacity, ceiling, cut, color, selectedHole } = options;
  const ctx = canvas.getContext('2d')!;
  const scale = Math.min(canvas.width / 245, canvas.height / (195 + NZ * exaggeration * 0.6)) * zoom;
  const a = azimuth * Math.PI / 180;
  const sx = Math.sin(a) >= 0 ? 1 : -1, sy = Math.cos(a) >= 0 ? 1 : -1;
  const transform = makeVolumeProjection(azimuth, elevation, exaggeration);
  const project = ([x, y, z]: Point): Point => {
    const [u, v, d] = transform([x - NX / 2, y - NY / 2, z - NZ / 2]);
    return [canvas.width / 2 + scale * u, canvas.height / 2 + scale * v, d];
  };
  const path = (points: Point[]) => {
    ctx.beginPath();
    points.forEach((point, i) => {
      const [x, y] = project(point);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
  };
  const rgba = (rgb: number[], shade = 1, alpha = 1) =>
    `rgba(${rgb.map((v) => Math.round(v * shade)).join(',')},${alpha})`;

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

  type Face = { points: Point[]; depth: number; color: string };
  const faces: Face[] = [];
  let count = 0;
  if (model && color !== 'rock') {
    const visible = (i: number, j: number, k: number) => {
      if (i < 0 || i >= NBX || j < 0 || j >= cut || k >= ceiling) return false;
      const b = bidx(i, j, k);
      return model.tonnes[b] > 0 && (color === 'uncertainty' ? model.hasEstimate[b] > 0 : model.cat[b] > 0);
    };
    for (let k = 0; k < ceiling; k++) for (let j = 0; j < cut; j++) for (let i = 0; i < NBX; i++) {
      if (!visible(i, j, k)) continue;
      count++;
      const b = bidx(i, j, k);
      const rgb = color === 'uncertainty' ? uncertaintyColor(model.relVar[b]) :
        typeof color === 'number' ? colormap(model.grade[color][b]) : blockColor(model, b);
      const x = i * BX, y = j * BY, z = k * BZ;
      const X = x + BX, Y = y + BY, Z = z + BZ;
      const addFace = (points: Point[], shade: number) => {
        const [p, , q] = points;
        const depth = project([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2])[2];
        faces.push({ points, depth, color: rgba(rgb, shade, opacity) });
      };
      if (!visible(i, j, k + 1)) addFace([[x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z]], 1);
      const fx = sx > 0 ? X : x, fy = sy > 0 ? Y : y;
      if (!visible(i + sx, j, k)) addFace([[fx, y, z], [fx, Y, z], [fx, Y, Z], [fx, y, Z]], 0.68);
      if (!visible(i, j + sy, k)) addFace([[x, fy, z], [X, fy, z], [X, fy, Z], [x, fy, Z]], 0.83);
    }
    faces.sort((left, right) => left.depth - right.depth);
    ctx.strokeStyle = rgba([17, 23, 34], 1, opacity * 0.5);
    for (const face of faces) {
      path(face.points);
      ctx.closePath();
      ctx.fillStyle = face.color;
      ctx.fill();
      ctx.stroke();
    }
  }

  if (cut < NBY) {
    const y = cut * BY;
    ctx.strokeStyle = '#83baff';
    ctx.setLineDash([6, 4]);
    path([[0, y, 0], [NX, y, 0], [NX, y, ceiling * BZ], [0, y, ceiling * BZ], [0, y, 0]]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  for (const trace of options.traces) {
    ctx.strokeStyle = trace.kind === 'faille' ? '#ff826b' : '#f2f4f8';
    ctx.lineWidth = 2;
    ctx.setLineDash(trace.kind === 'faille' ? [8, 4] : []);
    path(trace.pts.map(({ x, y }): Point => trace.view === 'map'
      ? [x + 0.5, y + 0.5, world.topZ[y * NX + x]]
      : [x + 0.5, trace.line + 0.5, NZ - y - 0.5]));
    ctx.stroke();
  }
  ctx.setLineDash([]);

  for (const h of holes) {
    if (!h.px.length) continue;
    const points = h.px.map((x, i): Point => [x, h.py[i], h.pz[i]]);
    const highlighted = h.id === selectedHole;
    ctx.strokeStyle = highlighted ? '#fff' : '#f6d575';
    ctx.lineWidth = highlighted ? 3 : 1;
    path(points);
    ctx.stroke();
    if (color === 'rock') {
      ctx.lineWidth = 3;
      for (let i = 1; i < points.length; i++) {
        ctx.strokeStyle = rgba(ROCK_INFO[h.rock[i - 1]].color);
        path([points[i - 1], points[i]]);
        ctx.stroke();
      }
    }
    const [x, y] = project(points[0]);
    ctx.fillStyle = highlighted ? '#fff' : '#f6d575';
    ctx.fillRect(x - 2, y - 2, 4, 4);
    if (highlighted) {
      ctx.font = 'bold 14px system-ui';
      ctx.fillText(`F${h.id}`, x + 7, y - 5);
    }
  }
  ctx.lineWidth = 1;
  ctx.font = '12px system-ui';
  ctx.strokeStyle = ctx.fillStyle = '#e6eaf0';
  // La barre représente une distance horizontale dans l’espace de la projection.
  const length = 200 / CELL_M * scale;
  ctx.strokeRect(16, canvas.height - 21, length, 4);
  ctx.fillRect(16, canvas.height - 21, length / 2, 4);
  ctx.fillText('200 m', 22 + length, canvas.height - 15);
  const originX = canvas.width - 44, originY = 48;
  const arrows: { label: string; direction: Point; color: string }[] = [
    { label: 'E', direction: [23, 0, 0], color: '#f3bb76' },
    { label: 'N', direction: [0, -23, 0], color: '#83baff' },
    { label: 'Z', direction: [0, 0, 23 / exaggeration], color: '#e6eaf0' },
  ];
  for (const arrow of arrows) {
    const [dx, dy] = transform(arrow.direction);
    ctx.strokeStyle = ctx.fillStyle = arrow.color;
    ctx.beginPath();
    ctx.moveTo(originX, originY);
    ctx.lineTo(originX + dx, originY + dy);
    ctx.stroke();
    ctx.fillText(arrow.label, originX + dx + 3, originY + dy - 2);
  }
  return count;
}
