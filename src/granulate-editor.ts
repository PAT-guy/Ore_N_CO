import { renderGranulateDiagram } from './granulate-diagram';
import { granulateFlow } from './granulate-flow';
import {
  apertureOptions, defaultAperture, FACILITIES, isProcessFacility, processOutlets, readProcess,
  type ProcessOutlet, type SiteLayout,
} from './site-layout';

export function mountGranulateEditor(host: HTMLElement, readonly: boolean, onChange: (layout: SiteLayout) => void) {
  host.innerHTML = `
    <div class="row">
      <label>Trémie alimentée <select data-flow="hopper"></select></label>
      <label>Brut (t/h) <input data-flow="feed" type="number" min="0" max="500" step="1"></label>
    </div>
    <div class="row">
      <label>Machine <select data-flow="from"></select></label>
      <label data-aperture>Réglage <select data-flow="aperture"></select></label>
      <label>Sortie <select data-flow="outlet"></select></label>
      <label>Vers <select data-flow="to"></select></label>
      <button data-flow="connect">Relier la sortie</button>
      <button data-flow="disconnect">Débrancher</button>
    </div>
    <p data-flow="balance" role="status"></p>
    <div data-flow-map class="granulate-map"></div>
    <div data-flow="diagram" class="granulate-diagram" aria-label="Schéma du circuit de traitement"></div>
    <p class="hint">Prévision horaire à partir d’un brut type. Les résultats utilisent des classes simplifiées et les capacités des machines. Les raccordements du schéma décrivent le flux de matière dans l’atelier.</p>`;
  const select = (name: string) => host.querySelector<HTMLSelectElement>(`select[data-flow="${name}"]`)!;
  const from = select('from'), to = select('to'), hopper = select('hopper'), outlet = select('outlet'), aperture = select('aperture');
  const feed = host.querySelector<HTMLInputElement>('input')!;
  const connect = host.querySelector<HTMLButtonElement>('[data-flow="connect"]')!;
  const disconnect = host.querySelector<HTMLButtonElement>('[data-flow="disconnect"]')!;
  const balance = host.querySelector<HTMLElement>('[data-flow="balance"]')!;
  const diagram = host.querySelector<HTMLElement>('[data-flow="diagram"]')!;
  const labels = { product: 'Produit', passing: 'Passant', oversize: 'Refus' } as const;
  const tonnes = (value: number) => value.toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' t/h';
  let layout: SiteLayout;
  let config: ReturnType<typeof readProcess>;

  function options(field: HTMLSelectElement, values: [string, string][], placeholder?: string) {
    const current = field.value;
    field.replaceChildren(...(placeholder ? [new Option(placeholder, '')] : []),
      ...values.map(([value, name]) => new Option(name, value)));
    if (values.some(([value]) => value === current)) field.value = current;
  }
  const linkSelection = () => config.links.find(l => l.from === Number(from.value) && l.outlet === outlet.value);
  function showPorts() {
    const selected = layout.facilities.find(f => f.id === Number(from.value));
    const settings = selected ? apertureOptions(selected.kind) : [];
    options(aperture, settings.map(mm => [String(mm), `${mm.toLocaleString('fr-FR')} mm`]));
    if (selected && settings.length) {
      aperture.value = String(config.apertures[selected.id] ?? defaultAperture(selected.kind));
      aperture.closest('label')!.firstChild!.textContent = selected.kind === 'screen' ? 'Maille du tamis ' : 'Réglage de sortie ';
    }
    aperture.closest('label')!.hidden = !settings.length;
    const available = selected ? processOutlets(selected.kind) : [];
    options(outlet, available.map(port => [port, selected?.kind === 'wash'
      ? (port === 'passing' ? 'Fines ≤ 2 mm' : 'Granulats lavés') : labels[port]]));
    options(to, layout.facilities.filter(f => isProcessFacility(f.kind) && f.kind !== 'hopper' && f.id !== selected?.id)
      .map(f => [String(f.id), `${FACILITIES[f.kind].name} ${f.id}`]), 'Choisir');
    to.value = String(linkSelection()?.to ?? '');
    showActions();
  }
  function showActions() {
    connect.disabled = readonly || !from.value || !to.value || !outlet.value;
    disconnect.disabled = readonly || !linkSelection();
  }
  function render(next: SiteLayout) {
    layout = next;
    config = readProcess(layout.process, layout.facilities);
    const facilities = layout.facilities.filter(f => isProcessFacility(f.kind));
    const entry = (f: (typeof facilities)[number]): [string, string] => [String(f.id), `${FACILITIES[f.kind].name} ${f.id}`];
    options(from, facilities.filter(f => processOutlets(f.kind).length).map(entry), 'Choisir');
    options(hopper, facilities.filter(f => f.kind === 'hopper').map(entry), 'Choisir');
    hopper.value = config.hopper ? String(config.hopper) : '';
    feed.value = String(config.feed);
    showPorts();

    const flow = granulateFlow({ ...layout, process: config });
    const output = [...flow.sinks.values()].reduce((total, stream) => total + stream.tonnes, 0);
    balance.textContent = config.hopper
      ? `Brut ${tonnes(flow.feed)} · Reçu aux dépôts ${tonnes(output)} · En attente ${tonnes(flow.disconnected + flow.capacityHeld + flow.oversized + flow.inCircuit)}`
      : 'Place puis sélectionne une trémie pour alimenter le circuit.';
    const hold = [
      ['sorties non raccordées', flow.disconnected], ['machines saturées', flow.capacityHeld],
      ['blocs trop gros en entrée', flow.oversized], ['retours encore en circulation', flow.inCircuit],
    ] as const;
    for (const [label, mass] of hold) if (mass > .01) balance.textContent += ` · ${label} ${tonnes(mass)}`;

    renderGranulateDiagram(host.querySelector('[data-flow-map]')!, facilities, config.links, config.hopper);
    diagram.replaceChildren();
    for (const facility of facilities) {
      const card = document.createElement('article');
      const heading = document.createElement('strong');
      heading.textContent = entry(facility)[1];
      card.append(heading);
      const note = document.createElement('small');
      const product = flow.sinks.get(facility.id);
      const setting = config.apertures[facility.id] ?? defaultAperture(facility.kind);
      note.textContent = product
        ? `${tonnes(product.tonnes)} · tailles représentées de ${product.min.toLocaleString('fr-FR')} à ${product.max.toLocaleString('fr-FR')} mm`
        : `${tonnes(flow.inputs.get(facility.id) ?? 0)} en entrée` + (setting ? ` · réglage ${setting.toLocaleString('fr-FR')} mm` : '');
      card.append(note);
      for (const port of processOutlets(facility.kind)) {
        const row = document.createElement('div');
        const link = config.links.find(l => l.from === facility.id && l.outlet === port);
        const destination = facilities.find(f => f.id === link?.to);
        row.textContent = `${labels[port]} → ${destination ? entry(destination)[1] + ' · ' + tonnes(flow.edges.get(facility.id + '/' + port) ?? 0) : 'à raccorder'}`;
        card.append(row);
      }
      diagram.append(card);
    }
  }
  const save = () => onChange({ ...layout, process: config });
  for (const field of [hopper, feed, aperture]) field.disabled = readonly;
  hopper.onchange = () => { config.hopper = Number(hopper.value); save(); };
  feed.onchange = () => { config.feed = Math.min(500, Math.max(0, Number(feed.value))); save(); };
  aperture.onchange = () => { config.apertures[Number(from.value)] = Number(aperture.value); save(); };
  from.onchange = outlet.onchange = showPorts;
  to.onchange = showActions;
  connect.onclick = () => {
    const old = linkSelection();
    config.links = config.links.filter(l => l !== old);
    config.links.push({ from: Number(from.value), to: Number(to.value), outlet: outlet.value as ProcessOutlet });
    save();
  };
  disconnect.onclick = () => {
    const old = linkSelection();
    config.links = config.links.filter(l => l !== old);
    save();
  };
  return render;
}
