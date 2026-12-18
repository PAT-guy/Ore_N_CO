import { estimateModel } from './blocks';
import { bulkSample, drillHole } from './drill';
import { generateWorld } from './geology/engine';
import { design, marketIndex } from './mine';
import { simulateQuarryCircuit } from './quarry-circuit';
import { quarryShipping, recordOperatingTicket, SERVICE_INTERVAL, type QuarryCompany, type QuarrySiteSave } from './quarry-operations';
import { readQuarryShift, type QuarryShiftPlan } from './quarry-shift';
import { quarryTerrain } from './quarry-terrain';
import { fingerprint } from './save';
import { readSiteLayout, traceLink, type Link } from './site-layout';

function prepareSite(index: number, save: QuarrySiteSave) {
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
  const profile = (link: Link) => traceLink(link, facilities.get(link.from)!, facilities.get(link.to)!, height);
  const plan: QuarryShiftPlan = {
    model, sequence: designResult.sequence, ore: new Set(designResult.ore),
    pricePerGrade: model.econ.rev[0] * world.province.commodities[0].factor,
    marketFactor: 1,
  };
  return { index, layout, plan, profile, state: readQuarryShift(save.quarryShift, layout), save, ran: 0 };
}

export function advanceQuarryMonth(company: QuarryCompany, current: QuarrySiteSave, expert: boolean, riskFactor: (difficulty: number) => number) {
  const sites = company.sites.map((site, index) => {
    const save = index === company.active ? current : site.save;
    return save && prepareSite(index, save);
  });
  const days = 30 - company.shifts % 30;
  let cash = company.cash;
  for (let day = 0; day < days; day++) {
    for (const site of sites) {
      if (!site) continue;
      const { state, layout, profile, plan, save } = site;
      const index = Math.floor((company.shifts + day) / 30) + save.holes.length + new Set(save.surveys.map(survey => survey.kind)).size;
      plan.marketFactor = marketIndex(save.seed, index, riskFactor(save.diff))[0];
      const maintenanceDue = expert && (state.serviceShifts ?? 0) >= SERVICE_INTERVAL;
      const shipping = quarryShipping(layout, profile, state.trucks, maintenanceDue);
      const result = simulateQuarryCircuit(state, layout, plan, shipping, true);
      if (!(result.processed || result.shipped || result.waste) || result.costs > cash + 1e-6) continue;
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
    current: sites[company.active]?.state, counts: sites.map(site => site?.ran ?? 0), days };
}
