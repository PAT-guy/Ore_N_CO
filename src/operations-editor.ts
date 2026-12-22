import { equipmentPrice, MOVE_RATE, networkCost, quarryShipping, recordOperatingTicket, RESTORE_COST, SERVICE_COST, SERVICE_INTERVAL, TRUCK_MAX, TRUCK_SHIFT_COST, WASTE_REUSE, type OperatingControls } from './quarry-operations';
import { CELL_M, northing } from './geology/engine';
import { getLevel } from './level';
import { GRANULATE_CONTRACTS, contractComplete, isContractId } from './granulate-contracts';
import { simulateQuarryCircuit, SPOIL_EXPORT_RATE } from './quarry-circuit';
import { granulateFlow } from './granulate-flow';
import { mountGranulateEditor } from './granulate-editor';
import { depotCapacity, nextRestorableColumn, quarrySectorOptions, ROCK_PER_SHIFT, simulateQuarryShift, type QuarryShiftPlan, type QuarryShiftState } from './quarry-shift';
import { productionLines, simulateSiteShift, STOCK_CAPACITY, type SiteProduction } from './site-production';
import type { showOperations3d } from './operations3d';
import { FACILITIES, FACILITY_GROUPS, NETWORKS, MAX_SLOPE, MAX_WAYPOINTS, roadTonnes, readProcess, type SitePoint, type Link, type SiteLayout, type FacilityKind, type FacilitySize, type NetworkKind } from './site-layout';
import { NEUTRAL_EFFECTS, type WorkforceEffects } from './quarry-workers';

