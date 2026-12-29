# Ore N Co : document de conception V0.25

## Vision
Jeu d'exploration puis d'exploitation minière. Chaque monde est généré par un moteur géologique : le joueur lit une carte de surface, déduit la structure, fore pour confirmer, puis décide d'ouvrir ou non une mine.

## Choix techniques
TypeScript, Vite, Canvas 2D. Vue de dessus 2D avec carte de profondeur, coupes et tranches. Monde de 160 x 160 x 72 cellules de 10 m (1,6 km x 1,6 km x 720 m).

## Moteur géologique (cinématique, pas physique)
L'histoire géologique est appliquée dans l'ordre, puis inversée cellule par cellule : pour chaque point du volume on remonte la déformation pour retrouver sa position d'origine dans la pile stratigraphique.

1. Dépôt : pile de 8 unités (grès, argilite, calcaire, volcanites, argilite carbonée, formation ferrifère) sur socle schisteux.
2. Plissement : deux familles de plis croisés, basculement régional, bruit de déformation.
3. Failles : plans à pendage variable, rejet qui décroît vers les extrémités.
4. Intrusions : stocks granitiques à bord irrégulier, dykes de porphyre, auréole de contact (skarn dans le calcaire, cornéenne ailleurs).
5. Hydrothermalisme : porphyre cuprifère sous les toits de stocks, skarn Cu-Zn, or orogénique sur les failles (en shoots), Pb-Zn stratiforme dans l'argilite carbonée, fer dans la formation ferrifère.
6. Érosion : relief et rivière, alluvions qui masquent la géologie dans les vallées. Altération : lessivage du cuivre au-dessus de la nappe, enrichissement supergène juste dessous.

Limite assumée : ce n'est pas une simulation physique. Les structures sont paramétriques, ce qui garantit vitesse (0,5 s par monde) et déterminisme par graine.

## Gameplay V0.1
Budget de 3 M$. Forage vertical à 150 $/m, clic sur la carte. Journal de carotte (lithologie et teneurs), meilleur intervalle au-dessus du seuil de coupure par substance. Mode omniscient de debug pour valider le moteur.

## Levés (V0.2)
Le joueur trace une zone à la souris et achète un levé, facturé par station. Les données ne sont révélées que dans la zone payée, au pas de station du levé.
Magnétisme aéroporté, gravimétrie au sol, polarisation provoquée en trois tranches de profondeur, géochimie des sols (Cu, Au, Pb+Zn).
Le modèle est approché : chaque couche de cellules est floutée selon sa profondeur sous la station, puis les grandes longueurs d'onde sont retirées (champ résiduel). Ce n'est pas un calcul de potentiel exact, mais les ordres de grandeur de décroissance sont respectés. Ambiguïté volontaire : l'argilite carbonée (graphite) donne un faux positif en polarisation provoquée, et la couverture alluviale affaiblit la géochimie.

## Érosion différentielle (V0.3)
Le monde est généré en deux passes : la première donne la géologie de surface, la seconde ajoute au relief un terme proportionnel à la dureté de la roche affleurante (lissée sur 3 passes). Les roches dures forment crêtes et dykes en relief, les tendres des dépressions. Limite : une seule itération, sans transport sédimentaire ni réseau de drainage piloté par la pente.

## Modèle de blocs et krigeage (V0.5)
Blocs de 40 x 40 x 20 m. Estimation par krigeage ordinaire depuis les échantillons de forage.
Variogramme : expérimental sur la teneur composite (somme des quatre substances), modèle exponentiel avec pépite ajusté par recherche en grille. Anisotropie verticale fixe de 1,5. Si moins de 40 paires, un modèle par défaut est utilisé.
Variogrammes par substance (V0.7) : quatre variogrammes (Cu, Au, Pb+Zn, Fe) plus un composite, calculés en une passe sur les mêmes paires. Le composite sert à la classification (variance de krigeage), chaque substance est krigée avec son propre modèle, et ignorée si aucun échantillon voisin n'est positif. Lags limités à 28 cellules, donc les portées supérieures sont mal identifiées.
Mesure sur grille à 100 m : gain négligeable (cuivre +0,007, or -0,006, Pb+Zn +0,006 de corrélation avec le vrai modèle). La limite vient de la géométrie des filons d'or, pas du choix du variogramme : il faudrait une anisotropie orientée.
Voisinage : 12 échantillons au plus, 4 par forage, rayon 150 m en horizontal et 80 m en vertical. Un seul jeu de poids par bloc, appliqué aux quatre substances.
Catégories selon la variance de krigeage relative au palier : indiquée (au moins 2 forages et variance relative sous 0,5), inférée (sous 0,9). Seules les ressources indiquées entrent dans la VAN.

Mesure : sur une grille de forages à 140 m, corrélation avec le modèle vrai de 0,87 pour le krigeage contre 0,82 pour l'ancienne pondération inverse.

## Économie (V0.6) et production (V0.8)
Cours propres au monde : de 0,8 à 1,3 fois la référence (cuivre 9 000 $/t, or 74 $/g, plomb + zinc 2 700 $/t), tirés de la graine. Revenu net = cours x récupération (Cu 85 %, Au 75 %, Pb+Zn 48 % après fonderie, Fe 90 %). Le fer ne couvre jamais le coût minier.
Le panneau Ressources donne un chiffrage rapide (marges), le chiffrage complet est dans le panneau Production.

