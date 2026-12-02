# Ore N Co : document de conception V0.1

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

## Feuille de route
V0.2 : géophysique (magnétisme, gravimétrie, polarisation provoquée) avec bruit et ambiguïté ; carte géochimique de sols.
V0.3 : modèle de blocs estimé par krigeage depuis les forages ; ressources contre réserves.
V0.4 : phase production : fosse ou souterrain, rampes, flotte, concentrateur, cours des métaux.
V0.5 : érosion dépendante de la dureté des roches ; plus de gîtes (BIF supergène, bauxite, placers).
