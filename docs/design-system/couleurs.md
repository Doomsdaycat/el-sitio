# Couleurs

Toutes les couleurs de l'interface sont des variables définies dans `:root`, au début de
`client/src/style.css`. Fond gris très sombre teinté de vert, texte couleur parchemin, accent
vert mousse (choix d'Antoine du 19 novembre 2026).

## Palette de l'interface

| Variable | Valeur | Rôle |
|---|---|---|
| `--fond` | `#191e1b` | Fond de la page, des champs, des cartes du journal |
| `--fond-carte` | `#222924` | Fond des panneaux (`.carte`), de la barre du haut, des menus |
| `--bordure` | `#354039` | Bordures, séparateurs, ascenseurs, cases de grille vides |
| `--texte` | `#ece6d8` | Texte principal (parchemin) |
| `--discret` | `#97a399` | Texte secondaire, aides, onglets inactifs |
| `--accent` | `#a4b866` | Action principale, onglet actif, tour en cours, badge MJ |
| `--accent-texte` | `#191e1b` | Texte posé sur l'accent (bouton plein) |
| `--ok` | `#6fbf73` | Réussite, connecté, « déjà venu » |
| `--attente` | `#e0b04f` | Avertissement, en préparation, connexion perdue |
| `--erreur` | `#d9645a` | Échec, erreur, danger, à terre, mort |

**Règle :** `--ok` (réussite) et `--accent` (action) sont deux verts différents : ne pas les
échanger. Un bouton n'est jamais en `--ok`.

## Couleurs complémentaires (variables ajoutées le 29 novembre 2026)

| Usage | Valeur actuelle | Variable |
|---|---|---|
| Surlignage léger (ligne ouverte, encadrés) | `rgba(164, 184, 102, 0.06)` | `--accent-voile-leger` |
| Surlignage (tour en cours, ligne survolée) | `rgba(164, 184, 102, 0.14)` / `0.18` | `--accent-voile` (une seule valeur, 0,16) |
| Texte sur un fond rouge (bouton danger) | `#fff` | `--texte-sur-danger` |
| Ombre des éléments flottants (menus, bandeau) | `rgb(0 0 0 / 35 à 45 %)` | `--ombre-flottante` |
| Brouillard de guerre | `#0b0a0e` | dessiné en JavaScript : dans `couleurs.ts` (étape 3) |

## Couleurs de la carte (dessin Konva, `Carte.tsx`)

La carte se dessine en JavaScript : elle ne peut pas lire les variables CSS directement. Ses
couleurs doivent donc venir d'un seul fichier partagé (proposé : `client/src/couleurs.ts`).

| Usage | Valeur | Remarque |
|---|---|---|
| Règle, halo du tour en cours, trace | or `#c9a25b`, or clair `#f3d58f` | Gardés en or exprès : visibles sur toutes les cartes |
| Pointer du doigt | `#cdee55` | Vert mousse vif |
| Contour sombre des pions et des points | `#1d1b22` | **Écart** : ancien fond violet, à remplacer par `--fond` |
| Trace au-delà du déplacement | `#ff6b5e`, `#ff9a8f` | Rouges plus vifs que `--erreur` pour ressortir sur la carte |
| Pions (choix du MJ) | 10 couleurs de `COULEURS_PIONS` | Palette à part, faite pour se distinguer sur une carte |
