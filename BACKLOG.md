# Backlog de Brumeland VTT

Idées d'évolution, rangées par thème. Claude lit ce fichier au début de chaque session et le tient à jour
(statut, décisions). Pour ajouter une idée : une ligne dans le bon thème, avec une phrase qui dit le besoin.

Statuts : **à faire** · **en cours** · **fait** · **plus tard** (mis de côté volontairement).

## Ordre proposé (validé le 26 novembre 2026)

1. Ce fichier et le dossier `regles/` exclu du dépôt.
2. Séance test avec un cobaye, puis finitions de l'interface (R3) et « Voir en joueur ».
3. Marqueurs de progression et « Fin de séance », puis jet contre la mort.
4. Fiche de personnage améliorée (armes, armure, inventaire), puis attaques depuis la fiche.
5. Monstres et PNJ avec leur fiche, et bibliothèque de monstres.
6. Carte : gabarits de zone, puis dessin, puis horloge.
7. Sorts, tables aléatoires.
8. Habillage : avatars, parcours d'accueil, dés 3D.

## Outillage

| Idée | Statut | Notes |
|---|---|---|
| Backlog dans un fichier du projet | fait | Ce fichier. |
| Dossier pour les données de règles (armes improvisées, tables, monstres…) | fait | `regles/`, exclu du dépôt : le dépôt el-sitio est public, rien du livre ne doit y aller. |
| Récupérer les données du module Dragonbane de The Forge (Foundry) | à faire | Contenu sous licence Free League : usage personnel, en local, dans `regles/`. À examiner avec les monstres (voir d'abord le format des fichiers). |
| Fiches d'aide (repos, survie…) pour Notion | à faire | Hors de l'outil. Claude les rédige en markdown, Antoine les colle dans Notion. |

## Tester et accueillir

| Idée | Statut | Notes |
|---|---|---|
| Tester seul | à faire | Déjà possible (Dupliquer la partie + liens en fenêtre privée). À simplifier : bouton MJ « 👁 Voir en joueur » sur une invitation. |
| Tester avec un cobaye | à faire | La vraie R3 de la refonte : noter ce qui gêne en jeu. |
| Parcours d'accueil d'un joueur à la première connexion | à faire | 3 ou 4 bulles (ta fiche, ton pion, lancer un dé, le journal), « J'ai compris » retenu par le navigateur. |

## Règles de Dragonbane

| Idée | Statut | Notes |
|---|---|---|
| Marqueurs de progression et « Fin de séance » | à faire | Case cochée toute seule sur un Dragon ou un Démon avec une compétence ; bouton MJ « Fin de séance » avec les 5 questions du livre ; jets de progression lancés par le serveur (1D20 au-dessus de la valeur, 18 au plus), fiche mise à jour, trace dans le journal. |
| Jet contre la mort | à faire | Compteur 3 réussites / 3 échecs sur la fiche et dans le combat ; Dragon et Démon comptent double ; pas de chance forcée ; dégâts reçus à 0 PS = un échec ; survie : 1D6 PS rendus. |
| Fiche de personnage améliorée | à faire | Inventaire, argent, armure (rappel des effets), compétences. Armes structurées (compétence, dégâts, portée) : nécessaire avant les attaques automatiques. |
| Attaques calculées et lancées depuis la fiche | à faire | Jet de compétence de l'arme puis dégâts, en un clic. Armes improvisées comprises. |
| Monstres et PNJ avec leur fiche, éditeur de PNJ | à faire | PS, armure, Férocité (= nombre de cartes d'initiative), table d'attaques 1D6 sans la même attaque deux fois de suite (le 6 devient 1). Bibliothèque réutilisable d'une scène à l'autre. |
| Sorts | à faire | Niveau de puissance, PV retirés automatiquement ; Démon : table des incidents magiques ; Dragon : les trois choix proposés. |
| Tables aléatoires | à faire | Rencontres, butin, blessures graves, terreur, lancées par le serveur, résultat dans le journal. |
| Jet libre à repenser | plus tard | Mis de côté le 19 novembre (dés qui s'additionnent au clic : annulé, sujet à reprendre). |

## Carte

| Idée | Statut | Notes |
|---|---|---|
| Gabarits de zone | à faire | Cercle ou cône posé sur la grille, selon les sorts et effets connus (Boule de feu, Rafale de vent…), pions touchés mis en évidence. |
| Dessin sur la carte | à faire | Formes libres, épaisseur et couleur du pinceau, annuler un trait, déplacer un trait. |
| Armes improvisées posables sur la carte | à faire | Petits objets sur la grille, avec les gabarits. Données dans `regles/`. |
| Horloge du jour | à faire | Le MJ la fait avancer ; bien visible, jolie ; période de la journée et illustration du niveau de lumière. Va avec la torche (10 m). |

## Habillage

| Idée | Statut | Notes |
|---|---|---|
| Avatar sur la fiche et sur le pion | à faire | Image déposée par le joueur ou le MJ, pion rond découpé. GIF accepté. |
| Bustes illustrés pour PNJ et joueurs | à faire | Générés avec un outil externe (Claude ne génère pas d'images), puis déposés comme avatars. |
| Dés 3D animés lors d'un jet | plus tard | Le tirage reste fait par le serveur, l'animation montre le résultat reçu. Alourdit le chargement : à la fin. |
| Lecteur de musique synchronisé | plus tard | Antoine utilise Kenku FM pour l'instant. |
