import { Rock, applyCommodities, COMMODITIES, type Commodity } from './rocks';
import { mulberry32 } from '../rng';

export type ProvinceId = 'arc' | 'layered' | 'mixte' | 'carriere' | 'gemmes' | 'granite' | 'laterite' | 'vms';

export interface StratUnit { rock: number; min: number; max: number }

export interface Province {
  id: ProvinceId;
  label: string;
  summary: string;
  commodities: Commodity[];
  /** revenu net par unité de teneur et par tonne, avant multiplicateur de cours (prix x récupération) */
  rev0: number[];
  /** coefficients physiques par substance : densité, susceptibilité, chargeabilité */
  phys: { dens: number[]; mag: number[]; ip: number[] };
  /** géochimie des sols : amplitude, fond et unités des trois premières substances */
  geochem: { A: number[]; bg: number[]; units: string[] };
  /** substance exploitée en minerai de masse (fer) avec chemin de fer, ou -1 */
  bulkSlot: number;
  placers: boolean;
  /** pile de dépôt de la plus récente à la plus ancienne et roche du socle */
  strat: StratUnit[];
  basement: number;
  /** plis : amplitudes et basculement ; failles ; stocks et dykes */
  fold: { a1: [number, number]; a2: [number, number]; tilt: [number, number]; L1: [number, number] };
  faults: { n: [number, number]; throw: [number, number] };
  stocks: [number, number];
  /** altitude du toit de la pile avant érosion */
  s0: number;
  /** fiches pédagogiques par substance */
  types: { name: string; lesson: string; indices: string[] }[];
  placerLesson: string;
  history: { deposit: (n: number, m: number) => string };
  /** carrière : coûts propres ($/t et $), transport vers la ville, devise affichée */
  quarry?: { mine: number; proc: number; fixed: number; perMt: number; perTkm: number };
  currency?: string;
  /** gemmes : effet pépite extrême, la carotte d'un forage ne mesure presque rien */
  nugget?: boolean;
  /** coûts propres ($/t et $) quand ils diffèrent de ceux des métaux */
  costs?: { mine: number; proc: number; fixed: number; perMt: number };
  /** province à minerai radioactif (uranium) : fermeture et instruction nettement plus lourdes (voir mine.ts, PERMIT.uranium) */
  radioactive?: boolean;
  /** minerai dont le procédé de traitement se choisit : sulfures oxydés au-dessus de la nappe, ou latérite à nickel (voir processing.ts) */
  ore?: 'sulfide' | 'laterite';
  /** l'or suit une couche et non un filon : pas d'ajustement de plan de faille à l'estimation */
  stratiform?: boolean;
  /** densité du minerai en place (t/m3), 2,8 par défaut */
  density?: number;
  /** terrain tendre : coût minier ($/t) et investissement fixe ($) d'une fosse sans tir de mine */
  soft?: { mine: number; fixed: number };
}

export const PLACER_INDICES = ["Alluvions en aval d'une faille aurifère", "Or en géochimie des sols dans les fonds de vallée", "Teneurs plus fortes là où le courant ralentit"];

const C = (key: string, name: string, unit: string, factor: number, cutoff: number, color: [number, number, number], crust?: number): Commodity => ({ key, name, unit, factor, cutoff, color, crust });

const MIXTE_STRAT: StratUnit[] = [
  { rock: Rock.Sandstone, min: 9, max: 13 },
  { rock: Rock.Shale, min: 5, max: 8 },
  { rock: Rock.Limestone, min: 8, max: 12 },
  { rock: Rock.Sandstone, min: 6, max: 9 },
  { rock: Rock.Volcanics, min: 9, max: 14 },
  { rock: Rock.CarbShale, min: 4, max: 6 },
  { rock: Rock.Limestone, min: 6, max: 9 },
  { rock: Rock.Iron, min: 4, max: 6 },
];

const ARC_STRAT: StratUnit[] = [
  { rock: Rock.Volcanics, min: 10, max: 14 },
  { rock: Rock.Sandstone, min: 5, max: 8 },
  { rock: Rock.Limestone, min: 8, max: 12 },
  { rock: Rock.Volcanics, min: 9, max: 13 },
  { rock: Rock.Limestone, min: 6, max: 9 },
  { rock: Rock.Volcanics, min: 8, max: 12 },
];

/** Intrusion litée du haut vers le bas : zone supérieure, principale, critique (avec le récif PGE au toit), chromitite, zone critique basse, zone inférieure. */
export const LAYERED_STRAT: StratUnit[] = [
  { rock: Rock.Anorthosite, min: 7, max: 10 },
  { rock: Rock.Gabbro, min: 10, max: 14 },
  { rock: Rock.Pyroxenite, min: 6, max: 9 },
  { rock: Rock.Chromitite, min: 1, max: 2 },
  { rock: Rock.Pyroxenite, min: 4, max: 6 },
  { rock: Rock.Peridotite, min: 8, max: 12 },
];

