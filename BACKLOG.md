# Backlog de Brumeland VTT

Idées d'évolution, rangées par thème. Claude lit ce fichier au début de chaque session et le tient à jour
(statut, décisions). Pour ajouter une idée : une ligne dans le bon thème, avec une phrase qui dit le besoin.

Statuts : **à faire** · **en cours** · **plus tard** (mis de côté volontairement). Une idée terminée est retirée du fichier (elle reste notée dans CLAUDE.md et l'historique git).

## Ordre proposé (28 décembre 2026, proposition de Claude après les premiers tests avec des joueurs ; lots 1 à 4 faits)

1. **Gênes vues en jeu** : fait le 29 décembre 2026 (voir CLAUDE.md) ; reste à vérifier l'allègement des images sur le petit PC.
2. **Images du jeu de base** : portraits des PNJ, plans et icônes faits les 29 et 30 décembre 2026 (voir CLAUDE.md). Dos des cartes d'initiative : fait avec le lot 3.
3. **Combat** : statut libre, PS temporaires, PNJ affaibli et tirage d'initiative animé faits les 30 et 31 décembre 2026 (voir CLAUDE.md).
4. **Fiche** : onglets cachés, états du pion et plusieurs personnages par joueur faits le 31 décembre 2026 (voir CLAUDE.md). Export de la fiche : abandonné (choix d'Antoine du 31 décembre 2026), ne pas le reproposer.
5. Notes de séance par un bot Discord : projet à part, mis de côté. Abandonnés le 31 décembre 2026 : suite des armes de fortune, création de personnage pas à pas, GIF animés sur les pions.

Sorts V1 faits le 9 décembre 2026 (voir CLAUDE.md) ; la suite est dans la ligne « Sorts : suite ». Nouveau bestiaire préparé et présentations préparées faites le 10 décembre 2026 (voir CLAUDE.md).

## Outillage

| Idée | Statut | Notes |
|---|---|---|
| Notes de séance par un bot Discord | plus tard (cadrage à finir par Antoine) | Piste « en direct » étudiée le 10 décembre : bot Discord maison (son de chaque joueur), Whisper en continu sur le PC, API Claude (compte Console à part de Claude Pro, moins de 1 $ par séance) pour les notes à la fin et un résumé en cours de partie ; risque à vérifier d'abord : chiffrement des salons vocaux de Discord pour les bots. Journal général et journal par joueur, consigne personnalisable. Étude du 10 décembre 2026 : joueurs d'accord ; carte graphique GTX 1650 Ti (4 Go), suffisante pour Whisper. V1 recommandée : Craig enregistre (une piste par joueur), un script transcrit sur le PC (faster-whisper) en un fichier minuté « [hh:mm:ss] Nom : … », puis Antoine le dépose dans un projet Claude Pro avec sa consigne (pas d'API). Dossier à part `~/workspace/notes-seance`. Bonus : y joindre le journal des jets de Brumeland. |
| Images du module Dragonbane (jeu de base) | en cours | 572 images déposées par Antoine dans `regles/assets_dragonbane_2` (28 décembre 2026) : usage personnel, **jamais dans le dépôt**, qui est public ; elles entrent dans l'outil par un import du MJ, comme les armes et les sorts. Contenu : environ 100 illustrations de personnages et monstres et autant de jetons ronds, 28 cartes, 20 cartes d'initiative, 40 trésors, 18 armes de fortune, 11 rumeurs, icônes (équipement, trésors, professions, familles). Textes des cartes et des plans en anglais : garder nos cartes en français, ne prendre que les dessins. Les icônes du jeu servent d'illustrations, elles ne remplacent pas les icônes de l'interface (choix d'Antoine du 31 décembre 2026). Fait : portraits des PNJ, dépôt des plans par dossier, icônes d'équipement et de trésors, dos des cartes d'initiative (faces redessinées par l'outil). Reste, sans demande précise : icônes de professions et de familles, rumeurs. |
| Fiches d'aide (repos, survie…) pour Notion | à faire | Hors de l'outil. Claude les rédige en markdown, Antoine les colle dans Notion. |

## Tester et accueillir

| Idée | Statut | Notes |
|---|---|---|
| Interface plus explicite pour les joueurs | à réfléchir par Antoine | Note d'Antoine pour lui-même, sans exemple précis pour l'instant : ne rien coder avant qu'il en reparle. Lié au parcours d'accueil. |
| Performance : suite | en cours | Images allégées et journal plus léger codés le 28 décembre 2026 (carte de Valbrume : 27 Mo → 1,6 Mo sur un petit PC), publiés dans la version 0.65.0. À vérifier sur le PC de la joueuse, avec Discord et la musique. |
| Tester seul | à faire | Déjà possible (Dupliquer la partie + liens en fenêtre privée). À simplifier : bouton MJ « 👁 Voir en joueur » sur une invitation. |
| Tester avec un cobaye | à faire | La vraie R3 de la refonte : noter ce qui gêne en jeu. |
| Parcours d'accueil d'un joueur à la première connexion | à faire | 3 ou 4 bulles (ta fiche, ton pion, lancer un dé, le journal), « J'ai compris » retenu par le navigateur. |

## Règles de Dragonbane

| Idée | Statut | Notes |
|---|---|---|
| Armures dans la bibliothèque d'objets | plus tard (choix d'Antoine du 31 décembre 2026) | Troisième sous-onglet « Armures » dans Gestion › Objets, à côté des objets et des armes (faits, voir CLAUDE.md) : armures et heaumes à présenter, à donner et à choisir dans la fiche. |
| Export d'une partie avec ses fiches de PNJ | à faire | L'export d'une seule partie ne contient pas encore les fiches de la bibliothèque utilisées par ses pions. |
| Sorts : suite | plus tard | Énergie du corps (lancer sans assez de PV, choix d'Antoine : plus tard) ; dés des invocations (Gnome, Ondine…) et de Coup puissant ; tours d'élémentalisme et de mentalisme absents du résumé (3 chacun) ; coût doublé en intérieur (Éclair, Foudre) laissé au MJ. |
| Tables aléatoires | en cours | Combat et voyage faits (terreur, blessures graves, incidents, incidents de voyage, chasse ; voir CLAUDE.md). Tables de création de PNJ faites (« PNJ au hasard »). Ensuite possibles : rencontres par région (à remplir par le MJ), tables de création de personnage. |
| Jet libre à repenser | plus tard | Mis de côté le 19 novembre (dés qui s'additionnent au clic : annulé, sujet à reprendre). |
| Jet de groupe | plus tard (nice to have, choix d'Antoine du 14 décembre 2026) | Le MJ demande un même jet à tous (Perception…) : chaque joueur reçoit un bouton qui lance avec la valeur de sa fiche, une seule fenêtre montre une ligne par personnage qui se remplit au fil des jets, puis un bilan, et une seule carte au journal. À trancher avant de coder : joueur qui ne lance pas, chance forcée depuis le groupe. La file d'attente des animations (faite le 14 décembre) couvre déjà le besoin courant. |

## Carte

| Idée | Statut | Notes |
|---|---|---|
| Obstacles et décors de champ de bataille | V1 publiée le 31 décembre 2026 (voir CLAUDE.md) ; V2 à faire | Scène immersive, outil 🌳 Décors : posés d'un clic ou en glissant sur plusieurs cases, dessinés sous les pions, effet lisible au survol, gomme, cachables. Demandés par Antoine : arbre, buisson, muret de terre, muret de pierre, **mur** (bloque le passage et le tir), terrain difficile, rivière, **plateformes en bois et en terre** (être surélevé), **chemins de terre et pavé** (terrain dégagé). Effets proposés par Claude : arbre bloque le passage, fléau au tir ; buisson difficile, fléau au tir ; murets à franchir, fléau au tir ; terrain difficile : jet d'ACROBATIE du livre, tir libre ; rivière : NATATION et règles de la nage (choix d'Antoine) ; plateforme : 2 m de haut, jet d'ACROBATIE pour y grimper (sauf échelle ou rampe), chute 1D6 ; de là-haut, on tire par-dessus buissons et murets sans fléau (règle maison, le livre ne donne pas de bonus de hauteur), mais pas à travers un mur. V1 : poser et voir. V2 : l'outil aide sans rien bloquer (jet d'ACROBATIE proposé, règle 📏 qui signale l'obstacle ou le mur sur la ligne de tir). |
| Rumeurs d'aventure | plus tard (choix d'Antoine du 10 décembre 2026) | 11 cartes de rumeurs du jeu, résumées dans `regles/rumeurs.md` (hors dépôt). Piste : les tirer au hasard ou les montrer comme une présentation. |

## Habillage

| Idée | Statut | Notes |
|---|---|---|
| Bustes illustrés pour PNJ et joueurs | à faire | Générés avec un outil externe (Claude ne génère pas d'images), puis déposés comme avatars. |
| Lecteur de musique synchronisé | plus tard | Antoine utilise Kenku FM pour l'instant. |
| Présentation d'un PNJ, V2 | plus tard | La V1 est faite (8 décembre). Idées gardées, pas de V2 pour l'instant (choix d'Antoine) : son de présentation (avec le lecteur de musique), illustration à part du portrait (buste, en pied), phrase d'accroche préparée sur la fiche. |
