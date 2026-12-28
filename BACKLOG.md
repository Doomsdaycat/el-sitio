# Backlog de Brumeland VTT

Idées d'évolution, rangées par thème. Claude lit ce fichier au début de chaque session et le tient à jour
(statut, décisions). Pour ajouter une idée : une ligne dans le bon thème, avec une phrase qui dit le besoin.

Statuts : **à faire** · **en cours** · **plus tard** (mis de côté volontairement). Une idée terminée est retirée du fichier (elle reste notée dans CLAUDE.md et l'historique git).

## Ordre proposé (28 décembre 2026, proposition de Claude après les premiers tests avec des joueurs ; lot 1 pas commencé, attendre le feu vert d'Antoine)

1. **Gênes vues en jeu** : plein écran, dernier jet du combat, faveur et fléau en jet libre, objet sous un pion, repos plus explicite ; et vérifier l'allègement des images sur le petit PC.
2. **Images du jeu de base** : portraits des PNJ, cartes d'initiative, icônes.
3. **Combat** : statut libre, PS temporaires, affaiblir un adversaire, animation du tirage d'initiative.
4. **Fiche et accueil** : onglets cachés, export de la fiche.
5. Ensuite : armes improvisées, création de personnage, GIF animés sur les pions. Notes de séance par un bot Discord : projet à part, mis de côté.

Sorts V1 faits le 9 décembre 2026 (voir CLAUDE.md) ; la suite est dans la ligne « Sorts : suite ». Nouveau bestiaire préparé et présentations préparées faites le 10 décembre 2026 (voir CLAUDE.md).

## Outillage

| Idée | Statut | Notes |
|---|---|---|
| Notes de séance par un bot Discord | plus tard (cadrage à finir par Antoine) | Piste « en direct » étudiée le 10 décembre : bot Discord maison (son de chaque joueur), Whisper en continu sur le PC, API Claude (compte Console à part de Claude Pro, moins de 1 $ par séance) pour les notes à la fin et un résumé en cours de partie ; risque à vérifier d'abord : chiffrement des salons vocaux de Discord pour les bots. Journal général et journal par joueur, consigne personnalisable. Étude du 10 décembre 2026 : joueurs d'accord ; carte graphique GTX 1650 Ti (4 Go), suffisante pour Whisper. V1 recommandée : Craig enregistre (une piste par joueur), un script transcrit sur le PC (faster-whisper) en un fichier minuté « [hh:mm:ss] Nom : … », puis Antoine le dépose dans un projet Claude Pro avec sa consigne (pas d'API). Dossier à part `~/workspace/notes-seance`. Bonus : y joindre le journal des jets de Brumeland. |
| Images du module Dragonbane (jeu de base) | à faire | 572 images déposées par Antoine dans `regles/assets_dragonbane_2` (28 décembre 2026) : usage personnel, **jamais dans le dépôt**, qui est public ; elles entrent dans l'outil par un import du MJ, comme les armes et les sorts. Contenu : environ 100 illustrations de personnages et monstres et autant de jetons ronds, 28 cartes, 20 cartes d'initiative, 40 trésors, 18 armes de fortune, 11 rumeurs, icônes (équipement, trésors, professions, familles). Textes des cartes et des plans en anglais : garder nos cartes en français, ne prendre que les dessins. Proposition : 1. portraits rattachés aux fiches de PNJ ; 2. dos et face des cartes d'initiative pour l'animation du tirage ; 3. plans de batailles dans la bibliothèque, à la demande ; 4. icônes d'équipement et de trésors. |
| Fiches d'aide (repos, survie…) pour Notion | à faire | Hors de l'outil. Claude les rédige en markdown, Antoine les colle dans Notion. |

## Tester et accueillir

| Idée | Statut | Notes |
|---|---|---|
| Interface plus explicite pour les joueurs | à réfléchir par Antoine | Note d'Antoine pour lui-même, sans exemple précis pour l'instant : ne rien coder avant qu'il en reparle. Lié au parcours d'accueil. |
| Performance : suite | en cours | Images allégées et journal plus léger codés le 28 décembre 2026 (carte de Valbrume : 27 Mo → 1,6 Mo sur un petit PC), pas encore publiés. À vérifier sur le PC de la joueuse, avec Discord et la musique. |
| Tester seul | à faire | Déjà possible (Dupliquer la partie + liens en fenêtre privée). À simplifier : bouton MJ « 👁 Voir en joueur » sur une invitation. |
| Tester avec un cobaye | à faire | La vraie R3 de la refonte : noter ce qui gêne en jeu. |
| Parcours d'accueil d'un joueur à la première connexion | à faire | 3 ou 4 bulles (ta fiche, ton pion, lancer un dé, le journal), « J'ai compris » retenu par le navigateur. |

## Règles de Dragonbane

| Idée | Statut | Notes |
|---|---|---|
| Repos plus explicite | à faire | Aujourd'hui, l'aide est dans des infobulles du navigateur, lentes et serrées. Proposition : infobulle maison par bouton (durée, ce qu'on récupère, conditions, quand il redevient possible) et mots courts sous « Round · Période · Intervalle » (« 10 s », « 15 min », « 6 h »). |
| Faveur et fléau en jet libre | à faire | Dans « Options ». Les compteurs n'existent qu'en mode Compétence. À trancher : relancer toute la formule et garder le meilleur total (faveur) ou le pire (fléau), proposition de Claude ; ou réserver cela au D20. |
| Dernier jet de l'onglet Combat | à faire | N'afficher que les jets du combat. Il manque l'information sur le jet : le serveur la noterait au lancer. Proposition : jets lancés pendant un combat, par ou pour un de ses participants, avec leurs dégâts et leurs oppositions ; pas les jets libres sans rapport, ni les présentations. |
| PS temporaires | à faire | Ajouter des PS temporaires à un personnage. Règle maison validée par Antoine le 28 décembre 2026 : perdus en premier, jamais soignés, non cumulables (on garde le plus grand). Proposition : retirés à la main ou par un intervalle de repos ; barre d'une autre couleur sur la jauge et sous le pion. |
| Affaiblir un adversaire | à faire | Baisser la force des attaques d'un PNJ en jeu. Proposition : réglage « Dégâts » sur le pion (normaux, −1 dé, moitié), visible du MJ seul, appliqué à ses jets et rappelé dans le journal du MJ ; la fiche du modèle ne change pas. |
| Animation du tirage d'initiative | à faire | Comme les dés : les cartes se retournent au centre chez tous, puis rejoignent l'ordre du combat. Avec le dos et les faces des images du jeu de base ; suit la bascule « Animation des dés » (petits PC). |
| Cacher des onglets de sa fiche | à faire | Œil discret sur chaque onglet, avec infobulle claire (« Visible de tous » / « Visible de toi et du MJ »). Validé par Antoine le 28 décembre 2026 : tout reste visible par défaut, et le MJ voit toujours tout. Le contenu caché ne doit pas être envoyé aux autres joueurs par le serveur, pas seulement masqué à l'écran. |
| Exporter une fiche de personnage | à faire | Proposition : page mise en forme à imprimer ou à enregistrer en PDF depuis le navigateur. Un fichier réimportable dans une autre partie viendrait après. |
| Plusieurs personnages par joueur, avec un personnage actif | à faire | Un joueur crée plusieurs fiches (remplaçant après une mort, compagnon d'armes, partie ponctuelle) et choisit lequel est actif : c'est lui qui a le pion dans les scènes, qui entre en combat et pour qui partent les jets en un clic. Les autres fiches restent visibles. Demande de revoir le lien « une fiche = un joueur » (pion, combat, jets « pour » un joueur). |
| Création de personnage pas à pas | à faire | Famille, profession, âge, caractéristiques, compétences, équipement de départ, guidés étape par étape et calculés par l'outil. Après la fiche améliorée. |
| Armes improvisées (armes de fortune) | à faire, prioritaire | Reste de « Attaques depuis la fiche » (faite en F4) : choisir une arme improvisée et attaquer avec. Données dans `regles/`. |
| Export d'une partie avec ses fiches de PNJ | à faire | L'export d'une seule partie ne contient pas encore les fiches de la bibliothèque utilisées par ses pions. |
| Sorts : suite | plus tard | Énergie du corps (lancer sans assez de PV, choix d'Antoine : plus tard) ; dés des invocations (Gnome, Ondine…) et de Coup puissant ; tours d'élémentalisme et de mentalisme absents du résumé (3 chacun) ; coût doublé en intérieur (Éclair, Foudre) laissé au MJ. |
| Tables aléatoires | en cours | Combat et voyage faits (terreur, blessures graves, incidents, incidents de voyage, chasse ; voir CLAUDE.md). Tables de création de PNJ faites (« PNJ au hasard »). Ensuite possibles : rencontres par région (à remplir par le MJ), tables de création de personnage. |
| Jet libre à repenser | plus tard | Mis de côté le 19 novembre (dés qui s'additionnent au clic : annulé, sujet à reprendre). |
| Jet de groupe | plus tard (nice to have, choix d'Antoine du 14 décembre 2026) | Le MJ demande un même jet à tous (Perception…) : chaque joueur reçoit un bouton qui lance avec la valeur de sa fiche, une seule fenêtre montre une ligne par personnage qui se remplit au fil des jets, puis un bilan, et une seule carte au journal. À trancher avant de coder : joueur qui ne lance pas, chance forcée depuis le groupe. La file d'attente des animations (faite le 14 décembre) couvre déjà le besoin courant. |

## Carte

| Idée | Statut | Notes |
|---|---|---|
| Plein écran : ne rien manquer | à faire, prioritaire | Vérifié dans le code le 28 décembre 2026 : seul le bloc de la scène passe en plein écran ; la fenêtre des dés, les présentations et des aides au survol s'affichent derrière, donc invisibles, sans faire sortir du plein écran. Proposition : mettre toute la page en plein écran et masquer le reste autour de la scène ; tout ce qui s'affiche au centre devient visible. |
| Objet sous un pion | à faire | Une arme de fortune ou un coffre sur la case d'un pion est caché par lui et difficile à cliquer. Proposition : quand un pion est dessus, l'objet devient une petite pastille dans le coin de la case, au-dessus du pion, cliquable et lisible au survol ; il reprend sa taille quand le pion s'en va. |
| Statut libre sur un pion | à faire | « Perché », « caché derrière le bar »… : dans le menu 🌀, « ＋ Statut libre » avec un texte court (24 caractères) et un emoji au choix (📌 par défaut), affiché comme les autres marqueurs. |
| GIF animés sur les pions | à faire | Ils sont fixes sur la carte. Les animer, avec un bouton pause dans le détail du pion, quand on le sélectionne (demande d'Antoine). Coûteux pour un petit PC : pause d'office sur ces machines (proposition de Claude). |
| Rumeurs d'aventure | plus tard (choix d'Antoine du 10 décembre 2026) | 11 cartes de rumeurs du jeu, résumées dans `regles/rumeurs.md` (hors dépôt). Piste : les tirer au hasard ou les montrer comme une présentation. |
| Dés de lumière des torches | à faire | Après chaque période avancée sur l'horloge du jour, proposer le dé de la source de lumière (bougie D4, torche et lampe D6, lanterne D8 ; sur un 1 elle s'éteint). À faire avec ou après le repos. |

## Habillage

| Idée | Statut | Notes |
|---|---|---|
| Illustrations liées aux PNJ | à faire | Demande d'Antoine : le MJ importe la table des PNJ à la main ; chaque fiche y porte le lien vers son illustration (nom du fichier) et prend la bonne image si elle est disponible, sinon elle reste sans portrait. Proposition de Claude : le lien reste sur la fiche, pour que l'image se pose aussi si elle est déposée plus tard ; un portrait choisi à la main n'est jamais remplacé ; Claude prépare la correspondance avec les images du jeu de base (« goblin » → Gobelin), à relire par Antoine. |
| Bustes illustrés pour PNJ et joueurs | à faire | Générés avec un outil externe (Claude ne génère pas d'images), puis déposés comme avatars. |
| Lecteur de musique synchronisé | plus tard | Antoine utilise Kenku FM pour l'instant. |
| Présentation d'un PNJ, V2 | plus tard | La V1 est faite (8 décembre). Idées gardées, pas de V2 pour l'instant (choix d'Antoine) : son de présentation (avec le lecteur de musique), illustration à part du portrait (buste, en pied), phrase d'accroche préparée sur la fiche. |
