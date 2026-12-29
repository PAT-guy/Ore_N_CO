export const Rock = {
  Air: 0, Alluvium: 1, Sandstone: 2, Shale: 3, Limestone: 4, Volcanics: 5, Schist: 6,
  Granite: 7, Porphyry: 8, Skarn: 9, Hornfels: 10, Iron: 11, CarbShale: 12,
  Peridotite: 13, Pyroxenite: 14, Gabbro: 15, Anorthosite: 16, Chromitite: 17, Kimberlite: 18, Pegmatite: 19, Marble: 20,
  Greisen: 21, Episyenite: 22, Ferricrete: 23, Limonite: 24, Saprolite: 25, MassiveSulfide: 26,
} as const;

export interface RockInfo { name: string; color: [number, number, number]; competent: boolean }

export const ROCK_INFO: RockInfo[] = [
  { name: 'Air', color: [150, 190, 230], competent: false },
  { name: 'Alluvions', color: [214, 200, 150], competent: false },
  { name: 'Grès', color: [243, 217, 138], competent: true },
  { name: 'Argilite', color: [191, 179, 165], competent: false },
  { name: 'Calcaire', color: [169, 203, 230], competent: false },
  { name: 'Volcanites', color: [166, 207, 142], competent: true },
  { name: 'Schiste (socle)', color: [196, 178, 214], competent: true },
  { name: 'Granite', color: [244, 169, 169], competent: true },
  { name: 'Porphyre', color: [247, 182, 210], competent: true },
  { name: 'Skarn', color: [176, 96, 58], competent: true },
  { name: 'Cornéenne', color: [110, 110, 116], competent: true },
  { name: 'Formation ferrifère', color: [184, 71, 74], competent: true },
  { name: 'Argilite carbonée', color: [85, 88, 90], competent: false },
  { name: 'Péridotite', color: [157, 184, 74], competent: true },
  { name: 'Pyroxénite', color: [95, 179, 168], competent: true },
  { name: 'Gabbro', color: [127, 160, 120], competent: true },
  { name: 'Anorthosite', color: [241, 241, 236], competent: true },
  { name: 'Chromitite', color: [34, 34, 34], competent: true },
  { name: 'Kimberlite', color: [70, 110, 90], competent: false },
  { name: 'Pegmatite', color: [255, 225, 240], competent: true },
  { name: 'Marbre', color: [223, 232, 239], competent: true },
  { name: 'Greisen', color: [196, 201, 172], competent: true },
  { name: 'Épisyénite', color: [214, 140, 120], competent: true },
  { name: 'Cuirasse ferrugineuse', color: [122, 52, 38], competent: true },
  { name: 'Limonite (latérite)', color: [214, 128, 52], competent: false },
  { name: 'Saprolite (péridotite altérée)', color: [196, 200, 110], competent: false },
  { name: 'Sulfures massifs', color: [201, 172, 52], competent: true },
];

export interface Commodity {
  key: string;
  name: string;
  unit: string;
  /** teneur réelle = valeur stockée (0..1) * factor */
  factor: number;
  /** seuil de coupure en teneur réelle */
  cutoff: number;
  color: [number, number, number];
  /** abondance moyenne dans la croûte continentale, même unité que la teneur ; absent si la notion ne s'applique pas (gemmes, granulats) */
  crust?: number;
}

export const COMMODITIES: Commodity[] = [
  { key: 'cu', name: 'Cuivre', unit: '%', factor: 3, cutoff: 0.3, color: [255, 140, 40], crust: 0.0027 },
  { key: 'au', name: 'Or', unit: 'g/t', factor: 12, cutoff: 1, color: [255, 235, 60], crust: 0.004 },
  { key: 'pz', name: 'Plomb + zinc', unit: '%', factor: 14, cutoff: 3, color: [60, 170, 255], crust: 0.0078 },
  { key: 'fe', name: 'Fer', unit: '%', factor: 68, cutoff: 50, color: [235, 70, 70], crust: 5.6 },
];

/** Remplace en place la définition des quatre substances (propres à la province du monde en cours). */
export function applyCommodities(list: Commodity[]) {
  list.forEach((c, i) => Object.assign(COMMODITIES[i], c));
}
