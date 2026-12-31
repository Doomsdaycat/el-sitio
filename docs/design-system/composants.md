# Composants

## Boutons

| Variante | Classe | Apparence | Usage |
|---|---|---|---|
| Principal | `button` (par défaut) | Plein, accent | Une action principale par zone : Lancer, Montrer à tous, Créer |
| Principal inversé | `button.bouton-round` | Plein `--accent-fonce`, texte parchemin, contour accent | « Round suivant » seulement, pour ne pas le confondre avec « Tour suivant » |
| Secondaire | `button.secondaire` | Contour gris, texte parchemin | Actions courantes : Renommer, Réaction, − / + |
| Danger | `button.danger` | Plein rouge | Confirmation d'une suppression (deuxième clic) |
| Lien | `button.lien` | Texte souligné, discret | Actions rares ou de retour : Annuler, Fermer, Gérer… |
| Outil | `button.outil` (+ `.actif`) | Contour, accent quand actif | Barre d'outils de la carte |
| Mode | `button.mode` (+ `.actif`) | Texte discret, encadré quand actif | Compétence / Jet libre |
| Onglet | `button.onglet`, `button.onglet-droite` | Souligné d'accent quand actif | Onglets |
| États du pion | `.etats-pion` | « Sur le pion : », étiquettes : à terre (danger, plein), marqueurs et statuts libres (`--attente` ; aide des marqueurs en `Infobulle`) ; absent s'il n'y en a pas | Fiche, sous les caractéristiques |
| Œil d'un onglet | `button.oeil-onglet` dans `.place-oeil` | Œil dessiné (SVG) dans le coin en haut à droite de l'onglet ouvert, `--discret` estompé ; barré et `--attente` quand l'onglet est caché ; `Infobulle` « Visible de tous » / « Visible de toi et du MJ ». Rien dans la barre d'onglets, sauf la mention au survol | Onglets de la fiche : cacher aux autres joueurs |
| Bascule | composant `Bascule` (`button.bascule`) | Éteint : contour gris et texte `--discret` (texte normal au survol, depuis le 9 décembre 2026) ; allumé : contour et texte accent, fond `--accent-voile`, coche « ✓ » ; ton `danger` en rouge | **Remplace toutes les cases à cocher** (29 novembre 2026) : Jet secret, Course, Garder ma carte, Surprend, états de la fiche, Vétéran, Brouillard, Grille visible, Caché aux joueurs |

