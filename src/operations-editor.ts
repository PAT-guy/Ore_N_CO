import { GRANULATE_CONTRACTS, isContractId } from './granulate-contracts';
import { simulateQuarryCircuit } from './quarry-circuit';
import { mountGranulateEditor } from './granulate-editor';
import { depotCapacity, simulateQuarryShift, type QuarryShiftPlan, type QuarryShiftState } from './quarry-shift';
import { productionLines, simulateSiteShift, STOCK_CAPACITY, type SiteProduction } from './site-production';
import type { showOperations3d } from './operations3d';
import { FACILITIES, FACILITY_GROUPS, NETWORKS, MAX_WAYPOINTS, roadTonnes, readProcess, type SitePoint, type Link, type SiteLayout, type FacilityKind, type FacilitySize, type NetworkKind } from './site-layout';

export function mountSiteEditor(
  host: HTMLElement, view: ReturnType<typeof showOperations3d>, initial: SiteLayout, initialProduction: SiteProduction,
  initialQuarry: QuarryShiftState, quarryPlan: QuarryShiftPlan | undefined, readonly: boolean,
  onChange: (layout: SiteLayout, production: SiteProduction, projected: QuarryShiftState) => void,
) {
  let layout = initial;
  let production = initialProduction;
  let quarry = initialQuarry;
  let mode = '';
  let draft: Link | undefined;
  host.innerHTML = `
    <div class="row">
      <label>Équipement <select data-field="kind"></select></label>
      <label>Taille <select data-field="size"><option value="0">Petit</option><option value="1" selected>Moyen</option><option value="2">Grand</option></select></label>
      <button data-action="place">Placer</button>
      <label>Installation <select data-field="from"></select></label>
      <button data-action="inspect">Voir de près</button>
      <button data-action="move">Déplacer</button>
      <button data-action="remove">Retirer</button>
    </div>
    <div class="row">
      <label>Réseau <select data-field="network"></select></label>
      <label>Destination <select data-field="to"></select></label>
      <button data-action="link">Raccorder</button>
      <button data-action="route">Tracer / modifier</button>
      <button data-action="undoPoint" hidden>Annuler le point</button>
      <button data-action="submitRoute" hidden>Valider le tracé</button>
      <button data-action="cancelRoute" hidden>Annuler le tracé</button>
      <button data-action="unlink">Retirer la liaison</button>
    </div>
    <p data-facility-role></p>
    <p role="status">Plan d’implantation · choisis deux installations pour mesurer une liaison.</p>
    <p data-profile></p>
    <details data-granulate><summary>Circuit de granulats</summary><div data-granulate-editor></div></details>
    <details data-production>
      <summary>${quarryPlan ? 'Production prévisionnelle de la fosse' : 'Production d’essai'}</summary>
      <p>Relie un concasseur à un stock par convoyeur, puis le stock à une bascule par piste. ${quarryPlan
        ? 'Chaque poste suit l’ordre d’extraction du plan et distingue les stériles du brut valorisable en granulats. Le bilan couvre l’extraction, le concassage et la livraison au marché. Il s’agit d’une prévision hors investissements, fiscalité et fermeture.'
        : 'Le brut d’essai est fourni au départ. Chaque poste dure 8 h. L’essai utilise son propre stock.'}</p>
      <div class="row"><label>Chaîne <select data-line></select></label><button data-run>Simuler un poste</button></div>
      <div class="row" data-contract-row>
        <label>Commande <select data-contract></select></label>
        <span data-contract-progress></span>
      </div>
      <p data-estimate></p>
      <div data-stock-fractions></div>
      <p data-balance></p>
      <p data-result role="status"></p>
    </details>`;
  const field = (name: string) => host.querySelector<HTMLSelectElement>(`[data-field="${name}"]`)!;
  const message = (value: string) => { host.querySelector('[role=status]')!.textContent = value; };
  for (const category of FACILITY_GROUPS) {
    const group = document.createElement('optgroup');
    group.label = category;
    for (const [key, facility] of Object.entries(FACILITIES)) {
      if (facility.group === category) group.append(new Option(facility.name, key));
    }
    field('kind').append(group);
  }
  for (const [key, name] of Object.entries(NETWORKS)) field('network').add(new Option(name, key));
  const buttons = Array.from(host.querySelectorAll<HTMLButtonElement>('button'));
  function selection(): Link {
    return { kind: field('network').value as NetworkKind,
      from: Number(field('from').value), to: Number(field('to').value) };
  }
  const matches = (a: Link, b: Link) =>
    a.kind === b.kind && [a.from, a.to].includes(b.from) && [a.from, a.to].includes(b.to);
  function withLink(link: Link): SiteLayout {
    return { ...layout, links: [...layout.links.filter(other => !matches(link, other)), link] };
  }
  function showProfile(link: Link | undefined) {
    const profile = link && view.linkProfile(layout, link);
    const display = host.querySelector<HTMLElement>('[data-profile]')!;
    if (!profile || !link) { display.textContent = ''; return; }
    const format = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
    const text = `${NETWORKS[link.kind]} · ${format(profile.length)} m · pente maximale échantillonnée ${format(profile.slope * 100)} %`;
    display.textContent = link.kind !== 'road' ? text
      : profile.slope > .15 ? text + ' · Pente supérieure à 15 % dans le modèle de transport. Débit non estimé.'
      : text + ` · ${profile.rotations} rotations · ${format(roadTonnes(profile))} t par poste de 8 h (1 camion de 15 t, 15 km/h sur le plat, 4 min d’arrêt par cycle)`;
  }
  const lineSelect = host.querySelector<HTMLSelectElement>('[data-line]')!;
  const run = host.querySelector<HTMLButtonElement>('[data-run]')!;
  const formatT = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 2 }) + ' t';
  const circuitStocks = host.querySelector<HTMLElement>('[data-stock-fractions]')!;
  const instructions = host.querySelector<HTMLElement>('[data-production] > p')!;
  const basicInstructions = instructions.textContent;
  const eur = (n: number) => n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
  const contractField = host.querySelector<HTMLSelectElement>('[data-contract]')!;
  const contractStatus = host.querySelector<HTMLElement>('[data-contract-progress]')!;
  contractField.disabled = readonly;
  contractField.onchange = () => {
    const id = contractField.value;
    quarry = { ...quarry, contract: isContractId(id) ? id : undefined };
    onChange(layout, production, quarry);
    renderProduction();
  };
  function renderProduction() {
    const circuitPlan = layout.process?.hopper ? quarryPlan : undefined;
    lineSelect.closest('label')!.hidden = Boolean(circuitPlan);
    host.querySelector<HTMLElement>('[data-contract-row]')!.hidden = !circuitPlan;
    instructions.textContent = circuitPlan
      ? 'Les sorties du circuit alimentent les dépôts pendant un poste de 8 h. Relie un stock ou un silo à une bascule par piste pour l’expédier. Une piste par dépôt est retenue pour le calcul.'
      : basicInstructions;
    circuitStocks.replaceChildren();
    if (circuitPlan) {
      contractField.replaceChildren(new Option('Marché libre', ''));
      for (const [id, order] of Object.entries(GRANULATE_CONTRACTS)) {
        const done = isContractId(id) && (quarry.contractProgress?.[id] ?? 0) >= order.tonnes - 1e-6;
        contractField.add(new Option(`${order.min}/${order.max} mm · ${order.client}${done ? ' (livrée)' : ''}`, id));
      }
      contractField.value = quarry.contract ?? '';
      const activeId = quarry.contract;
      const contract = activeId ? GRANULATE_CONTRACTS[activeId] : undefined;
      const shipping = new Map<number, number>();
      const depots = layout.facilities.filter(f => depotCapacity(f.kind, f.size));
      const ids = new Map(layout.facilities.map(f => [f.id, f]));
      for (const l of layout.links.filter(link => link.kind === 'road')) {
        const endpoints = [ids.get(l.from), ids.get(l.to)];
        const depot = endpoints.find(f => f?.kind === 'stock' || f?.kind === 'silos');
        if (!depot || !endpoints.some(f => f?.kind === 'scale')) continue;
        const profile = view.linkProfile(layout, l);
        const capacity = profile ? roadTonnes(profile) : 0;
        shipping.set(depot.id, Math.max(shipping.get(depot.id) ?? 0, capacity));
      }
      const result = simulateQuarryCircuit(quarry, layout, circuitPlan, shipping);
      if (contract && activeId) {
        const delivered = quarry.contractProgress?.[activeId] ?? 0;
        const upcoming = result.next.contractProgress?.[activeId] ?? delivered;
        const missing = Math.max(0, contract.tonnes - delivered);
        contractStatus.textContent = `${eur(contract.price)}/t · ${formatT(delivered)} sur ${formatT(contract.tonnes)} livrées · `
          + (missing <= 1e-6 ? 'Commande livrée.' : `Reste ${formatT(missing)} · Prochain poste ${formatT(upcoming - delivered)}`);
      } else contractStatus.textContent = 'Vente au prix de référence des granulats.';
      const movement = `${formatT(result.processed)} traitées · ${formatT(result.waste)} de stériles de découverture · ${formatT(result.shipped)} expédiées`;
      const finance = `Recettes ${eur(result.revenue)} · Coûts ${eur(result.costs)} · Solde ${eur(result.revenue - result.costs)}`;
      host.querySelector('[data-estimate]')!.textContent = 'Prochain poste · ' + movement + ' · ' + finance
        + (result.inputLimit === 0 ? ' · Alimentation bloquée. Vérifie le circuit et la place dans les dépôts.' : '');
      host.querySelector('[data-balance]')!.textContent =
        `Postes simulés ${quarry.shifts} · Total expédié ${formatT(quarry.dispatched)} · Solde cumulé ${eur(quarry.revenue - quarry.costs)}`;
      for (const depot of depots) {
        const { id } = depot;
        const card = document.createElement('p');
        const produced = (result.flow.sinks.get(id)?.tonnes ?? 0) * 8;
        const bins = Object.entries(result.next.fractions?.[id] ?? {})
          .filter(([, mass]) => mass >= .001).sort(([a], [b]) => Number(a) - Number(b));
        const classes = bins.map(([mm, mass]) => `${Number(mm).toLocaleString('fr-FR')} mm · ${formatT(mass)}`).join(' / ');
        card.textContent = `${FACILITIES[depot.kind].name} ${id} · ${formatT(quarry.stocks[id] ?? 0)} → ${formatT(result.next.stocks[id] ?? 0)} en stock sur ${formatT(depotCapacity(depot.kind, depot.size))} · Entrée ${formatT(produced)} · Expédition ${formatT(result.deliveries.get(id) ?? 0)}`
          + (classes ? ' · Classes en fin de poste ' + classes : '')
          + (contract && depot.kind !== 'waste' && result.compatible.has(id) ? (result.compatible.get(id) ? ' · Conforme à la commande.' : ' · Calibre hors commande ou stock non classé.') : '')
          + (depot.kind !== 'waste' && !shipping.get(id) ? ' · Aucune piste praticable vers une bascule.' : '');
        circuitStocks.append(card);
      }
      run.disabled = readonly || Boolean(draft) || !(result.processed || result.shipped || result.waste);
      run.onclick = () => {
        if (run.disabled) return;
        quarry = result.next;
        onChange(layout, production, quarry);
        host.querySelector('[data-result]')!.textContent = `Poste ${quarry.shifts} · ${movement} · ${finance}`;
        renderProduction();
      };
      return;
    }
    const previous = lineSelect.value;
    const lines = productionLines(layout);
    lineSelect.replaceChildren(new Option('Choisir', ''));
    const key = (line: (typeof lines)[number]) => [line.crusher.id, line.stock.id, line.scale.id].join('/');
    for (const line of lines) lineSelect.add(new Option(
      `Concasseur ${line.crusher.id} → Stock ${line.stock.id} → Bascule ${line.scale.id}`, key(line)));
    if (lines.some(line => key(line) === previous)) lineSelect.value = previous;
    else if (lines.length === 1) lineSelect.selectedIndex = 1;
    const line = lines.find(line => key(line) === lineSelect.value);
    const profile = line && view.linkProfile(layout, line.road);
    const capacity = profile ? roadTonnes(profile) : 0;
    const projected = line && quarryPlan ? simulateQuarryShift(quarry, line, capacity, quarryPlan) : undefined;
    const shift = projected ?? (line && simulateSiteShift(production, line, capacity));
    const active = quarryPlan ? quarry : production;
    const finance = projected ? ` · ${formatT(projected.waste)} de stériles · Recettes ${eur(projected.revenue)} · Coûts ${eur(projected.costs)} · Solde ${eur(projected.revenue - projected.costs)}` : '';
    host.querySelector('[data-estimate]')!.textContent = shift && line
      ? `Prochain poste · ${formatT(shift.processed)} concassées · ${formatT(shift.shipped)} expédiées · ${formatT(shift.stockEnd)} en stock sur ${formatT(STOCK_CAPACITY[line.stock.size])} · Limite du concassage — ${shift.limiting.toLowerCase()}`
        + (capacity === 0 ? ' · Piste hors limite du modèle de transport.' : '') + finance
      : 'Choisis ou raccorde une chaîne complète.';
    const stocks = layout.facilities.filter(f => f.kind === 'stock')
      .map(f => `stock ${f.id} : ${formatT(active.stocks[f.id] ?? 0)}`);
    host.querySelector('[data-balance]')!.textContent =
      `Postes simulés ${active.shifts} · Total expédié ${formatT(active.dispatched)}`
      + (quarryPlan ? ` · Solde cumulé ${eur(quarry.revenue - quarry.costs)}` : ` · Brut d’essai disponible ${formatT(active.raw)}`)
      + (stocks.length ? ' · ' + stocks.join(' · ') : '');
    run.disabled = readonly || Boolean(draft) || !shift || (shift.processed === 0 && shift.shipped === 0 && !projected?.waste);
    run.onclick = () => {
      if (!shift || run.disabled) return;
      if (projected) quarry = projected.next;
      else production = shift.next;
      onChange(layout, production, quarry);
      host.querySelector('[data-result]')!.textContent =
        `Poste ${shift.next.shifts} · ${formatT(shift.processed)} concassées · ${formatT(shift.shipped)} expédiées` + finance;
      renderProduction();
    };
  }
  lineSelect.onchange = renderProduction;
  const renderGranulate = mountGranulateEditor(host.querySelector('[data-granulate-editor]')!, readonly, save);
  function render() {
    for (const name of ['from', 'to']) {
      const select = field(name), previous = select.value;
      select.replaceChildren(new Option('Choisir', ''));
      for (const f of layout.facilities) select.add(new Option(`${FACILITIES[f.kind].name} ${f.id}`, String(f.id)));
      if (Array.from(select.options).some(option => option.value === previous)) select.value = previous;
    }
    const equipment = FACILITIES[field('kind').value as FacilityKind];
    host.querySelector('[data-facility-role]')!.textContent = equipment.role;
    const selected = Number(field('from').value);
    const link = selection();
    const existing = layout.links.find(other => matches(link, other));
    for (const button of buttons) {
      const action = button.dataset.action;
      button.hidden = ['submitRoute', 'undoPoint', 'cancelRoute'].includes(action ?? '') && !draft;
      if (action === 'inspect') { button.disabled = !selected; continue; }
      if (action === 'undoPoint') { button.disabled = !draft?.via?.length; continue; }
      if (action === 'submitRoute' || action === 'cancelRoute') { button.disabled = !draft; continue; }
      button.disabled = readonly || (action !== 'place' && !selected)
        || ((action === 'link' || action === 'unlink' || action === 'route') && (!field('to').value || field('to').value === field('from').value));
    }
    view.renderLayout(draft ? withLink(draft) : layout, selected, draft);
    showProfile(draft ?? existing);
    renderProduction();
    renderGranulate(layout);
  }
  function save(next: SiteLayout) {
    layout = next.process ? { ...next, process: readProcess(next.process, next.facilities) } : next;
    onChange(layout, production, quarry);
    render();
  }
  for (const select of Array.from(host.querySelectorAll<HTMLSelectElement>('select[data-field]'))) select.onchange = () => { mode = ''; draft = undefined; render(); };
  for (const button of buttons) button.onclick = () => {
    if (button.dataset.action === 'inspect') {
      const installation = layout.facilities.find(f => f.id === Number(field('from').value));
      if (installation) view.inspect(installation);
      return;
    }
    mode = '';
    const link = selection();
    const { from } = link;
    const action = button.dataset.action;
    if (action === 'undoPoint' && draft) {
      draft.via?.pop();
      render();
      return;
    }
    if (action === 'cancelRoute') {
      draft = undefined;
      message('Tracé annulé.');
      render();
      return;
    }
    if (action === 'submitRoute' && draft) {
      const next = withLink(draft);
      if (next.links.length > 200) return message('Le plan a atteint sa limite de 200 liaisons.');
      draft = undefined;
      save(next);
      message('Tracé enregistré.');
      return;
    }
    draft = undefined;
    if (action === 'route') {
      const existing = layout.links.find(other => matches(link, other));
      const via = [...(existing?.via ?? [])];
      if (existing && existing.from !== link.from) via.reverse();
      draft = { ...link, via };
      render();
      message('Clique sur le terrain pour ajouter les points dans l’ordre du trajet. Valide avant de simuler un poste.');
    } else if (action === 'move' || action === 'place') {
      render();
      mode = action;
      message('Clique sur le terrain pour choisir l’emplacement.');
    } else if (action === 'remove') {
      if (production.stocks[from] > 0 || quarry.stocks[from] > 0) return message('Expédie le contenu du stock avant de le retirer.');
      save({ ...layout, facilities: layout.facilities.filter(f => f.id !== from),
        links: layout.links.filter(l => l.from !== from && l.to !== from) });
      message('Installation et raccordements retirés du plan.');
    } else {
      const links = layout.links.filter(other => !matches(link, other));
      if (action === 'link') {
        if (links.length >= 200) return message('Le plan a atteint sa limite de 200 liaisons.');
        links.push(layout.links.find(other => matches(link, other)) ?? link);
      }
      save({ ...layout, links });
      message(action === 'link' ? 'Liaison enregistrée.' : 'Liaison retirée.');
    }
  };
  let start: { x: number; y: number } | undefined;
  const down = (e: PointerEvent) => { start = e.button === 0 ? { x: e.clientX, y: e.clientY } : undefined; };
  const up = (e: PointerEvent) => {
    if ((!mode && !draft) || !start || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 5) return;
    start = undefined;
    if (mode === 'place' && layout.facilities.length >= 100) return message('Le plan a atteint sa limite de 100 installations.');
    const point = view.groundPoint(e);
    if (!point) return message('Choisis un point à l’intérieur de la concession.');
    if (draft) {
      const via: SitePoint[] = draft.via ?? [];
      if (via.length >= MAX_WAYPOINTS) return message('Limite de 24 points intermédiaires.');
      draft.via = [...via, { x: point.x, z: point.z }];
      render();
      message(`${draft.via.length} point(s) intermédiaire(s) · valide pour enregistrer.`);
      return;
    }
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
