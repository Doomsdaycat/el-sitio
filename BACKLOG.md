# Backlog de Brumeland VTT

Idées d'évolution, rangées par thème. Claude lit ce fichier au début de chaque session et le tient à jour
(statut, décisions). Pour ajouter une idée : une ligne dans le bon thème, avec une phrase qui dit le besoin.

Statuts : **à faire** · **en cours** · **plus tard** (mis de côté volontairement). Une idée terminée est retirée du fichier (elle reste notée dans CLAUDE.md et l'historique git).

## Ordre proposé (mis à jour le 10 décembre 2026, priorisé par Antoine)

1. **Prioritaires** (ordre à choisir par Antoine) :
   - gestionnaire de voyage (choix et jets du voyage, du camp, de la chasse, du froid, de la nourriture) ;
   - présentation libre (image et texte au choix du MJ, comme « Présenter un PNJ »).
   - attaques et effets spéciaux en combat (renversement, désarmement, etc.).
2. Dés de lumière des torches (après chaque période de l'horloge du jour ; peut entrer dans le gestionnaire de voyage).
3. Notes de séance par un bot Discord (projet à part, mis de côté le 10 décembre : cadrage à finir ; joueurs d'accord).
4. Ensuite : séance test avec un cobaye, création de personnage, parcours d'accueil.

Sorts V1 faits le 9 décembre 2026 (voir CLAUDE.md) ; la suite est dans la ligne « Sorts : suite ». Nouveau bestiaire préparé le 10 décembre 2026 (voir CLAUDE.md).

## Outillage

| Idée | Statut | Notes |
|---|---|---|
| Notes de séance par un bot Discord | plus tard (cadrage à finir par Antoine) | Piste « en direct » étudiée le 10 décembre : bot Discord maison (son de chaque joueur), Whisper en continu sur le PC, API Claude (compte Console à part de Claude Pro, moins de 1 $ par séance) pour les notes à la fin et un résumé en cours de partie ; risque à vérifier d'abord : chiffrement des salons vocaux de Discord pour les bots. Journal général et journal par joueur, consigne personnalisable. Étude du 10 décembre 2026 : joueurs d'accord ; carte graphique GTX 1650 Ti (4 Go), suffisante pour Whisper. V1 recommandée : Craig enregistre (une piste par joueur), un script transcrit sur le PC (faster-whisper) en un fichier minuté « [hh:mm:ss] Nom : … », puis Antoine le dépose dans un projet Claude Pro avec sa consigne (pas d'API). Dossier à part `~/workspace/notes-seance`. Bonus : y joindre le journal des jets de Brumeland. |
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
| Gestionnaire de voyage | à faire (prioritaire) | Accompagner le MJ et les joueurs pendant un voyage : choix et jets à faire (orientation, marche, camp, chasse, pêche, cueillette, froid, nourriture et eau, fatigue), d'après le résumé des règles. Se branche sur l'horloge du jour, les jets de repos et les tables de voyage (incident D12, chasse D6). À cadrer avec Antoine avant de coder. |
| Attaques et effets spéciaux en combat | à faire (prioritaire) | Gérer les attaques spéciales de Dragonbane (renversement, désarmement, coup précis, attaque sournoise, saisie…) et leurs effets (cible à terre, arme lâchée, agrippée…), d'après le résumé des règles. Aujourd'hui : à la main avec « S'opposer » et les marqueurs. À cadrer avec Antoine avant de coder. |
| Export d'une partie avec ses fiches de PNJ | à faire | L'export d'une seule partie ne contient pas encore les fiches de la bibliothèque utilisées par ses pions. |
| Sorts : suite | plus tard | Énergie du corps (lancer sans assez de PV, choix d'Antoine : plus tard) ; dés des invocations (Gnome, Ondine…) et de Coup puissant ; tours d'élémentalisme et de mentalisme absents du résumé (3 chacun) ; coût doublé en intérieur (Éclair, Foudre) laissé au MJ. |
| Tables aléatoires | en cours | Combat et voyage faits (terreur, blessures graves, incidents, incidents de voyage, chasse ; voir CLAUDE.md). Tables de création de PNJ faites (« PNJ au hasard »). Ensuite possibles : rencontres par région (à remplir par le MJ), tables de création de personnage. |
| Jet libre à repenser | plus tard | Mis de côté le 19 novembre (dés qui s'additionnent au clic : annulé, sujet à reprendre). |

## Carte

| Idée | Statut | Notes |
|---|---|---|
| Armes improvisées posables sur la carte | à faire | Petits objets sur la grille. Données dans `regles/`. |
| Dés de lumière des torches | à faire | Après chaque période avancée sur l'horloge du jour, proposer le dé de la source de lumière (bougie D4, torche et lampe D6, lanterne D8 ; sur un 1 elle s'éteint). À faire avec ou après le repos. |

## Habillage

| Idée | Statut | Notes |
|---|---|---|
| Bustes illustrés pour PNJ et joueurs | à faire | Générés avec un outil externe (Claude ne génère pas d'images), puis déposés comme avatars. |
| Lecteur de musique synchronisé | plus tard | Antoine utilise Kenku FM pour l'instant. |
| Présentation libre | à faire (prioritaire) | Comme « Présenter un PNJ », mais avec une image et un texte au choix du MJ (lieu, objet, lettre, illustration d'ambiance) : fenêtre au centre chez tous, ligne au journal avec « Revoir ». |
| Présentation d'un PNJ, V2 | plus tard | La V1 est faite (8 décembre). Idées gardées, pas de V2 pour l'instant (choix d'Antoine) : son de présentation (avec le lecteur de musique), illustration à part du portrait (buste, en pied), présenter à un seul joueur, phrase d'accroche préparée sur la fiche. |
