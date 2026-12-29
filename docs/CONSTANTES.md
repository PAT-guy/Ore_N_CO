# Registre des constantes, Ore N Co V0.29

Chaque valeur chiffrée du jeu est confrontée à un repère publié. Statuts : aligné (dans la fourchette publiée), ajusté (écart volontaire, motivé), simplifié (ordre de grandeur juste, modèle réduit), non aligné (écart à corriger), non sourcé (pas de repère trouvé).

## Géophysique (src/geophysics.ts)

| Grandeur | Jeu | Repère publié | Statut |
|---|---|---|---|
| Densité de référence | 2,67 g/cm3 | Densité de Bouguer standard 2,67 | aligné |
| Densités des roches | 2,0 (alluvions) à 4,3 (chromitite) | Telford et al., Applied Geophysics, tables de densité | aligné |
| Susceptibilité granite | 0,001 SI | Granite 0 à 0,05 SI (Hunt et al. 1995 ; UBC EOSC 350) | aligné |
| Susceptibilité andésite, volcanites | 0,02 SI | Andésite environ 0,16 SI selon Telford, très variable | simplifié |
| Susceptibilité calcaire | 0,0001 SI | Calcite diamagnétique, calcaires 0 à 0,003 SI | aligné |
| Susceptibilité péridotite serpentinisée | 0,05 SI | Péridotite 0,09 à 0,2 SI (UBC) | ajusté (bas de fourchette) |
| Susceptibilité formation ferrifère | 0,5 SI | Magnétite massive jusqu'à plusieurs SI | simplifié |
| Champ inducteur | 50 000 nT, inclinaison 60°, nord | Latitudes moyennes, IGRF | aligné |
| Modèle direct | blocs de 20 m en sources ponctuelles, rayon 300 m | Méthode classique, précision dégradée près des sources | simplifié |
| Bruit | 0,02 mGal ; 2 nT | Gravimètre de terrain 0,01 à 0,03 mGal ; magnétomètre héliporté 1 à 2 nT | aligné |
| Altération phyllique | susceptibilité x0,1 (destruction de la magnétite) | Halo magnétique bas des porphyres (Clark 2014) | aligné |
| Polarisation provoquée | 3 + 38 v mV/V, moyenne par tranche | Chargeabilités 1 à 40 mV/V | simplifié (pas de modèle direct) |

## Économie (src/mine.ts, src/drill.ts, src/geology/province.ts)

| Grandeur | Jeu | Repère publié | Statut |
|---|---|---|---|
| Cuivre | 11 000 $/t, payable 85 % | LME 27/11/2026 : 12 312 $/t | ajusté (décote de 10 %, comme une étude de faisabilité) |
| Or | 104 $/g soit 3 230 $/oz, payable 75 % | Kitco 1er décembre 2026 : 3 609 $/oz | ajusté (décote de 10 %) |
| Coût de forage carotté | 150 $/m | NRCan 2024 : 284 $CA/m tout compris ; tarifs 110 à 250 $/m hors analyses | aligné (bas de fourchette) |
| Coût minier fosse | 10 $/t déplacée (minerai et stérile) | 2 à 3 $/t déplacée | ajusté (voir décisions) |
| Coût minier souterrain | 45 $/t | Ordre de grandeur publié 30 à 80 $/t selon méthode | non sourcé précisément |
| Méthodes souterraines, coût minier | x0,6 chambres et piliers, x1 sous-niveaux, x1,35 tranches remblayées, x0,25 foudroyage | Hiérarchie classique des coûts entre méthodes | hiérarchie réaliste, valeurs choisies pour le jeu |
| Méthodes souterraines, extraction et dilution | piliers laissés 25 % ; dilution 5, 8, 4 et 20 % | - | non sourcé |
| Méthode inadaptée au pendage | jusqu'à -35 % de récupération, +25 points de dilution, +40 % de coût | - | choix de jeu |
| Traitement | 34 $/t | Concentrateurs de porphyre 5,6 à 11,3 $/t (Southern Copper, études 2025) | ajusté (voir décisions) |
| Capex | 150 à 250 M$ fixes + 110 M$ par Mt/an | Intensité capitalistique des projets cuivre 2020-2025 : 30 à 60 k$ par t de cuivre annuelle | simplifié |
| Lixiviation en tas | 12 $/t, 45 M$ par Mt/an ; deux circuits : +100 M$ | Bien moins chère qu'un concentrateur | hiérarchie réaliste, valeurs choisies pour le jeu |
| Récupération relative (cuivre, or, plomb-zinc) | flottation sur oxydé x0,35, x0,75, x0,4 ; lixiviation sur oxydé x1, x1,15, 0 ; sur sulfuré x0,25, x0,55, 0 | - | non sourcé |
| Réponse à la lixiviation | 55 à 105 % selon le monde, 80 % supposés sans essai ; essai 80 000 $ | - | choix de jeu |
| Taux d'actualisation | 10 % | Standard des études NI 43-101 : 5 à 10 % | aligné |
| Impôt | 30 % | Taux d'impôt sur les sociétés courants 25 à 35 % | aligné |
| Redevance | 3 % des revenus | Redevances NSR courantes 1 à 5 % | aligné |
| Densité du minerai | 2,8 t/m3 | Porphyres 2,6 à 2,8 | aligné |

