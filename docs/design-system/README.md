# Design system de Brumeland VTT

Ce dossier décrit l'apparence de l'outil : couleurs, textes, espacements, formes et composants.
Il sert de référence pour que chaque nouvel écran ressemble aux autres, sans écart de teinte ni de
taille. Il a été établi le 29 novembre 2026 à partir de l'existant (`client/src/style.css`).

| Fichier | Contenu |
|---|---|
| [couleurs.md](couleurs.md) | Palette, rôle de chaque couleur, couleurs de la carte |
| [typographie.md](typographie.md) | Polices, tailles de texte, graisses |
| [espacements-et-formes.md](espacements-et-formes.md) | Espacements, arrondis, ombres, superpositions |
| [composants.md](composants.md) | Boutons, étiquettes, panneaux, champs (dont texte markdown), listes, dépliants, infobulle, fenêtres au centre, médaillons |
| [audit.md](audit.md) | Écarts et doublons relevés, et plan de nettoyage |

## Principes

1. **La scène d'abord.** L'interface est sombre et discrète pour laisser la place à la carte ou à
   l'illustration. Une seule couleur vive, l'accent vert mousse, signale ce qui compte.
2. **Une action principale par zone.** Le bouton plein (accent) est réservé à l'action principale
   (« Lancer », « Montrer à tous »). Les autres sont en contour (« secondaire ») ou en lien.
3. **Des valeurs prises dans les échelles.** Une couleur, une taille de texte, un espacement ou un
   arrondi vient toujours d'une variable (`--…`) définie au début de `style.css`, jamais d'une
   valeur écrite à la main.
4. **Le vocabulaire de Dragonbane** dans l'interface (PS, PV, faveur, fléau, Dragon, Démon), en
   français.
5. **PC, et grande tablette pour le MJ.** Rien ne doit dépendre du seul survol (voir « Au doigt »
   dans `composants.md`). Pas de mise en page pour téléphone ; sous 1200 px, colonne de droite plus étroite ; sous 1000 px de large, la colonne de droite
   passe sous la scène.
