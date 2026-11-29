# Audit de l'existant (29 novembre 2026)

## Écarts de style relevés dans `client/src/style.css` (3 236 lignes)

| Sujet | Constat | Proposition |
|---|---|---|
| Tailles de texte | 15 valeurs, dont plusieurs quasi identiques | 6 tailles (voir typographie.md) |
| Marges intérieures | 61 valeurs différentes | Échelle de 7 espacements |
| Écarts entre éléments | 26 valeurs | Même échelle |
| Arrondis | 11 valeurs (1, 3, 4, 5, 6, 8 px…) | 4 arrondis + cercle |
| Ombres | 3 variantes de la même ombre | Une ombre `--ombre-flottante` |
| Graisses | 600 et 700 mélangés | 700 seulement |
| Étiquettes | 12 classes différentes | Une classe `.etiquette` + 5 couleurs |
| Encadrés | 8 noms différents | `.encadre` + variantes |
| Boutons | ~15 tailles réglées une à une | 2 tailles + bouton d'icône |
| Couleurs écrites à la main | Voiles d'accent (3 opacités), blanc, ombres | Variables (voir couleurs.md) |
| Carte | Contour des pions dans l'ancien fond violet `#1d1b22` | Fond actuel |

## Doublons dans la feuille de style

- 16 sélecteurs définis deux ou trois fois, au fil des retouches (par exemple `.ligne-ordre`,
  `.colonne-gauche`, `.liste-journal`) : la dernière définition l'emporte, ce qui rend les
  retouches difficiles à suivre. À fusionner.
- Classes qui ne servent plus : `badge-secret`, `bloc-reglages`, `liste-pions-mj`,
  `reglages-carte` (anciens panneaux de préparation). À supprimer.
- La feuille de style est rangée par ordre d'ajout (étape par étape) plutôt que par écran.
  Proposition : la ranger par zone (base, barre du haut, scène et carte, colonne de droite,
  fiche, panneau Gestion, fenêtres) et retirer les commentaires d'historique.

## Code

| Constat | Où | Proposition |
|---|---|---|
| Types `DonneesSocket` / `Io` recopiés | 6 fichiers du serveur | Un seul fichier `server/types-socket.ts` |
| Fonction `nettoyerNom` recopiée | 3 fichiers | Une fonction partagée |
| Protection des actions (`proteger`, `reserveMj`) recopiée | Plusieurs modules du serveur | Une seule fonction commune |
| Suppression en deux clics | 7 composants de l'interface | Composant `BoutonConfirmer` |
| Gros fichiers d'interface | `Carte.tsx` (1 371 lignes), `Scene.tsx` (1 011) | Découper par rôle (barre d'outils, couches de la carte, réglages) |
| Couleurs de la carte dispersées | `Carte.tsx`, `Scene.tsx`, `shared/carte.ts` | `client/src/couleurs.ts` |

## Plan de nettoyage proposé

Chaque étape est vérifiée à l'œil sur le serveur d'essai, sans changement de comportement.

1. **Variables** *(faite le 29 novembre 2026)* : ajouter en tête de `style.css` les échelles (texte, espacements, arrondis,
   ombre, plans) et les couleurs manquantes, puis remplacer toutes les valeurs écrites à la main
   par la variable la plus proche. Seul changement visible attendu : de petits écarts de taille
   qui s'alignent.
2. **Composants** *(faite le 29 novembre 2026)* : `.etiquette`, `.encadre`, tailles de boutons, `.defile`, `BoutonConfirmer`.
3. **Ménage** *(faite le 29 novembre 2026 ; sections numérotées par zone plutôt que déplacées)* : fusion des sélecteurs en double, suppression des classes inutilisées, feuille de
   style rangée par zone, couleurs de la carte dans `couleurs.ts`.
4. **Code** *(faite le 29 novembre 2026 : `server/socket.ts` ; `Carte.tsx` → `CarteDessins.tsx`, `CarteBrouillard.tsx`, `ReglagesCarte.tsx` ; `Scene.tsx` → `Illustration.tsx`, `Bibliotheque.tsx`, `GestionScenes.tsx`)* : types et protections partagés côté serveur, découpage de `Carte.tsx` et
   `Scene.tsx`.