## Décisions

V0.29 : les prix sont alignés sur le marché avec une décote de 10 %, pratique courante des études de faisabilité (prix long terme). Les coûts unitaires restent au-dessus des valeurs réelles, et c'est un choix assumé : avec les coûts réels (3 $/t en fosse, 14 $/t au traitement), tous les mondes testés devenaient très rentables, car les gisements du jeu sont plus riches et plus concentrés que la moyenne réelle. Les coûts majorés jouent le rôle de ce que le jeu ne modélise pas : dilution fine, récupération métallurgique variable, frais généraux, transport du concentré. Mesure sur 36 mondes (12 par province) : 32 rentables avec connaissance parfaite, contre 29 avant la recalibration ; les VAN potentielles sont 1,5 à 3 fois plus élevées. Le capex a été relevé vers les intensités réelles.

## Sources

- Hunt, Moskowitz et Banerjee (1995), Magnetic Properties of Rocks and Minerals, AGU.
- UBC EOSC 350, Magnetic susceptibility : https://www.eoas.ubc.ca/courses/eosc350/content/foundations/properties/magsuscept.htm
- USGS, propriétés magnétiques : https://pubs.usgs.gov/of/2002/0099/magprop.html
- Kitco, cours de l'or : https://www.kitco.com/charts/gold
- USAGold, rapport du 1er décembre 2026 : https://www.usagold.com/daily-precious-metals-market-report-december-1-2026/
- Coûts de forage (synthèse NRCan) : https://farmonaut.com/mining/mineral-exploration-spending-canada-nrcan-data
- Novo Resources, tarifs de forage : https://novoresources.com/?p=2380
- Coûts de flottation : https://farmonaut.com/mining/copper-froth-flotation-2026-innovations-efficiency
- USGS SIR 2010-5090-H, modèles de coûts : https://pubs.usgs.gov/sir/2010/5090/h/sir2010-5090h_text.pdf

## Carrière (V0.31, contexte français)

| Grandeur | Jeu | Repère | Statut |
|---|---|---|---|
| Production française de granulats | (leçon) environ 400 Mt/an | UNICEM, ordre de grandeur annuel | à vérifier sur le dernier bilan UNICEM |
| Prix granulat rendu chantier | 22 €/t (x0,9 à 1,1) | Prix départ carrière 10 à 15 €/t, plus transport | ajusté |
| Transport camion | 0,10 €/t/km | Ordre de grandeur usuel 0,08 à 0,15 €/t/km | non sourcé précisément |
| Distance à la ville | 4 à 32 km | Rayon de livraison usuel 20 à 40 km | simplifié |
| Coût d'extraction / traitement | 2,5 / 3,5 €/t | Ordre de grandeur des carrières de roche massive | non sourcé |
| Pierre de taille | 110 €/t de blocs, rendement 8 à 38 % | Rendement en blocs marchands rarement au-delà de 30 % | simplifié |
| Calcaire à ciment | 12 €/t, CaCO3 > 80 % | Seuil usuel des cimenteries | simplifié |
| Marché local | 1,5 Mt/an au plus | Grande carrière française : 0,5 à 3 Mt/an | simplifié |
| Capex | 6 M€ + 9 M€ par Mt/an | Ordre de grandeur, non sourcé | non sourcé |

Décision : en carrière, une tonne n'est vendue que vers son meilleur débouché (pas de cumul des produits). Mesure sur 16 mondes : 11 exploitables, et la rentabilité décroît nettement avec la distance à la ville, ce qui est la leçon visée.

## Pierres précieuses (V0.32)

