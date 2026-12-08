# Backlog de Brumeland VTT

Idées d'évolution, rangées par thème. Claude lit ce fichier au début de chaque session et le tient à jour
(statut, décisions). Pour ajouter une idée : une ligne dans le bon thème, avec une phrase qui dit le besoin.

Statuts : **à faire** · **en cours** · **plus tard** (mis de côté volontairement). Une idée terminée est retirée du fichier (elle reste notée dans CLAUDE.md et l'historique git).

## Ordre proposé (mis à jour le 29 novembre 2026)

1. **Prochain** : séance test avec un cobaye, puis finitions de l'interface (R3) et « Voir en joueur ». → **v1**
2. Création de personnage.
3. PNJ : fiche propre à un pion (sans toucher au modèle), puis présentation d'un PNJ aux joueurs.
4. Carte : horloge.
5. Sorts, tables aléatoires.
6. Habillage : parcours d'accueil, dés 3D.

## Outillage

| Idée | Statut | Notes |
|---|---|---|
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
| Plusieurs personnages par joueur, avec un personnage actif | à faire | Un joueur crée plusieurs fiches (remplaçant après une mort, compagnon d'armes, partie ponctuelle) et choisit lequel est actif : c'est lui qui a le pion dans les scènes, qui entre en combat et pour qui partent les jets en un clic. Les autres fiches restent visibles. Demande de revoir le lien « une fiche = un joueur » (pion, combat, jets « pour » un joueur). |
| Création de personnage pas à pas | à faire | Famille, profession, âge, caractéristiques, compétences, équipement de départ, guidés étape par étape et calculés par l'outil. Après la fiche améliorée. |
| Armes improvisées | à faire | Reste de « Attaques depuis la fiche » (faite en F4) : choisir une arme improvisée et attaquer avec. Données dans `regles/`. |
| Présenter un PNJ aux joueurs | à faire | Le MJ choisit un PNJ dans sa liste : une fenêtre s'ouvre chez tous avec son illustration ou un GIF, son nom, et une petite musique. Va avec la bibliothèque de PNJ et les avatars. |
| Fiche propre à un pion de PNJ (instance) | à faire | Aujourd'hui, modifier une fiche de la bibliothèque change tous ses pions (seuls nom, PS, portrait, marqueurs et état sont propres au pion). Proposé le 8 décembre : depuis la fiche d'un pion, « ✏️ Modifier » demande « le modèle (N pions) » ou « ce pion seulement » ; le second crée une copie (nom du pion, mêmes étiquettes) et y rattache le pion. La copie apparaît dans l'onglet PNJ. À valider par Antoine. |
| Export d'une partie avec ses fiches de PNJ | à faire | L'export d'une seule partie ne contient pas encore les fiches de la bibliothèque utilisées par ses pions. |
| Sorts | à faire | Niveau de puissance, PV retirés automatiquement ; Démon : table des incidents magiques ; Dragon : les trois choix proposés. |
| Tables aléatoires | en cours | Combat et voyage faits (terreur, blessures graves, incidents, incidents de voyage, chasse ; voir CLAUDE.md). Tables de création de PNJ faites (« PNJ au hasard »). Ensuite possibles : rencontres par région (à remplir par le MJ), tables de création de personnage. |
| Jet libre à repenser | plus tard | Mis de côté le 19 novembre (dés qui s'additionnent au clic : annulé, sujet à reprendre). |

## Carte

| Idée | Statut | Notes |
|---|---|---|
| Armes improvisées posables sur la carte | à faire | Petits objets sur la grille. Données dans `regles/`. |
| Horloge du jour | à faire | Le MJ la fait avancer ; bien visible, jolie ; période de la journée et illustration du niveau de lumière. Va avec la torche (10 m). |

## Habillage

| Idée | Statut | Notes |
|---|---|---|
| Bustes illustrés pour PNJ et joueurs | à faire | Générés avec un outil externe (Claude ne génère pas d'images), puis déposés comme avatars. |
| Dés 3D animés lors d'un jet | plus tard | Le tirage reste fait par le serveur, l'animation montre le résultat reçu. Alourdit le chargement : à la fin. |
| Lecteur de musique synchronisé | plus tard | Antoine utilise Kenku FM pour l'instant. |
