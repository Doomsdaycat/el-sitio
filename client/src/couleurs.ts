// Couleurs dessinées sur la carte et les illustrations (Konva et canvas), qui ne peuvent pas lire
// les variables CSS. Référence : docs/design-system/couleurs.md. Les pions, la règle et le halo
// du tour restent en or sur la carte (choix du 19 novembre 2026), le reste suit la palette.

/** Palette de l'interface (mêmes valeurs que :root dans style.css). */
export const FOND = "#191e1b";
export const FOND_CARTE = "#222924";
export const ERREUR = "#d9645a";

/** Or de la carte : règle, trace, contour des pions de personnage, halo du tour. */
export const OR = "#c9a25b";
export const OR_CLAIR = "#f3d58f";
export const OR_VOILE = "rgba(201, 162, 91, 0.18)";
export const OR_CLAIR_VOILE = "rgba(243, 213, 143, 0.55)";
export const OR_CLAIR_LEGER = "rgba(243, 213, 143, 0.28)";

/** Dépassement du déplacement autorisé : trace et texte. */
export const ROUGE_VIF = "#ff6b5e";
export const ROUGE_CLAIR = "#ff9a8f";

/** Barre de vie des pions : pleine (plus de la moitié), entamée, presque vide ; fond de la barre. */
export const VIE_HAUTE = "#8fc25a";
export const VIE_MOYENNE = "#e0b84a";
export const VIE_BASSE = "#ff6b5e";
/** PS temporaires (--temporaire), au bout de la barre de vie. */
export const VIE_TEMPORAIRE = "#c3a6e8";
export const VIE_FOND_OPAQUE = "#2a2a2a";

/** Sélection de dessins : cadre de la sélection (accent vert mousse) et cadre qu'on trace. */
export const VERT_SELECTION = "#a4b866";
export const VERT_SELECTION_VOILE = "rgba(164, 184, 102, 0.12)";

/** Trace d'un PNJ (ou d'un pion trop sombre) : gris clair, pour ne pas se confondre avec le rouge du dépassement. */
export const TRACE_NEUTRE = "#d6ddd7";

/** « Pointer du doigt » : vert mousse clair et vif, cerclé de sombre. */
export const SIGNAL = "#cdee55";

/** Textes et contours sur la carte. */
export const BLANC = "#ffffff";
export const OMBRE_LEGERE = "rgba(0, 0, 0, 0.35)";
export const OMBRE = "rgba(0, 0, 0, 0.45)";
export const OMBRE_FORTE = "rgba(0, 0, 0, 0.55)";
export const FOND_ETIQUETTE = "rgba(0, 0, 0, 0.7)";
export const GRILLE_CLAIRE = "rgba(255, 255, 255, 0.45)";
/** Contour d'une zone de brouillard en mode « Recouvrir ». */
export const GRIS_RECOUVRIR = "#9c94a8";

/** Pion mort : grisé. */
export const PION_MORT = "#5a5a5a";
export const TEXTE_PION_MORT = "#bdbdbd";
export const ETIQUETTE_PION_MORT = "#b0b0b0";

/** Brouillard de guerre : noir uni (carte et illustrations). */
export const BROUILLARD = "#0b0a0e";
export const BROUILLARD_TRANSPARENT = "rgba(11, 10, 14, 0)";
export const BROUILLARD_OPAQUE = "rgba(11, 10, 14, 1)";

/** Objets de la grille : tuile d'une arme de fortune (vert mousse), d'un coffre (or) et d'un objet libre. */
export const OBJET_FORTUNE_FOND = "#26301f";
export const OBJET_FORTUNE_BORD = "#a4b866";
export const OBJET_COFFRE_FOND = "#3a2f1c";
export const OBJET_COFFRE_BORD = OR;
/** Objet libre (emoji choisi par le MJ) : tuile neutre, bord parchemin. */
export const OBJET_LIBRE_FOND = "#2a2722";
export const OBJET_LIBRE_BORD = "#c9bb98";

/** Décors du champ de bataille (dessinDecors.ts) : teintes sourdes, pour rester sous les pions. */
export const DECOR = {
  ombre: "rgba(0, 0, 0, 0.32)",
  joint: "#2c2e30",
  jointMuret: "#47443e",
  pierresMur: ["#6d7173", "#777b7c", "#626668", "#707070"],
  pierresMuret: ["#97917f", "#8a8474", "#a39c89", "#7f7a6c"],
  terre: "#7d6040",
  terreClaire: "#93744e",
  terreSombre: "#573f28",
  herbe: "#7a8450",
  planches: ["#9a7448", "#a37d50", "#8f6b41"],
  boisSombre: "#5a3f22",
  boisFlanc: "#7a5730",
  echelle: "#c49a5e",
  paves: ["#8c8a80", "#9a978b", "#7f7d74", "#a5a194"],
  jointPave: "#5f5c4e",
  rive: "#7b7552",
  eau: "#3f7391",
  eauClaire: "#83b1c6",
  eboulisVoile: "rgba(140, 116, 78, 0.34)",
  arbre: ["#2c4a2a", "#3d6336", "#557d45"],
  buisson: ["#47632f", "#5e7f3c", "#7c9c4f"],
} as const;