| Grandeur | Jeu | Repère | Statut |
|---|---|---|---|
| Teneur des kimberlites | 0 à 150 ct/100 t | Mines exploitées : environ 10 à 150 ct/100 t | ordre de grandeur juste |
| Valeur du carat brut de diamant | 150 $/ct en moyenne | Très variable selon la mine : 20 à plus de 1 000 $/ct | simplifié |
| Rubis et saphir, émeraude, tourmaline | 150, 300, 20 $/ct | Aucun cours public, prix négociés pierre par pierre | non sourcé |
| Effet pépite | 12 % de chances qu'une carotte de 10 m contienne une pierre | Principe réel : les carottes ne mesurent pas la teneur en diamants | simplifié |
| Échantillon en vrac | 300 000 $ | Échantillons de centaines à milliers de tonnes, coût bien plus élevé en réalité | ajusté pour le jeu |
| Coûts | 4 $/t extraction, 15 $/t traitement | Milieu dense et tri optique, ordre de grandeur | non sourcé |
| Taille des cheminées | 260 à 400 m de diamètre en surface | Kimberlites : quelques dizaines de mètres à plus d'un kilomètre | aligné |

Mesure sur 10 mondes : 4 rentables en connaissance parfaite, presque toujours grâce à la kimberlite. Les gemmes de couleur ne suffisent pas seules à une mine industrielle, ce qui correspond à la réalité (exploitation surtout artisanale).

## Autorisation, fermeture, nuisances (V0.36)

Tronc commun à toutes les exploitations, montants différents (src/mine.ts, PERMIT).

| Constante | Mine | Carrière | Justification |
|---|---|---|---|
| Instruction avant production | 3 ans | 2 ans | titre minier + autorisation de travaux ; autorisation ICPE carrière |
| Coût du dossier (études, enquête publique) | 8 M$ | 0,6 M€ | ordre de grandeur des études d'impact |
| Fermeture, à ciel ouvert | 200 000 $/ha | 20 000 €/ha | résidus et drainage acide côté mine ; remise en état coordonnée côté carrière |
| Fermeture, souterrain | 15 M$ | 1,5 M€ | forfait |

Le capex est dépensé pendant la dernière année d'instruction, la production démarre ensuite : l'attente pèse par l'actualisation à 10 %. Surface touchée = colonnes de blocs exploitées × 0,16 ha.

Carrière seulement : un bloc à moins de 200 m (NUISANCE_CELLS = 20) de la zone interdite du village coûte 15 % de plus à exploiter (tirs limités, arrosage, merlons) et ajoute un an d'instruction.

## Granite à métaux rares (V0.42)

Nouvelle province (src/geology/province.ts, PROVINCES.granite) : pegmatites à lithium et tantale, greisens et skarns à étain-tungstène, filons et épisyénites uranifères, sur le modèle de gîtes français (Echassières/Allier, Montbelleux, Abbaretz, Limousin).

| Grandeur | Jeu | Repère publié | Statut |
|---|---|---|---|
| Lithium (rev0) | 318 $ par 1 % de teneur et par tonne (0,6 × 530) | Li2CO3 environ 10 000 $/t ; converti en équivalent Li métal puis décoté (récupération 0,6) | simplifié, ordre de grandeur |
| Étain + tungstène (rev0) | 155 $ par 1 % et par tonne (0,5 × 310) | Étain LME environ 31 000 $/t, tungstène (APT) environ 310 $/mtu ; commodité combinée, pas de distinction Sn/W dans le modèle | simplifié |
| Uranium (rev0) | 935 $ par 1 % et par tonne (0,5 × 1870) | U3O8 environ 85 $/lb (187 $/kg) ; teneur de coupure basse (0,05 %) reflète la richesse réelle des filons du Limousin | simplifié |
| Tantale, coltan (rev0) | 0,08 $ par g/t et par tonne (0,4 × 0,2) | Tantale environ 220 $/kg contenu ; sous-produit à faible teneur (g/t) | simplifié |
| Dureté greisen | 0,95 | Quartz et muscovite, roche compétente comme le granite sain | simplifié |
| Dureté épisyénite | 0,35 | Granite décalcifié et poreux, s'érode plus vite que le granite sain | simplifié |
| Radiométrie (uranium) | signal lu sur la seule cellule exposée, x0,08 sous alluvion, x(1-0,85×végétation) | La radiométrie gamma ne pénètre que quelques décimètres de roche, contrairement à la géochimie des sols qui intègre sur plusieurs mètres | aligné (principe physique) |
| Permis uranium | 5 ans, 15 M$, fermeture 1,2 M$/ha (10 M$ souterrain 60 M$) | Sûreté radiologique et surveillance des résidus sur le très long terme (cas du Limousin) ; montants non sourcés précisément | ajusté, surcharge volontaire |