const CU_COM = C('cu', 'Cuivre', '%', 3, 0.3, [255, 140, 40], 0.0027);
const AU_COM = C('au', 'Or', 'g/t', 12, 1, [255, 235, 60], 0.004);
const PZ_COM = C('pz', 'Plomb + zinc', '%', 14, 3, [60, 170, 255], 0.0078);
const FE_COM = C('fe', 'Fer', '%', 68, 50, [235, 70, 70], 5.6);

const QUARRY_STRAT: StratUnit[] = [
  { rock: Rock.Limestone, min: 12, max: 16 },
  { rock: Rock.Shale, min: 3, max: 5 },
  { rock: Rock.Limestone, min: 8, max: 12 },
  { rock: Rock.Sandstone, min: 6, max: 9 },
];

const GRANITE_STRAT: StratUnit[] = [
  { rock: Rock.Sandstone, min: 6, max: 9 },
  { rock: Rock.Shale, min: 4, max: 7 },
  { rock: Rock.Limestone, min: 5, max: 8 },
];

/** Nappe ophiolitique : péridotite du manteau charriée sur des basaltes et des sédiments. */
const LATERITE_STRAT: StratUnit[] = [
  { rock: Rock.Peridotite, min: 24, max: 30 },
  { rock: Rock.Volcanics, min: 7, max: 11 },
  { rock: Rock.Shale, min: 5, max: 8 },
];

/** Fond marin volcanique : les amas reposent sur les laves du bas, sous les schistes noirs. */
const VMS_STRAT: StratUnit[] = [
  { rock: Rock.Shale, min: 5, max: 8 },
  { rock: Rock.Volcanics, min: 5, max: 8 },
  { rock: Rock.CarbShale, min: 7, max: 9 },
  { rock: Rock.Volcanics, min: 18, max: 24 },
  { rock: Rock.Shale, min: 5, max: 8 },
];
/** Rang de l'unité de laves qui porte les amas. */
export const VMS_FOOTWALL = 3;

const GEM_STRAT: StratUnit[] = [
  { rock: Rock.Schist, min: 6, max: 10 },
  { rock: Rock.Limestone, min: 8, max: 12 },
  { rock: Rock.CarbShale, min: 6, max: 9 },
  { rock: Rock.Limestone, min: 6, max: 9 },
  { rock: Rock.Schist, min: 8, max: 12 },
];

