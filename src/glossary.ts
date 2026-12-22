/** Glossaire : chaque terme technique affiché dans l'interface renvoie ici. */
export const GLOSSARY: Record<string, string> = {
  'Facteur de concentration': "Rapport entre la teneur d'un minerai et l'abondance moyenne du même élément dans la croûte continentale. Plus il est élevé, plus les processus géologiques ont enrichi la roche. Il ne dit rien à lui seul de la rentabilité : le tonnage, la profondeur et le coût de traitement comptent tout autant. Le fer, déjà abondant dans la croûte (~5,6 %), n'a besoin que d'un facteur d'une dizaine pour faire un gisement ; l'or, extrêmement rare (~4 ppb), en demande plusieurs centaines.",
  'Effet pépite': "Variabilité extrême de la teneur à très courte distance. Pour l'or grossier et les gemmes, une carotte peut ne contenir aucune pierre ou une seule très grosse : sa teneur ne représente pas la roche. Il faut des échantillons beaucoup plus gros.",
  'Échantillon en vrac': "Prélèvement de plusieurs centaines à milliers de tonnes (tranchée, puits, gros diamètre), traité dans une petite usine pilote. Seul moyen fiable d'estimer une teneur en diamants ou en gemmes.",
  'Kimberlite': "Roche volcanique venue de plus de 150 km de profondeur, remontée très vite par une cheminée en forme de carotte. Principale roche hôte des diamants. Tendre, elle forme souvent une dépression.",
  'Minéraux indicateurs': "Minéraux lourds et résistants (grenat pyrope, ilménite, chromite) arrachés à une kimberlite et dispersés par les rivières. En les suivant vers l'amont, on remonte à la cheminée.",
  'Pegmatite': "Filon granitique à cristaux géants, formé par les derniers liquides riches en eau d'un granite. Source de tourmaline, béryl, lithium et tantale.",
  'Greisen': "Granite transformé par ses propres fluides tardifs, riches en fluor et en bore : le feldspath disparaît, il ne reste que quartz et mica blanc. Se forme au sommet d'une coupole granitique et porte souvent l'étain et le tungstène.",
  'Épisyénite': "Granite décalcifié et rendu poreux par des fluides chauds le long d'une faille, souvent teinté de rouge par l'hématite. Roche hôte classique de l'uranium filonien, comme dans le Limousin.",
  'Radiométrie': "Mesure du rayonnement gamma naturel de la roche, au sol ou depuis un avion. Seul outil qui détecte directement l'uranium : le signal ne vient que des quelques décimètres de roche exposée, et un mince recouvrement l'arrête presque entièrement.",
  'Marbre': "Calcaire recristallisé par la chaleur (métamorphisme), par exemple au contact d'un granite. Roche hôte du rubis et du saphir.",
  'Carat': "Unité de masse des pierres précieuses : 0,2 gramme. La teneur d'un gisement de diamants s'exprime en carats par 100 tonnes.",
  'Granulat': "Petits morceaux de roche (sable, gravillon) pour le béton et les routes. Ressource minérale la plus exploitée en France, de faible valeur à la tonne : la distance de transport décide de la rentabilité.",
  'ICPE': "Installation classée pour la protection de l'environnement. Une carrière en relève : autorisation préfectorale, étude d'impact et remise en état du site obligatoires.",
  'Système minéral': "Les quatre maillons d'un gisement : une source (magma, eaux chaudes), un transport (fluides, failles), un piège (chute de température, contact réactif, mélange) et une préservation (pas trop d'érosion ni de lessivage). Un forage stérile dit lequel manque.",
  'Potassique': "Altération du cœur chaud d'un système porphyrique : feldspath potassique, biotite et magnétite. Le cuivre se concentre souvent à sa bordure.",
  'Phyllique': "Altération à séricite, quartz et pyrite autour du cœur d'un porphyre. La roche est blanchie, la magnétite détruite : creux magnétique et forte polarisation provoquée.",
  'Propylitique': "Altération verte et froide (chlorite, épidote, calcite) en périphérie d'un système hydrothermal, à 100 ou 200 m et plus du cœur.",
  'Argilique avancée': "Altération acide près de la surface (kaolinite, alunite) au-dessus des veines épithermales : roches très blanches, souvent en crêtes siliceuses.",
  'Oxydée': "Zone au-dessus de la nappe où les sulfures sont oxydés : limonite rouille (chapeau de fer), métal en partie lessivé et parfois reconcentré dessous.",
  'Chapeau de fer': "Croûte rouille de limonite à l'affleurement, formée par l'oxydation de sulfures. Indice classique d'un gîte sulfuré en profondeur.",
  'Contamination basale': "À la base d'une intrusion litée, le magma assimile la roche encaissante, souvent riche en soufre : c'est ce qui fait démixer les sulfures de nickel.",
  'Affleurement': "Endroit où la roche en place est visible à la surface, sans sol, végétation ni alluvions pour la masquer.",
  'Alluvions': "Sédiments (sables, graviers) déposés par les cours d'eau. Ils masquent la roche en place mais peuvent contenir de l'or détritique (placers).",
  'Anisotropie': "Différence de continuité selon la direction. Une couche minéralisée est très continue à l'horizontale et très peu à la verticale : son anisotropie est forte.",
  'Azimut': "Direction horizontale d'un forage ou d'une structure, en degrés depuis le nord, dans le sens horaire (N90° = est).",
  'Capex': "Dépenses d'investissement : construire la mine, l'usine, les infrastructures, avant de produire.",
  'Remise en état': "Obligation de réaménager le site après exploitation (talus, sols, plantations, plan d'eau). Provisionnée par des garanties financières dès l'autorisation.",
  'Contre-pendage': "Forer dans la direction opposée à celle où plonge une faille ou un filon, pour le recouper à angle fort.",
  'Découverture': "Rapport entre la masse de stérile à retirer et la masse de minerai extrait dans une fosse. Plus il est élevé, plus la fosse coûte.",
  'Dilution du capital': "L'exploration est financée en émettant des actions : chaque dollar dépensé réduit ta part de la future mine (jusqu'à 50 % si tu vides le budget).",
  'Dilution minière': "Stérile mélangé au minerai pendant l'extraction. Il fait baisser la teneur et augmenter les coûts de traitement.",
  'Direction': "Orientation de la ligne horizontale d'un plan (couche, faille), en degrés depuis le nord, entre 0 et 180.",
  'Dyke': "Lame de roche magmatique qui recoupe les autres roches. Souvent dure, elle forme des alignements en relief.",
  'Effet de pépite': "Part de la variabilité des teneurs qui apparaît même entre deux échantillons très proches. Fort pour l'or en pépites ou en filons étroits.",
  'Épithermal': "Gisement formé près de la surface (moins de 1 km) par des fluides chauds, souvent en veines d'or et d'argent dans des volcanites.",
  'Exhaure': "Pompage de l'eau qui envahit une mine sous la nappe phréatique. Coûteux en climat humide.",
  'Faille': "Cassure de la roche le long de laquelle les deux compartiments ont bougé. Elle sert souvent de chemin aux fluides minéralisateurs.",
  'Géochimie des sols': "Analyse des métaux dans les sols. Elle révèle les minéralisations proches de la surface, moins bien sous alluvions ou végétation dense.",
  'Gravimétrie': "Mesure des petites variations de la pesanteur. Elle repère les roches denses (sulfures massifs, chromitite, gabbro).",
  'Intrusion litée': "Grand corps de magma mafique refroidi lentement, dont les minéraux se sont déposés en couches successives, comme des sédiments.",
  'Krigeage': "Méthode d'estimation des teneurs entre les forages, qui pondère les échantillons selon leur distance et la continuité mesurée par le variogramme.",
  'Magnétisme': "Mesure du champ magnétique. Il repère les roches riches en magnétite (skarn, formation ferrifère, péridotite serpentinisée, intrusions).",
  'Marge minimale': "Marge par tonne en dessous de laquelle un bloc est laissé en place. C'est une teneur de coupure exprimée en dollars.",
  'Modèle de blocs': "Découpage du sous-sol en blocs de 40 x 40 x 20 m, chacun avec une teneur estimée et une valeur.",
  'Pendage': "Angle entre un plan (couche, faille) et l'horizontale, de 0° (horizontal) à 90° (vertical).",
  'Placer': "Gisement d'or ou de minéraux lourds concentrés par les cours d'eau dans les alluvions.",
  'Plongée': "Angle d'un forage sous l'horizontale : 90° pour un trou vertical, 45° pour un trou incliné.",
  'Polarisation provoquée': "Méthode électrique qui repère les sulfures disséminés. Piège : le graphite donne le même signal.",
  'Porphyre cuprifère': "Gisement de cuivre en coquille autour du toit d'un pluton, formé par les fluides du magma qui fracturent la roche.",
  'Portée': "Distance au-delà de laquelle deux échantillons n'ont plus de lien entre leurs teneurs. Forer plus serré que la portée apporte peu.",
  'Récif': "Couche très mince et très continue, riche en platinoïdes, dans une intrusion litée (type Merensky).",
  'Récupération': "Part du métal contenu dans le minerai effectivement extraite par l'usine.",
  'Ressource indiquée': "Tonnage et teneur estimés avec assez de forages proches pour être utilisés dans un plan de mine.",
  'Ressource inférée': "Tonnage et teneur estimés avec trop peu de forages : utile pour orienter, pas pour décider.",
  'Skarn': "Roche formée au contact d'un pluton et d'un calcaire, souvent riche en cuivre, zinc ou magnétite.",
  'Supergène': "Enrichissement près de la surface : l'eau lessive le métal en haut et le redépose juste sous la nappe.",
  'Teneur': "Concentration en métal dans la roche : en % pour le cuivre ou le nickel, en g/t pour l'or ou les platinoïdes.",
  'VAN': "Valeur actuelle nette : somme des flux de trésorerie futurs ramenés à aujourd'hui (actualisation à 10 %), moins l'investissement.",
  'VAN prudente': "VAN recalculée avec des aléas défavorables (plus de dilution, coûts et capex plus élevés). Si elle est négative, le projet est fragile.",
  'Variogramme': "Courbe qui mesure à quel point les teneurs diffèrent selon la distance entre échantillons. Elle fixe la portée et l'effet de pépite.",
};

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** Terme technique avec infobulle (survol, ou appui sur écran tactile). */
export function T(term: string, label = term): string {
  const def = GLOSSARY[term];
  if (!def) return label;
  return `<span class="term" tabindex="0" data-def="${esc(def)}">${label}</span>`;
}

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Glossaire par lettre, filtré par une recherche (insensible aux accents). */
export function glossaryHtml(filter = ''): string {
  const f = norm(filter.trim());
  const keys = Object.keys(GLOSSARY).sort((a, b) => a.localeCompare(b, 'fr')).filter((k) => !f || norm(k).includes(f) || norm(GLOSSARY[k]).includes(f));
  if (!keys.length) return '<p class="hint">Aucun terme ne correspond.</p>';
  let letter = '';
  return keys.map((k) => {
    const l = norm(k)[0].toUpperCase();
    const head = l !== letter ? `<div class="letter">${(letter = l)}</div>` : '';
    return `${head}<div class="gterm"><b>${k}</b><span>${GLOSSARY[k]}</span></div>`;
  }).join('');
}