Décision : la surtaxe de fermeture/instruction de l'uranium (PERMIT.uranium) s'applique à toute mine de la province, pas seulement à la part du gisement réellement uranifère — simplification pédagogique assumée (toute exploitation y gère des stériles potentiellement radioactifs). Les prix du marché réel (src/market.ts) pour lithium, étain-tungstène et uranium sont affichés en texte informatif seulement (`realPerUnit: null`) : convertir un cours de métal en $ par unité de teneur minerai, en particulier pour une commodité combinée Sn+W, demandait des hypothèses de stœchiométrie et de récupération que je n'étais pas en mesure de sourcer avec assez de confiance pour les afficher comme un écart chiffré fiable.

Mesure sur 12 mondes (grille de forage fixe, connaissance parfaite) : résultats dans le même ordre de grandeur que les autres provinces (centaines de millions de $ de VAN, positifs ou négatifs selon si le gisement est atteint), pas d'explosion ni de rentabilité systématique.

## Latérites à nickel (V0.57)

| Grandeur | Jeu | Repère | Statut |
|---|---|---|---|
| Profil | cuirasse, limonite (Ni 1 à 1,5 %, Fe 42 à 52 %), saprolite (Ni 1,3 à 4 %, Fe 10 à 22 %), péridotite (Ni 0,25 %) | Ordres de grandeur classiques des latérites sur péridotite | simplifié, non sourcé précisément |
| Épaisseur du profil | jusqu'à environ 100 m, davantage près des failles | Souvent 20 à 60 m | exagéré : une cellule du modèle fait 10 m |
| Limite limonite et saprolite | 30 % de fer | Tri réel par le fer et la magnésie | simplifié |
| Densité en place | 1,5 t/m3 | Matériau poreux et humide | ordre de grandeur |
| Export du brut | 22 $/t, 25 M$ par Mt/an, 46 % du nickel de la saprolite payé, 15 % pour la limonite | - | choix de jeu |
| Fusion en ferronickel | 62 $/t, 185 M$ par Mt/an, cobalt non payé | Investissements réels bien plus élevés | choix de jeu |
| Lixiviation acide sous pression | 40 $/t, 180 M$ par Mt/an, 45 % du nickel sur saprolite | Investissements réels bien plus élevés | choix de jeu |
| Fusion et lixiviation acide | 185 M$ par Mt/an, plus 340 M$ | - | choix de jeu |
| Cobalt, scandium | 250 $ par % et par tonne ; scandium 0,06 $ par g/t | Cobalt très volatil ; scandium : marché minuscule | non sourcé |

Mesure sur 12 mondes, 5 mailles de 25 trous de 100 m sur les pentes douces (environ 2,3 M$) : la VAN prudente est positive dans 6 mondes, dont 5 gagnent réellement. Les 6 mondes à VAN prudente négative perdent tous de l'argent.

## Amas sulfurés volcanogènes (V0.68)

| Grandeur | Jeu | Repère | Statut |
|---|---|---|---|
| Teneurs moyennes d'un amas non oxydé | Cu 1,5 %, Zn + Pb 7 %, Au 1,8 g/t, Ag 72 g/t | Moyennes canadiennes : Cu 1,62 %, Zn 4,88 %, Pb environ 1,6 %, Au 1,65 g/t, Ag 63 g/t (Galley, Hannington et Jonasson, 2007) | aligné ; repère lu dans un résumé de recherche, pas dans le chapitre |
| Tonnage de l'ensemble des amas d'un monde | le plus souvent 10 à 35 Mt | 7,3 Mt en moyenne par gisement canadien | volontairement généreux |
| Densité des sulfures massifs | 4,5 en géophysique, 2,8 dans le tonnage des blocs | environ 4,5 | incohérence assumée : le tonnage est sous-estimé, le joueur ne connaît pas la densité de chaque bloc |
| Conduit | 180 m de profondeur au plus, cuivre décroissant vers le bas | - | choix de jeu |
| Susceptibilité, chargeabilité | 0,01 SI ; 0,9 en relatif | Pyrite presque non magnétique, pyrrhotite magnétique | non sourcé précisément |
| Argent | 1,2 $/g, récupéré et payé à 60 % | 42,5 $/oz, soit 1,37 $/g (24/12/2026) | ordre de grandeur |
| Polarisation provoquée du schiste graphiteux | 0,75 en relatif, contre 0,45 pour le schiste noir ordinaire | Le graphite est un faux positif classique | réglé pour qu'environ 6 des plus fortes anomalies sur 10 soient de vrais amas ; 9 sur 10 en gravimétrie (8 mondes de plaine) |
| Oxydation | jusqu'à la nappe, donc très profonde en climat sec | Souvent quelques dizaines de mètres | exagéré en désert et sur plateau |

Mesure sur 36 mondes avec la connaissance parfaite : un plan rentable existe dans 32 d'entre eux.
