/** Glossaire : chaque terme technique affiché dans l'interface renvoie ici. */
export const GLOSSARY: Record<string, string> = {
  'Anomalie': "Écart entre une mesure et la valeur habituelle du secteur. Une anomalie géophysique ou géochimique n'est pas un minerai : plusieurs causes peuvent donner le même signal. On la croise avec la géologie et d'autres levés, puis seul le forage tranche.",
  'Électromagnétisme': "Méthode qui induit des courants dans le sous-sol pour repérer les corps conducteurs : sulfures massifs, certains gisements de nickel. Le graphite et les argiles conduisent aussi. Méthode réelle, non proposée dans le jeu.",
  'Résistivité électrique': "Mesure de la résistance de la roche au passage du courant. Elle distingue les lithologies, les zones fracturées et les zones humides, et s'acquiert souvent en même temps que la polarisation provoquée. Méthode réelle, non proposée dans le jeu.",
  'Sismique': "Enregistrement d'ondes réfléchies ou réfractées par les couches du sous-sol. Elle donne la géométrie des structures profondes, mais coûte cher et ne mesure aucune teneur. Méthode réelle, non proposée dans le jeu.",
  'Chambres et piliers': "Méthode souterraine pour les couches peu inclinées. On creuse des chambres et on laisse des piliers de minerai pour soutenir le toit. Peu coûteuse, mais les piliers restent en place.",
  'Sous-niveaux abattus': "Méthode souterraine pour les filons raides et les amas. Le minerai abattu descend par gravité vers des points de soutirage : il faut une forte pente.",
  'Tranches remblayées': "Méthode souterraine où chaque tranche extraite est remblayée avant la suivante. Précise, adaptée aux formes irrégulières, mais chère : elle vise les minerais riches.",
  'Foudroyage par blocs': "Méthode souterraine de masse (block caving). On sape la base d'un amas et la roche s'effondre d'elle-même. Très faible coût par tonne, forte dilution et affaissement du sol en surface.",
  'Latérite': "Sol très épais né de l'altération d'une roche sous un climat chaud et humide. La pluie emporte les éléments solubles et laisse le fer et l'alumine. Sur une péridotite, elle concentre aussi le nickel et le cobalt.",
  'Amas sulfuré volcanogène': "Lentille de sulfures déposée par des sources chaudes sur un fond marin volcanique (VMS en anglais). Le cuivre est à la base et dans le conduit, le zinc et le plomb au sommet et en bordure.",
  'Sulfures massifs': "Roche faite pour plus de moitié de sulfures, surtout de la pyrite. Très dense (environ 4,5) : la gravimétrie la distingue d'un schiste noir, qui est chargeable mais léger.",
  'Stockwork': "Réseau serré de veinules qui se recoupent. Sous un amas sulfuré, il marque le conduit de la source chaude et porte surtout du cuivre.",
  'Graphiteuse': "Se dit d'un schiste noir très riche en graphite. Le graphite retient une charge électrique comme les sulfures : il imite un gisement en polarisation provoquée, sans en contenir.",
  'Chloriteuse': "Altération où la lave devient verte en se chargeant de chlorite. Autour d'un amas sulfuré, elle marque le cœur du conduit.",
  'Limonite': "Partie haute et ocre d'une latérite, faite d'oxydes de fer (plus de 40 % de fer). Sur péridotite, elle contient environ 1 à 1,5 % de nickel et l'essentiel du cobalt.",
  'Saprolite': "Roche altérée sur place, qui garde encore sa structure d'origine. Sous la limonite, elle porte le nickel le plus riche (2 à 3 %), dans des argiles et la garniérite.",
  'Garniérite': "Minerai de nickel vert, mélange de silicates hydratés, déposé dans les fractures de la saprolite. Il porte le nom de Jules Garnier, qui l'a décrit en Nouvelle-Calédonie.",
  'Cuirasse': "Croûte de fer durcie au sommet d'une latérite. Pauvre en nickel, elle protège le profil de l'érosion.",
  'Pyrométallurgie': "Extraction d'un métal par la chaleur. La saprolite est fondue au four électrique pour donner du ferronickel, un alliage de fer et de nickel.",
  'Lixiviation acide sous pression': "Procédé hydrométallurgique (HPAL en anglais) : la limonite est attaquée par l'acide sulfurique vers 250 °C, sous forte pression. Il récupère le nickel et le cobalt.",
  'Flottation': "Procédé qui sépare les sulfures du reste. Le minerai broyé est mélangé à de l'eau et à un réactif : les grains de sulfures s'accrochent aux bulles d'air et montent en mousse. Les minéraux oxydés flottent mal.",
  'Lixiviation en tas': "Procédé hydrométallurgique : une solution traverse un tas de minerai concassé et dissout le métal, avec de l'acide pour le cuivre et du cyanure pour l'or. Peu coûteuse et adaptée aux minerais oxydés. Les effluents doivent être confinés et traités.",
  'Essai de lixiviation': "Test en laboratoire sur un morceau de carotte, pour mesurer la part du métal que la solution dissout. Deux minerais de même teneur peuvent répondre très différemment.",
  'Géotechnique': "Étude de la tenue mécanique des sols et des roches : résistance, fracturation, eau. Sur carotte, un indice courant est le RQD, la part de la longueur forée récupérée en morceaux de plus de 10 cm. Elle sert à fixer la hauteur et l'inclinaison des talus et des gradins.",
  'Déblai et remblai': "Creuser les bosses (déblai) et combler les creux (remblai) pour adoucir une piste. Plus le talus est haut, plus il peut glisser : sa hauteur dépend de la géotechnique. Le jeu ne compte ni le volume ni le coût de ces terrassements.",
  'Facteur de concentration': "Rapport entre la teneur d'un minerai et l'abondance moyenne du même élément dans la croûte continentale. Plus il est élevé, plus les processus géologiques ont enrichi la roche. Il ne dit rien à lui seul de la rentabilité : le tonnage, la profondeur et le coût de traitement comptent tout autant. Le fer, déjà abondant dans la croûte (~5,6 %), n'a besoin que d'un facteur d'une dizaine pour faire un gisement ; l'or, extrêmement rare (~4 ppb), en demande plusieurs centaines.",
  'Effet pépite': "Variabilité extrême de la teneur à très courte distance. Pour l'or grossier et les gemmes, une carotte peut ne contenir aucune pierre ou une seule très grosse : sa teneur ne représente pas la roche. Il faut des échantillons beaucoup plus gros.",
  'Échantillon en vrac': "Prélèvement de plusieurs centaines à milliers de tonnes (tranchée, puits, gros diamètre), traité dans une petite usine pilote. Seul moyen fiable d'estimer une teneur en diamants ou en gemmes.",
  'Kimberlite': "Roche volcanique venue de plus de 150 km de profondeur, remontée très vite par une cheminée en forme de carotte. Principale roche hôte des diamants. Tendre, elle forme souvent une dépression.",
  'Minéraux indicateurs': "Minéraux lourds et résistants (grenat pyrope, ilménite, chromite) arrachés à une kimberlite et dispersés par les rivières. En les suivant vers l'amont, on remonte à la cheminée. Le même tri de minéraux lourds dans les sols et les graviers sert à chercher le rubis, le saphir ou l'émeraude.",
  'Pegmatite': "Filon granitique à cristaux géants, formé par les derniers liquides riches en eau d'un granite. Source de tourmaline, béryl, lithium et tantale.",
  'Greisen': "Granite transformé par ses propres fluides tardifs, riches en fluor et en bore : le feldspath disparaît, il ne reste que quartz et mica blanc. Se forme au sommet d'une coupole granitique et porte souvent l'étain et le tungstène.",
  'Épisyénite': "Granite décalcifié et rendu poreux par des fluides chauds le long d'une faille, souvent teinté de rouge par l'hématite. Roche hôte classique de l'uranium filonien, comme dans le Limousin.",
  'Radiométrie': "Mesure du rayonnement gamma naturel de la roche, au sol ou depuis un avion. En réalité, elle distingue le potassium, l'uranium et le thorium, ce qui aide aussi à cartographier les granites et certaines altérations ; le jeu n'affiche que l'uranium. Piège : le signal ne vient que des quelques décimètres de roche exposée, et un mince recouvrement l'arrête presque entièrement.",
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
  'Géochimie des sols': "Analyse des métaux dans les sols, prélevés selon une maille régulière. Elle révèle les minéralisations proches de la surface. Piège : le signal faiblit vite avec la profondeur, sous les alluvions et sous une végétation dense. Une zone sans anomalie n'est donc pas forcément stérile.",
  'Gravimétrie': "Mesure des petites variations de la pesanteur, dues aux contrastes de densité. Elle repère les corps denses (formation ferrifère, chromitite, péridotite, skarn) et, en creux, les remplissages légers comme les alluvions épaisses. Piège : un petit corps profond et un gros corps peu dense peuvent donner le même signal.",
  'Intrusion litée': "Grand corps de magma mafique refroidi lentement, dont les minéraux se sont déposés en couches successives, comme des sédiments.",
  'Krigeage': "Méthode d'estimation des teneurs entre les forages, qui pondère les échantillons selon leur distance et la continuité mesurée par le variogramme.",
  'Magnétisme': "Mesure du champ magnétique. Il repère les roches riches en magnétite (formation ferrifère, skarn, péridotite serpentinisée, kimberlite), dessine les intrusions et révèle les failles quand elles décalent une couche magnétique. Piège : une altération phyllique détruit la magnétite, donc un creux magnétique peut aussi signaler un porphyre.",
  'Marge minimale': "Marge par tonne en dessous de laquelle un bloc est laissé en place. C'est une teneur de coupure exprimée en dollars.",
  'Modèle de blocs': "Découpage du sous-sol en blocs de 40 x 40 x 20 m, chacun avec une teneur estimée et une valeur.",
  'Pendage': "Angle entre un plan (couche, faille) et l'horizontale, de 0° (horizontal) à 90° (vertical).",
  'Placer': "Gisement d'or ou de minéraux lourds concentrés par les cours d'eau dans les alluvions.",
  'Plongée': "Angle d'un forage sous l'horizontale : 90° pour un trou vertical, 45° pour un trou incliné.",
  'Polarisation provoquée': "Méthode électrique qui mesure la chargeabilité : la capacité de la roche à retenir brièvement une charge. Elle repère les sulfures disséminés, d'où son usage classique sur les porphyres cuprifères. Pièges : le graphite des argilites carbonées donne le même signal, et la pyrite sans valeur aussi. Plus la tranche mesurée est profonde, plus l'image est floue.",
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
