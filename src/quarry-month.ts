import { estimateModel } from './blocks';
import { bulkSample, drillHole } from './drill';
import { generateWorld } from './geology/engine';
import { design, marketIndex, readPitGeometry } from './mine';
import { simulateQuarryCircuit } from './quarry-circuit';
import { quarryShipping, recordOperatingTicket, SERVICE_INTERVAL, type QuarryCompany, type QuarrySiteSave } from './quarry-operations';
import { readQuarryShift, type QuarryShiftPlan } from './quarry-shift';
import { quarryTerrain } from './quarry-terrain';
import { fingerprint } from './save';
import { readSiteLayout, traceLink, type Link } from './site-layout';
import { NEUTRAL_EFFECTS, wagePerShift, workforceEffects } from './quarry-workers';

function prepareSite(index: number, save: QuarrySiteSave, earthwork: number) {
  if (!save.quarryOperating || save.plan.method !== 'pit') return undefined;
  const layout = readSiteLayout(save.siteLayout);
  if (!layout.process?.hopper) return undefined;
  const world = generateWorld(save.seed, save.ctx, save.province);
  if (!world.province.quarry || fingerprint(world) !== save.fingerprint) return undefined;
  const holes = save.holes.map((h, i) => {
    const hole = drillHole(world, i + 1, h.x, h.y, h.cells, Infinity, h.az, h.plunge);
    return h.bulk ? bulkSample(world, hole) : hole;
  });
  const model = estimateModel(world, holes);
  const designResult = design(model, save.plan);
  if (!designResult.shell) return undefined;
  const { height } = quarryTerrain(world.topZ);
  const facilities = new Map(layout.facilities.map(f => [f.id, f]));
  const roads = (cut: number) => {
    const profiles = new Map(layout.links.filter(link => link.kind === 'road').map(link =>
      [link, traceLink(link, facilities.get(link.from)!, facilities.get(link.to)!, height, cut)] as const));
    return (link: Link) => profiles.get(link);
  };
  const profile = roads(earthwork), unpaidProfile = earthwork ? roads(0) : profile;
  const plan: QuarryShiftPlan = {
    model, sequence: designResult.sequence, ore: new Set(designResult.ore),
    pricePerGrade: model.econ.rev[0] * world.province.commodities[0].factor,
    gravelPricePerGrade: model.econ.rev[1] * world.province.commodities[1].factor,
    marketFactor: 1,
    sectorSetback: index === 1 ? readPitGeometry(save.plan.pitGeometry).levelsPerSetback : undefined,
  };
  return { index, layout, plan, profile, unpaidProfile, state: readQuarryShift(save.quarryShift, layout), save, ran: 0 };
}

export function advanceQuarryMonth(company: QuarryCompany, current: QuarrySiteSave, expert: boolean, riskFactor: (difficulty: number) => number) {
  const team = workforceEffects(company.workforce ?? {});
  const sites = company.sites.map((site, index) => {
    const save = index === company.active ? current : site.save;
    return !site.monthlyPaused && save ? prepareSite(index, save, team.earthwork) : undefined;
  });
  const days = 30 - company.shifts % 30;
  const reports = sites.map((site, index) => {
    const saved = index === company.active ? current : company.sites[index].save;
    const reasons = new Map<string, number>();
    if (!site) {
      const reason = company.sites[index].monthlyPaused ? 'Simulation mensuelle en pause'
        : !saved?.quarryOperating ? 'Chantier en préparation'
        : !saved.siteLayout?.process?.hopper ? 'Trémie à raccorder et à sélectionner'
        : 'Plan de fosse indisponible';
      reasons.set(reason, days);
    }
    return { processed: 0, shipped: 0, waste: 0, exportedSpoil: 0, spoilExportCost: 0, revenue: 0, costs: 0, reasons };
  });
  let cash = company.cash;
  const dailyWage = wagePerShift(company.workforce ?? {});
  let wages = 0, unpaidDays = 0;
  for (let day = 0; day < days; day++) {
    // une équipe impayée ne vient pas : le chantier tourne au régime de base
    const paid = cash + 1e-6 >= dailyWage;
    const effects = paid ? team : NEUTRAL_EFFECTS;
    if (paid) { cash = Math.max(0, cash - dailyWage); wages += dailyWage; } else unpaidDays++;
    for (const site of sites) {
      if (!site) continue;
      const { state, layout, plan, save } = site;
      const profile = paid ? site.profile : site.unpaidProfile;
      const index = Math.floor((company.shifts + day) / 30) + save.holes.length + new Set(save.surveys.map(survey => survey.kind)).size;
      plan.marketFactor = marketIndex(save.seed, index, riskFactor(save.diff))[0];
      const maintenanceDue = expert && (state.serviceShifts ?? 0) >= SERVICE_INTERVAL * effects.serviceMult;
      const issues = new Map<number, string>();
      const shipping = quarryShipping(layout, profile, state.trucks, maintenanceDue, issues, undefined, effects.truckMult);
      const result = simulateQuarryCircuit(state, layout, plan, shipping, true, effects);
      const report = reports[site.index];
      const dispatchIssue = [...issues].find(([id]) => (state.stocks[id] ?? 0) > 0 && result.compatible.get(id) !== false);
      const blocked = result.costs > cash + 1e-6 ? 'Trésorerie insuffisante'
        : result.processed || result.shipped || result.waste ? undefined
        : result.sectorPending ? 'Prochain secteur à choisir dans le chantier'
        : result.waterBlocked ? 'Alimentation du lavage à raccorder'
        : maintenanceDue ? 'Flotte à entretenir'
        : dispatchIssue ? `Dépôt ${dispatchIssue[0]} · ${dispatchIssue[1]}`
        : result.inputBlocker ? result.inputBlocker
        : result.wasteLimit === 0 ? 'Place insuffisante pour les stériles'
        : 'Aucun matériau accessible à traiter ou à expédier';
      if (blocked) {
        report.reasons.set(blocked, (report.reasons.get(blocked) ?? 0) + 1);
        continue;
      }
      report.processed += result.processed;
      report.shipped += result.shipped;
      report.waste += result.waste;
      report.exportedSpoil += result.exportedSpoil;
      report.spoilExportCost += result.spoilExportCost;
      report.revenue += result.revenue;
      report.costs += result.costs;
      cash = Math.max(0, cash + result.revenue - result.costs);
      site.state = recordOperatingTicket(result, expert);
      site.ran++;
    }
  }
  const portfolio = company.sites.map((site, i) => {
    const result = sites[i];
    return i !== company.active && result ? { ...site, save: { ...result.save, quarryShift: result.state } } : site;
  });
  return { company: { ...company, shifts: company.shifts + days, cash, sites: portfolio },
    current: sites[company.active]?.state, counts: sites.map(site => site?.ran ?? 0), days, reports, wages, unpaidDays };
}
