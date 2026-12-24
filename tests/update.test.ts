// @ts-ignore : import brut fourni par Vite
import sw from '../public/sw.js?raw';
import { describe, expect, it } from 'vitest';
import { GAME_VERSION } from '../src/save';
import { isNewer, publishedVersion } from '../src/update';

describe('annonce des mises à jour', () => {
  it('le service worker et le jeu portent la même version', () => {
    expect(`V${publishedVersion(sw)}`).toBe(GAME_VERSION);
  });
  it('compare les versions par nombres, pas par ordre alphabétique', () => {
    expect(isNewer('0.64', 'V0.63')).toBe(true);
    expect(isNewer('0.100', 'V0.99')).toBe(true);
    expect(isNewer('1.0', 'V0.99')).toBe(true);
    expect(isNewer('0.63', 'V0.63')).toBe(false);
    expect(isNewer('0.9', 'V0.63')).toBe(false);
    expect(publishedVersion('<html>404</html>')).toBeNull();
  });
});
