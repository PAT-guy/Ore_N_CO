export const Rock = {
  Air: 0, Alluvium: 1, Sandstone: 2, Shale: 3, Limestone: 4, Volcanics: 5, Schist: 6,
  Granite: 7, Porphyry: 8, Skarn: 9, Hornfels: 10, Iron: 11, CarbShale: 12,
  Peridotite: 13, Pyroxenite: 14, Gabbro: 15, Anorthosite: 16, Chromitite: 17,
} as const;

export interface RockInfo { name: string; color: [number, number, number]; competent: boolean }

export const ROCK_INFO: RockInfo[] = [
  { name: 'Air', color: [150, 190, 230], competent: false },
  { name: 'Alluvions', color: [214, 200, 150], competent: false },
  { name: 'Grès', color: [222, 178, 110], competent: true },
  { name: 'Argilite', color: [140, 120, 105], competent: false },
  { name: 'Calcaire', color: [160, 190, 215], competent: false },
  { name: 'Volcanites', color: [120, 150, 100], competent: true },
  { name: 'Schiste (socle)', color: [100, 110, 130], competent: true },
  { name: 'Granite', color: [225, 150, 150], competent: true },
  { name: 'Porphyre', color: [190, 100, 140], competent: true },
  { name: 'Skarn', color: [150, 70, 60], competent: true },
  { name: 'Cornéenne', color: [70, 70, 75], competent: true },
  { name: 'Formation ferrifère', color: [120, 40, 40], competent: true },
  { name: 'Argilite carbonée', color: [50, 55, 50], competent: false },
  { name: 'Péridotite', color: [70, 105, 65], competent: true },
  { name: 'Pyroxénite', color: [45, 70, 60], competent: true },
  { name: 'Gabbro', color: [105, 110, 118], competent: true },
  { name: 'Anorthosite', color: [236, 236, 242], competent: true },
  { name: 'Chromitite', color: [22, 22, 32], competent: true },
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
}

export const COMMODITIES: Commodity[] = [
  { key: 'cu', name: 'Cuivre', unit: '%', factor: 3, cutoff: 0.3, color: [255, 140, 40] },
  { key: 'au', name: 'Or', unit: 'g/t', factor: 12, cutoff: 1, color: [255, 235, 60] },
  { key: 'pz', name: 'Plomb + zinc', unit: '%', factor: 14, cutoff: 3, color: [60, 170, 255] },
  { key: 'fe', name: 'Fer', unit: '%', factor: 68, cutoff: 50, color: [235, 70, 70] },
];

/** Remplace en place la définition des quatre substances (propres à la province du monde en cours). */
export function applyCommodities(list: Commodity[]) {
  list.forEach((c, i) => Object.assign(COMMODITIES[i], c));
}