export function mountSiteEditor(
  host: HTMLElement, view: ReturnType<typeof showOperations3d>, initial: SiteLayout, initialProduction: SiteProduction,
  initialQuarry: QuarryShiftState, quarryPlan: QuarryShiftPlan | undefined, readonly: boolean, operating: OperatingControls | undefined,
  onChange: (layout: SiteLayout, production: SiteProduction, projected: QuarryShiftState) => void,
  workforce: WorkforceEffects = NEUTRAL_EFFECTS,
) {
  let layout = initial;
  let production = initialProduction;
  let quarry = initialQuarry;
  let mode = '';
  let draft: Link | undefined;
  let activeRoads: ReadonlySet<Link> | undefined;
  let tutorialTriedCircuit = false;
  let tutorialHintShown = false;
  let inspected = 0;
  let lastDiagnosis: { text: string; facility?: number } | undefined;
  host.innerHTML = `
    <section data-operating hidden>
      <p data-wallet></p>
      <details><summary>Bilan du chantier</summary><p data-ledger></p></details>
      <p data-objective></p>
      <p data-lesson aria-live="polite"></p><button data-lesson-next type="button" class="primary" hidden></button>
      <button data-lesson-hint type="button" hidden>Donner un indice</button>
      <section data-sectors hidden><h3>Prochain secteur à exploiter</h3><div data-sector-options></div></section>
    </section>
    <div class="row">
      <label>Équipement <select data-field="kind"></select></label>
      <label>Taille <select data-field="size"><option value="0">Petit</option><option value="1" selected>Moyen</option><option value="2">Grand</option></select></label>
      <button data-action="place">Placer</button>
      <label>Installation <select data-field="from"></select></label>
      <button data-action="inspect">Voir de près</button>
      <button data-action="sample" hidden>Examiner le front</button>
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
    <p data-inspection hidden aria-live="polite"></p>
    <p role="status">Plan d’implantation · choisis deux installations pour mesurer une liaison.</p>
    <p data-profile></p>
    <div data-route-comparison hidden></div>
    <p data-route-impact aria-live="polite" hidden></p>
    <details data-granulate><summary>Circuit de granulats</summary><div data-granulate-editor></div></details>
    <details data-production>
      <summary>${operating ? 'Production du chantier' : quarryPlan ? 'Production prévisionnelle de la fosse' : 'Production d’essai'}</summary>
      <p>Relie un concasseur à un stock par convoyeur, puis le stock à une bascule par piste. ${quarryPlan
        ? 'Chaque poste suit l’ordre d’extraction du plan et distingue les stériles du brut valorisable en granulats. Le bilan couvre l’extraction, le concassage et la livraison au marché. Il s’agit d’une prévision hors investissements, fiscalité et fermeture.'
        : 'Le brut d’essai est fourni au départ. Chaque poste dure 8 h. L’essai utilise son propre stock.'}</p>
      <div class="row"><label>Chaîne <select data-line></select></label><button data-run>Simuler un poste</button></div>
      <div class="row" data-contract-row>
        <label>Commande <select data-contract></select></label>
        <span data-contract-progress></span>
      </div>
      <p data-estimate></p>
      <p data-diagnostic role="status" hidden></p>
      <div data-stock-fractions></div>
      <div data-environment hidden><p data-spoil></p><label><input data-spoil-export type="checkbox"> Sous-traiter l’évacuation du surplus · ${SPOIL_EXPORT_RATE} €/t</label> <button data-restore type="button">Réaménager un secteur épuisé</button> <button data-service type="button" hidden>Entretenir la flotte</button></div>
      <p data-balance></p>
      <p data-result role="status"></p>
      <p data-post-diagnostic hidden></p>
    </details>`;
  const field = (name: string) => host.querySelector<HTMLSelectElement>(`[data-field="${name}"]`)!;
  const message = (value: string) => { host.querySelector('p[role=status]')!.textContent = value; };
  for (const category of FACILITY_GROUPS) {
    const group = document.createElement('optgroup');
    group.label = category;
    for (const [key, facility] of Object.entries(FACILITIES)) {
      if (facility.group === category) group.append(new Option(facility.name, key));
    }
    field('kind').append(group);
  }
  for (const [key, name] of Object.entries(NETWORKS)) field('network').add(new Option(name, key));
  const buttons = Array.from(host.querySelectorAll<HTMLButtonElement>('button[data-action]'));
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
    const comparison = host.querySelector<HTMLElement>('[data-route-comparison]')!;
    comparison.hidden = true;
    comparison.replaceChildren();
    if (!profile || !link) { display.textContent = ''; return; }
    const format = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
    const text = `${NETWORKS[link.kind]} · ${format(profile.length)} m · pente maximale échantillonnée ${format(profile.slope * 100)} %${link.kind === 'road' && workforce.earthwork ? ` après terrassement (${format(profile.groundSlope * 100)} % sur le terrain naturel, talus de ${format(workforce.earthwork)} m au plus)` : ''}`;
    const old = layout.links.find(other => matches(link, other));
    const original = old && link === draft ? view.linkProfile(layout, old) : undefined;
    const build = operating ? networkCost(link.kind, profile.length - (original?.length ?? 0)) : 0;
    if (link.kind === 'road' && link === draft) {
      comparison.hidden = false;
      const row = (name: string, value: typeof profile) => `<tr><th scope="row">${name}</th>
        <td>${format(value.length)} m</td><td>${format(value.slope * 100)} %</td>
        <td>${value.slope > MAX_SLOPE ? '0 · pente excessive' : value.rotations}</td>
        <td>${format(roadTonnes(value))} t</td></tr>`;
      comparison.innerHTML = `<table>
        <caption>Comparaison des pistes · 1 camion sur 8 h</caption>
        <thead><tr><th scope="col">Tracé</th><th scope="col">Longueur</th><th scope="col">Pente maximale</th>
        <th scope="col">Rotations</th><th scope="col">Capacité</th></tr></thead>
        <tbody>${original ? row('Piste actuelle', original) : ''}${row('Brouillon', profile)}</tbody>
      </table>`;
    }
    display.textContent = (link.kind !== 'road' ? text
      : profile.slope > MAX_SLOPE ? text + ' · Pente supérieure à 15 % dans le modèle de transport. Débit non estimé.'
      : text + ` · ${profile.rotations} rotations · ${format(roadTonnes(profile))} t par poste de 8 h (1 camion de 15 t, 15 km/h sur le plat, 4 min d’arrêt par cycle)`) + (operating && link === draft ? ` · Travaux ${eur(build)}${build > operating.cash() ? ' · Trésorerie insuffisante' : ''}` : '');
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
    quarry = { ...quarry, contract: isContractId(id) && !contractComplete(id, quarry.contractProgress) ? id : undefined };
    onChange(layout, production, quarry);
    renderProduction();
  };
  const workshop = host.querySelector<HTMLDetailsElement>('[data-production]')!;
  const circuit = host.querySelector<HTMLDetailsElement>('[data-granulate]')!;
  const operatingPanel = host.querySelector<HTMLElement>('[data-operating]')!;
  const lesson = host.querySelector<HTMLElement>('[data-lesson]')!;
  const lessonNext = host.querySelector<HTMLButtonElement>('[data-lesson-next]')!;
  const restore = host.querySelector<HTMLButtonElement>('[data-restore]')!;
  const service = host.querySelector<HTMLButtonElement>('[data-service]')!;
  const outsourceSpoil = host.querySelector<HTMLInputElement>('[data-spoil-export]')!;
  outsourceSpoil.onchange = () => {
    quarry = { ...quarry, outsourceSpoil: outsourceSpoil.checked };
    onChange(layout, production, quarry);
    renderProduction();
  };
  const hint = host.querySelector<HTMLButtonElement>('[data-lesson-hint]')!;
  hint.onclick = () => { tutorialHintShown = true; renderOperating(); };
  function renderOperating() {
    operatingPanel.hidden = !operating;
    if (!operating) return;
    host.querySelector('[data-wallet]')!.textContent =
      `Trésorerie ${eur(operating.cash())} · Poste ${operating.shift() + 1} · Mois ${1 + Math.floor(operating.shift() / 30)}`;
    host.querySelector('[data-ledger]')!.textContent =
      `Production cumulée · ${formatT(Object.values(quarry.removed).reduce((a, b) => a + b, 0))} déplacées · ${formatT(quarry.dispatched)} livrées · Recettes ${eur(quarry.revenue)} · Coûts directs ${eur(quarry.costs)} · Solde ${eur(quarry.revenue - quarry.costs)}, hors salaires.`;
    const ticket = quarry.lastTicket;
    if (ticket) host.querySelector('[data-result]')!.textContent =
      `Ticket du poste ${quarry.shifts} · ${formatT(ticket.shipped)} livrées · Recettes ${eur(ticket.revenue)} · Coûts ${eur(ticket.costs)}${ticket.wages ? ` · Salaires ${eur(ticket.wages)}` : ''} · Solde ${eur(ticket.revenue - ticket.costs - (ticket.wages ?? 0))}`
      + (ticket.waste ? ` · Découverture ${formatT(ticket.waste)}${ticket.wasteMiningCost === undefined ? '' : ` pour ${eur(ticket.wasteMiningCost)}`}` : '')
      + (ticket.exportedSpoil && ticket.spoilExportCost !== undefined
        ? ` · Évacuées ${formatT(ticket.exportedSpoil)} pour ${eur(ticket.spoilExportCost)}` : '');
    lessonNext.hidden = hint.hidden = true;
    const goal = host.querySelector<HTMLElement>('[data-objective]')!;
    goal.textContent = operating.tutorial ? 'Objectif · honorer les commandes de sable et de gravillon.'
      : quarryPlan?.sectorSetback ? (quarry.dispatched > 1e-6
        ? 'Objectif · ouvrir le prochain secteur et limiter la dépense de découverture.'
        : 'Objectif · atteindre le premier brut et expédier un lot aux Gravières.')
      : quarry.dispatched > 1e-6 ? 'Objectif atteint · premier lot expédié.'
        : 'Objectif · trouver une piste praticable et expédier un premier lot.';
    const set = (text: string, label?: string, action?: () => void) => {
      lesson.textContent = text;
      lessonNext.hidden = !action;
      lessonNext.textContent = label ?? '';
      lessonNext.onclick = action ?? null;
    };
    if (!operating.tutorial) {
      if (quarry.dispatched > 1e-6) { set(''); return; }
      const has = (kind: FacilityKind) => layout.facilities.some(f => f.kind === kind);
      const place = (kind: FacilityKind, text: string) => set(text, `Placer · ${FACILITIES[kind].name}`, () => {
        field('kind').value = kind;
        field('kind').dispatchEvent(new Event('change'));
        host.querySelector<HTMLButtonElement>('[data-action="place"]')!.click();
        view.canvas.scrollIntoView({ block: 'center' });
      });
      if (!has('hopper')) place('hopper', 'Le plan est en service. Place une trémie sur une zone dégagée pour recevoir le brut.');
      else if (!has('crusher') && !has('mill') && !has('screen') && !has('wash')) {
        place('crusher', 'Place un concasseur près de la trémie. Vérifie sa taille et son prix avant de choisir son emplacement.');
      } else if (!has('stock') && !has('silos')) place('stock', 'Place un stock pour recevoir les granulats traités.');
      else if (!has('waste')) place('waste', 'Place un dépôt de stériles. La découverture a besoin de place avant de dégager le brut.');
      else if (!has('scale')) place('scale', 'Place la bascule près du stock pour peser et expédier les granulats.');
      else if (!layout.process?.hopper || !layout.process.feed || !layout.process.links.some(link =>
        layout.facilities.some(f => f.id === link.to && (f.kind === 'stock' || f.kind === 'silos')))) {
        set('Sélectionne la trémie, puis raccorde ses sorties. Pour un circuit simple, relie la trémie au concasseur, puis le concasseur au stock. Règle ensuite le débit du brut.', 'Ouvrir le circuit', () => {
          circuit.open = true;
          circuit.querySelector('select')?.focus();
        });
      } else {
        const dispatchRoads = layout.links.filter(link => {
          if (link.kind !== 'road') return false;
          const from = layout.facilities.find(f => f.id === link.from)?.kind;
          const to = layout.facilities.find(f => f.id === link.to)?.kind;
          return (from === 'scale' && (to === 'stock' || to === 'silos'))
            || (to === 'scale' && (from === 'stock' || from === 'silos'));
        });
        const usableRoad = dispatchRoads.some(link => {
          const profile = view.linkProfile(layout, link);
          return profile && roadTonnes(profile) > 0;
        });
        const guidance = usableRoad ? 'Vérifie la prévision, puis simule un poste. La découverture peut prendre plusieurs postes avant la première livraison.'
          : dispatchRoads.length ? 'La piste ne permet aucune livraison. Modifie son tracé, rapproche la bascule sur une zone plus plane, ou recrute un géotechnicien.'
          : 'Trace une piste entre le stock et la bascule, puis vérifie la prévision.';
        set(guidance, 'Voir la production', () => {
          workshop.open = true;
          workshop.querySelector('summary')?.focus();
        });
      }
      return;
    }
    const prepareOrder = (order: 'sand' | 'gravel') => {
      contractField.value = order;
      contractField.dispatchEvent(new Event('change'));
      workshop.open = true;
      run.scrollIntoView({ block: 'center' });
      run.focus({ preventScroll: true });
    };
    if ((quarry.contractProgress?.sand ?? 0) < 300 - 1e-6) {
      if (quarry.contract !== 'sand') set('Première commande · 300 t de sable 0/4 attendent dans le stock 5. Suis la piste jusqu’à la bascule.', 'Préparer la livraison 0/4', () => prepareOrder('sand'));
      else set('Première commande · lis le tonnage prévu puis joue un poste. Pour tester un autre trajet, utilise Modifier la piste au stock 5 et compare la capacité avec la livraison prévue.', 'Voir la livraison', () => prepareOrder('sand'));
    } else if ((quarry.contractProgress?.gravel ?? 0) < 450 - 1e-6) {
      const setting = layout.process?.apertures[3] ?? 4;
      if (setting !== 8) {
        const flow = granulateFlow(layout, 100);
        const fractionAt = (id: number) => {
          const material = flow.sinks.get(id);
          return material?.tonnes ? `${formatT(material.tonnes)}/h, de ${material.min.toLocaleString('fr-FR')} à ${material.max.toLocaleString('fr-FR')} mm`
            : 'aucune fraction';
        };
        hint.hidden = !tutorialTriedCircuit || tutorialHintShown;
        const clue = tutorialHintShown ? ' Indice : règle la sortie du broyeur à 8 mm. Le refus du crible de 4 mm ira au stock 7.' : '';
        set(`Deuxième commande · le client demande 450 t de 4/8. À 100 t/h, le circuit actuel donne au stock 5 ${fractionAt(5)} et au stock 7 ${fractionAt(7)}. Quel réglage permettrait de produire du gravillon ?${clue}`, 'Ouvrir le circuit', () => {
          tutorialTriedCircuit = true;
          circuit.open = true;
          const machine = host.querySelector<HTMLSelectElement>('[data-flow="from"]')!;
          machine.value = '3';
          machine.dispatchEvent(new Event('change'));
          machine.scrollIntoView({ block: 'center' });
          machine.focus({ preventScroll: true });
          renderOperating();
        });
      }
      else if (!layout.process?.feed) set('Le broyeur est réglé. Démarre l’alimentation et vérifie que les deux fractions suivent les bonnes sorties.', 'Alimenter à 100 t/h', () => {
        if (layout.process) save({ ...layout, process: { ...layout.process, feed: 100 } });
      });
      else set('Deuxième commande · vérifie le stock 7 et joue des postes jusqu’à expédier les 450 t de 4/8.', 'Préparer la livraison 4/8', () => prepareOrder('gravel'));
    } else set('Les deux commandes sont livrées. Retourne dans Exploiter pour acheter une concession ou simuler un mois. Tu pourras revenir à la carrière de départ depuis la liste des sites.');
  }
  const sectorPanel = host.querySelector<HTMLElement>('[data-sectors]')!;
  const sectorOptions = host.querySelector<HTMLElement>('[data-sector-options]')!;
  function renderSectors() {
    sectorPanel.hidden = !operating || !quarryPlan?.sectorSetback || !(quarry.dispatched > 1e-6);
    if (sectorPanel.hidden || !quarryPlan) return;
    const options = quarrySectorOptions(quarry, quarryPlan);
    const selected = options.find(option => option.target === quarry.sectorTarget);
    view.markSector(selected);
    if (!options.length) {
      sectorOptions.textContent = 'Aucun autre secteur exploitable dans le plan actuel.';
      return;
    }
    const mineRate = quarryPlan.model.econ.quarry!.mine * quarryPlan.model.econ.envOpex;
    const freeSpoil = Math.max(0, layout.facilities
      .filter(f => f.kind === 'waste')
      .reduce((sum, f) => sum + depotCapacity(f.kind, f.size) - (quarry.stocks[f.id] ?? 0), 0) - (quarry.spoil ?? 0));
    sectorOptions.replaceChildren(...options.map(option => {
      const row = document.createElement('p');
      const overflow = Math.max(0, option.waste - freeSpoil);
      const cost = option.waste * mineRate + (quarry.outsourceSpoil ? overflow * SPOIL_EXPORT_RATE : 0);
      const opened = (quarry.removed[option.target] ?? 0) > 0 ? 'Front déjà ouvert · ' : '';
      row.textContent = `${opened}E ${option.x} m · N ${northing(option.z / CELL_M)} m · ${formatT(option.ore)} de brut · ${formatT(option.waste)} à décaper · ${eur(cost)} estimés · Premier brut au poste ${1 + Math.floor(option.waste / ROCK_PER_SHIFT)} au plus tôt`
        + (!quarry.outsourceSpoil && overflow > 0 ? ` · Capacité de dépôt manquante ${formatT(overflow)}` : '');
      const show = document.createElement('button');
      show.type = 'button';
      show.textContent = 'Voir sur la fosse';
      show.onclick = () => { view.markSector(option, true); view.canvas.scrollIntoView({ block: 'center' }); };
      const choose = document.createElement('button');
      choose.type = 'button';
      choose.textContent = option === selected ? 'Secteur en cours' : 'Exploiter ce secteur';
      choose.disabled = readonly || option === selected;
      choose.onclick = () => {
        quarry = { ...quarry, sectorTarget: option.target };
        onChange(layout, production, quarry);
        renderProduction();
        view.markSector(option, true);
      };
      row.append(' ', show, ' ', choose);
      return row;
    }));
  }
  const inspection = host.querySelector<HTMLElement>('[data-inspection]')!;
  function inspectFacility(id: number, center = false) {
    inspected = id;
    field('from').value = String(id);
    render();
    const facility = layout.facilities.find(f => f.id === id);
    if (center && facility) { view.inspect(facility); view.canvas.scrollIntoView({ block: 'center' }); }
  }
  function showDiagnostic(element: HTMLElement, entry: { text: string; facility?: number }) {
    element.textContent = entry.text;
    const id = entry.facility;
    if (id === undefined) return;
    const facility = layout.facilities.find(f => f.id === id);
    if (!facility) return;
    const jump = document.createElement('button');
    jump.type = 'button';
    jump.textContent = depotCapacity(facility.kind, facility.size) ? 'Voir le stock et sa piste' : `Voir ${FACILITIES[facility.kind].name.toLowerCase()}`;
    jump.onclick = () => inspectFacility(id, true);
    element.append(' ', jump);
  }
  function renderProduction() {
    renderOperating();
    renderSectors();
    const diagnostic = host.querySelector<HTMLElement>('[data-diagnostic]')!;
    diagnostic.hidden = true;
    diagnostic.replaceChildren();
    const inspect = layout.facilities.find(f => f.id === inspected);
    inspection.hidden = !inspect;
    if (inspect) inspection.textContent = `${FACILITIES[inspect.kind].name} ${inspect.id} · ${FACILITIES[inspect.kind].role}`;
    const postDiagnostic = host.querySelector<HTMLElement>('[data-post-diagnostic]')!;
    postDiagnostic.hidden = !lastDiagnosis;
    if (lastDiagnosis) showDiagnostic(postDiagnostic, lastDiagnosis);
    const routeImpact = host.querySelector<HTMLElement>('[data-route-impact]')!;
    routeImpact.hidden = true;
    outsourceSpoil.checked = quarry.outsourceSpoil === true;
    outsourceSpoil.disabled = readonly;
    const circuitPlan = layout.process?.hopper ? quarryPlan : undefined;
    host.querySelector<HTMLElement>('[data-environment]')!.hidden = !operating || !circuitPlan;
    lineSelect.closest('label')!.hidden = Boolean(circuitPlan);
    host.querySelector<HTMLElement>('[data-contract-row]')!.hidden = !circuitPlan;
    instructions.textContent = circuitPlan
      ? 'Les sorties du circuit alimentent les dépôts pendant un poste de 8 h. Relie un stock ou un silo à une bascule par piste pour l’expédier. Une piste par dépôt est retenue pour le calcul.'
      : basicInstructions;
    circuitStocks.replaceChildren();
    if (circuitPlan) {
      const expert = Boolean(operating && getLevel() === 'expert');
      const maintenanceDue = expert && (quarry.serviceShifts ?? 0) >= SERVICE_INTERVAL * workforce.serviceMult;
      service.hidden = !expert;
      service.disabled = !operating || !quarry.serviceShifts || operating.cash() < SERVICE_COST;
      service.textContent = `Entretenir la flotte · ${eur(SERVICE_COST)}`;
      service.onclick = () => {
        if (!operating || service.disabled || !operating.pay(SERVICE_COST)) return;
        quarry = { ...quarry, serviceShifts: 0 };
        onChange(layout, production, quarry);
        renderProduction();
      };
      contractField.replaceChildren(new Option('Marché libre', ''));
      for (const [id, order] of Object.entries(GRANULATE_CONTRACTS)) {
        const done = isContractId(id) && contractComplete(id, quarry.contractProgress);
        const option = new Option(`${order.min}/${order.max} mm · ${order.client}${done ? ' (livrée)' : ''}`, id);
        option.disabled = done;
        contractField.add(option);
      }
      contractField.value = quarry.contract ?? '';
      const activeId = quarry.contract;
      const contract = activeId ? GRANULATE_CONTRACTS[activeId] : undefined;
      const depots = layout.facilities.filter(f => depotCapacity(f.kind, f.size));
      const transportIssues = new Map<number, string>();
      const dispatchRoads = new Map<number, Link>();
      const shipping = quarryShipping(layout, link => view.linkProfile(layout, link),
        operating ? quarry.trucks : undefined, maintenanceDue, transportIssues, dispatchRoads, workforce.truckMult);
      const reference = operating ? { ...circuitPlan, marketFactor: operating.marketFactor() } : circuitPlan;
      const result = simulateQuarryCircuit(quarry, layout, reference, shipping, Boolean(operating), workforce);

      if (inspect) {
        const inputs = result.flow.inputs.get(inspect.id) ?? 0;
        const outputs = [...result.flow.edges].reduce((sum, [port, quantity]) =>
          port.startsWith(inspect.id + '/') ? sum + quantity : sum, 0);
        const limit = transportIssues.get(inspect.id);
        const stock = quarry.stocks[inspect.id];
        inspection.textContent = `${FACILITIES[inspect.kind].name} ${inspect.id} · Entrée prévue ${formatT(inputs)}/h · ${depotCapacity(inspect.kind, inspect.size)
          ? `Stock ${formatT(stock ?? 0)} · Expédition ${formatT(result.deliveries.get(inspect.id) ?? 0)}`
          : `Sortie vers le circuit ${formatT(outputs)}/h`}${limit ? ' · ' + limit : ''}`;
      }
      const growing = depots.find(f => f.kind !== 'waste'
        && (result.next.stocks[f.id] ?? 0) > (quarry.stocks[f.id] ?? 0) + .01);
      const trouble = depots.find(f => transportIssues.has(f.id) && ((quarry.stocks[f.id] ?? 0) > 0 || f === growing));
      const issue = trouble ?? growing;
      const limitedMachine = layout.facilities.find(f => (result.inputRestriction ?? result.inputBlocker)
        ?.includes(`${FACILITIES[f.kind].name} ${f.id}`));
      const diagnosis = result.sectorPending ? 'Choisis le prochain secteur pour reprendre l’extraction.'
        : trouble ? `Stock ${trouble.id} · ${transportIssues.get(trouble.id)}`
        : growing ? `Le stock ${growing.id} se remplit : il reçoit plus de tonnes qu’il n’en expédie sur ce poste.`
        : result.inputRestriction ?? result.inputBlocker;
      const diagnosisTarget = result.sectorPending ? undefined : issue?.id ?? limitedMachine?.id;
      if (diagnosis) {
        diagnostic.hidden = false;
        showDiagnostic(diagnostic, { text: diagnosis, facility: diagnosisTarget });
      }
      if (draft?.kind === 'road') {
        const proposed = withLink(draft);
        const proposedShipping = quarryShipping(proposed, link => view.linkProfile(proposed, link),
          operating ? quarry.trucks : undefined, maintenanceDue, undefined, undefined, workforce.truckMult);
        const forecast = simulateQuarryCircuit(quarry, proposed, reference, proposedShipping, Boolean(operating), workforce);
        const affected = depots.find(depot => [draft?.from, draft?.to].includes(depot.id));
        if (affected && (shipping.has(affected.id) || proposedShipping.has(affected.id))) {
          const capacityBefore = shipping.get(affected.id) ?? 0;
          const capacityAfter = proposedShipping.get(affected.id) ?? 0;
          routeImpact.textContent = `Prochain poste avec ce tracé · Capacité du dépôt ${affected.id} ${formatT(capacityBefore)} → ${formatT(capacityAfter)} · Total expédié ${formatT(result.shipped)} → ${formatT(forecast.shipped)} · Solde du poste ${eur(result.revenue - result.costs)} → ${eur(forecast.revenue - forecast.costs)}. Les travaux sont facturés séparément.`;
          if (capacityBefore !== capacityAfter && Math.abs(result.shipped - forecast.shipped) < 1e-6) {
            routeImpact.textContent += ' Le changement de capacité ne modifie pas les livraisons pour ce poste et cette commande.';
          }
          routeImpact.hidden = false;
        }
      }
      if (contract && activeId) {
        const delivered = quarry.contractProgress?.[activeId] ?? 0;
        const upcoming = result.next.contractProgress?.[activeId] ?? delivered;
        const missing = Math.max(0, contract.tonnes - delivered);
        contractStatus.textContent = `${eur(contract.price)}/t · ${formatT(delivered)} sur ${formatT(contract.tonnes)} livrées · `
          + (missing <= 1e-6 ? 'Commande livrée.' : `Reste ${formatT(missing)} · Prochain poste ${formatT(upcoming - delivered)}`);
      } else contractStatus.textContent = Object.keys(quarry.contractProgress ?? {}).some(id => isContractId(id) && contractComplete(id, quarry.contractProgress))
        ? 'Marché libre au prix de référence. Les commandes livrées restent visibles dans la liste.'
        : 'Vente au prix de référence des granulats.';
      const movement = `${formatT(result.processed)} traitées · ${formatT(result.waste)} de stériles de découverture · ${formatT(result.shipped)} expédiées`;
      const wages = operating?.wages() ?? 0;
      const finance = `Recettes ${eur(result.revenue)} · Coûts ${eur(result.costs)}${wages ? ` · Salaires ${eur(wages)}` : ''} · Solde ${eur(result.revenue - result.costs - wages)}`;
      const perTonne = (amount: number) => (amount / result.shipped).toLocaleString('fr-FR', {
        style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2,
      }) + '/t';
      const unitEconomics = result.shipped > 0
        ? ` · Par tonne expédiée, prix moyen ${perTonne(result.revenue)} et coût du poste ${perTonne(result.costs)}.` : '';
      host.querySelector('[data-estimate]')!.textContent = 'Prochain poste · ' + movement + ' · ' + finance + unitEconomics
        + (result.wasteMiningCost > 0 ? ` · Retrait des stériles ${eur(result.wasteMiningCost)}.` : '')
        + (result.waterUsed > 0 ? ` · Eau de lavage ${result.waterUsed.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} m³ sur le poste · capacité ${result.flowWater} m³/h.` : '')
        + (maintenanceDue ? ' · Camions immobilisés pour entretien.' : '')
        + (result.waterBlocked ? ' · Raccorde le bassin à la pompe, puis la pompe au lavage.' : '')
        + (result.exportedSpoil > 0 ? ` · ${formatT(result.exportedSpoil)} de stériles évacuées pour ${eur(result.spoilExportCost)}.` : '')
        + (operating && !quarry.outsourceSpoil && result.wasteLimit === 0 ? ' · Dépôt de stériles plein ou absent. Ajoute du stockage ou sous-traite l’évacuation du surplus.' : '')
        + (result.inputBlocker ? ' · ' + result.inputBlocker + '.' : '')
        + (result.inputRestriction ? ` · Alimentation réduite à ${formatT(result.inputLimit)} sur le poste. ${result.inputRestriction}.` : '');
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
          + (transportIssues.has(id) ? ' · ' + transportIssues.get(id) : '');
        const focusDepot = document.createElement('button');
        focusDepot.type = 'button';
        focusDepot.textContent = 'Localiser';
        focusDepot.onclick = () => inspectFacility(id, true);
        card.append(' ', focusDepot);
        if (!readonly && depot.kind !== 'waste') {
          const bascules = layout.facilities.filter(f => f.kind === 'scale');
          const routes = layout.links.filter(link => link.kind === 'road' && [link.from, link.to].includes(id)
            && bascules.some(scale => [link.from, link.to].includes(scale.id)));
          const existing = dispatchRoads.get(id) ?? routes.map(link => ({ link, slope: view.linkProfile(layout, link)?.slope ?? Infinity }))
            .sort((a, b) => a.slope - b.slope)[0]?.link;
          const destination = existing ? (existing.from === id ? existing.to : existing.from)
            : [...bascules].sort((a, b) => Math.hypot(a.x - depot.x, a.z - depot.z)
              - Math.hypot(b.x - depot.x, b.z - depot.z))[0]?.id;
          const editRoad = document.createElement('button');
          editRoad.type = 'button';
          editRoad.textContent = existing ? 'Modifier la piste' : 'Tracer vers une bascule';
          editRoad.disabled = Boolean(draft) || destination === undefined;
          if (destination === undefined) editRoad.title = 'Place d’abord une bascule.';
          editRoad.onclick = () => {
            if (destination === undefined || draft) return;
            field('from').value = String(id);
            field('to').value = String(destination);
            field('network').value = 'road';
            render();
            host.querySelector<HTMLButtonElement>('[data-action="route"]')!.click();
            view.inspect(depot);
            host.querySelector<HTMLButtonElement>('[data-action="submitRoute"]')!.focus();
          };
          card.append(' ', editRoad);
        }

        if (operating && depot.kind !== 'waste' && getLevel() !== 'decouverte') {
          const label = document.createElement('label');
          label.textContent = ' Camions affectés ';
          const selector = document.createElement('select');
          for (let count = 0; count <= TRUCK_MAX; count++) selector.add(new Option(String(count), String(count)));
          selector.value = String(quarry.trucks?.[id] ?? 1);
          selector.onchange = () => {
            quarry = { ...quarry, trucks: { ...quarry.trucks, [id]: Number(selector.value) } };
            onChange(layout, production, quarry);
            renderProduction();
          };
          label.append(selector);
          card.append(label);
        }
        circuitStocks.append(card);
      }
      const exhausted = operating ? nextRestorableColumn(quarry, circuitPlan) : undefined;
      host.querySelector('[data-spoil]')!.textContent = `Stériles de découverture stockés ${formatT(quarry.spoil ?? 0)} · Secteurs réaménagés ${quarry.restored?.length ?? 0}`
        + (operating ? ` · Location ${eur(TRUCK_SHIFT_COST)} par camion mobilisé et par poste. Réaménager réutilise ${formatT(WASTE_REUSE)} pour ${eur(RESTORE_COST)}.` : '');
      restore.disabled = !operating || exhausted === undefined || (quarry.spoil ?? 0) < WASTE_REUSE || operating.cash() < RESTORE_COST;
      restore.onclick = () => {
        if (!operating || exhausted === undefined || restore.disabled || !operating.pay(RESTORE_COST)) return;
        quarry = { ...quarry, spoil: (quarry.spoil ?? 0) - WASTE_REUSE, restored: [...(quarry.restored ?? []), exhausted] };
        onChange(layout, production, quarry);
        renderProduction();
      };
      const noFunds = operating && !operating.canRun(result.costs + wages);
      if (noFunds) host.querySelector('[data-estimate]')!.textContent += ' · Trésorerie insuffisante pour engager ce poste' + (wages ? ', salaires compris. Réduis l’effectif ou les coûts.' : '.');
      run.disabled = readonly || Boolean(draft) || Boolean(noFunds) || !(result.processed || result.shipped || result.waste);
      run.onclick = () => {
        if (run.disabled) return;
        if (operating) operating.settle(result.revenue, result.costs + wages);
        quarry = recordOperatingTicket(result, expert);
        if (wages && quarry.lastTicket) quarry.lastTicket.wages = wages;
        activeRoads = new Set([...dispatchRoads].filter(([id]) => (result.deliveries.get(id) ?? 0) > 0).map(([, link]) => link));
        const summary = diagnosis ?? (result.shipped > 0 ? `${formatT(result.shipped)} expédiées. Vérifie le coût par tonne du prochain poste avant de poursuivre.`
          : result.waste > 0 ? `${formatT(result.waste)} décapées. Le front avance vers le brut.` : '');
        lastDiagnosis = summary ? { text: 'Dernier poste · ' + summary, facility: diagnosisTarget } : undefined;
        onChange(layout, production, quarry);
        host.querySelector('[data-result]')!.textContent = `Poste ${quarry.shifts} · ${movement} · ${finance}`;
        render();
      };
      return;
    }
    if (operating) {
      lineSelect.closest('label')!.hidden = true;
      host.querySelector('[data-estimate]')!.textContent = 'Raccorde et alimente une trémie dans le circuit de granulats.';
      run.disabled = true;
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
    host.querySelector('[data-facility-role]')!.textContent = equipment.role + (operating ? ' · Achat ' + eur(equipmentPrice(field('kind').value as FacilityKind,
      Number(field('size').value) as FacilitySize)) : '');
    const selected = Number(field('from').value);
    const link = selection();
    const existing = layout.links.find(other => matches(link, other));
    for (const button of buttons) {
      const action = button.dataset.action;
      button.hidden = ['submitRoute', 'undoPoint', 'cancelRoute'].includes(action ?? '') && !draft;
      if (action === 'sample') { button.hidden = !operating; button.disabled = !operating; continue; }
      if (action === 'inspect') { button.disabled = !selected; continue; }
      if (action === 'undoPoint') { button.disabled = !draft?.via?.length; continue; }
      if (action === 'submitRoute' || action === 'cancelRoute') { button.disabled = !draft; continue; }
      button.disabled = readonly || (action !== 'place' && !selected)
        || ((action === 'link' || action === 'unlink' || action === 'route') && (!field('to').value || field('to').value === field('from').value));
    }
    view.renderLayout(draft ? withLink(draft) : layout, selected, draft, quarry.stocks, activeRoads);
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
      if (installation) inspectFacility(installation.id, true);
      return;
    }
    mode = '';
    const link = selection();
    const { from } = link;
    const action = button.dataset.action;
    if (action === 'sample') {
      mode = 'sample';
      message('Active Avancement du chantier et clique sur une surface décapée pour examiner la roche.');
      return;
    }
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
      const route = draft;
      const before = layout.links.find(other => matches(route, other));
      const extra = (view.linkProfile(layout, route)?.length ?? 0) - (before ? view.linkProfile(layout, before)?.length ?? 0 : 0);
      if (operating && !operating.pay(networkCost(route.kind, extra))) return message('Trésorerie insuffisante pour ces travaux.');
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
      const f = layout.facilities.find(entry => entry.id === from);
      message(action === 'move' && operating && f
        ? `Clique sur le nouvel emplacement. Déplacement ${eur(Math.ceil(equipmentPrice(f.kind, f.size) * MOVE_RATE))}.`
        : 'Clique sur le terrain pour choisir l’emplacement.');
    } else if (action === 'remove') {
      if (operating && layout.facilities.find(f => f.id === from)?.kind === 'waste') {
        const remaining = layout.facilities.filter(f => f.kind === 'waste' && f.id !== from)
          .reduce((total, f) => total + depotCapacity(f.kind, f.size) - (quarry.stocks[f.id] ?? 0), 0);
        if (remaining < (quarry.spoil ?? 0)) return message('Volume insuffisant dans les autres dépôts pour reprendre les stériles.');
      }
      if (production.stocks[from] > 0 || quarry.stocks[from] > 0) return message('Expédie le contenu du stock avant de le retirer.');
      save({ ...layout, facilities: layout.facilities.filter(f => f.id !== from),
        links: layout.links.filter(l => l.from !== from && l.to !== from) });
      message('Installation et raccordements retirés du plan.');
    } else {
      const links = layout.links.filter(other => !matches(link, other));
      if (action === 'link') {
        if (links.length >= 200) return message('Le plan a atteint sa limite de 200 liaisons.');
        const old = layout.links.find(other => matches(link, other));
        if (!old && operating && !operating.pay(networkCost(link.kind, view.linkProfile(layout, link)?.length ?? 0))) {
          return message('Trésorerie insuffisante pour ce raccordement.');
        }
        links.push(old ?? link);
      }
      save({ ...layout, links });
      message(action === 'link' ? 'Liaison enregistrée.' : 'Liaison retirée.');
    }
  };
  let start: { x: number; y: number } | undefined;
  const down = (e: PointerEvent) => { start = e.button === 0 ? { x: e.clientX, y: e.clientY } : undefined; };
  const up = (e: PointerEvent) => {
    if (!start || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 5) return;
    start = undefined;
    if (!mode && !draft) {
      const id = view.facilityAt(e);
      if (id !== undefined) inspectFacility(id);
      return;
    }
    if (mode === 'place' && layout.facilities.length >= 100) return message('Le plan a atteint sa limite de 100 installations.');
    const point = view.groundPoint(e);
    if (!point) return message('Choisis un point à l’intérieur de la concession.');
    if (mode === 'sample') {
      const observation = view.exposedSample(point.x, point.z);
      if (!observation || !quarryPlan) return message('Choisis un front déjà décapé dans la vue Avancement.');
      const estimate = quarryPlan.model.grade[0][observation.block];
      message(`Front E ${observation.x} m, N ${northing(observation.z / CELL_M)} m · ${observation.rock}. Indice de qualité granulats simulé ${Math.round(observation.value * 100)} % · estimation du bloc ${Math.round(estimate * 100)} %.`);
      return;
    }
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
    if (operating) {
      const price = equipmentPrice(facility.kind, facility.size);
      if (!operating.pay(old ? Math.ceil(price * MOVE_RATE) : price)) return message('Trésorerie insuffisante pour cette opération.');
    }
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
