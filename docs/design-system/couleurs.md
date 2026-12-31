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
| `--accent-fonce` | `#4e6b36` | Vert foncé : cadre de la fenêtre des dés, fond du bouton « Round suivant » |
| `--ok` | `#6fbf73` | Réussite, connecté, « déjà venu » |
| `--attente` | `#e0b04f` | Avertissement, en préparation, connexion perdue |
| `--erreur` | `#d9645a` | Échec, erreur, danger, à terre, mort |
| `--temporaire` | `#c3a6e8` | PS temporaires (jauge PS, barre de vie du pion, réglage du combat), lilas |
| `--mana` | `#7cc4e8` | Points de volonté (jauge PV de la fiche), bleu clair façon mana |
| `--or-clair` | `#f3d58f` | Éveil des marqueurs de progression ✨ (même or clair que la carte) |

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

## Couleurs propres à un composant (ajoutées le 14 décembre 2026)

Quelques composants ont leurs propres teintes, déclarées comme variables **dans leur règle** (pas
dans `:root`) parce qu'elles ne servent nulle part ailleurs. Une nouvelle teinte de ce genre suit
le même principe : une variable locale nommée d'après le composant.

| Variables | Composant | Valeurs |
|---|---|---|
| `--piece`, `--piece-bord` | Petite pièce de la bourse (`.jeton-piece` : `.or`, `.argent`, `.cuivre`) | or `#e2bd45` / `#8f6f17`, argent `#c3c7cc` / `#70767e`, cuivre `#c8733a` / `#74401c` |
| `--lancer-cadre`, `--lancer-cadre-fonce`, `--lancer-ombre`, `--lancer-filet` | Fenêtre des dés (`.fenetre-lancer`, style rétro) | verts foncés `#4e6b36`, `#2d4022`, `#141a14`, `#34452a` |
| `OBJET_LIBRE_FOND`, `OBJET_LIBRE_BORD` (`couleurs.ts`) | Tuile d'un objet libre sur la carte | `#2a2722`, bord parchemin `#c9bb98` |
| `DECOR` (`couleurs.ts`) | Décors du champ de bataille dessinés sur la carte (`dessinDecors.ts`) | teintes sourdes de pierre, terre, bois, eau et feuillage, pour rester sous les pions |

## Voile des fenêtres au centre

Le fond noir posé derrière une fenêtre au centre (voir `composants.md`, « Fenêtres au centre »)
prend trois opacités : **35 %** quand la scène doit rester lisible derrière (dés), **55 %** pour
Gestion, **65 %** quand la fenêtre demande toute l'attention (présentation, cadrage). Pas de
quatrième valeur.
