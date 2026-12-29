import { describe, expect, it } from 'vitest';
import { ISOMETRIC_AZIMUTH, ISOMETRIC_ELEVATION, makeVolumeProjection } from '../src/subsurface';

describe('projection du sous-sol', () => {
  it('projette la même distance sur les trois axes en mode isométrique', () => {
    const project = makeVolumeProjection(ISOMETRIC_AZIMUTH, ISOMETRIC_ELEVATION, 1);
    const distances = [project([1, 0, 0]), project([0, 1, 0]), project([0, 0, 1])]
      .map(([x, y]) => Math.hypot(x, y));
    expect(distances[0]).toBeCloseTo(distances[1], 10);
    expect(distances[0]).toBeCloseTo(distances[2], 10);
  });

  it('exagère la hauteur sans modifier la projection des distances horizontales', () => {
    const standard = makeVolumeProjection(45, ISOMETRIC_ELEVATION, 1);
    const exaggerated = makeVolumeProjection(45, ISOMETRIC_ELEVATION, 2);
    expect(exaggerated([20, 15, 0])).toEqual(standard([20, 15, 0]));
    expect(exaggerated([0, 0, 10])[1]).toBeCloseTo(2 * standard([0, 0, 10])[1]);
  });
});
