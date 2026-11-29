# Composants

## Boutons

| Variante | Classe | Apparence | Usage |
|---|---|---|---|
| Principal | `button` (par défaut) | Plein, accent | Une action principale par zone : Lancer, Montrer à tous, Créer |
| Secondaire | `button.secondaire` | Contour gris, texte parchemin | Actions courantes : Renommer, Réaction, − / + |
| Danger | `button.danger` | Plein rouge | Confirmation d'une suppression (deuxième clic) |
| Lien | `button.lien` | Texte souligné, discret | Actions rares ou de retour : Annuler, Fermer, Gérer… |
| Outil | `button.outil` (+ `.actif`) | Contour, accent quand actif | Barre d'outils de la carte |
| Mode | `button.mode` (+ `.actif`) | Texte discret, encadré quand actif | Compétence / Jet libre |
| Onglet | `button.onglet`, `button.onglet-droite` | Souligné d'accent quand actif | Onglets |
| Bascule | composant `Bascule` (`button.bascule`) | Éteint : contour gris ; allumé : contour et texte accent, fond `--accent-voile`, coche « ✓ » ; ton `danger` en rouge | **Remplace toutes les cases à cocher** (29 novembre 2026) : Jet secret, Course, Garder ma carte, Surprend, états de la fiche, Vétéran, Brouillard, Grille visible, Caché aux joueurs |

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

## Panneaux et encadrés

| Élément | Classe | Règle |
|---|---|---|
| Panneau | `.carte` | Fond `--fond-carte`, bordure, arrondi `l`, marge `--esp-5` |
| Encadré dans un panneau | `.encadre` | Bordure, arrondi `m`, marge `var(--esp-4) var(--esp-5)` |
| Variantes | `.encadre.accent` / `.attente` / `.danger` / `.pointilles` | Bordure accent, jaune, rouge ou en tirets |
| Menu flottant | `.flottant` (à créer) | Fond `--fond-carte`, arrondi `l`, ombre flottante |

Utilisé pour : opposition en cours (accent), options du jet (tirets), capacités héroïques de
la fiche, détail d'un combattant, avertissement de combat sans carte (attente), jets contre la
mort (danger). La classe propre à chaque encadré ne garde que sa disposition (grille, écarts).

## Champs

`input`, `select`, `textarea` : fond `--fond`, bordure, arrondi `m`, marge
`var(--esp-3) var(--esp-4)`, contour accent au focus. Les champs de nombre (`.champ-nombre`)
sont centrés, en chiffres de largeur fixe.

## Listes

Les listes (invitations, scènes, pions, présents, combat, journal) partagent la même structure :
une ligne par élément, nom à gauche, actions à droite, séparateur `--bordure`. À regrouper sous
une classe `.liste` + `.ligne` pour l'écart et la séparation.

## Ascenseurs

Fins et discrets partout : classe `.defile` (`scrollbar-width: thin`, couleur `--bordure`,
8 px) sur chaque zone qui défile : colonne de la scène, journal, onglet Combat, menu des scènes,
réglages de la scène, fiches.
