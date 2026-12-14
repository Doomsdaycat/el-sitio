# Espacements et formes

## Espacements

L'existant utilise **61 valeurs de marge intérieure** (`padding`) et 26 valeurs d'écart entre
éléments (`gap`), souvent voisines (0,3 · 0,35 · 0,4 · 0,45 rem).

### Échelle proposée (pas de 2 px, puis de 4 px)

| Variable | Valeur | Équivalent | Usage typique |
|---|---|---|---|
| `--esp-1` | 0,125 rem | 2 px | Écart entre une icône et son texte, bords fins |
| `--esp-2` | 0,25 rem | 4 px | Petits boutons, étiquettes |
| `--esp-3` | 0,375 rem | 6 px | Écart dans une ligne de boutons (remplace 0,3 · 0,35 · 0,4) |
| `--esp-4` | 0,5 rem | 8 px | Écart courant, marge des cartes du journal (remplace 0,45 · 0,5) |
| `--esp-5` | 0,75 rem | 12 px | Marge des panneaux, écart entre blocs (remplace 0,6 · 0,65 · 0,75) |
| `--esp-6` | 1 rem | 16 px | Marge de la page, écart entre colonnes |
| `--esp-7` | 1,25 rem | 20 px | Marge des grands panneaux (remplace 1,25) |
| `--esp-8` | 1,5 rem | 24 px | Grands écarts (rares) |
| `--esp-9` | 2 rem | 32 px | Retrait sous un numéro de carte, grandes marges (remplace 2 et 3 rem) |

Les marges intérieures se composent de deux valeurs de l'échelle, par exemple
`var(--esp-2) var(--esp-4)` pour un petit bouton.

## Arrondis

| Variable | Valeur | Usage | Remplace |
|---|---|---|---|
| `--arrondi-s` | 4 px | Cases, petits boutons d'icône, dés, vignettes | 1 · 3 · 4 · 5 px |
| `--arrondi-m` | 6 px | Boutons, champs, encadrés, cartes du journal | 6 px |
| `--arrondi-l` | 8 px | Panneaux, menus flottants, barre du haut | 8 px |
| `--arrondi-pilule` | 999 px | Étiquettes, pastilles | 999 px |
| (cercle) | 50 % | Pastilles de couleur, pions | 50 % |

## Ombres

Une seule ombre pour ce qui flotte au-dessus de l'écran (menus, bandeau de connexion, pastille) :
`--ombre-flottante: 0 8px 24px rgb(0 0 0 / 40 %)`. Le panneau Gestion garde son ombre portée sur
le côté gauche (`-12px 0 32px`), et le soulignement des onglets ses ombres de 3 px.

## Superpositions (z-index)

| Variable | Niveau | Élément |
|---|---|---|
| `--plan-panneau` | 20 | Panneau Gestion |
| `--plan-menu` | 25 | Menu des scènes |
| `--plan-detail` | 30 | Détail de la pastille de connexion |
| `--plan-bandeau` | 40 | Bandeau « Connexion perdue », fenêtre des dés, présentation |
| `calc(var(--plan-bandeau) + 10)` | 50 | Éditeur de cadrage (s'ouvre par-dessus une autre fenêtre) |

## Hauteurs communes (ajoutées le 9 décembre 2026)

| Variable | Valeur | Usage |
|---|---|---|
| `--hauteur-barre` | 3,4 rem | Barre du haut, onglets de la colonne de droite, ligne « Pas de combat » : tout ce qui doit s'aligner en haut de l'écran |
| `--hauteur-bouton-barre` | 2,2 rem | Boutons posés dans la barre du haut : horloge, « à la table », ⚙️ |
| `--hauteur-image-presentation` | `min(56vh, 32rem)` | Hauteur fixe de l'image d'une présentation (fenêtre, éditeur, « Revoir ») |
