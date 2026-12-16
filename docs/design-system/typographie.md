# Typographie

## Polices

| Usage | Police |
|---|---|
| Texte de l'interface | `system-ui, "Segoe UI", sans-serif` (police du système, rien à télécharger) |
| Titres (`h2`, `h3`, nom de la scène, titres de panneau) | `Georgia, "Times New Roman", serif`, pour le côté livre de règles |
| Valeurs techniques rares, syntaxe du markdown (`code`, aide-mémoire) | `ui-monospace, Consolas, monospace` |
| Verdicts de la fenêtre des dés (Réussite, Échec, Dragon, Démon), mention « N en attente » | **MedievalSharp** (police libre livrée avec l'outil, `@fontsource/medievalsharp`), repli Georgia |
| Écritures des présentations (classes `police-*`, choix du MJ) | Homemade Apple, Pinyon Script, IM Fell English, UnifrakturMaguntia, Cinzel, pour le titre et le message : **seulement** dans la fenêtre de présentation et son éditeur |

Les polices décoratives restent à leur place : jamais pour un bouton, un champ ou un texte d'aide.

## Tailles relevées dans l'existant

15 tailles différentes sont utilisées : 0,7 · 0,72 · 0,75 · 0,78 · 0,8 · 0,85 · 0,9 · 0,95 · 1 ·
1,05 · 1,1 · 1,15 · 1,25 · 1,3 rem. Beaucoup sont si proches qu'on ne voit pas la différence
(0,72 et 0,75 ; 0,8 et 0,85), ce qui donne de petits écarts d'un écran à l'autre.

## Échelle proposée : 6 tailles

| Variable | Taille | Usage | Remplace |
|---|---|---|---|
| `--texte-xs` | 0,75 rem | Étiquettes, pastilles, heure du journal | 0,7 · 0,72 · 0,75 · 0,78 |
| `--texte-s` | 0,85 rem | Aides, texte discret, petits boutons, détails | 0,8 · 0,85 |
| `--texte-m` | 1 rem | Texte courant, boutons, champs | 0,9 · 0,95 · 1 |
| `--texte-l` | 1,1 rem | Titres de panneau (`h2` de la colonne de droite, `h3`), nom de la scène, verdict | 1,05 · 1,1 · 1,15 |
| `--texte-xl` | 1,3 rem | Titres `h2` des grands panneaux, grands chiffres (PS, PV) | 1,25 · 1,3 |

(0,9 rem devient 1 rem : c'est le seul regroupement qui grossit un peu le texte, sur une dizaine
d'endroits comme le détail d'un combattant ou le résultat d'une opposition. À valider à l'œil.)

## Graisses

Deux graisses seulement : normale (400) et grasse (**700**). Aujourd'hui, 600 et 700 coexistent
(titres de blocs, verdict, numéros de carte) : tout passe à 700.

## Texte mis en forme (markdown)

Dans Portrait et Notes de la fiche (`.texte-markdown`) : titres `#` en `--texte-xl`, `##` en
`--texte-l`, `###` et plus en `--texte-m`, en Georgia et en couleur accent ; texte courant en
`--texte-m`, interligne 1,5 ; citation en italique `--discret`. Ces tailles viennent de l'échelle
ci-dessus : ne pas en ajouter pour un nouveau texte mis en forme.

Dans le message d'une présentation (16 décembre 2026), les titres suivent la taille et l'écriture du
message (`#` 1,5 em, `##` 1,25 em, les autres 1,1 em). L'or (`--or-clair`) est réservé au titre de la
présentation : **tout le message est de la couleur du texte**, titres, citations et liens compris.
