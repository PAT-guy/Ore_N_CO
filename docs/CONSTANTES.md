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
| Traitement | 34 $/t | Concentrateurs de porphyre 5,6 à 11,3 $/t (Southern Copper, études 2025) | ajusté (voir décisions) |
| Capex | 150 à 250 M$ fixes + 110 M$ par Mt/an | Intensité capitalistique des projets cuivre 2020-2025 : 30 à 60 k$ par t de cuivre annuelle | simplifié |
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
