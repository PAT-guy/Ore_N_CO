import { estimateModel, type EstimateTerrain } from './blocks';
import type { Hole } from './drill';

export interface EstimateRequest {
  terrain: EstimateTerrain;
  holes: Hole[];
}

self.addEventListener('message', (event: MessageEvent<EstimateRequest>) => {
  const { terrain, holes } = event.data;
  const model = estimateModel(terrain, holes);
  const arrays = [...model.grade, ...(model.sd ?? []), model.tonnes, model.depthM, model.cat, model.relVar, model.hasEstimate];
  if (model.econ.forbidden) arrays.push(model.econ.forbidden);
  self.postMessage(model, { transfer: arrays.map((array) => array.buffer) });
});