export const PROVINCES: Record<ProvinceId, Province> = {
  vms: {
    ore: 'sulfide', stratiform: true,
    id: 'vms', label: 'Amas sulfurés volcanogènes (contexte ibérique)', summary: 'Anciens fonds marins volcaniques, enfouis puis plissés : lentilles de sulfures massifs posées au contact entre laves et schistes noirs, avec un conduit à cuivre dessous.',
    commodities: [
      C('cu', 'Cuivre', '%', 8, 0.4, [255, 140, 40], 0.0027),
      C('au', 'Or', 'g/t', 8, 1, [255, 235, 60], 0.004),
      C('pz', 'Zinc + plomb', '%', 24, 3, [60, 170, 255], 0.0078),
      C('ag', 'Argent', 'g/t', 300, 40, [205, 215, 225], 0.05),
    ],
    rev0: [0.85 * 110, 0.6 * 104, 0.48 * 25, 0.6 * 1.2],
    phys: { dens: [0.1, 0, 0, 0], mag: [0, 0, 0, 0], ip: [0.6, 0, 0.2, 0] },
    geochem: { A: [1400, 260, 2600], bg: [25, 2, 80], units: ['ppm', 'ppb', 'ppm'] },
    bulkSlot: -1, placers: false, strat: VMS_STRAT, basement: Rock.Schist,
    fold: { a1: [4, 8], a2: [1, 3], tilt: [-0.05, 0.05], L1: [80, 120] },
    faults: { n: [2, 4], throw: [2, 5] }, stocks: [0, 0], s0: 52,
    types: [
      { name: 'Cuivre du cœur et du conduit', lesson: "Sous la mer, l'eau s'infiltre dans les laves, chauffe vers 350 °C près du magma et dissout les métaux. Elle remonte par un conduit et les dépose au contact de l'eau froide : ce sont les fumeurs noirs. Le cuivre se dépose le plus chaud, à la base de l'amas et dans le conduit, en veinules (stockwork). La lave autour du conduit devient verte (chlorite), puis blanchie (séricite) plus loin.", indices: ["Lave verdie par la chlorite : le conduit est là", "Veinules de chalcopyrite sous le contact", "Cuivre plus fort à la base de la lentille"] },
      { name: 'Or de l\'amas', lesson: "L'or accompagne les sulfures, souvent avec le zinc dans le haut de l'amas. Ce n'est pas un filon : il suit la lentille. En surface, l'oxydation emporte le zinc et une partie du cuivre, mais l'or reste dans le chapeau de fer.", indices: ["Haut et bordure de la lentille", "Chapeau de fer à l'affleurement"] },
      { name: 'Zinc et plomb de la bordure', lesson: "Le zinc et le plomb restent dissous plus longtemps que le cuivre : ils se déposent dans une eau plus froide, au sommet et en bordure de l'amas. Un forage riche en zinc et pauvre en cuivre a donc touché le bord : le conduit est à côté. Un amas est rarement seul, car plusieurs sources ont coulé au même moment sur le même fond marin.", indices: ["Contact entre laves et schistes noirs", "Anomalie gravimétrique et polarisation provoquée au même endroit", "D'autres amas sur le même horizon"] },
      { name: 'Argent associé', lesson: "L'argent se loge surtout dans la galène, le minéral du plomb. Il se vend en sous-produit et suit le zinc et le plomb, en bordure et au sommet.", indices: ["Même position que le zinc et le plomb"] },
    ],
    placerLesson: '',
    history: { deposit: (n, m) => `Dépôt sous la mer : ${n} unités de laves, de schistes noirs et d'argilites sur socle schisteux, épaisseur ${m} m.` },
  },
  laterite: {
    ore: 'laterite', density: 1.5, soft: { mine: 7, fixed: 70e6 },
    id: 'laterite', label: 'Latérites à nickel (contexte néo-calédonien)', summary: "Nappe de péridotite altérée sous climat tropical : cuirasse, limonite à nickel et cobalt, saprolite à garniérite. Le minerai suit la surface, pas une couche profonde.",
    commodities: [
      C('ni', 'Nickel (latérite)', '%', 4, 1, [60, 220, 140], 0.0047),
      C('co', 'Cobalt', '%', 0.4, 0.08, [70, 110, 235], 0.0017),
      C('sc', 'Scandium', 'g/t', 160, 60, [190, 150, 220], 16),
      C('fel', 'Fer (indicateur, non vendu)', '%', 68, 30, [235, 70, 70], 5.6),
    ],
    // nickel et cobalt : même décote que les autres métaux ; scandium : marché minuscule, valorisé très en dessous de son prix ; fer : sert à trier le minerai
    rev0: [0.9 * 140, 0.85 * 250, 0.06, 0],
    phys: { dens: [0, 0, 0, 0], mag: [0, 0, 0, 0], ip: [0, 0, 0, 0] },
    geochem: { A: [9000, 700, 60], bg: [300, 30, 5], units: ['ppm', 'ppm', 'ppm'] },
    bulkSlot: -1, placers: false, strat: LATERITE_STRAT, basement: Rock.Schist,
    fold: { a1: [2, 4], a2: [1, 2], tilt: [-0.05, 0.05], L1: [100, 150] },
    faults: { n: [2, 4], throw: [2, 6] }, stocks: [0, 0], s0: 62,
    types: [
      { name: 'Nickel de la saprolite et de la limonite', lesson: "La péridotite ne contient que 0,25 % de nickel, dispersé dans l'olivine. Sous un climat chaud et humide, la pluie dissout l'olivine : le magnésium et la silice partent, le fer reste sur place. Le nickel descend un peu et se fixe plus bas, dans les argiles et la garniérite verte de la saprolite, jusqu'à 2 ou 3 %. La limonite, au-dessus, en garde 1 à 1,5 % dans ses oxydes de fer. Il faut des millions d'années de pluie et un relief doux : sur une forte pente, l'érosion emporte le profil.", indices: ["Péridotite au substratum, jamais basalte ou schiste", "Plateaux et pentes douces", "Cuirasse rouge sombre en surface", "Sols très riches en nickel", "Garniérite le long des fractures"] },
      { name: 'Cobalt de la base de la limonite', lesson: "Le cobalt se fixe dans des oxydes de manganèse noirs (asbolane), juste au-dessus du passage entre limonite et saprolite. L'hydrométallurgie le récupère avec le nickel. La fusion en ferronickel ne le valorise pas.", indices: ["Bas de la limonite", "Enduits noirs de manganèse", "Même plateau que le nickel"] },
      { name: 'Scandium de la limonite', lesson: "Le scandium remplace le fer dans les oxydes de la limonite. Son prix au kilogramme est très élevé, mais le marché mondial ne dépasse pas quelques dizaines de tonnes par an : une seule mine le saturerait. Le jeu lui donne donc une valeur faible.", indices: ["Limonite épaisse et très ferrugineuse", "Récupérable seulement en hydrométallurgie"] },
      { name: 'Fer : repère du profil', lesson: "Ici, le fer ne se vend pas. Il dit où tu es dans le profil : environ 45 % ou plus dans la limonite, 10 à 20 % dans la saprolite, 6 % dans la péridotite saine. Les exploitants trient le minerai entre les usines avec ce type d'analyse.", indices: ["Plus de 30 % : limonite", "Moins de 30 % : saprolite ou roche saine"] },
    ],
    placerLesson: '',
    history: { deposit: (n, m) => `Obduction : une nappe de péridotite est charriée sur des basaltes et des argilites (${n} unités, ${m} m), sur un socle schisteux.` },
  },
  granite: {
    id: 'granite', label: 'Granite à métaux rares (contexte français)', summary: 'Pile sédimentaire sur un granite à plusieurs coupoles : pegmatites à lithium, greisens et skarns à étain-tungstène, filons et épisyénites uranifères.',
    commodities: [
      C('li', 'Lithium (spodumène, lépidolite)', '%', 2, 0.4, [195, 120, 215], 0.002),
      C('sn', 'Étain + tungstène', '%', 6, 0.25, [90, 82, 78], 0.00033),
      C('u', 'Uranium', '%', 0.6, 0.05, [205, 215, 60], 0.00027),
      C('ta', 'Tantale (coltan)', 'g/t', 250, 80, [120, 100, 130], 0.9),
    ],
    // $ par unité de teneur (comme les autres provinces, pas par tonne de métal) : Li2CO3 ~10 000 $/t (converti depuis le Li métal),
    // étain ~31 000 $/t, uranium (U3O8) ~85 $/lb, tantale ~220 $/kg ; ordres de grandeur approximatifs, calés pour la jouabilité : voir docs/CONSTANTES.md
    rev0: [0.6 * 530, 0.5 * 310, 0.5 * 1870, 0.4 * 0.2],
    phys: { dens: [0, 0.05, 0, 0], mag: [0, 0, 0, 0], ip: [0.1, 0.3, 0, 0] },
    geochem: { A: [400, 300, 0, 0], bg: [20, 5, 0, 0], units: ['ppm', 'ppm', 'coups/s', 'ppm'] },
    bulkSlot: -1, placers: false, strat: GRANITE_STRAT, basement: Rock.Schist,
    fold: { a1: [3, 6], a2: [1, 3], tilt: [-0.04, 0.04], L1: [90, 140] },
    faults: { n: [2, 4], throw: [2, 6] }, stocks: [1, 2], s0: 62,
    radioactive: true,
    types: [
      { name: 'Lithium des pegmatites', lesson: "Les derniers liquides d'un granite évolué, très riches en lithium, césium et tantale (pegmatites LCT), cristallisent en filons zonés autour de la coupole, un peu comme à Echassières dans l'Allier. Le lithium est porté par le spodumène ou la lépidolite, visibles en filons clairs à cristaux centimétriques. Le tantale (coltan) les accompagne en traces, comme sous-produit.", indices: ["Filons de pegmatite clairs autour du granite", "Cristaux de mica rose (lépidolite) ou de spodumène gris-vert", "Tantale en sous-produit : vérifier les teneurs associées"] },
      { name: 'Étain-tungstène des greisens', lesson: "Au sommet d'une coupole granitique, les fluides résiduels, riches en fluor et en bore, transforment le granite en greisen : quartz et muscovite, sans feldspath. La cassitérite (étain) et la wolframite ou la scheelite (tungstène) s'y concentrent, comme à Montbelleux ou Abbaretz. Au contact d'un calcaire, un skarn à scheelite peut se former.", indices: ["Greisen (roche claire, sucrée, sans feldspath) au toit du granite", "Filons de quartz à cassitérite noire", "Skarn au contact d'un calcaire, proche du granite"] },
      { name: 'Uranium des filons et épisyénites', lesson: "Dans le Limousin, l'uranium s'est concentré dans des filons et dans des épisyénites : du granite décalcifié et rendu poreux par des fluides chauds, le long de failles tardives. La roche prend une teinte rougeâtre (hématite) et devient friable. Le signal principal n'est pas chimique mais radioactif : un compteur gamma (radiométrie) détecte le rayonnement du minerai, même sous un mince recouvrement.", indices: ["Épisyénite rougeâtre et poreuse le long d'une faille dans le granite", "Forte anomalie radiométrique (rayonnement gamma)", "Après-mine sensible : résidus et surveillance à très long terme"] },
      { name: 'Tantale (coltan) associé au lithium', lesson: "Le tantale et le niobium (coltan) accompagnent le lithium dans les pegmatites les plus évoluées. Les teneurs sont faibles, en grammes par tonne, mais la valeur du tantale est élevée : c'est un sous-produit qui peut faire basculer la rentabilité d'un gisement de lithium.", indices: ["Toujours associé au lithium, dans les mêmes filons", "Teneurs en grammes par tonne, à ne pas confondre avec les pourcentages du lithium"] },
    ],
    placerLesson: '',
    history: { deposit: (n, m) => `Dépôt : ${n} unités sédimentaires sur socle schisteux, épaisseur ${m} m ; mise en place d'un granite à plusieurs coupoles, pegmatites, greisens et filons uranifères tardifs.` },
  },
  gemmes: {
    id: 'gemmes', label: 'Pierres précieuses (socle métamorphique et kimberlite)', summary: 'Socle de schistes, marbres et schistes noirs traversé par un granite à pegmatites et une cheminée de kimberlite : diamant, rubis et saphir, émeraude, tourmaline et béryl.',
    commodities: [
      C('dia', 'Diamant', 'ct/100 t', 150, 20, [210, 240, 255]),
      C('cor', 'Rubis et saphir', 'ct/100 t', 100, 10, [230, 40, 80]),
      C('eme', 'Émeraude', 'ct/100 t', 80, 8, [40, 200, 110]),
      C('tou', 'Tourmaline et béryl', 'ct/100 t', 300, 40, [250, 130, 200]),
    ],
    // valeur moyenne du carat brut (en $) / 100, fois la récupération
    rev0: [0.9 * 1.5, 0.8 * 1.5, 0.8 * 3, 0.8 * 0.2],
    phys: { dens: [0, 0, 0, 0], mag: [0, 0, 0, 0], ip: [0, 0, 0, 0] },
    geochem: { A: [300, 200, 150], bg: [0, 0, 0], units: ['grains/10 kg', 'grains/10 kg', 'grains/10 kg'] },
    bulkSlot: -1, placers: true, strat: GEM_STRAT, basement: Rock.Schist,
    fold: { a1: [4, 8], a2: [1, 3], tilt: [-0.04, 0.04], L1: [80, 120] },
    faults: { n: [2, 4], throw: [2, 6] }, stocks: [1, 1], s0: 60,
    nugget: true,
    // diamant et gemmes : traitement par milieu dense et tri optique, moins cher qu'une flottation de sulfures
    costs: { mine: 4, proc: 15, fixed: 150e6, perMt: 60e6 },
    types: [
      { name: 'Diamant de kimberlite', lesson: "Le diamant cristallise à plus de 150 km de profondeur, dans le manteau. Un magma très rapide, la kimberlite, l'arrache et le remonte en quelques heures par une cheminée verticale en forme de carotte. En surface, la cheminée fait souvent une petite dépression ronde, avec une anomalie magnétique circulaire. On la trouve en remontant les minéraux indicateurs (grenats pyropes, ilménite) dans les alluvions. Le piège : les diamants sont rares et dispersés. Un forage de quelques kilos de carotte n'en contient presque jamais, même dans une cheminée riche. Seul un échantillon en vrac de plusieurs centaines de tonnes donne une teneur fiable.", indices: ["Anomalie magnétique ronde de 100 à 300 m", "Minéraux indicateurs dans les alluvions, à remonter vers l'amont", "Roche verdâtre et friable, souvent sous une petite dépression"] },
      { name: 'Rubis et saphir des marbres', lesson: "Le corindon (rubis rouge à chrome, saphir des autres couleurs) se forme quand un calcaire est transformé en marbre au contact d'un granite chaud, dans un milieu pauvre en silice. Il est très dur et très dense : l'érosion le libère, les rivières le transportent et le concentrent dans les graviers. Beaucoup de rubis et de saphirs du monde viennent de ces gemmes alluvionnaires, en aval du marbre d'origine.", indices: ["Marbre (calcaire métamorphisé) près du granite", "Graviers de rivière en aval des marbres", "Teneurs très irrégulières : ne pas se fier à un seul forage"] },
      { name: 'Émeraude des schistes noirs', lesson: "L'émeraude est un béryl coloré en vert par le chrome ou le vanadium. Le béryllium vient des fluides granitiques ou de saumures, le chrome des schistes noirs. Les deux se rencontrent dans des veines le long des failles qui recoupent les schistes noirs (type Colombie) ou au contact pegmatite et roche mafique. Les veines sont étroites et les cristaux rares.", indices: ["Schistes noirs (argilite carbonée) recoupés par une faille", "Veines de calcite et pyrite le long de la faille", "Cristaux rares : la teneur des forages est trompeuse"] },
      { name: 'Tourmaline et béryl des pegmatites', lesson: "Les pegmatites sont les derniers liquides d'un granite, très riches en eau et en éléments rares (bore, béryllium, lithium). Les cristaux y deviennent géants. Les gemmes se forment dans des poches, au cœur des filons. Valeur au carat faible, mais teneurs plus régulières que pour les autres gemmes.", indices: ["Filons clairs rayonnant autour du granite", "Cristaux centimétriques visibles à l'affleurement", "Poches au cœur des filons"] },
    ],
    placerLesson: "Le corindon et le diamant sont durs et denses : l'érosion les libère et les rivières les concentrent dans les graviers, là où le courant ralentit. Suivre le réseau de rivières vers l'amont pour trouver la source.",
    history: { deposit: (n, m) => `Dépôt puis métamorphisme : ${n} unités de schistes, marbres et schistes noirs, épaisseur ${m} m ; intrusion d'un granite à pegmatites, puis d'une cheminée de kimberlite.` },
  },
  carriere: {
    id: 'carriere', label: 'Carrière (granulats et roches, contexte français)', summary: 'Plateau calcaire sur socle granitique, vallée alluviale : granulats, sables et graviers, pierre de taille, calcaire à ciment.',
    commodities: [
      C('gr', 'Granulat concassé', '%', 100, 60, [200, 200, 210]),
      C('sg', 'Sables et graviers', '%', 100, 50, [230, 200, 120]),
      C('pt', 'Pierre de taille', '%', 100, 20, [250, 240, 200]),
      C('ca', 'Calcaire à ciment', '%', 100, 80, [150, 200, 240]),
    ],
    // prix rendu chantier en euros par tonne (le transport est déduit à part), divisés par 100 (teneur en %)
    rev0: [0.22, 0.2, 1.1, 0.12],
    phys: { dens: [0, -0.4, 0, 0], mag: [0, 0, 0, 0], ip: [0, 0, 0, 0] },
    geochem: { A: [0, 0, 0], bg: [0, 0, 0], units: ['', '', ''] },
    bulkSlot: -1, placers: false, strat: QUARRY_STRAT, basement: Rock.Granite,
    fold: { a1: [1, 2.5], a2: [0.5, 1.5], tilt: [-0.03, 0.03], L1: [120, 170] },
    faults: { n: [2, 4], throw: [2, 5] }, stocks: [0, 0], s0: 50,
    quarry: { mine: 2.5, proc: 3.5, fixed: 6e6, perMt: 9e6, perTkm: 0.1 },
    currency: '€',
    types: [
      { name: 'Granulat concassé', lesson: "Le granulat est la ressource minérale la plus exploitée en France, environ 400 millions de tonnes par an, surtout pour le béton et les routes. On cherche une roche dure et saine : granite, calcaire compact, roche volcanique. Près d'une faille, la roche est broyée et fracturée : elle s'use vite (mauvais coefficient Los Angeles). Près de la surface, elle est altérée. La géologie ne suffit pas : une tonne vaut environ 11 €, et chaque kilomètre de camion coûte environ 0,10 € par tonne. Une carrière trop loin de la ville ne vend rien.", indices: ["Roche dure à l'affleurement, loin des failles", "Peu de terre et de roche altérée à décaper", "Proximité de la ville : le transport décide"] },
      { name: 'Sables et graviers alluvionnaires', lesson: "Les rivières ont déposé sables et graviers dans leur vallée. Ils s'extraient sans explosif et se trient simplement, mais ils sont dans la nappe et près des cours d'eau : la réglementation (ICPE, schéma régional des carrières) encadre fortement ces sites, et la remise en état est obligatoire.", indices: ["Fond de vallée, alluvions récentes", "Épaisseur limitée : quelques mètres", "Contraintes fortes près de la rivière et de la nappe"] },
      { name: 'Pierre de taille', lesson: "Pour la pierre de taille, il faut des blocs sains de plusieurs mètres cubes : la moindre fracture les ruine. Le rendement en blocs marchands dépasse rarement 30 % du volume abattu, mais un bloc se vend dix fois plus cher qu'un granulat. On cherche le cœur d'un banc massif, loin des failles et sous la zone altérée.", indices: ["Banc massif de calcaire ou granite, sans fracture", "Loin des failles", "Sous la frange altérée de surface"] },
      { name: 'Calcaire à ciment', lesson: "Une cimenterie consomme un calcaire riche en carbonate de calcium (plus de 80 % de CaCO3), mélangé à un peu d'argile. Près des contacts avec l'argilite, le calcaire devient marneux et perd en pureté. La valeur à la tonne est faible : la carrière est en général collée à la cimenterie.", indices: ["Calcaire épais et pur", "Loin du contact avec l'argilite", "Analyse chimique des forages (CaCO3)"] },
    ],
    placerLesson: '',
    history: { deposit: (n, m) => `Dépôt : plateau de ${n} unités calcaires et gréseuses sur socle granitique, épaisseur ${m} m ; vallée alluviale récente.` },
  },
  mixte: {
    ore: 'sulfide',
    id: 'mixte', label: 'Province mixte (historique)', summary: 'Pile sédimentaire plissée et plusieurs types de gîtes, sans cohérence tectonique.',
    commodities: [CU_COM, AU_COM, PZ_COM, FE_COM],
    rev0: [0.85 * 110, 0.75 * 104, 0.48 * 25, 0.9 * 1.5],
    phys: { dens: [0.15, 0, 0.15, 0.6], mag: [0.15, 0, 0, 0.9], ip: [0.8, 0.2, 0.7, 0] },
    geochem: { A: [500, 400, 1500], bg: [25, 2, 80], units: ['ppm', 'ppb', 'ppm'] },
    bulkSlot: 3, placers: true, strat: MIXTE_STRAT, basement: Rock.Schist,
    fold: { a1: [8, 13], a2: [2, 5], tilt: [-0.05, 0.05], L1: [70, 110] },
    faults: { n: [2, 4], throw: [3, 8] }, stocks: [1, 2], s0: 66,
    types: [
      { name: 'Cuivre : porphyre et skarn', lesson: "Le cuivre se concentre en coquille autour du toit d'un stock granitique et dans les calcaires de contact (skarn). Indices : stock circulaire, auréole de cornéenne ou de skarn, anneau de polarisation provoquée. Au-dessus de la nappe le cuivre est lessivé, juste dessous il est enrichi (supergène).", indices: ["Stock circulaire et dykes rayonnants à l'affleurement", "Auréole de cornéenne ou de skarn au contact des calcaires", "Anneau de polarisation provoquée autour du stock"] },
      { name: 'Or orogénique sur failles', lesson: "L'or est piégé dans des filons étroits sur des failles à fort pendage, en lentilles irrégulières. Un forage qui rate le plan d'une dizaine de mètres passe à côté : il faut recouper la faille avec des forages bien orientés.", indices: ["Faille à fort pendage qui décale les couches", "Or en géochimie des sols, aligné sur une structure", "Intercepts courts et riches dans les forages qui recoupent la faille"] },
      { name: 'Plomb et zinc stratiformes', lesson: "Le Pb-Zn est lié à une couche d'argilite carbonée : continuité latérale forte. Le graphite de la même argilite donne aussi une anomalie de polarisation provoquée, sans minerai.", indices: ["Couche d'argilite carbonée sombre", "Polarisation provoquée forte (attention au graphite)", "Continuité latérale d'un forage à l'autre"] },
      { name: 'Fer : formation ferrifère', lesson: "Couche dense et magnétique, enrichie près de la surface par lessivage de la silice. Minerai de masse : faible marge, gros tonnages, chemin de fer.", indices: ["Anomalie magnétique et gravimétrique en bande", "Couche rouge sombre dans la pile", "Teneurs plus fortes près de la surface"] },
    ],
    placerLesson: "L'or détritique est transporté par les cours d'eau et se dépose dans les alluvions en aval des sources.",
    history: { deposit: (n, m) => `Dépôt : ${n} unités sédimentaires et volcaniques sur socle schisteux, épaisseur ${m} m.` },
  },
  arc: {
    ore: 'sulfide',
    id: 'arc', label: 'Arc magmatique (magmato-hydrothermal)', summary: 'Pile volcanique et carbonatée traversée par des plutons : porphyre cuprifère, skarn et épithermal.',
    commodities: [CU_COM, C('au', 'Or', 'g/t', 12, 1, [255, 235, 60], 0.004), C('pz', 'Zinc + plomb (skarn)', '%', 14, 3, [60, 170, 255], 0.0078), C('fe', 'Fer (skarn à magnétite)', '%', 68, 50, [235, 70, 70], 5.6)],
    rev0: [0.85 * 110, 0.75 * 104, 0.48 * 25, 0.9 * 1.5],
    phys: { dens: [0.15, 0, 0.15, 0.6], mag: [0.15, 0, 0, 0.9], ip: [0.8, 0.2, 0.7, 0] },
    geochem: { A: [500, 400, 1500], bg: [25, 2, 80], units: ['ppm', 'ppb', 'ppm'] },
    bulkSlot: 3, placers: true, strat: ARC_STRAT, basement: Rock.Schist,
    fold: { a1: [3, 6], a2: [1, 3], tilt: [-0.04, 0.04], L1: [90, 140] },
    faults: { n: [2, 4], throw: [2, 6] }, stocks: [2, 3], s0: 66,
    types: [
      { name: 'Cuivre : porphyre et skarn', lesson: "Un porphyre cuprifère se forme au toit d'un pluton : les fluides magmatiques fracturent la roche et déposent des sulfures en coquille autour du cœur stérile. Là où le pluton touche un calcaire, un skarn se forme, riche en cuivre et en magnétite. Indices : stock circulaire, auréole de cornéenne, anneau de polarisation provoquée, magnétisme au contact. Au-dessus de la nappe le cuivre est lessivé, juste dessous il est enrichi (supergène).", indices: ["Stock circulaire, dykes de porphyre rayonnants", "Anneau de polarisation provoquée et anomalie magnétique au contact", "Cuivre en géochimie des sols au-dessus du toit du pluton"] },
      { name: 'Or épithermal et porphyrique', lesson: "L'or épithermal se dépose près de la surface, dans les veines et failles des volcanites, à faible profondeur : c'est le haut du système magmatique. L'or porphyrique accompagne le cuivre. Les teneurs sont irrégulières, en lentilles, et le filon est étroit : il faut recouper la structure.", indices: ["Failles et veines dans les volcanites, près de la surface", "Or en géochimie des sols aligné sur une faille", "Intercepts riches mais courts : forer à contre-pendage"] },
      { name: 'Zinc et plomb de skarn distal', lesson: "À distance du pluton, les fluides plus froids déposent zinc et plomb dans les calcaires. C'est la zonation classique d'un système magmatique : cuivre au centre, zinc-plomb en périphérie.", indices: ["Calcaires à distance du pluton", "Zonation : cuivre au centre, zinc et plomb en périphérie", "Polarisation provoquée modérée dans les calcaires"] },
      { name: 'Fer : skarn à magnétite', lesson: "La magnétite du skarn est dense et magnétique : le magnétisme la cartographie bien. Minerai de masse à faible marge, il exige le chemin de fer et de gros tonnages.", indices: ["Forte anomalie magnétique au contact du pluton et du calcaire", "Anomalie gravimétrique (magnétite dense)", "Skarn brun-rouge à l'affleurement"] },
    ],
    placerLesson: "L'or détritique des filons épithermaux est transporté par les cours d'eau vers les alluvions. Suivre le réseau hydrographique vers l'aval.",
    history: { deposit: (n, m) => `Dépôt : arc volcanique, ${n} unités de volcanites, tufs et calcaires sur socle schisteux, épaisseur ${m} m.` },
  },
  layered: {
    id: 'layered', label: 'Intrusion litée (orthomagmatique)', summary: 'Complexe mafique-ultramafique à litage magmatique incliné : récif à platinoïdes, chromitite et sulfures de Ni-Cu à la base.',
    commodities: [
      C('ni', 'Nickel (sulfures)', '%', 2.5, 0.6, [60, 220, 140], 0.0047),
      C('pge', 'Platinoïdes', 'g/t', 12, 2, [230, 230, 245], 0.001),
      C('cu', 'Cuivre (sulfures)', '%', 1.5, 0.3, [255, 140, 40], 0.0027),
      C('cr', 'Chromite (Cr2O3)', '%', 45, 25, [190, 90, 200], 0.019),
    ],
    rev0: [0.8 * 140, 0.75 * 31, 0.85 * 110, 0.9 * 2.8],
    phys: { dens: [0.5, 0, 0.15, 1.2], mag: [0.2, 0, 0.1, 0.5], ip: [0.9, 0.2, 0.7, 0] },
    geochem: { A: [700, 300, 900], bg: [60, 3, 40], units: ['ppm', 'ppb', 'ppm'] },
    bulkSlot: -1, placers: false, strat: LAYERED_STRAT, basement: Rock.Schist,
    fold: { a1: [1.5, 3], a2: [0.5, 1.5], tilt: [0.12, 0.2], L1: [110, 160] },
    faults: { n: [1, 3], throw: [1.5, 4] }, stocks: [0, 0], s0: 60,
    types: [
      { name: 'Nickel-cuivre sulfuré de base', lesson: "Quand un magma mafique contamine la roche encaissante, une goutte de sulfure immiscible se sépare, capte le nickel, le cuivre et les platinoïdes, et coule vers le plancher de l'intrusion. Les amas se piègent dans les dépressions et embayments du contact de base. Géophysique : les sulfures massifs sont très chargeables (polarisation provoquée) et magnétiques si pyrrhotine.", indices: ["Base de l'intrusion, contre le socle schisteux", "Anomalie de polarisation provoquée forte et localisée", "Creux et embayments du contact de base"] },
      { name: 'Récif à platinoïdes', lesson: "Un récif est une couche très mince, très continue, riche en platinoïdes, au toit de la zone critique (type Merensky). Les teneurs sont élevées mais l'épaisseur est faible : l'exploitation est étroite, donc coûteuse par tonne. La continuité latérale est excellente, ce qui rend l'estimation facile le long du litage et difficile en travers.", indices: ["Toit de la zone critique (pyroxénite sous gabbro)", "Couche mince très continue : quelques forages suffisent à la suivre", "Platinoïdes en géochimie des sols le long de la bande d'affleurement"] },
      { name: 'Cuivre associé aux sulfures', lesson: "Le cuivre accompagne le nickel dans les sulfures magmatiques : il est un sous-produit du minerai de nickel, avec les platinoïdes.", indices: ["Toujours avec le nickel, à la base de l'intrusion", "Même géophysique que les sulfures de nickel"] },
      { name: 'Chromitite (type UG2)', lesson: "La chromitite se forme par cristallisation précoce de chromite qui s'accumule en couches très denses. Elle est extrêmement dense et magnétique : gravimétrie et magnétisme la repèrent. Sa continuité est kilométrique, seule son épaisseur limite le tonnage.", indices: ["Couche noire très mince dans la zone critique", "Anomalie gravimétrique en bande (chromite très dense)", "Bande magnétique parallèle au litage"] },
    ],
    placerLesson: '',
    history: { deposit: (n, m) => `Mise en place : intrusion litée de ${n} zones cumulatives (péridotite, pyroxénite, chromitite, gabbro, anorthosite) sur socle schisteux, épaisseur ${m} m.` },
  },
};

export const PROVINCE_IDS: ProvinceId[] = ['arc', 'layered', 'granite', 'mixte', 'carriere', 'gemmes'];

/** Province tirée de la graine entre les deux provinces magmatiques, sauf si imposée. */
export function provinceFor(seed: number, forced?: ProvinceId): Province {
  if (forced) return PROVINCES[forced];
  const r = mulberry32(seed * 211 + 17)();
  return PROVINCES[r < 1 / 3 ? 'arc' : r < 2 / 3 ? 'layered' : 'granite'];
}

/** Active les définitions de substances de la province (état global pour l'interface). */
export function activateProvince(p: Province) {
  applyCommodities(p.commodities);
  void COMMODITIES;
}
