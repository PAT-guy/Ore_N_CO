# Ore N Co : document de conception V0.7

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

## Économie et décision finale (V0.6)
Cours propres au monde : de 0,8 à 1,3 fois la référence (cuivre 9 000 $/t, or 74 $/g, plomb + zinc 2 700 $/t), tirés de la graine.
Revenu net = cours x récupération (Cu 85 %, Au 75 %, Pb+Zn 48 % après termes de fonderie, Fe 90 %). Coût minier 85 $/t plus 0,15 $/t par mètre de profondeur. Le fer ne couvre jamais ce coût (pas de chemin de fer).
Capex = 150 M$ plus 12 $/t de ressource indiquée. VAN = 35 % de la marge brute moins capex.
Bouton Ouvrir la mine : le plan se fonde sur les blocs indiqués rentables selon l'estimation, le résultat est recalculé avec les teneurs réelles. Score final = VAN réelle moins dépenses d'exploration. L'exploration est ensuite verrouillée.
Calibrage : sur 8 graines, VAN du modèle vrai entre -140 et +920 M$ pour 40 à 125 Mt de minerai, 2 graines sur 8 négatives. Le moteur a été modifié : les filons d'or sont plus étroits et plus rares (sinon l'or dominait avec 100 Mt à 2 g/t).

## Feuille de route
V0.8 : anisotropie orientée, réserves contre ressources, calcul incrémental du krigeage.
V0.4 : phase production : fosse ou souterrain, rampes, flotte, concentrateur, cours des métaux.
V0.5 : plus de gîtes (BIF supergène, bauxite, placers).
