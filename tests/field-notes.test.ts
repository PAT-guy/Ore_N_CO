import { describe, expect, it } from 'vitest';
import { readFieldNotes } from '../src/field-notes';

describe('carnet de terrain', () => {
  it('reprend une sauvegarde sans carnet et filtre les coordonnées invalides', () => {
    expect(readFieldNotes(undefined)).toEqual([]);
    expect(readFieldNotes([
      { x: 30, y: 40, title: '  Contact  ', note: ' À confirmer ' },
      { x: -1, y: 0, title: 'En dehors', note: '' },
      { x: 2, y: 2, title: null, note: '' },
    ])).toEqual([{ x: 30, y: 40, title: 'Contact', note: 'À confirmer' }]);
  });
});