| Icône du jeu | composant `IconeJeu` (`.icone-jeu`, dans `iconesObjets.tsx`) | Dessin sur parchemin de 1,6 rem, coins `--arrondi-s`, agrandi pour cacher son cadre orné | Seulement pour le choix de l'image d'un objet libre : **les images du jeu ne remplacent pas les icônes de l'interface** (31 décembre 2026) |
| Illustration du jeu | composant `IllustrationJeu` (`.illustration-jeu`, dans `iconesObjets.tsx`) | Image entière avec son cadre, 4 rem (2,5 rem au survol d'un coffre), coins `--arrondi-s` ; rien si elle n'est pas déposée | Trésors au journal et cartes de trésor |
| Bascule icône | composant `BasculeIcone` (`button.bascule-icone`, dans `Bascule.tsx`) | Carré de 2 rem, icône seule ; éteinte : icône grisée et estompée ; allumée : contour accent, fond `--accent-voile` | Là où la place manque, dans les lignes de la fiche : 🗡️ en main (armes), 🛡️ ⛑️ porté (protections), ✨ préparé, 🪄 tour (sorts). La même icône allumée ou éteinte (grisée), jamais une autre icône pour l'état éteint. Le texte est dans l'infobulle maison (`Infobulle`) : nom de l'état en gras, puis ce que fait le clic (9 décembre 2026) |

**Pas de case à cocher dans l'outil** : un réglage oui / non est toujours un bouton bascule, avec
un texte court et, si besoin, l'explication dans la bulle au survol (`aide`). Une bascule prend la
largeur de son texte (`width: fit-content`), jamais celle de son conteneur. Une bascule allumée
n'est jamais en accent plein : le plein reste réservé à l'action principale.

**Tailles** : trois seulement. Normale (règle `button`, `var(--esp-4) var(--esp-6)`) ;
compacte (`var(--esp-2) var(--esp-5)`) dans les barres, les listes et les encadrés ; mini
(`var(--esp-1) var(--esp-4)`) sous les jets du journal et sur les pions. Les zones qui ont droit
aux tailles compacte et mini sont regroupées dans une seule règle en tête de `style.css` : pour
une nouvelle zone, l'y ajouter plutôt que d'écrire une marge à la main. Exceptions gardées : les
outils de la carte, les onglets et les petits boutons − / +.

**Suppression en deux clics** : composant `BoutonConfirmer` (`client/src/BoutonConfirmer.tsx`).
Premier clic : le texte devient la confirmation (« Confirmer : … ») en bouton rouge pendant
4 secondes ; deuxième clic : l'action. Variante `secondaire` (par défaut) ou `lien`.

## Étiquettes et pastilles

Petits textes en pilule qui signalent un état : une seule classe, `.etiquette`
(texte `--texte-xs`, marge `var(--esp-1) var(--esp-3)`, arrondi pilule), et des variantes.

| Classe | Apparence | Exemples |
|---|---|---|
| `.etiquette` | Contour discret | « jamais venu » |
| `.etiquette.accent` | Contour accent | « son tour », « MJ », nombre de nouveaux jets, « round 2 » |
| `.etiquette.plein` | Plein accent | « montrée », « à toi » (onglet Combat) |
| `.etiquette.ok` | Contour vert | « déjà venu », « ouverte ici » |
| `.etiquette.attente` | Contour jaune | « sans carte » |
| `.etiquette.danger` | Contour rouge | « à terre », « † mort », « mort » (combat) |
| `.etiquette.danger.plein` | Plein rouge | « mort », « à terre » (pions) |
| `.etiquette.sans-cadre` | Italique, sans contour | « a joué » |
| `.etiquette.pointilles` | Contour en tirets | « caché », « pas dans la scène », « 🎖 garde » (avec `accent`) |
| `.etiquette.a-droite` | Poussée à droite d'une ligne | En-têtes d'invitation, de partie, liste des présents |

**Étiquettes de classement** (PNJ et images de la bibliothèque) : composants communs de
`client/src/Etiquettes.tsx`. `SaisieEtiquettes` : pastilles `.etiquette.accent` retirables
et champ d'ajout (Entrée ou virgule, propositions des étiquettes existantes). `FiltresEtiquettes` :
ligne « 🏷️ Étiquettes : » de boutons `.filtre-etiquette` (pilule, plein accent quand actif)
avec leur nombre, les plus utilisées d'abord. Pour tout nouveau classement, réutiliser les deux.

## Panneaux et encadrés

| Élément | Classe | Règle |
|---|---|---|
| Panneau | `.carte` | Fond `--fond-carte`, bordure, arrondi `l`, marge `--esp-5` |
| Encadré dans un panneau | `.encadre` | Bordure, arrondi `m`, marge `var(--esp-4) var(--esp-5)` |
| Variantes | `.encadre.accent` / `.attente` / `.danger` / `.pointilles` | Bordure accent, jaune, rouge ou en tirets |
| Menu flottant | `.flottant` (à créer) | Fond `--fond-carte`, arrondi `l`, ombre flottante |
| Dessin en pixels | `.ciel-pixels` | Petite toile agrandie sans lissage (`image-rendering: pixelated`), bordure, arrondi `s`. Ciel de l'horloge du jour (`client/src/cielPixels.ts`, composant `CielPixels`), barre du haut et journal |

Utilisé pour : opposition en cours (accent), options du jet (tirets), capacités héroïques de
la fiche, détail d'un combattant, avertissement de combat sans carte (attente), jets contre la
mort (danger). La classe propre à chaque encadré ne garde que sa disposition (grille, écarts).

## Champs

`input`, `select`, `textarea` : fond `--fond`, bordure, arrondi `m`, marge
`var(--esp-3) var(--esp-4)`, contour accent au focus. Les champs de nombre (`.champ-nombre`)
sont centrés, en chiffres de largeur fixe.

**Texte sur plusieurs lignes : toujours `client/src/ZoneTexte.tsx`**, jamais un `<textarea>` nu
(choix d'Antoine du 8 décembre 2026). La zone grandit avec le texte et se tire vers le bas par une
poignée sur toute la largeur. `hauteur` donne la hauteur de départ en pixels (120 par défaut).
Utilisée dans la fiche de personnage, l'éditeur de PNJ et les tables aléatoires.

**Nombre réglé par − / + : `useReglageAppuye` de `client/src/ReglagePs.tsx`** (ajouté le
9 décembre 2026). Deux petits boutons secondaires de 1,5 rem de large, sans marge intérieure,
texte `s`, de part et d'autre de la valeur, écart `--esp-2` ou `--esp-3`. Un clic change de 1 ;
en restant appuyé, la valeur défile de plus en plus vite (pas de 1, puis 2, puis 5) ; pendant
l'appui elle n'est qu'affichée, et n'est envoyée au serveur qu'au relâchement (une seule demande).
Au clavier, Entrée ou Espace = un pas. Le bouton est grisé à la borne (0, maximum). Le crochet
prend `actuels`, `min` (0 par défaut), `max`, `changer` et `unite` (pour l'aide au survol :
« Clic : 1 PS ») ; il rend `affiche` (la valeur à montrer) et `bouton(sens)` (les propriétés des
boutons − et +). Au milieu, un texte (`ReglagePs` : « 7/12 ») ou un champ de nombre modifiable
au clavier (pièces de la bourse : − champ + soudés en un seul bloc `.groupe-nombre`, bords communs, arrondis aux deux bouts seulement, champ de 3,2 rem). Utilisé pour les PS des PNJ (fiche du pion, combat) et la
bourse de la fiche. Les compteurs de faveurs et de fléaux (`Compteur`, bornés à 5) n'en ont pas
besoin.

**Menu à formulations ♂ / ♀ : `client/src/MenuGenre.tsx`** (9 décembre 2026, famille et
profession de la fiche). Un menu natif ne permet pas de boutons dans ses lignes : ce menu maison
a l'aspect d'un champ (fond `--fond`, bordure, arrondi `m`) et le chevron de menu à droite ; la
liste s'ouvre dessous (fond `--fond-carte`, ombre, plan `--plan-menu`), Échap ou un clic à côté
la ferme. Une ligne par entrée : son nom, puis ♂ et ♀ cliquables ; la forme choisie est en
`--texte`, l'autre grisée (opacité 0,45), pleine et accent au survol. Un clic sur le nom garde la
forme en cours. Ligne choisie : fond `--bordure`, nom accent. Fermé : le mot seul, sans symbole.
Une entrée dont le mot ne change pas (Barde, Elfe…) n'a pas de symboles.

**Texte long mis en forme : `client/src/TexteMarkdown.tsx`** (14 décembre 2026, Portrait et
Notes de la fiche). En lecture, le texte est mis en forme en markdown (`.texte-markdown` :
bordure invisible qui devient `--bordure` au survol, curseur texte) ; un clic (ou Entrée) passe en
écriture dans un `ZoneTexte`, quitter le champ ou Échap revient à la lecture. Au-dessus de la
zone, un **aide-mémoire** (`.aide-markdown`) : chaque syntaxe dans un petit cadre (fond `--fond`,
bordure, arrondi `s`, police à chasse fixe, texte `--texte`), suivie de son effet en `--discret`,
texte `s`, sur une ou plusieurs lignes. Un simple retour à la ligne est gardé. Jamais de HTML
interprété ni d'image : le texte est vu de tous. Texte vide : phrase d'invite en italique discret.

Le texte d'une présentation utilise le même composant (16 décembre 2026) avec son propre champ
d'écriture (`champ`), **sans aide-mémoire** : seul le MJ y écrit. L'affichage seul passe par
`client/src/RenduMarkdown.tsx`. Un court extrait (liste, journal) est sans signes (`sansMarkdown`).

**Choix des joueurs : `client/src/Destinataires.tsx`** (« Montrer à : Tous · Liska · Tobbe ») :
petites bascules, « Tous » allumé au départ, une mention si un joueur choisi est hors ligne.

## Listes

Les listes (invitations, scènes, pions, présents, combat, journal) partagent la même structure :
une ligne par élément, nom à gauche, actions à droite, séparateur `--bordure`. À regrouper sous
une classe `.liste` + `.ligne` pour l'écart et la séparation.

### Sections d'un onglet

Quand un onglet contient plusieurs listes (inventaire de la fiche) : une `.section-inventaire` par
liste, titre `h4` en Georgia gras `--texte-m` couleur `--texte`, précision en `.petit` à côté du
titre, trait `--bordure` entre deux sections.

### Listes réordonnables

Une seule façon de changer l'ordre d'une liste : `client/src/Ordre.tsx`. Le crochet
`useOrdre(liste, envoyer)` gère le glisser-déposer et envoie au serveur tous les identifiants dans
le nouvel ordre (la liste ne bouge qu'à sa réponse) ; `<CommandesOrdre>` place en tête de ligne la
poignée `⋮⋮` (`.poignee`) et les flèches `↑` `↓` (`.fleche`), en colonne (`.ordre-scene`).
Pendant le glisser, la ligne prise est estompée (`.glissee`) et un trait d'accent montre où elle
viendra (`.survolee-dessus`, `.survolee-dessous`). Utilisé pour les scènes (Gestion), les armes et
les protections de la fiche (poignée seule, `fleches={false}` : les lignes de la fiche sont trop
basses pour trois éléments empilés) ; les invitations ont encore leur propre code, mêmes classes.

**Onglets des personnages** (`.onglets-personnages`) : toujours une seule ligne. Noms coupés par « … »
quand la place manque, jamais les noms de 7 lettres au plus (`court`) ; sous 104 px par onglet, classe `photos` : le médaillon (`MedaillonPnj`)
remplace le nom, pastille de présence dans le coin, nom dans une `Infobulle`.

**Gestion › Personnages** (`.personnage-joueur`) : médaillon, nom et étiquettes à gauche, actions à
droite ; un personnage caché a son médaillon estompé et l'étiquette pointillée « caché ».

## Dépliants

Une seule flèche pour déplier et replier, à la manière de Notion : composant
`client/src/Chevron.tsx` (classe `.chevron-depliant`). Chevron fin dessiné (SVG, trait 2,5),
tourné vers la droite quand c'est fermé, vers le bas quand c'est ouvert, rotation animée.
Jamais de caractères ▾ ▴ ▸.

**Toujours à gauche** de ce qui se déplie (choix d'Antoine du 8 décembre 2026), sauf le chevron
de menu. Dans une liste où certaines lignes ne se déplient pas (combat), elles gardent une place
vide de la même largeur (`.place-chevron`) pour que les noms restent alignés.

- **Normal** (`<Chevron ouvert={…} />`) : dans un carré de 1,75 rem, arrondi `--arrondi-s`,
  couleur `--discret`, qui prend le fond `--bordure` et la couleur `--texte` au survol de sa
  ligne. Lignes dépliables (PNJ de Gestion, combattants), tables aléatoires (`<details>` : l'ouverture suit `[open]`,
  marqueur du navigateur masqué).
- **Petit** (`<Chevron petit ouvert={…} />`) : sans carré, juste avant le texte d'un lien
  (« › Options », « › Lire tout »).
- **Menu** (`<Chevron menu />`) : toujours vers le bas, **à droite** du nom, pour un bouton
  qui ouvre une liste (menu des scènes), comme dans Notion.

### Panneau repliable

La colonne de droite se replie en une bande d'icônes (`.bande-droite`, large de `--hauteur-barre`).
Le chevron double (`ChevronDouble`) pointe vers le bord pour replier, vers la scène pour rouvrir, et
ne change pas de place. Ouverture au survol : attente de 0,7 s montrée par la bordure qui vire à
l'accent, puis panneau par-dessus la scène (bordure accent, `--ombre-flottante`).

### Menu flottant

Un menu ouvert depuis une barre qui défile (`.barre-options`) est posé sur la page par un portail,
avec le crochet `useMenuFlottant(largeur, hauteur)` de `client/src/menuFlottant.ts` : sous le bouton
(ou au-dessus si la place manque), jamais plus haut que la place qui reste, fermé par un clic
ailleurs ou Échap. Utilisé pour les icônes du jeu (`.menu-icones`) et la palette des décors
(`.menu-decors` : dessin, nom, effet).

## Ascenseurs

Fins et discrets partout : classe `.defile` (`scrollbar-width: thin`, couleur `--bordure`,
8 px) sur chaque zone qui défile : colonne de la scène, journal, onglet Combat, menu des scènes,
réglages de la scène, fiches.

## Infobulle

Une seule bulle d'aide au survol : `client/src/Infobulle.tsx` (`.avec-infobulle`, `.infobulle`).
Elle apparaît **tout de suite** (sans le délai du navigateur), au-dessus du pointeur qu'elle suit,
posée sur la page par un portail : jamais coupée par une colonne qui défile ou le bas de l'écran.
Fond `--fond-carte`, bordure, arrondi `m`, ombre `--ombre-flottante`, 20 rem de large au plus,
plan `--plan-detail`. Au clavier, elle s'ouvre au-dessus de l'élément. Contenu : un nom en gras,
puis l'explication. À utiliser pour toute nouvelle aide au survol ; l'attribut `title` reste pour
les textes très courts d'un bouton (« Cliquer pour modifier »).

### Au doigt (grande tablette)

- Une commande montrée au survol doit rester visible sous `@media (hover: none)` (section 18 de `style.css`).
- Un appui long montre l'aide d'un élément (`title`), sans rien à ajouter (`TitreAuDoigt.tsx`). Un bouton
  sur lequel on reste appuyé porte `data-appui-long` pour ne pas l'ouvrir.
- Un menu se ferme en écoutant `pointerdown`, jamais `mousedown`.
- Un geste de glissement utilise les événements pointeur et `touch-action: none`.

## Fenêtres au centre

Gestion, fenêtre des dés, présentation et cadrage d'une image partagent la même structure : un
**fond** fixe sur tout l'écran (`.fond-gestion`, `.fond-lancer`, `.fond-presentation`,
`.fond-cadrage` : `position: fixed; inset: 0; display: grid; place-items: center`, marge
`--esp-6`, voile noir de 35, 55 ou 65 % selon `couleurs.md`), puis la fenêtre au centre. Toujours :
fermeture par Échap ; un clic sur le fond ferme aussi les fenêtres de lecture (dés, présentation,
cadrage), pas Gestion, où l'on travaille ; ✕ en haut à droite quand il y a de quoi lire ou
modifier. Une nouvelle fenêtre au centre reprend ce modèle plutôt que d'en
inventer un.

## Images d'objets

L'image d'un objet ou d'une arme passe par `ImageArticle` (`client/src/ImageArticle.tsx`) : vignette
carrée `.vignette-article` de 4 rem (`.petite` : 2,25 rem), arrondi `s`, image entière ; sans image,
l'emoji de la catégorie sur fond `--fond` avec bordure. Choix de l'image : `ChoixImageArticle`.

## Médaillons et images rondes

Toute image ronde de l'interface (avatar de la fiche, portrait d'un PNJ, pastilles des listes)
passe par `ImageCadree` (`client/src/ImageCadree.tsx`), qui applique le zoom et le centre choisis
dans l'éditeur de cadrage ; le disque des pions, dessiné sur la carte (Konva), applique le même
cadrage. Derrière une image transparente : fond uni `--fond-carte` (`FOND_CARTE` sur la carte), ou
la couleur choisie dans l'éditeur de cadrage. Toute couleur libre se choisit avec `BoutonCouleur` et
`SelecteurCouleur` (`client/src/Dessin.tsx`) : sous la pastille, ou à côté s'il manque de place. Le médaillon de la fiche (`.medaillon`) : 3,75 rem, cercle, bordure 2 px
accent, initiales en Georgia `--texte-xl` quand il n'y a pas d'image. L'indice d'armure est
toujours dans un bouclier dessiné (`client/src/Bouclier.tsx`, `.bouclier`), sans infobulle.
