import { Alt, ALT_INFO, CELL_M, NX, faultWiggle, type World } from './geology/engine';
import { COMMODITIES, ROCK_INFO, Rock } from './geology/rocks';
import { bestIntercept, type Hole } from './drill';

/** État d'un maillon du système minéral, vu par un forage. */
export type Link = 'prouvé' | 'probable' | 'non observé' | 'absent ici';

export interface SystemReading {
  source: { state: Link; text: string };
  transport: { state: Link; text: string };
  trap: { state: Link; text: string };
  preservation: { state: Link; text: string };
  /** où chercher ensuite, déduit de la zonation */
  vector: string;
  /** cause résumée d'un forage stérile, null s'il est minéralisé */
  barrenCause: 'hors système' | 'système sans piège' | 'lessivé' | 'horizon non atteint' | null;
}

const at = (k: number) => `${k * CELL_M} m`;
const first = (h: Hole, pred: (k: number) => boolean) => { for (let k = 0; k < h.cells; k++) if (pred(k)) return k; return -1; };
const dirName = (az: number) => ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest'][Math.round(az / 45) % 8];
/** distance perpendiculaire (signée) d'un point du forage au plan de faille, ondulé le long de la strike */
const faultSigned = (px: number, py: number, pz: number, f: World['faultPlanes'][number]) => {
  const along = (px - f.cx) * f.sx + (py - f.cy) * f.sy;
  return { s: (px - f.cx) * f.nx + (py - f.cy) * f.ny + (pz - f.cz) * f.nz - faultWiggle(f.seed, along), along };
};

