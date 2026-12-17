import { FACILITIES, type Facility, type ProcessLink } from './site-layout';

export function renderGranulateDiagram(host: HTMLElement, facilities: Facility[], links: ProcessLink[], hopper: number) {
  host.replaceChildren();
  if (!facilities.length) return;
  const levels = new Map<number, number>();
  const queue = [hopper || facilities[0].id];
  levels.set(queue[0], 0);
  for (let cursor = 0; cursor < queue.length; cursor++) {
    for (const link of links) if (link.from === queue[cursor] && !levels.has(link.to)) {
      levels.set(link.to, levels.get(link.from)! + 1);
      queue.push(link.to);
    }
  }
  const positions = new Map<number, { x: number; y: number }>();
  const rows = new Map<number, number>();
  for (const f of facilities) {
    const column = levels.get(f.id) ?? 0;
    const row = rows.get(column) ?? 0;
    rows.set(column, row + 1);
    positions.set(f.id, { x: 22 + column * 199, y: 30 + row * 64 });
  }
  function svg<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string | number>) {
    const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
    return element;
  }
  const width = Math.max(...[...positions.values()].map(point => point.x)) + 183;
  const height = Math.max(...[...positions.values()].map(point => point.y)) + 75;
  const drawing = svg('svg', { width, height, viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': 'Sens des flux entre les équipements' });
  for (const link of links) {
    const start = positions.get(link.from), end = positions.get(link.to);
    if (!start || !end) continue;
    const y = start.y + (link.outlet === 'oversize' ? 29 : 14);
    const color = link.outlet === 'oversize' ? '#e5ac5c' : '#81cfbd';
    const dest = end.y + 21;
    const forward = end.x > start.x;
    const x = start.x + 150, target = forward ? end.x : end.x + 150;
    const right = Math.max(x, target) + 22;
    const bend = Math.max(y, dest) + 35;
    const d = forward
      ? `M${x},${y} C${x + 25},${y} ${target - 25},${dest} ${target},${dest}`
      : `M${x},${y} H${right} V${bend} H${target + 10} V${dest} H${target}`;
    drawing.append(svg('path', { d, fill: 'none', stroke: color, 'stroke-width': 2 }));
    drawing.append(svg('path', { d: `M${target},${dest} l${forward ? -7 : 7},-4 v8 z`, fill: color }));
  }
  for (const f of facilities) {
    const { x, y } = positions.get(f.id)!;
    drawing.append(svg('rect', { x, y, width: 150, height: 42, rx: 5, fill: '#253740', stroke: '#62797c' }));
    const name = svg('text', { x: x + 8, y: y + 26, fill: '#edf2eb', 'font-size': 11 });
    name.textContent = FACILITIES[f.kind].name + ' ' + f.id;
    drawing.append(name);
  }
  host.append(drawing);
}
