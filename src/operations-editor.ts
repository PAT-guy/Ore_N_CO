import type { showOperations3d } from './operations3d';
import { FACILITIES, NETWORKS, type SiteLayout, type FacilityKind, type FacilitySize, type NetworkKind } from './site-layout';

export function mountSiteEditor(
  host: HTMLElement, view: ReturnType<typeof showOperations3d>, initial: SiteLayout, readonly: boolean,
  onChange: (layout: SiteLayout) => void,
) {
  let layout = initial;
  let mode = '';
  host.innerHTML = `
    <div class="row">
      <label>Équipement <select data-field="kind"></select></label>
      <label>Taille <select data-field="size"><option value="0">Petit</option><option value="1" selected>Moyen</option><option value="2">Grand</option></select></label>
      <button data-action="place">Placer</button>
      <label>Installation <select data-field="from"></select></label>
      <button data-action="move">Déplacer</button>
      <button data-action="remove">Retirer</button>
    </div>
    <div class="row">
      <label>Réseau <select data-field="network"></select></label>
      <label>Destination <select data-field="to"></select></label>
      <button data-action="link">Raccorder</button>
      <button data-action="unlink">Retirer la liaison</button>
    </div>
    <p role="status">Plan d’implantation · capacités et coûts à l’étude.</p>`;
  const field = (name: string) => host.querySelector<HTMLSelectElement>(`[data-field="${name}"]`)!;
  const message = (value: string) => { host.querySelector('p')!.textContent = value; };
  for (const [key, f] of Object.entries(FACILITIES)) field('kind').add(new Option(f.name, key));
  for (const [key, name] of Object.entries(NETWORKS)) field('network').add(new Option(name, key));
  const buttons = Array.from(host.querySelectorAll<HTMLButtonElement>('button'));
  function render() {
    for (const name of ['from', 'to']) {
      const select = field(name), previous = select.value;
      select.replaceChildren(new Option('Choisir', ''));
      for (const f of layout.facilities) select.add(new Option(`${FACILITIES[f.kind].name} ${f.id}`, String(f.id)));
      if (Array.from(select.options).some(option => option.value === previous)) select.value = previous;
    }
    const selected = Number(field('from').value);
    for (const button of buttons) {
      const action = button.dataset.action;
      button.disabled = readonly || (action !== 'place' && !selected)
        || ((action === 'link' || action === 'unlink') && (!field('to').value || field('to').value === field('from').value));
    }
    view.renderLayout(layout, selected);
  }
  function save(next: SiteLayout) { layout = next; onChange(layout); render(); }
  for (const select of Array.from(host.querySelectorAll('select'))) select.onchange = () => { mode = ''; render(); };
  for (const button of buttons) button.onclick = () => {
    mode = '';
    const from = Number(field('from').value), to = Number(field('to').value);
    const kind = field('network').value as NetworkKind;
    const action = button.dataset.action;
    if (action === 'move' || action === 'place') {
      mode = action;
      message('Clique sur le terrain pour choisir l’emplacement.');
    } else if (action === 'remove') {
      save({ facilities: layout.facilities.filter(f => f.id !== from),
        links: layout.links.filter(l => l.from !== from && l.to !== from) });
      message('Installation et raccordements retirés du plan.');
    } else {
      const links = layout.links.filter(l => l.kind !== kind || ![l.from, l.to].includes(from) || ![l.from, l.to].includes(to));
      if (action === 'link') {
        if (links.length >= 200) return message('Le plan a atteint sa limite de 200 liaisons.');
        links.push({ kind, from, to });
      }
      save({ ...layout, links });
      message(action === 'link' ? 'Liaison enregistrée.' : 'Liaison retirée.');
    }
  };
  let start: { x: number; y: number } | undefined;
  const down = (e: PointerEvent) => { start = e.button === 0 ? { x: e.clientX, y: e.clientY } : undefined; };
  const up = (e: PointerEvent) => {
    if (!mode || !start || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 5) return;
    if (mode === 'place' && layout.facilities.length >= 100) return message('Le plan a atteint sa limite de 100 installations.');
    const point = view.groundPoint(e);
    if (!point) return message('Choisis un point à l’intérieur de la concession.');
    const old = mode === 'move' ? layout.facilities.find(f => f.id === Number(field('from').value)) : undefined;
    let id = 1;
    while (layout.facilities.some(f => f.id === id)) id++;
    const facility = { id, kind: field('kind').value as FacilityKind, size: Number(field('size').value) as FacilitySize,
      ...old, x: point.x, z: point.z };
    const error = view.placementError(facility, layout);
    if (error) return message(error);
    const facilities = old ? layout.facilities.map(f => f.id === old.id ? facility : f) : [...layout.facilities, facility];
    save({ ...layout, facilities });
    field('from').value = String(facility.id);
    render();
    message(old ? 'Installation déplacée. Les liaisons suivent son nouvel emplacement.' : 'Installation ajoutée au plan.');
    mode = '';
  };
  view.canvas.addEventListener('pointerdown', down);
  view.canvas.addEventListener('pointerup', up);
  render();
  return () => {
    view.canvas.removeEventListener('pointerdown', down);
    view.canvas.removeEventListener('pointerup', up);
    host.replaceChildren();
  };
}
