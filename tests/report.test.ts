import { expect, it } from 'vitest';
import { generateWorld } from '../src/geology/engine';
import { drillHole } from '../src/drill';
import { predictionStats, type Prediction } from '../src/study';
import { reportText } from '../src/report';
import { SESSION, teacherHtml } from '../src/teacher';
import { ATELIERS, MISSIONS } from '../src/scenarios';

const w = generateWorld(5, 'desert', 'arc');
const holes = [drillHole(w, 1, 40, 40, 20), drillHole(w, 2, 80, 80, 20)];
const preds = new Map<number, Prediction>([[2, { depthM: 50, rock: holes[1].rock[5], mineral: -1, conf: 0.7 }]]);
const base = { version: 'V', activity: 'Essai', province: 'Arc', seed: 5, holes, given: 1, surveys: 0, preds, stats: predictionStats(holes, preds) };

it('résume les prédictions sans décision', () => {
  const t = reportText(base);
  expect(t).toContain('Forages placés : 1 (en plus de 1 fournis)');
  expect(t).toContain('- F2, à 50 m');
  expect(t).toContain('Roche juste : 100 %');
  expect(t).not.toContain('DÉCISION');
});

it('reprend la justification telle quelle et chiffre les écarts', () => {
  const t = reportText({ ...base, leachTest: true, decision: { kind: 'mine', plan: 'fosse', reason: ' <b>prudente</b> ', prudent: 131e6, forecast: 212e6, real: 145e6, causes: [{ label: 'Prévision', npv: 215e6 }, { label: 'Vraies teneurs', npv: 184e6 }], note: 6.8 } });
  expect(t).toContain('avant le résultat : <b>prudente</b>');
  expect(t).toContain('131 M$ (prudente) à 212 M$ (optimiste)');
  expect(t).toContain('- Vraies teneurs : -31 M$');
  expect(t).toContain('6,8 / 20');
  expect(reportText({ ...base, decision: { kind: 'abandon', reason: '' } })).toContain('résultat : aucune');
});

it('la page enseignant cite des activités existantes', () => {
  const all = [...MISSIONS, ...ATELIERS], html = teacherHtml(all, 'https://x/');
  SESSION.forEach((s) => { expect(all.some((a) => a.id === s.id)).toBe(true); expect(html).toContain(`https://x/?mission=${s.id}`); });
});
