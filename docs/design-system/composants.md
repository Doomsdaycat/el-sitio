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

**Tailles relevées** : une quinzaine de marges intérieures de boutons, réglées une par une
(0,1 à 0,45 rem en hauteur). **Proposition : deux tailles seulement**, normale
(`var(--esp-3) var(--esp-5)`) et petite (`var(--esp-1) var(--esp-3)`, classe `.petit`), plus le
bouton d'icône carré (`.icone`).

**Suppression en deux clics** : le même comportement (« Supprimer » → « Confirmer… » pendant
4 secondes) est réécrit dans 7 fichiers. À regrouper dans un composant `BoutonConfirmer`.

## Étiquettes et pastilles

Petits textes encadrés qui signalent un état. Il en existe aujourd'hui **12 variantes**
(`badge-mj`, `badge-montree-texte`, `etiquette-etat`, `etiquette-tour`, `etiquette-jouee`,
`etiquette-garde`, `etiquette-danger`, `mention-pion`, `mention-sans-carte`, `pastille-onglet`,
`statut-scene`…), chacune avec sa taille et sa marge.

**Proposition : une classe `.etiquette` et 5 couleurs**

| Classe | Apparence | Exemples |
|---|---|---|
| `.etiquette` | Contour discret | « a joué », « caché », « pas dans la scène » |
| `.etiquette.accent` | Contour accent | « son tour », « 🎖 garde », « round 2 » |
| `.etiquette.accent.plein` | Plein accent | « MJ », « montrée », « à toi » |
| `.etiquette.attente` | Contour jaune | « sans carte », « en préparation » |
| `.etiquette.danger` | Contour rouge | « à terre », « † mort », « mort » |

Taille unique : texte `--texte-xs`, marge `0 var(--esp-3)`, arrondi pilule.

## Panneaux et encadrés

| Élément | Classe | Règle |
|---|---|---|
| Panneau | `.carte` | Fond `--fond-carte`, bordure, arrondi `l`, marge `--esp-5` |
| Encadré dans un panneau | `.encadre` (à créer) | Fond `--fond`, bordure, arrondi `m`, marge `--esp-3 --esp-4` |
| Encadré d'avertissement | `.encadre.attente` / `.encadre.danger` | Bordure jaune ou rouge |
| Menu flottant | `.flottant` (à créer) | Fond `--fond-carte`, arrondi `l`, ombre flottante |

Les encadrés existent aujourd'hui sous 8 noms (détail d'un combattant, options du jet, jets
contre la mort, avertissement de combat, réglages de la scène…), chacun avec ses propres marges.

## Champs

`input`, `select`, `textarea` : fond `--fond`, bordure, arrondi `m`, marge
`var(--esp-3) var(--esp-4)`, contour accent au focus. Les champs de nombre (`.champ-nombre`)
sont centrés, en chiffres de largeur fixe.

## Listes

Les listes (invitations, scènes, pions, présents, combat, journal) partagent la même structure :
une ligne par élément, nom à gauche, actions à droite, séparateur `--bordure`. À regrouper sous
une classe `.liste` + `.ligne` pour l'écart et la séparation.

## Ascenseurs

Fins et discrets partout : `scrollbar-width: thin`, couleur `--bordure`, 8 px. La règle est
aujourd'hui recopiée pour 5 zones ; à remplacer par une classe `.defile`.