Phase production : le joueur choisit la méthode, la marge minimale par tonne et la capacité de traitement.
Fosse : 18 $/t déplacée, 40 $/t de traitement, 0,06 $/t par mètre de profondeur, capex fixe 80 M$. Coque calculée par cônes de pente (1 bloc de recul pour 2 de profondeur), niveaux de minerai les plus bas retirés tant que la découverture ne paie pas. Extraction de haut en bas.
Souterrain : 45 $/t miné, 40 $/t de traitement, 0,15 $/t par mètre, capex fixe 140 M$. Minerai seul, du plus riche au moins riche.
Capex total = fixe plus 55 M$ par Mt/an de capacité. Seuls les blocs indiqués peuvent être exploités.
Simulation année par année : redevance 3 %, impôt 30 % après amortissement linéaire du capex sur 10 ans, actualisation à 10 %.
Prévision : teneurs estimées, cours constants. Réalité : teneurs vraies et cours qui fluctuent (retour à la moyenne, environ 18 % de volatilité). Score final = VAN réelle moins dépenses d'exploration.
Limites : pas de phasage de la fosse, pas de dilution ni de pertes d'extraction, pas de cut-off variable dans le temps, un seul calendrier simple.

## Risque et rejouabilité (V0.9)
Aléas de l'exploitation : dilution (nominale 4 % en fosse, 8 % en souterrain, multipliée de 0,6 à 1,8 en réel), récupération 97 % ou 92 % (réduite en réel), dérapage des coûts d'exploitation jusqu'à +35 % et du capex jusqu'à +50 %, tous proportionnels à la difficulté. Cours : volatilité de 22 % par an et chocs baissiers avec 7 % de probabilité annuelle par métal.
Forages : coût par mètre selon la roche (de 0,8 pour l'argilite à 1,5 pour le granite) et interruption quand le budget est épuisé.
Difficulté : Facile (4 M$, aléas x0,5), Normale (3 M$, x1), Difficile (2 M$, x1,6). Défi du jour : graine tirée de la date.
Le panneau Production affiche une VAN prudente (aléas défavorables) à côté de la prévision.
Score : VAN réelle moins exploration, comparé au potentiel du monde (meilleur plan parmi 18 avec connaissance parfaite du gisement, mêmes aléas et mêmes cours). Efficacité = score / potentiel. Si aucune mine rentable n'existe, abandonner est le bon choix.
Meilleurs scores par graine et difficulté en stockage local du navigateur.
Mesure : sur la graine 1 avec 25 forages, prévision de +145 M$ contre -159 M$ en réel, potentiel de 450 M$.

## Altération zonée et système minéral (V0.25)
Le moteur calcule une zone d'altération par cellule. Arc magmatique : potassique dans et contre le toit du pluton, phyllique (séricite, quartz, pyrite) en coquille, propylitique en périphérie (jusqu'à environ 180 m du contact), argilique avancée près de la surface le long des failles (au-dessus des veines épithermales). Toutes provinces : zone oxydée (chapeau de fer) au-dessus de la nappe là où il y a des sulfures. Intrusion litée : contamination basale au contact du socle. Les roches et les teneurs ne changent pas, donc les mondes et les sauvegardes restent identiques.
L'altération change les propriétés physiques : la phyllique et l'argilique détruisent la magnétite (creux magnétique) et la pyrite renforce la polarisation provoquée ; la potassique apporte de la magnétite ; l'oxydation diminue la chargeabilité. Vérifié : PP plus forte sur la phyllique que sur la propylitique, magnétisme plus faible sur la phyllique que sur la potassique.
L'altération est visible à l'affleurement (roches blanchies, chapeau de fer rouille, auréole verte), citée dans l'étude avant forage, et tracée sous la lithologie dans la carotte.
Chaque forage est lu selon le système minéral : source, transport, piège, préservation, avec un état (prouvé, probable, absent ici, non observé) et un vecteur (où chercher ensuite d'après la zonation, ou d'après le pendage du litage dans l'intrusion litée). Le débriefing classe les forages stériles par cause : hors système, système sans piège, lessivé, horizon non atteint.
Limites : zonation géométrique (distance au pluton) et non issue d'une simulation de fluides ; pas de zone argilique intermédiaire ni de chapeau lessivé distinct ; la couleur de l'auréole propylitique est proche de celle de la végétation.

## Sauvegarde et hors ligne (V0.23)
Sauvegarde automatique de la partie en cours dans le navigateur, après chaque action (graine, province, contexte, difficulté, mission ou code de classe, budget, forages, prédictions, levés achetés, tracés, mesures, plan de mine). Une partie terminée efface la sauvegarde. L'accueil propose de la reprendre.
Format versionné (format 1, version du jeu) avec une empreinte du monde : si une nouvelle version du moteur change le monde d'une graine, la sauvegarde est refusée avec une explication, au lieu de reprendre une partie incohérente. La reprise rejoue les forages et les levés à partir de leurs paramètres (le monde est déterministe).
Export de la partie en fichier JSON, copie dans le presse-papiers, import d'un fichier : pour garder une partie ou la continuer sur un autre appareil.
Application installable et jouable hors ligne après une première visite : manifeste, icônes, service worker (réseau d'abord pour la page, cache pour les fichiers). Le service worker ne s'installe pas dans un aperçu intégré (artifact).
Vérifié : reprise identique après rechargement, import dans un navigateur vierge, rechargement sans réseau.
Limites : la sauvegarde reste liée au navigateur (effacer les données du site la supprime) ; une partie terminée n'est pas conservée, seulement son score.

## Mode d'interprétation (V0.22)
Outil Mesurer (gratuit) : sur un affleurement visible, donne la direction, le pendage et le sens du pendage du litage, calculés par le moteur à partir du gradient de la profondeur stratigraphique (même inversion de la déformation que pour les roches). Roches massives (intrusions) et alluvions : pas de mesure. Les mesures s'affichent avec le symbole classique de carte géologique (trait de direction, tiret vers le pendage, valeur).
Outil Tracer : polylignes de contacts ou de failles sur la carte, et contacts sur une coupe interprétative est-ouest qui ne montre que ce que le joueur sait (relief, affleurements visibles, échantillons des forages à moins de 30 m de la ligne).
Notation au débriefing : part des points tracés à moins de 30 m d'un vrai contact ou d'une vraie faille (champ de distance), failles reconnues (au moins 30 % de leur trace couverte), justesse en coupe ; carte de la réalité avec les vraies failles, les tracés et les mesures du joueur. Cette notation n'entre pas dans la note sur 20.
Atelier Cartographier : 5 mesures et au moins une faille reconnue.
Mesure de contrôle : dans l'intrusion litée, le pendage médian mesuré est compris entre 5 et 14 degrés, cohérent avec le basculement imposé (7 à 11 degrés).
Limites : pas de mesure de schistosité dans le socle ; les failles ne s'expriment pas toujours en surface (sous alluvions) ; la coupe interprétative n'est notée que sur la position des contacts, pas sur leur nature.

## Accueil et modes de jeu (V0.21)
Écran d'accueil (au lancement, et par le logo) avec quatre modes, construits sur un socle commun de scénarios (monde imposé, objectif mesuré en continu, facilités éventuelles : forages gratuits, levés offerts sur toute la carte, maille de forages déjà en place).
Campagne : six missions débloquées une à une, chacune liée à une compétence. 1 Lire la carte (désert, prédire juste la roche sur 3 forages sur 5, échec et reprise sinon). 2 Trouver le pluton (acheter un levé puis recouper une intrusion). 3 Recouper une faille (intervalle d'or). 4 Délimiter une ressource (5 Mt indiquées). 5 Décider (au moins 10/20). 6 L'intrusion litée (au moins 10/20). Graines choisies après vérification que l'objectif est atteignable. Progression enregistrée dans le navigateur.
Partie libre : la partie complète avec tous les réglages.
Ateliers (forages gratuits) : prédire des carottes (8 prédictions), interpréter des levés (magnétisme, polarisation provoquée et géochimie offerts), juger un modèle de blocs (maille déjà forée, comparaison avec la réalité au débriefing), choisir un plan de mine (gisement déjà foré).
Défi du jour et classe : défi du jour (graine tirée de la date) ; code de classe créé par l'enseignant (province, difficulté, graine, par exemple AN-48213) et saisi par les élèves, qui jouent le même monde et comparent leurs notes.
Pendant un scénario, la bande du guide affiche l'objectif, une barre de progression, les consignes et, une fois réussi, l'accès à la mission suivante.
Limites : progression et scores restent dans le navigateur de chaque joueur, sans classement partagé ; le code de classe ne transmet pas les résultats à l'enseignant.

## Écrans de la maquette (V0.20)
Nouvelle partie et glossaire en tiroirs à droite ; province choisie par boutons radio décrits ; glossaire avec recherche insensible aux accents et intertitres par lettre.
Journal de carotte : bande de lithologie horizontale proportionnelle aux longueurs, graduations, pistes de minéralisation par substance, légende, tableau des intervalles (roches consécutives regroupées, teneurs moyennes, valeurs au-dessus du seuil en cuivre) et interprétation générée (succession des roches, meilleur intervalle, proximité d'un contact, conseil pour le forage suivant).
Modèle de blocs : bascule Plan ou Coupe (coupe est-ouest par défaut au milieu des forages), même code couleur.
Débriefing en une page : graine, province, contexte et note finale ; prévision contre réalité (modèle estimé et modèle vrai côte à côte, en carte ou en coupe) ; cascade de la prévision au résultat ; écarts (minerai manqué, faux minerai, bien classé) et leçons côte à côte ; détails repliables (géologie réelle, écarts par altitude) ; boutons « Voir les fiches de gîtes » et « Rejouer cette graine ».
Fiches de gîtes : liste à gauche, fiche à droite (formation, indices à chercher, emplacement réel dans ce monde révélé en fin de partie : tonnage, centre, profondeur, part reconnue), accessibles aussi depuis l'onglet Monde.
Non repris : le schéma de coupe illustré de chaque fiche, et le bouton flottant d'outils de la maquette mobile.

## Refonte visuelle « barre console » (V0.19)
Application de la maquette Refonte UI (barre console) : carte en plein écran sur fond quadrillé, coordonnées et choix de vue en surimpression, légende et échelle en bas de carte ; barre console en bas avec les outils Inspecter, Forer, Lever, puis leurs options en pastilles (plongée, azimut, levés) et le coût estimé ; rail d'icônes à droite (Explorer, Estimer, Exploiter, Monde) qui ouvre ou ferme un panneau latéral ; en-tête fin avec budget, part, forages et graine ; accent cuivre (#c87f4a), polices Space Grotesk et Inter. Sur téléphone, le rail devient une barre d'onglets en bas et le panneau un tiroir. Toute la logique de jeu est inchangée.

## Prédiction avant forage (V0.18)
Avant chaque forage, un panneau « Préparer le forage » réunit l'étude géologique, limitée à ce que le joueur sait déjà : affleurement au collet (masqué sous la végétation ou les alluvions, selon la même règle que la carte), forages voisins à moins de 200 m avec la roche rencontrée à l'altitude visée et leurs meilleurs intervalles, levés achetés au collet avec leur valeur et leur rang dans la zone levée. Aucune information cachée n'est révélée.
Le joueur prédit, s'il le souhaite : la roche à une profondeur choisie le long du trou, la minéralisation (stérile, ou une substance au-dessus de son seuil) et sa confiance (50, 70 ou 90 %). La carotte affiche ensuite le verdict (juste, faux, non vérifiable si le trou est trop court).
Note sur 20 : 10 points pour la décision économique (efficacité par rapport au potentiel du monde, bornée entre 0 et 1), 10 points pour la justesse moyenne des prédictions (un forage sans prédiction rapporte 0). Le débriefing montre la justesse par question, la comparaison première et seconde moitié des forages et la calibration par niveau de confiance (« trop sûr de toi » si l'écart dépasse 25 points).
Limites : la profondeur prédite est par pas de 50 m ; la minéralisation est jugée sur tout le trou, pas sur un intervalle ; la calibration n'a de sens qu'à partir d'une dizaine de prédictions.

## Publication
Le jeu est compilé et publié sur GitHub Pages par un workflow GitHub Actions à chaque push.

## Ergonomie (V0.17)
Constats de départ, mesurés : sur un portable 1366 x 768, la page faisait 2 348 px de haut ; sur un iPhone 13, elle débordait horizontalement (415 px pour 390) et la sélection de zone au doigt était impossible ; un clic sur la carte forait immédiatement, sans aperçu, dans toutes les vues ; le résultat du forage s'affichait hors de l'écran.
Barre d'outils au-dessus de la carte : Inspecter (par défaut, gratuit), Forer, Lever une zone (raccourcis I, F, L). En mode Forer, un fantôme du trou suit le curseur avec sa trace ; un clic ouvre un aperçu (longueur, orientation, fourchette de coût selon la dureté des roches, part avant et après) ; Entrée ou second clic valide, Échap annule. Le levé se trace par glissé ou par deux appuis sur deux coins opposés, puis se valide de la même façon.
Carotte : la colonne se déroule en animation dans l'onglet Explorer (toujours visible sur grand écran), dans un tiroir en bas d'écran sur téléphone. Une première version posée sur la carte masquait l'endroit du forage suivant : sur un test de 25 forages, 5 seulement passaient.
Organisation par phase : écran Nouvelle partie (graine, province, contexte, difficulté) ; colonne en onglets Explorer, Estimer, Exploiter, Monde ; options de débogage repliées ; guide réduit à une ligne et une action, détails dépliables. Échelle graphique de 200 m et flèche du nord sur la carte. La carte est dimensionnée sur la hauteur d'écran.
Lisibilité : glossaire de 38 termes, infobulles sur les termes techniques (survol ou appui), tutoiement partout. Palette revue avec une simulation de deutéranopie et de protanopie (Machado 2009, écart ΔE dans l'espace Lab) : écart minimal porté de 3,5 à 8,8 dans l'arc et de 7,1 à 11,3 dans l'intrusion litée. La province mixte historique garde deux paires proches (fer et argilite carbonée, 4,5).
Tactile : événements pointeur, plus de débordement horizontal, carte en pleine largeur.

## Corrections issues du council (V0.16)
Forages inclinés : plongée (90, 75, 60 ou 45 degrés) et azimut (8 directions). Le trou avance par pas de 10 m ; il s'arrête s'il ressort à flanc de relief, sort du modèle ou épuise le budget. Les échantillons gardent leur position réelle, utilisée par le krigeage, l'ajustement du plan de filon, l'anisotropie et le débriefing. Mesure sur la graine 1 (province mixte), grille de collets à 50 m, 400 m de forage : 52 trous recoupent l'or de faille à contre-pendage contre 41 en vertical. Sans orientation choisie (moyenne sur quatre azimuts), l'avantage disparaît : la leçon porte sur l'orientation, pas sur l'inclinaison seule.
Dilution : l'exploration est financée par émission d'actions ; la part du fondateur passe de 100 % à 50 % quand tout le budget est dépensé. Score = part x VAN réelle. L'argent non dépensé garde donc une valeur et forer devient un arbitrage sur la valeur de l'information.
Cours : le score utilise la VAN aux cours de référence (teneurs vraies et aléas d'exploitation réels) ; la VAN aux cours du marché reste affichée pour information et dans la cascade du débriefing. Le potentiel est calculé de la même façon.
Corrections géologiques : les directions de failles, d'axes de plis et du plan de filon étaient des angles mesurés depuis l'est présentés comme des azimuts ; elles sont maintenant de vrais azimuts géographiques, avec le sens du pendage. L'histoire géologique du monde n'est plus affichée en cours de partie (elle donnait les réponses) ; elle est révélée au débriefing ou en mode omniscient.
Débriefing : liste des failles réelles et conseil d'orientation des forages (à contre-pendage).

## Provinces magmatiques (V0.15)
Le monde est maintenant une province géologique cohérente, tirée de la graine entre deux provinces magmatiques (ou imposée dans l'interface). La province « mixte » de l'ancien moteur reste disponible pour comparaison.
Arc magmatique (magmato-hydrothermal) : pile de volcanites, tufs et calcaires faiblement plissée, deux à trois stocks avec dykes, porphyre cuprifère au toit des plutons, skarn Cu-Zn-Fe au contact des calcaires (zinc-plomb distal, magnétite), or épithermal limité aux volcanites et porphyres à moins de 180 m de la surface. Pas d'argilite carbonée ni de formation ferrifère sédimentaire.
Intrusion litée (orthomagmatique) : cumulats du haut vers le bas anorthosite, gabbro, pyroxénite (avec un récif à platinoïdes de type Merensky à son toit), chromitite (type UG2), pyroxénite, péridotite, sur socle schisteux ; basculement de 7 à 11 degrés pour que le litage affleure en bandes. Substances : nickel, platinoïdes, cuivre associé, chromite. Sulfures de Ni-Cu-EGP en amas à la base, aux embayments du contact avec le plancher.
Les quatre substances, leurs unités, seuils, prix de référence, coefficients de densité, de susceptibilité et de chargeabilité, la géochimie des sols et les fiches pédagogiques sont définis par province. Les cinq nouvelles roches (péridotite, pyroxénite, gabbro, anorthosite, chromitite) ont leurs propriétés physiques et leur coût de forage.
Anisotropie géométrique ajustée sur les forages : rapport des portées horizontale et verticale de la teneur composite, qui remplace le facteur fixe de 1,5. Mesure : 18 dans l'intrusion litée, 2,3 dans l'arc, 1,6 dans la province mixte. Sans cet ajustement, aucun bloc de l'intrusion litée n'atteignait la catégorie indiquée (le variogramme composite voyait des couches minces et concluait à une faible continuité) ; avec, 24 Mt sont indiqués avec 36 forages.
Calibrage : sur 6 graines, meilleure VAN souterraine avec connaissance parfaite entre 150 et 900 M$ (arc) et entre 190 et 1 560 M$ (litée).
Limites : l'état des substances est global à la page (une seule province active à la fois), les couches de l'intrusion litée sont épaisses de 10 à 20 m à cause de la taille de cellule (un vrai récif fait environ 1 m), les récifs sont modélisés comme des couches continues sans rejet magmatique ni potholes, aucun placer dans l'intrusion litée.

## Débriefing pédagogique (V0.14)
Après l'exploitation ou l'abandon, un écran en quatre onglets s'ouvre (et reste accessible par un bouton).
Bilan : cascade qui décompose l'écart entre prévision et résultat en quatre marches (vraies teneurs, vrais cours, aléas d'exploitation), calculée en rejouant la même simulation avec des entrées de plus en plus réelles. La dernière marche égale le résultat réel (testé).
Géologie réelle : carte sans végétation, coupes est-ouest et nord-sud passant par le barycentre du minerai réel, forages superposés, surcouche de teneurs au choix, histoire géologique du monde.
Écarts : comparaison par bloc entre minerai estimé et minerai réel avec le plan du joueur (ou le plan optimal en cas d'abandon) : bien identifié, faux minerai, minerai manqué, par altitude.
Leçons : texte généré à partir de la partie (espacement des forages contre portée des variogrammes, couverture du minerai réel, biais de teneur, minerai manqué et faux minerai, gisements présents et part reconnue, effet du contexte) et fiches sur les cinq types de gîtes.
Limites : les explications sont déduites de règles simples (le lissage du krigeage, par exemple) et peuvent être incomplètes ; le débriefing ne s'ouvre qu'en fin de partie.

## Environnement, relief et cours d'eau (V0.13)
Cinq contextes tirés de la graine (ou forcés dans l'interface) : plaine alluviale, plateau incisé, montagne, désert, jungle. Chaque contexte fixe altitude et amplitude du relief, densité du réseau hydrographique, incision, couverture végétale, profondeur de la nappe, humidité, abondance d'alluvions et multiplicateurs de coût (forages de 1,0 à 1,3, capex de 1,0 à 1,35, exploitation de 1,0 à 1,15).
Hydrologie : le relief reçoit une pente régionale vers le sud, est lissé, puis les dépressions sont remplies par file de priorité (Barnes et al.) ; directions d'écoulement D8 et surface drainée. Les cellules dont la surface drainée dépasse un seuil du contexte deviennent des cours d'eau, incisés selon le logarithme de la surface drainée puis adoucis. Les plaines d'inondation donnent l'épaisseur des alluvions, plus large en aval.
Placers : l'or des affleurements est propagé vers l'aval le long des directions d'écoulement (décroissance de 5 % par cellule) et se dépose dans les alluvions. C'est une dépendance géomorphologique réelle, plus l'étalement isotrope de la V0.12.
Végétation : couverture selon le contexte, le bruit et la proximité des cours d'eau. Elle masque l'affleurement sur la carte (seules les pentes raides percent) et atténue de 45 % au plus la géochimie des sols.
Économie : exhaure sous la nappe (6 $/t par 100 m noyés, proportionnel à l'humidité), multiplicateurs d'environnement sur capex et exploitation, coût de forage selon le contexte.
Limites : pas de saisons ni de météo dynamique, pas de lacs (les dépressions sont comblées), pas de permis ni d'impact environnemental chiffré, hydrologie D8 qui laisse des segments rectilignes.

## Variété des gisements (V0.12)
Fer : enrichissement supergène jusqu'à 14 cellules sous la surface (teneur jusqu'à 66 % Fe). Le fer devient un minerai de masse avec son propre coût (concassage et criblage, plus transport ferroviaire) : fosse 8+6+14 $/t, souterrain 22+6+12 $/t. Il exige l'option Chemin de fer (200 M$ de capex). Un bloc est ferrifère à partir de 45 % Fe et n'est alors valorisé que pour le fer. La capacité maximale passe à 12 Mt/an.
Placers : l'or des filons proches de la surface est étalé (environ 50 m) dans les alluvions, avec une variation de type « pay streak » ; teneur plafonnée à 0,35 normalisé (4 g/t).
Calibrage : le prix du fer passe à 1,5 $ par % de Fe et par tonne (réaliste), puis le chemin de fer et le souterrain sont ajustés. Sur 8 graines, le meilleur plan souterrain avec chemin de fer bat celui sans pour 4 graines (1, 2, 6, 7), perd pour 3 (4, 5, 8), égal pour 1 (3) : c'est une vraie décision.
Correction : la mise sous cocon ne s'applique plus avant la première année positive (le découvrement initial d'une fosse n'est pas un arrêt).
Limite : la fosse reste peu rentable dans les mondes de test, car la couverture et la géométrie des gisements imposent une forte découverture.

## Anisotropie orientée pour l'or (V0.11)
Le plan de filon est ajusté sur les données de forage : pour chaque forage, l'échantillon le plus riche en or (au moins 0,12 normalisé) donne un point, puis RANSAC (120 tirages, tolérance 1,5 cellule, au moins 4 forages alignés) cherche le plan, limité aux pendages supérieurs à 45° (normale à moins de 0,7 en vertical). Dans une bande de 60 m autour du plan, le krigeage de l'or utilise une métrique anisotrope : la continuité est 4 fois plus courte perpendiculairement au plan. Le panneau Ressources affiche direction et pendage.
Mesure sur 4 graines, grille à 100 m, corrélation de l'or avec le vrai modèle : 0,713 contre 0,614 (graine 1), 0,631 contre 0,624 (graine 2), 0,629 contre 0,592 (graine 3), 0,719 contre 0,672 (graine 5). Gain moyen de 0,05, inégal. Limite : un seul plan par monde, donc les autres failles aurifères ne profitent pas de l'anisotropie.

## Rééquilibrage et tutoriel (V0.10)
Mesure sur 8 graines avec connaissance parfaite du gisement et le meilleur plan nominal : avant, 3 graines sur 8 perdaient de l'argent en normal et 5 sur 8 en difficile, avec des pertes jusqu'à -1 984 M$. Après : 1 sur 8 en normal, 3 sur 8 en difficile (pertes limitées à -172 M$ ; les valeurs proches de zéro comptent comme négatives ou positives selon la graine).
Réglages : aléas plafonnés (coûts d'exploitation jusqu'à +25 %, capex jusqu'à +35 % à difficulté 1), volatilité des cours 16 % par an, chocs de 5 % de probabilité et de -25 à -40 %, mise sous cocon après deux années de flux négatif, difficulté Difficile ramenée à x1,4.
Tutoriel : panneau Guide en six étapes (lire la carte, acheter un levé, forer 5 trous, lire les blocs, concevoir la mine, décider) avec validation automatique, possibilité de passer une étape, de masquer le guide (mémorisé) et de le rouvrir par le bouton Guide.

## Feuille de route
V0.18 : test avec des étudiants.
V0.19 : mode d'interprétation noté (mesures de pendage, tracé de contacts et de failles, coupe construite par le joueur) (les provinces cohérentes sont faites).
V0.20 : saisons et météo, permis et impact environnemental chiffrés.
V0.21 : réserves contre ressources, calcul incrémental du krigeage, plusieurs gisements jouables par partie.
Plus tard : bauxite et autres substances (cinquième grille de teneurs), phasage de fosse, classement partagé des scores.

## V0.25
Gravimétrie et magnétisme calculés par modélisation directe en vraies unités (mGal, nT) à partir des densités et susceptibilités de chaque cellule, altération comprise. Registre des constantes sourcées : docs/CONSTANTES.md.

## V0.26 à V0.33
- V0.26-V0.27 : cours réels affichés face aux prix du jeu ; cours évolutifs pendant l'exploration (un forage ou un levé = un mois), score aux cours de référence.
- V0.28 : niveaux Découverte (interface allégée, mine réglée automatiquement à partir de l'estimation du joueur, lecture des forages simplifiée) et Étudiant.
- V0.29 : recalibration prix (marché moins 10 %) et coûts.
- V0.30 : animations (foreuse, balayage des levés, fosse qui se creuse, formation du gisement par province).
- V0.31 : province carrière (granulats, sables et graviers, pierre de taille, calcaire à ciment), contexte français en euros, transport vers la ville, marché local plafonné, une tonne vers un seul débouché.
- V0.32 : province pierres précieuses (diamant de kimberlite, rubis et saphir des marbres, émeraude des schistes noirs, tourmaline et béryl des pegmatites), effet pépite sur les carottes, échantillon en vrac.
- V0.33 : consolidation (roche marbre, formation des gemmes et de la carrière, devises, glossaire).

## V0.36
Autorisation (délai d instruction et dossier), fermeture ou remise en état provisionnée à la surface touchée, pour mines et carrières avec des montants distincts. Carrière : nuisances près du village (surcoût de 15 % et un an d instruction en plus).

## V0.37
Frise du projet dans la prévision, animation de remise en état en fin de partie, bouton Schémas : fer rubané, placer aurifère, amas sulfuré volcanogène, cycle de vie d une mine, autorisation ICPE, coupe d une carrière.

## V0.38
Schémas redessinés en style coupe géologique : figurés lithologiques conventionnels, contours, légende automatique, étiquettes à lignes de rappel sans chevauchement, magma et érosion animés.

## V0.39
Schémas corrigés : halos de porphyre sous la surface et en coiffe phyllique, skarn au contact, corindon métamorphique (type Mogok), émeraude type colombien sans granite, stockwork sous l amas sulfuré. Échelle, exagération verticale, orientation et âge sur chaque coupe.

## V0.40
Palette des roches unifiée entre schémas et jeu (src/litho.ts). Figurés lithologiques dans les carottes, les légendes et les coupes vérité ; coupes vérité accessibles après la partie, avec failles nommées, échelle et orientation ; flèche du nord sur les vues en plan.

## V0.41
Poignées visibles : coin de la carte pour l agrandir ou la réduire (x0,4 à x3), barre verticale pour la largeur du volet (260 px à 60 % de l écran). Double-clic pour revenir par défaut, réglages mémorisés. Désactivées sur téléphone.

## V0.42
Province granite à métaux rares (contexte français) : pegmatites à lithium et tantale, greisens et skarns à étain-tungstène, filons et épisyénites uranifères sur les failles tardives (type Echassières, Montbelleux, Abbaretz, Limousin). Levé radiométrique dédié à l uranium : ne lit que la roche exposée, presque entièrement bloqué par un recouvrement (alluvions, végétation), contrairement à la géochimie des sols. Permis d exploitation plus lourd pour l uranium (instruction, coût du dossier et fermeture nettement supérieurs). Choisie au hasard avec arc et intrusion litée, ou forcée.

## V0.44
Carte de surface redessinée (src/map-style.ts) : contacts entre roches lissés et tracés, ombrage doux sur relief lissé, altération en hachures pour que la couleur reste celle de la légende, rivières amincies, végétation en trame. Une touche sur une roche de la légende la surligne, sans révéler ce que la végétation cache. Le lissage ne touche que l affichage : Inspecter, forages et notation lisent toujours les cellules exactes. Les roches rares sont renforcées pour ne pas disparaître.

## V0.45
Le guide n avance plus avec un bouton « J ai compris » : la première étape se valide après trois inspections de la carte et un appui sur la légende, avec compteur affiché.

## V0.46
Aide à la décision minière : la VAN prévue est présentée avec la VAN prudente comme fourchette, avec un avertissement sur le biais de sélection des blocs. Trois plans de départ chiffrés (souterrain sélectif, fosse mesurée, grande fosse) proposés avant les réglages détaillés. Case « Où forer ensuite » dans l'onglet Estimer : surligne en orange les blocs encore inférés qui seraient rentables au plan choisi, cibles pour les forages suivants.

## V0.47
Fil conducteur unique : les quatre anciens onglets (Explorer, Estimer, Exploiter, Monde) et le bandeau de guide séparé sont remplacés par un seul rail de cinq étapes (Observer, Sonder, Forer, Estimer, Décider), qui coche chaque étape selon la progression réelle et reste cliquable pour y revenir. L'accès à Monde passe par un bouton d'en-tête. « Nouvelle partie » n'est plus un bouton orange : seule l'action qui fait avancer l'étape du moment l'est.

## V0.48
Onglet Exploiter restructuré en trois étapes visibles : 1 · Choisir un plan (les trois suggestions), 2 · Ajuster le plan (méthode, marge, capacité, rail, phases, dimensionnement de la fosse, repliés par défaut dans un panneau unique), 3 · Décider (un verdict coloré — projet solide, fragile ou perdant — avec la fourchette prudente à optimiste, avant les chiffres détaillés repliés dans « Pourquoi ce résultat »). Comparer deux plans et le calendrier restent disponibles, repliés, en bas de l'onglet.

## V0.49
Effectif de la carrière (src/quarry-workers.ts) : dix métiers embauchables (conducteur d'engins, opérateur de concassage-criblage, opérateur de lavage, chauffeur, mécanicien, laborantin, peseur, électricien, chef de poste, technicien eau) dans un panneau « Effectif » de l'entreprise, avec trois candidats générés par poste et par mois (nom, compétence, salaire). Chaque poste vacant tourne au régime de base ; un titulaire compétent améliore un mécanisme précis et déjà existant : tonnage extrait par poste, rotations de camions utiles, délai avant immobilisation de la flotte pour entretien, coûts d'exploitation, ou débit d'eau du lavage. Une masse salariale mensuelle est prélevée à l'avancée du mois. Les postes titulaires apparaissent comme de petits personnages visibles et animés dans la vue d'exploitation 3D, à l'installation correspondant à leur métier (première boucle d'animation continue de cette vue, jusque-là entièrement statique).

## V0.50
Facteur de concentration : chaque intervalle de forage au-dessus du seuil affiche, en plus de la teneur mesurée, son facteur de concentration par rapport à l'abondance moyenne de l'élément dans la croûte continentale (absent pour les gemmes et les granulats, où la notion ne s'applique pas). Nouvelle entrée de glossaire expliquant la notion, avec le contraste fer (facteur ~10) contre or (facteur ~250) pour donner une intuition.

## V0.51
Descriptions des levés alignées sur le cours et sur ce que le moteur simule : grandeur mesurée, cibles, piège d'interprétation. Correction : dans la province des gemmes, le levé « Minéraux indicateurs » affichait la définition de la géochimie des métaux. Glossaire : ajout d'Anomalie, et d'Électromagnétisme, Résistivité électrique et Sismique, signalés comme non proposés dans le jeu. Abondance crustale des platinoïdes relevée de 0,0005 à 0,001 g/t (platine et palladium cumulés).

## V0.52
Salaires de la carrière revus. Le coût employeur va d'environ 2 100 à 6 400 € par mois et monte plus vite que la compétence. Il est prélevé à chaque poste joué comme à l'avancée du mois, et figure dans le solde du poste et dans le bilan mensuel. Une équipe impayée est absente : le chantier tourne au régime de base. Chaque candidat affiche son effet chiffré. Correction : le conducteur, l'opérateur de concassage et l'opérateur de lavage n'avaient aucun effet réel en V0.49, car le plafond qu'ils relevaient n'était jamais atteint. Ils agissent maintenant sur le coût d'extraction, la capacité de concassage-criblage et la capacité de lavage. Ordre de grandeur sur le circuit de départ, compétence 80 : gain de 7 000 à 8 200 € par mois à plein régime, environ 2 300 € à 40 t/h, pour un salaire voisin de 4 800 €.

## V0.53
Personnages de la vue 3D agrandis : casque jaune et gilet orange, avec une taille minimale d'environ 34 pixels à l'écran quelle que soit la distance de la caméra. Ils passent devant les pastilles des installations. Une personne dont l'installation n'est pas construite apparaît près de la première installation du site, au lieu d'être invisible.

## V0.54
Géotechnicien, onzième métier de la carrière. Il autorise des talus le long des pistes, jusqu'à 3 m de déblai ou de remblai selon sa compétence. Le profil de la piste est alors celui dont la pente maximale est la plus faible, extrémités fixes ; la limite de transport reste à 15 %. Relever cette limite à 18 % a été mesuré puis écarté : environ 1 % de tracés débloqués en plus. Avec 3 m de talus, les tracés droits praticables de 40 à 100 m passent d'environ 5 à 17 % sur la plaine de départ. Poste vacant ou équipe impayée : les pistes reprennent la pente du terrain. Volume et coût des terrassements non comptés. Glossaire : Géotechnique, Déblai et remblai.

## V0.55
Quatre méthodes souterraines (src/ug-methods.ts) : chambres et piliers (couche à 25° au plus), sous-niveaux abattus (filon à 55° au moins ou amas), tranches remblayées (toutes géométries, minerai riche), foudroyage par blocs (amas d'au moins 100 m de haut sur 1 ha, extrait en colonnes complètes, avec affaissement en surface). La prévision utilise le pendage déduit des données du joueur : carottes, plan de filon ajusté, relevés à l'affleurement. Le résultat réel utilise le pendage vrai, bloc par bloc. Pendage inconnu : la prévision suppose la méthode adaptée, la VAN prudente la pénalise à moitié. Le débriefing isole l'effet du pendage. Le potentiel du monde compare la fosse et les quatre méthodes : les efficacités ne sont plus comparables à celles des versions précédentes. Les plans suggérés sont mis en mémoire et ne sont recalculés que si les données changent.

## V0.56
Choix du traitement (src/processing.ts) dans les provinces à sulfures (arc et mixte) : flottation, lixiviation en tas ou deux circuits. Le minerai situé au-dessus de la nappe est oxydé : il flotte mal et se dissout bien. Chaque bloc a sa récupération par métal, et l'investissement dépend du procédé. La réponse du minerai à la lixiviation varie d'un monde à l'autre. Un essai sur carotte à 80 000 $ la révèle ; sans lui, la prévision suppose 80 % et la VAN prudente 60 %. Le débriefing isole cet écart. La flottation, seul procédé implicite jusque-là, perd désormais une partie de l'oxydé : les VAN de ces deux provinces baissent et les scores ne sont pas comparables aux versions précédentes. Autres provinces : traitement inchangé. Calcul de coque de fosse réécrit, résultat identique, potentiel du monde en 2 à 4 s. Correction V0.55 : les coûts des chambres et piliers étaient réduits deux fois en carrière.

## V0.57
Nouvelle province « Latérites à nickel » (contexte néo-calédonien), choisie explicitement ou par code de classe (lettre T). Une nappe de péridotite est altérée sous climat tropical : l'épaisseur du profil dépend de la pente, du réseau hydrographique et des failles. Quatre traitements : export du brut, fusion en ferronickel, lixiviation acide sous pression, ou les deux usines. Le fer ne se vend pas, il sert à trier limonite et saprolite. Pas de mine souterraine (terrain tendre). L'estimation se fait à plat, en profondeur sous le sol. Forage en maille de 25 trous courts, propre à cette province. Atelier « Trier une latérite », schéma de formation, glossaire. Les mondes des autres provinces ne changent pas.

## V0.58
Note des ateliers dont les forages sont fournis (« Choisir un plan de mine », « Trier une latérite ») : 20 points pour la décision seule, au lieu de 10 points de prédiction impossibles à gagner. « Juger un modèle de blocs », qui se termine par un abandon demandé, n'est plus noté. Texte de la mission « Trouver le pluton » corrigé : l'intrusion affleure en partie.

## V0.59
La coordonnée N affichée croît désormais vers le nord (fonction northing, src/geology/engine.ts), en accord avec la flèche du nord. Le modèle interne garde sa ligne y croissante vers le sud ; les sauvegardes ne changent pas.

## V0.60
Les bornes « Nord min. » et « Nord max. » de la fosse suivent le même sens que la carte (flipNorth, src/mine.ts). La conversion se fait à l'affichage : les plans sauvegardés désignent toujours la même zone.

## V0.61
Bilan en texte (src/report.ts) : ouvert depuis le débriefing, ou depuis le bandeau d'une activité réussie ou échouée. Il reprend les prédictions, la décision, la fourchette de VAN, les causes de l'écart et la justification. Il est modifiable, et ne quitte le navigateur que si l'étudiant le copie.
Justification : champ « Pourquoi ce choix ? » avant le lancement ou l'abandon. En atelier, en mission ou en classe, le jeu la demande une fois ; un second clic passe outre. Elle est sauvegardée avec la partie et verrouillée une fois le résultat connu.
Page enseignant (src/teacher.ts), depuis « Défi du jour et classe » : séance de deux heures, liens, objectifs, prérequis, limites. Le corrigé n'y figure pas, car les étudiants peuvent l'ouvrir.

## V0.62
Corrections issues d'un parcours complet du TD : le menu « Vue » liste tous les levés acquis ; aucune roche n'est présélectionnée dans une prédiction, et le choix est redemandé à chaque trou ; le débriefing affiche la VAN réelle aux cours de référence ; l'atelier « Juger un modèle de blocs » indique le chemin exact pour abandonner.

## V0.63
Un bandeau « Nouvelle version en ligne » propose de recharger la page. Le jeu compare sa version à celle du service worker publié, au démarrage, toutes les cinq minutes et au retour sur l'onglet. Le texte précise ce que devient la partie ; « Plus tard » masque le bandeau jusqu'à la version suivante.

## V0.64
« Carotte flash » : dix carottes à reconnaître parmi dix-huit (dessin procédural, description à la loupe, tests de terrain contre un point). Les erreurs reviennent dans la série suivante. Accès par l'accueil ou par le lien ?carotte.

## V0.65
Descriptions de la Carotte flash contrôlées : densités du skarn, du gabbro et de la formation ferrifère, âge des fers rubanés, part des kimberlites exploitables, réaction du marbre dolomitique, dureté des micas, diagnostic de la cornéenne.
Sources : modèles de gîtes de l'USGS (bulletin 1693, rapport 2013-1008), tables de densité Rocscience, université de Waterloo (calcaire et marbre), université du Minnesota (pyrite, chalcopyrite), Wikipédia (chromite, fers rubanés, kimberlite, latérites).
Non confirmés par une source directe : réaction de la kimberlite à l'acide (déduite de sa pâte carbonatée), magnétisme de la péridotite serpentinisée.

## V0.66
Bouton « Voir mes forages dans GeoModeler » sous la liste des forages : les trous, leurs roches, leurs teneurs et le relief s'ouvrent dans l'outil de modélisation 3D. Rien de ce que le joueur n'a pas foré n'est transmis. Hors du site publié, ou si le navigateur refuse, un fichier à glisser dans GeoModeler est téléchargé à la place.

## V0.67
Le débriefing compare l'erreur annoncée par le krigeage à l'erreur réelle : part des blocs dans l'intervalle à 80 %, erreurs quadratiques par classe et carte des surprises. Substance principale, blocs estimés minéralisés seulement, sélection faite sans regarder la réalité. L'écart-type est calculé par substance avec son propre variogramme, au centre du bloc. Absent en carrière.

## V0.68
Province des amas sulfurés volcanogènes : 3 à 5 lentilles de sulfures massifs au contact entre laves et schistes noirs, conduit à cuivre et chlorite dessous, zinc, plomb et argent au sommet et en bordure, chapeau de fer à l'affleurement. Le schiste noir donne une fausse anomalie de polarisation provoquée, que la gravimétrie écarte. Lecture de carotte propre à la province, nombre d'amas touchés au débriefing, atelier « Amas ou schiste noir ? », code de classe V, carotte flash « Sulfures massifs », quatre entrées de glossaire.