/** Lecture du forage selon le système minéral : source, transport, piège, préservation, et vecteur vers la cible. */
export function readHole(w: World, h: Hole): SystemReading {
  const intercepts = COMMODITIES.map((c, i) => ({ c, ic: bestIntercept(h, i) })).filter((o) => o.ic);
  const trapped = intercepts.length > 0;
  const trapText = trapped
    ? intercepts.map((o) => `${o.c.name.toLowerCase()} ${o.ic!.avg.toFixed(o.c.factor > 20 ? 0 : 2).replace('.', ',')} ${o.c.unit} sur ${o.ic!.to - o.ic!.from} m (à ${o.ic!.from} m)`).join(' ; ')
    : 'aucun intervalle au-dessus des seuils';
  const kOx = first(h, (k) => h.alt[k] === Alt.Oxidized);
  let kOxEnd = kOx;
  for (let k = 0; k < h.cells; k++) if (h.alt[k] === Alt.Oxidized) kOxEnd = k + 1;

  if (w.province.id === 'gemmes') {
    const kKim = first(h, (k) => h.rock[k] === Rock.Kimberlite);
    const kPeg = first(h, (k) => h.rock[k] === Rock.Pegmatite);
    const kMar = first(h, (k) => h.rock[k] === Rock.Marble);
    const kBlk = first(h, (k) => h.rock[k] === Rock.CarbShale);
    const kGr = first(h, (k) => h.rock[k] === Rock.Granite);
    const hosts = [kKim >= 0 ? `kimberlite à ${at(kKim)}` : '', kPeg >= 0 ? `pegmatite à ${at(kPeg)}` : '', kMar >= 0 ? `marbre à ${at(kMar)}` : '', kBlk >= 0 ? `schistes noirs à ${at(kBlk)}` : ''].filter(Boolean);
    const caution = h.bulk ? '' : ' (teneurs de carotte non fiables : effet pépite)';
    return {
      source: { state: kKim >= 0 || kGr >= 0 ? 'prouvé' : 'non observé', text: kKim >= 0 ? 'kimberlite : magma venu du manteau, porteur possible de diamants' : kGr >= 0 ? 'granite traversé : source des fluides et des pegmatites' : 'ni kimberlite ni granite dans ce forage' },
      transport: { state: hosts.length ? 'probable' : 'non observé', text: hosts.length ? `roches hôtes traversées : ${hosts.join(', ')}` : 'aucune roche hôte de gemmes' },
      trap: { state: trapped ? (h.bulk ? 'prouvé' : 'probable') : hosts.length ? 'non observé' : 'absent ici', text: trapped ? `${trapText}${caution}` : hosts.length ? `aucune pierre dans la carotte${caution} : cela ne prouve pas que la roche est stérile` : 'pas de roche hôte, pas de gemmes' },
      preservation: { state: 'prouvé', text: kKim >= 0 ? 'la kimberlite est tendre et s\'altère vite : elle forme souvent une dépression' : 'gemmes très résistantes : elles survivent à l\'érosion et passent dans les graviers' },
      vector: kKim >= 0 ? (h.bulk ? 'Tu as la vraie teneur de la cheminée. Délimite son contour avec quelques forages, puis estime.' : 'Tu es dans la cheminée. Ne juge pas sa richesse sur la carotte : fais un échantillon en vrac.') : kMar >= 0 && kGr < 0 ? 'Marbre : le corindon est près du contact avec le granite. Les graviers en aval peuvent en concentrer.' : 'Cherche une anomalie magnétique ronde et remonte les minéraux indicateurs vers l\'amont.',
      barrenCause: trapped ? null : hosts.length ? 'système sans piège' : 'hors système',
    };
  }
  if (w.province.id === 'carriere') {
    const kHard = first(h, (k) => h.grade[0][k] >= 0.6);
    const kAllu = first(h, (k) => h.rock[k] === Rock.Alluvium);
    const kShale = first(h, (k) => h.rock[k] === Rock.Shale);
    const kFault = first(h, (k) => w.faultPlanes.some((f) => { const { s, along } = faultSigned(h.px[k], h.py[k], h.pz[k], f); return Math.abs(s) < 3 && Math.abs(along) < f.halfLen; }));
    const over = kHard < 0 ? h.cells : kHard;
    return {
      source: { state: kHard >= 0 ? 'prouvé' : 'non observé', text: kHard >= 0 ? `roche saine et dure atteinte à ${at(kHard)} (${ROCK_INFO[h.rock[kHard]].name.toLowerCase()})` : 'aucune roche assez dure et saine dans ce forage' },
      transport: { state: kAllu >= 0 ? 'prouvé' : 'non observé', text: kAllu >= 0 ? `alluvions (sables et graviers) dès ${at(kAllu)}` : 'pas d\'alluvions : on est hors de la vallée' },
      trap: { state: trapped ? 'prouvé' : 'absent ici', text: trapped ? trapText : 'aucun intervalle conforme aux seuils de qualité' },
      preservation: { state: kFault >= 0 ? 'probable' : 'prouvé', text: `${over * CELL_M} m de terrain à décaper avant la roche conforme${kShale >= 0 ? ` ; argilite à ${at(kShale)} (stérile, et calcaire marneux autour)` : ''}${kFault >= 0 ? ` ; zone de faille à ${at(kFault)} : roche fracturée, mauvaise résistance` : ''}` },
      vector: kFault >= 0 ? 'Tu es près d\'une faille : la roche y est broyée. Écarte-toi de la faille pour trouver une roche saine, surtout pour la pierre de taille.' : over > 2 ? 'Beaucoup de découverture : cherche un endroit où la roche saine affleure, sur un relief ou un versant.' : 'Roche saine près de la surface : bon site. Vérifie la distance à la ville dans l\'onglet Exploiter.',
      barrenCause: trapped ? null : 'hors système',
    };
  }
  if (w.province.id === 'granite') {
    const kGr = first(h, (k) => h.rock[k] === Rock.Granite);
    const kGrs = first(h, (k) => h.rock[k] === Rock.Greisen);
    const kPeg = first(h, (k) => h.rock[k] === Rock.Pegmatite);
    const kEpi = first(h, (k) => h.rock[k] === Rock.Episyenite);
    const kSkarn = first(h, (k) => h.rock[k] === Rock.Skarn);
    const kFault = first(h, (k) => w.faultPlanes.some((f) => { const { s, along } = faultSigned(h.px[k], h.py[k], h.pz[k], f); return Math.abs(s) < 4 && Math.abs(along) < f.halfLen; }));
    const hosts = [kGrs >= 0 ? `greisen à ${at(kGrs)}` : '', kPeg >= 0 ? `pegmatite à ${at(kPeg)}` : '', kEpi >= 0 ? `épisyénite à ${at(kEpi)}` : '', kSkarn >= 0 ? `skarn à ${at(kSkarn)}` : ''].filter(Boolean);
    return {
      source: { state: kGr >= 0 ? 'prouvé' : 'non observé', text: kGr >= 0 ? `granite traversé à ${at(kGr)} : source des pegmatites, du greisen et des fluides uranifères` : 'aucun granite dans ce forage' },
      transport: { state: kFault >= 0 || hosts.length ? 'probable' : 'non observé', text: [kFault >= 0 ? `faille recoupée à ${at(kFault)}` : '', hosts.length ? `roches hôtes traversées : ${hosts.join(', ')}` : ''].filter(Boolean).join(' ; ') || 'ni faille ni roche hôte traversée' },
      trap: { state: trapped ? 'prouvé' : hosts.length ? 'absent ici' : 'non observé', text: trapped ? trapText : hosts.length ? 'roches hôtes traversées, mais sans teneur suffisante ici' : 'pas de roche hôte, pas de piège' },
      preservation: { state: 'prouvé', text: kEpi >= 0 ? 'épisyénite : granite décalcifié et poreux, souvent rougi par l\'hématite' : 'pas de particularité notable' },
      vector: kEpi >= 0 ? 'Tu es dans une épisyénite. L\'uranium suit les failles tardives dans le granite : vérifie la radiométrie le long de cette faille.' : kGrs >= 0 ? 'Tu es dans le greisen, au toit de la coupole. L\'étain-tungstène y est le plus riche près des filons de quartz.' : kPeg >= 0 ? 'Tu es dans une pegmatite. Le lithium et le tantale sont zonés : un forage voisin peut être bien plus pauvre ou plus riche.' : kGr >= 0 ? 'Granite sain, sans greisen ni pegmatite ni faille proche : cherche le sommet de la coupole ou une faille tardive.' : 'Cherche une anomalie radiométrique, ou le contact du granite en géophysique et à l\'affleurement.',
      barrenCause: trapped ? null : hosts.length ? 'système sans piège' : 'hors système',
    };
  }
  if (w.province.id === 'vms') {
    const kMs = first(h, (k) => h.rock[k] === Rock.MassiveSulfide), kChl = first(h, (k) => h.alt[k] === Alt.Chloritic), kSer = first(h, (k) => h.alt[k] === Alt.Phyllic), kBlk = first(h, (k) => h.rock[k] === Rock.CarbShale);
    // horizon porteur : passage des schistes noirs (ou de l'amas) aux laves en descendant
    const kHor = first(h, (k) => k > 0 && h.rock[k] === Rock.Volcanics && (h.rock[k - 1] === Rock.CarbShale || h.rock[k - 1] === Rock.MassiveSulfide));
    const pzMax = Math.max(0, ...h.grade[2]) * COMMODITIES[2].factor, cuMax = Math.max(0, ...h.grade[0]) * COMMODITIES[0].factor;
    return {
      source: { state: kChl >= 0 ? 'prouvé' : kSer >= 0 || kMs >= 0 ? 'probable' : 'non observé', text: kChl >= 0 ? `lave verdie par la chlorite à ${at(kChl)} : tu es dans le conduit d'une source chaude` : kSer >= 0 ? `lave blanchie à séricite et pyrite à ${at(kSer)} : la source chaude est à côté` : kMs >= 0 ? 'l\'amas prouve une source chaude, mais son conduit n\'est pas dans ce forage' : 'aucune trace de source chaude' },
      transport: { state: kChl >= 0 || kSer >= 0 ? 'prouvé' : 'non observé', text: kChl >= 0 || kSer >= 0 ? 'l\'eau de mer chauffée a traversé ces laves et les a transformées' : 'laves non altérées, ou non atteintes' },
      trap: { state: trapped ? 'prouvé' : kHor >= 0 ? 'absent ici' : 'non observé', text: trapped ? `${trapText}${kMs >= 0 ? ` ; sulfures massifs à ${at(kMs)}` : ''}` : kHor >= 0 ? `contact entre schistes noirs et laves recoupé à ${at(kHor)}, sans amas ici` : 'contact entre schistes noirs et laves non recoupé' },
      preservation: { state: kOx >= 0 ? 'probable' : 'prouvé', text: kOx >= 0 ? `chapeau de fer de ${at(kOx)} à ${at(kOxEnd)} : zinc et cuivre lessivés, or resté sur place` : kBlk >= 0 ? 'les schistes noirs ont recouvert et protégé le fond marin' : 'pas d\'oxydation notable dans ce forage' },
      vector: kMs >= 0 ? (pzMax > 4 * cuMax ? 'Beaucoup de zinc, peu de cuivre : tu es au sommet ou en bordure. Le conduit à cuivre est vers le centre de la lentille, et dessous.' : 'Du cuivre dans les sulfures massifs : tu es près du conduit. Continue de forer sous l\'amas, puis cherche la bordure à zinc.') + ' Les amas vont par groupes : suis le même contact.'
        : kChl >= 0 ? 'Tu es dans le conduit : l\'amas est juste au-dessus, au contact avec les schistes noirs, sauf si l\'érosion l\'a emporté.'
        : kSer >= 0 ? 'Tu es dans l\'auréole du conduit. Rapproche-toi de la lave verdie : l\'amas est au-dessus d\'elle, à moins de 200 m.'
        : kHor >= 0 ? 'Bon horizon, mauvais endroit. Suis ce contact vers un point où gravimétrie et polarisation provoquée sont fortes ensemble : le schiste noir seul est chargeable, mais léger.'
        : first(h, (k) => h.alt[k] === Alt.Graphitic) >= 0 ? 'Schiste noir riche en graphite : c\'est lui qui donne le signal en polarisation provoquée. Vérifie la gravimétrie avant de forer ailleurs, et vise le contact avec les laves, plus bas.'
        : kBlk >= 0 ? 'Tu es dans les schistes noirs, au-dessus de l\'horizon porteur : fore plus profond, jusqu\'aux laves.'
        : 'Cherche le contact entre schistes noirs et laves : tous les amas de ce monde y sont posés.',
      barrenCause: trapped ? null : kSer >= 0 || kChl >= 0 ? 'système sans piège' : kHor >= 0 ? 'hors système' : 'horizon non atteint',
    };
  }
  if (w.province.id === 'laterite') {
    const kPer = first(h, (k) => h.rock[k] === Rock.Peridotite), kLim = first(h, (k) => h.rock[k] === Rock.Limonite), kSap = first(h, (k) => h.rock[k] === Rock.Saprolite), kCap = first(h, (k) => h.rock[k] === Rock.Ferricrete);
    const parent = kPer >= 0 || kLim >= 0 || kSap >= 0;
    const profile = [kCap >= 0 ? `cuirasse à ${at(kCap)}` : '', kLim >= 0 ? `limonite à ${at(kLim)}` : '', kSap >= 0 ? `saprolite à ${at(kSap)}` : '', kPer >= 0 ? `péridotite saine à ${at(kPer)}` : ''].filter(Boolean).join(', ');
    const nickel = !!bestIntercept(h, 0) || !!bestIntercept(h, 1), deep = h.cells > 15;
    return {
      source: { state: parent ? 'prouvé' : 'absent ici', text: parent ? 'péridotite ou son altération : la roche mère du nickel est là' : 'pas de péridotite : aucune latérite à nickel ne peut se former ici' },
      transport: { state: kLim >= 0 || kSap >= 0 ? 'prouvé' : 'non observé', text: kLim >= 0 || kSap >= 0 ? `la pluie a dissous la roche et déplacé le nickel vers le bas : ${profile}` : 'pas de profil d\'altération conservé' },
      trap: { state: nickel ? 'prouvé' : 'absent ici', text: nickel ? trapText : 'aucun intervalle à nickel ou cobalt au-dessus des seuils' },
      preservation: { state: kCap >= 0 ? 'prouvé' : kLim >= 0 || kSap >= 0 ? 'probable' : 'non observé', text: kCap >= 0 ? 'la cuirasse dure protège le profil de l\'érosion' : kLim >= 0 || kSap >= 0 ? 'profil conservé, sans cuirasse épaisse' : 'le profil a pu être décapé, surtout sur une pente' },
      vector: !parent ? 'Change de roche : reviens sur la péridotite, repérable par son magnétisme.'
        : `${nickel ? 'Suis le plateau : le minerai épouse la surface. Resserre les forages pour placer la limite entre limonite et saprolite, qui décide du procédé.' : 'Cherche un plateau ou une pente douce sur la péridotite : sur une forte pente, l\'érosion emporte le profil.'}${deep ? ' Inutile de forer profond : sous la saprolite, la péridotite saine ne contient que 0,25 % de nickel.' : ''}`,
      barrenCause: nickel ? null : parent ? 'lessivé' : 'hors système',
    };
  }
  if (w.province.id === 'layered') {
    const layered = new Set(w.province.strat.map((u) => u.rock));
    const kLay = first(h, (k) => layered.has(h.rock[k]));
    const kChr = first(h, (k) => h.rock[k] === Rock.Chromitite);
    const kPyx = first(h, (k) => h.rock[k] === Rock.Pyroxenite);
    const kBase = first(h, (k) => h.alt[k] === Alt.Contaminated || h.rock[k] === Rock.Schist);
    const horizons = [kPyx >= 0 ? `zone critique (pyroxénite) à ${at(kPyx)}` : '', kChr >= 0 ? `chromitite à ${at(kChr)}` : '', kBase >= 0 ? `contact de base à ${at(kBase)}` : ''].filter(Boolean);
    const b = w.bedding(h.x, h.y, w.topZ[h.y * NX + h.x]);
    const vector = b
      ? `Le litage plonge de ${b.dip}° vers le ${dirName(b.dipDir)} : en allant vers le ${dirName(b.dipDir)}, chaque couche est plus profonde ; vers le ${dirName((b.dipDir + 180) % 360)}, elle remonte et peut affleurer. ${kPyx < 0 ? 'Ton forage n\'a pas atteint la zone critique : fore plus long, ou plus en amont du pendage.' : ''}`
      : 'Le collet est sur une roche sans litage : place le forage sur la bande litée.';
    return {
      source: { state: kLay >= 0 ? 'prouvé' : 'non observé', text: kLay >= 0 ? 'magma mafique et ultramafique venu du manteau (roches litées traversées)' : 'aucune roche de l\'intrusion traversée' },
      transport: { state: kLay >= 0 ? 'probable' : 'non observé', text: 'le métal voyage dans le magma lui-même, pas dans un fluide' },
      trap: { state: trapped ? 'prouvé' : horizons.length ? 'absent ici' : 'non observé', text: trapped ? trapText : horizons.length ? `horizons traversés sans teneur suffisante : ${horizons.join(', ')}` : 'aucun horizon porteur traversé (récif, chromitite, base)' },
      preservation: { state: 'prouvé', text: 'les couches magmatiques sont stables : pas de lessivage notable' },
      vector,
      barrenCause: trapped ? null : horizons.length ? 'système sans piège' : 'horizon non atteint',
    };
  }

  // arc magmatique (et province mixte) : système porphyrique, skarn et épithermal
  const kInt = first(h, (k) => h.rock[k] === Rock.Granite || h.rock[k] === Rock.Porphyry);
  const zones = [Alt.Potassic, Alt.Phyllic, Alt.Propylitic, Alt.AdvArgillic].map((a) => ({ a, k: first(h, (k) => h.alt[k] === a) })).filter((z) => z.k >= 0);
  const has = (a: number) => zones.some((z) => z.a === a);
  const kFault = first(h, (k) => w.faultPlanes.some((f) => { const { s, along } = faultSigned(h.px[k], h.py[k], h.pz[k], f); return Math.abs(s) < 1.5 && Math.abs(along) < f.halfLen; }));
  const kSkarn = first(h, (k) => h.rock[k] === Rock.Skarn);
  const zoneTxt = zones.map((z) => `${ALT_INFO[z.a].name.toLowerCase()} à ${at(z.k)}`).join(', ');
  const source: SystemReading['source'] = kInt >= 0 ? { state: 'prouvé', text: `intrusion traversée à ${at(kInt)} (${ROCK_INFO[h.rock[kInt]].name.toLowerCase()})` }
    : has(Alt.Potassic) ? { state: 'prouvé', text: 'altération potassique : le cœur chaud d\'un système magmatique est là' }
    : zones.length ? { state: 'probable', text: 'altération hydrothermale sans intrusion : un pluton est proche, mais pas sous le collet' }
    : { state: 'non observé', text: 'ni intrusion ni altération : pas de source de fluides ici' };
  const transport: SystemReading['transport'] = kFault >= 0 || has(Alt.Phyllic) || has(Alt.AdvArgillic)
    ? { state: 'prouvé', text: [kFault >= 0 ? `faille recoupée à ${at(kFault)}` : '', zoneTxt ? `fluides passés : ${zoneTxt}` : ''].filter(Boolean).join(' ; ') }
    : has(Alt.Propylitic) ? { state: 'probable', text: `seule l'auréole propylitique (${zoneTxt}) : les fluides ont à peine atteint ce point` }
    : { state: 'non observé', text: 'aucune faille ni altération : les fluides ne sont pas passés ici' };
  const trap: SystemReading['trap'] = trapped ? { state: 'prouvé', text: `${trapText}${kSkarn >= 0 ? ` ; skarn à ${at(kSkarn)} (contact réactif avec le calcaire)` : ''}` }
    : { state: zones.length || kFault >= 0 ? 'absent ici' : 'non observé', text: zones.length || kFault >= 0 ? 'les fluides sont passés, mais n\'ont rien déposé ici (pas de chute de température, de contact réactif ou de mélange)' : 'pas de piège sans fluides' };
  const preservation: SystemReading['preservation'] = kOx >= 0
    ? { state: 'probable', text: `zone oxydée (chapeau de fer) de ${at(kOx)} à ${at(kOxEnd)} : au-dessus de la nappe, le cuivre est lessivé ; il peut être reconcentré juste dessous (enrichissement supergène)` }
    : { state: 'prouvé', text: 'pas d\'oxydation notable dans ce forage' };
  const vector = has(Alt.Potassic)
    ? 'Tu es dans le cœur potassique. Le cuivre se concentre souvent au contact potassique-phyllique, en coquille autour et au-dessus. Si le cœur est stérile, la coquille riche est peut-être plus haut, ou déjà érodée.'
    : has(Alt.Phyllic)
      ? 'Tu es dans la coquille phyllique à pyrite : c\'est l\'enveloppe du porphyre. Le cœur potassique, souvent plus riche en cuivre à sa bordure, est en dessous et vers le pluton.'
      : has(Alt.Propylitic)
        ? 'Tu es en périphérie propylitique, la partie la plus froide du système. Le cœur (phyllique puis potassique) est vers le pluton, en général à 100 ou 200 m.'
        : has(Alt.AdvArgillic)
          ? 'Lessivage acide épithermal en surface : l\'or et l\'argent sont dans les veines dessous. Recoupe la faille à contre-pendage.'
          : kFault >= 0
            ? 'Faille recoupée sans altération : ce chemin n\'a pas été emprunté par les fluides ici. Suis-la vers un pluton.'
            : 'Aucun indice hydrothermal : ce forage est hors du système. Cherche une intrusion (magnétisme), une faille, ou une roche blanchie à l\'affleurement.';
  const barrenCause: SystemReading['barrenCause'] = trapped ? null : kOx >= 0 && (has(Alt.Phyllic) || has(Alt.Potassic)) ? 'lessivé' : zones.length || kFault >= 0 ? 'système sans piège' : 'hors système';
  return { source, transport, trap, preservation, vector, barrenCause };
}
