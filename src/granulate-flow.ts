import { defaultAperture, isProcessEnd, readProcess, type ProcessOutlet, type SiteLayout } from './site-layout';

// Tailles représentatives de classes simplifiées, en mm. Les fractions restent massiques.
const FEED = [[6, .05], [15, .10], [35, .15], [65, .25], [100, .25], [160, .20]];
const sum = (material: number[][]) => material.reduce((total, [, tonnes]) => total + tonnes, 0);
const CAPACITY = {
  hopper: [100, 220, 400], crusher: [50, 120, 250], mill: [25, 65, 130],
  screen: [60, 150, 300], wash: [35, 90, 180],
} as const;

export function granulateFlow(layout: SiteLayout, feedOverride?: number, boost = { crushMult: 1, washMult: 1 }) {
  const config = readProcess(layout.process, layout.facilities);
  const facilities = new Map(layout.facilities.map(f => [f.id, f]));
  const feed = config.hopper ? (feedOverride ?? config.feed) : 0;
  let pending = new Map([[config.hopper, FEED.map(([mm, share]) => [mm, share * feed])]]);
  const inputs = new Map<number, number>(), processed = new Map<number, number>();
  const sinks = new Map<number, { tonnes: number; min: number; max: number; fractions: Record<string, number> }>();
  const edges = new Map<string, number>();
  let disconnected = 0, capacityHeld = 0, oversized = 0;
  const edgeKey = (id: number, outlet: ProcessOutlet) => id + '/' + outlet;
  // Les retours au broyeur partagent la capacité horaire des passages précédents.
  for (let pass = 0; pass < 48 && pending.size; pass++) {
    const next = new Map<number, number[][]>();
    function send(id: number, outlet: ProcessOutlet, stream: number[][]) {
      const tonnes = sum(stream);
      if (tonnes <= 0) return;
      const link = config.links.find(l => l.from === id && l.outlet === outlet);
      if (!link) { disconnected += tonnes; return; }
      const key = edgeKey(id, outlet);
      edges.set(key, (edges.get(key) ?? 0) + tonnes);
      const target = next.get(link.to) ?? [];
      // Fusionne par taille pour éviter que les retours ne multiplient les lots.
      for (const [mm, mass] of stream) {
        const bin = target.find(item => item[0] === mm);
        if (bin) bin[1] += mass;
        else target.push([mm, mass]);
      }
      next.set(link.to, target);
    }
    for (const [id, stream] of pending) {
      const f = facilities.get(id), incoming = sum(stream);
      if (!f || incoming <= 0) continue;
      inputs.set(id, (inputs.get(id) ?? 0) + incoming);
      if (isProcessEnd(f.kind)) {
        const old = sinks.get(id);
        const sizes = stream.filter(([, mass]) => mass > 0).map(([mm]) => mm);
        const fractions = old?.fractions ?? {};
        for (const [mm, mass] of stream) if (mass > 0) fractions[mm] = (fractions[mm] ?? 0) + mass;
        sinks.set(id, { fractions, tonnes: (old?.tonnes ?? 0) + incoming,
          min: Math.min(old?.min ?? Infinity, ...sizes), max: Math.max(old?.max ?? 0, ...sizes) });
        continue;
      }
      if (!Object.hasOwn(CAPACITY, f.kind)) continue;
      const limit = CAPACITY[f.kind as keyof typeof CAPACITY][f.size]
        * (f.kind === 'wash' ? boost.washMult : f.kind === 'hopper' ? 1 : boost.crushMult);
      const used = processed.get(id) ?? 0;
      const accepted = Math.min(incoming, Math.max(0, limit - used));
      capacityHeld += incoming - accepted;
      if (!accepted) continue;
      processed.set(id, used + accepted);
      const material = stream.map(([mm, mass]) => [mm, mass * accepted / incoming]);
      const cut = config.apertures[id] ?? defaultAperture(f.kind);
      if (f.kind === 'screen' || f.kind === 'wash') {
        const opening = f.kind === 'wash' ? 2 : cut;
        send(id, 'passing', material.filter(([mm]) => mm <= opening));
        send(id, 'oversize', material.filter(([mm]) => mm > opening));
      } else if (f.kind === 'mill' || f.kind === 'crusher') {
        const maxFeed = f.kind === 'mill' ? [32, 50, 80][f.size] : [100, 180, 280][f.size];
        const good = material.filter(([mm]) => mm <= maxFeed);
        oversized += accepted - sum(good);
        send(id, 'product', good.flatMap(([mm, mass]) => mm <= cut ? [[mm, mass]] :
          [[cut, mass * .45], [cut * .65, mass * .35], [cut * .25, mass * .20]]));
      } else {
        send(id, 'product', material);
      }
    }
    pending = next;
  }
  const inCircuit = [...pending.values()].reduce((total, stream) => total + sum(stream), 0);
  return { feed, inputs, processed, sinks, edges, disconnected, capacityHeld, oversized, inCircuit };
}
