import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/geology/engine';
import { SAVE_FORMAT, fingerprint, parseSave } from '../src/save';

describe('sauvegarde', () => {
  it('l\'empreinte est stable pour une même graine et change avec la graine', () => {
    expect(fingerprint(generateWorld(4, undefined, 'arc'))).toBe(fingerprint(generateWorld(4, undefined, 'arc')));
    expect(fingerprint(generateWorld(4, undefined, 'arc'))).not.toBe(fingerprint(generateWorld(5, undefined, 'arc')));
  });

  it('refuse un fichier étranger ou d\'un autre format, accepte le bon', () => {
    expect(parseSave('pas du json')).toBeNull();
    expect(parseSave(JSON.stringify({ format: SAVE_FORMAT + 1, seed: 1, holes: [], surveys: [] }))).toBeNull();
    expect(parseSave(JSON.stringify({ format: SAVE_FORMAT, seed: 1, holes: [], surveys: [] }))).not.toBeNull();
  });
});
