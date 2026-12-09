# Backlog de Brumeland VTT

Idées d'évolution, rangées par thème. Claude lit ce fichier au début de chaque session et le tient à jour
(statut, décisions). Pour ajouter une idée : une ligne dans le bon thème, avec une phrase qui dit le besoin.

Statuts : **à faire** · **en cours** · **plus tard** (mis de côté volontairement). Une idée terminée est retirée du fichier (elle reste notée dans CLAUDE.md et l'historique git).

## Ordre proposé (mis à jour le 9 décembre 2026, priorisé par Antoine)

1. **Prochain** : modifier les notes et le portrait d'un PNJ depuis l'onglet PNJ.
2. Horloge du jour (passée avant le repos : le repos « une fois par intervalle » s'appuie dessus).
3. Jets de repos dans la fiche et dans les actions de combat.
4. Notes de séance par un bot Discord (projet à part, après une petite étude).
5. Ensuite : séance test avec un cobaye, création de personnage, sorts, parcours d'accueil.

## Outillage

| Idée | Statut | Notes |
|---|---|---|
| Notes de séance par un bot Discord | à faire | Journal général et journal par joueur, consigne personnalisable, modèle local si possible. Recommandé : pas d'écoute en direct, mais enregistrement par un bot existant (Craig : une piste par joueur, annonce l'enregistrement), puis transcription (Whisper) et résumé (modèle local, Ollama) après la séance. Préalables : accord de chaque joueur (enregistrer sans accord est interdit), carte graphique du PC d'Antoine. Projet à part de Brumeland. |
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
| Notes et portrait d'un PNJ depuis l'onglet PNJ | à faire | Notes modifiables sur place (ZoneTexte, enregistrées seules), portrait au clic sur le médaillon. Touche le modèle de la bibliothèque. |
| Jets de repos | à faire | D'après le résumé : round de repos (1D6 PV, une fois par intervalle, une action en combat), période de repos (1D6 PS, 2D6 avec un jet de SOINS d'un autre ; 1D6 PV ; un état ; une fois par intervalle), intervalle de repos (tout, lieu sûr). Boutons sur la fiche et dans le combat, dés par le serveur, fiche mise à jour. Capacités héroïques de soins plus tard. |
| Plusieurs personnages par joueur, avec un personnage actif | à faire | Un joueur crée plusieurs fiches (remplaçant après une mort, compagnon d'armes, partie ponctuelle) et choisit lequel est actif : c'est lui qui a le pion dans les scènes, qui entre en combat et pour qui partent les jets en un clic. Les autres fiches restent visibles. Demande de revoir le lien « une fiche = un joueur » (pion, combat, jets « pour » un joueur). |
| Création de personnage pas à pas | à faire | Famille, profession, âge, caractéristiques, compétences, équipement de départ, guidés étape par étape et calculés par l'outil. Après la fiche améliorée. |
| Armes improvisées | à faire | Reste de « Attaques depuis la fiche » (faite en F4) : choisir une arme improvisée et attaquer avec. Données dans `regles/`. |
| Export d'une partie avec ses fiches de PNJ | à faire | L'export d'une seule partie ne contient pas encore les fiches de la bibliothèque utilisées par ses pions. |
| Sorts | à faire | Niveau de puissance, PV retirés automatiquement ; Démon : table des incidents magiques ; Dragon : les trois choix proposés. |
| Tables aléatoires | en cours | Combat et voyage faits (terreur, blessures graves, incidents, incidents de voyage, chasse ; voir CLAUDE.md). Tables de création de PNJ faites (« PNJ au hasard »). Ensuite possibles : rencontres par région (à remplir par le MJ), tables de création de personnage. |
| Jet libre à repenser | plus tard | Mis de côté le 19 novembre (dés qui s'additionnent au clic : annulé, sujet à reprendre). |

## Carte

| Idée | Statut | Notes |
|---|---|---|
| Armes improvisées posables sur la carte | à faire | Petits objets sur la grille. Données dans `regles/`. |
| Horloge du jour | à faire | Le MJ avance d'une période (15 min) ou d'un intervalle (6 h) ; 4 intervalles par jour, moment visible de tous en pixel art (couleur du ciel, soleil levant, zénith, couchant, lune). Noms à trancher : Matin, Journée, Soir, Nuit proposés (Antoine avait dit aube, matin, journée, soir). Servira au repos (une fois par intervalle) et aux torches (dé de lumière après chaque période). |

## Habillage

| Idée | Statut | Notes |
|---|---|---|
| Bustes illustrés pour PNJ et joueurs | à faire | Générés avec un outil externe (Claude ne génère pas d'images), puis déposés comme avatars. |
| Lecteur de musique synchronisé | plus tard | Antoine utilise Kenku FM pour l'instant. |
| Présentation d'un PNJ, V2 | plus tard | La V1 est faite (8 décembre). Idées gardées, pas de V2 pour l'instant (choix d'Antoine) : son de présentation (avec le lecteur de musique), illustration à part du portrait (buste, en pied), présenter à un seul joueur, phrase d'accroche préparée sur la fiche. |
