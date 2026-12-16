// Présentations préparées par le MJ (onglet « Présentations ») : une image de la bibliothèque, un
// titre et un texte (lieu, objet, lettre…), enregistrés avec la partie et montrés aux joueurs d'un
// clic. Avec une image, le texte d'accompagnement est court ; sans image, il peut être long.

import type { Cadrage } from "./cadrage.ts";

/** Longueur maximale du titre. */
export const TITRE_PRESENTATION_MAX = 80;
/** Texte d'accompagnement d'une image : limité pour tenir sous l'image. */
export const TEXTE_AVEC_IMAGE_MAX = 300;
/** Texte sans image : pas de limite pour le MJ (seulement un garde-fou technique). */
export const TEXTE_SANS_IMAGE_MAX = 50000;
/** Nombre maximal de présentations préparées dans une partie. */
export const PRESENTATIONS_MAX = 200;

export interface PresentationPreparee {
  id: string;
  titre: string;
  /** Image de la bibliothèque, ou null. */
  image: string | null;
  /** Zoom et centre de l'image (même forme que l'image), ou absent : l'image entière. */
  cadrage?: Cadrage | null;
  texte: string;
  /** Police du titre et du texte (lettre, grimoire…), absente : celle de l'outil. */
  police?: PolicePresentation;
  /** Joueurs à qui la montrer (numéros de participant), ou null / absent : tous. */
  destinataires?: number[] | null;
}

/** Joueur à qui une présentation a été montrée (nom au moment de la présentation). */
export interface Destinataire {
  id: number;
  nom: string;
}

/** Polices d'un message : celle de l'outil, ou une écriture d'ambiance (polices libres livrées avec l'outil). */
export type PolicePresentation = "normale" | "manuscrite" | "calligraphiee" | "grimoire" | "gothique" | "gravee";

export const POLICES_PRESENTATION: { id: PolicePresentation; nom: string }[] = [
  { id: "normale", nom: "Normale" },
  { id: "manuscrite", nom: "Lettre manuscrite" },
  { id: "calligraphiee", nom: "Lettre calligraphiée" },
  { id: "grimoire", nom: "Vieux grimoire" },
  { id: "gothique", nom: "Écriture gothique" },
  { id: "gravee", nom: "Gravé dans la pierre" },
];

/** Police reçue : une police connue, sinon la normale. */
export const lirePolice = (brut: unknown): PolicePresentation =>
  POLICES_PRESENTATION.find((p) => p.id === brut)?.id ?? "normale";

/** Texte sur plusieurs lignes : fins de ligne unifiées, espaces resserrés (sauf le retrait d'une sous-liste), trois lignes vides au plus. */
export function lireTextePresentation(brut: unknown, max = TEXTE_SANS_IMAGE_MAX): string {
  if (typeof brut !== "string") return "";
  return brut
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((ligne) => (/^\s+([-*+]|\d+[.)])\s/.exec(ligne) ? ligne.match(/^\s+/)![0] : "") + ligne.replace(/\s+/g, " ").trim())
    .join("\n")
    .replace(/\n{4,}/g, "\n\n\n")
    .trim()
    .slice(0, max);
}

/** Le markdown réduit plusieurs lignes vides à une seule : on garde celles qu'a voulues le MJ. */
export const aererTexte = (texte: string): string => texte.replace(/\n{3,}/g, (vides) => "\n\n" + "\u00a0\n\n".repeat(vides.length - 2));

/** Texte sans ses signes de markdown, pour un court extrait (liste, journal). */
export const sansMarkdown = (texte: string): string =>
  texte
    .replace(/^\s*([-*_])(\s*\1){2,}\s*$/gm, "")
    .replace(/^\s*(#{1,6}|>|[-*+])\s+/gm, "")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__|~~)(?=\S)(.+?)\1/g, "$2")
    .replace(/(^|[^\p{L}\p{N}])([*_])(?=\S)([^*_\n]+?)\2(?![\p{L}\p{N}])/gmu, "$1$3")
    .trim();

/** Titre sur une ligne. */
export function lireTitrePresentation(brut: unknown): string {
  return typeof brut === "string" ? brut.normalize("NFC").replace(/\s+/g, " ").trim().slice(0, TITRE_PRESENTATION_MAX) : "";
}

/** Limite du texte selon qu'il y a une image ou non. */
export const texteMax = (image: string | null): number => (image ? TEXTE_AVEC_IMAGE_MAX : TEXTE_SANS_IMAGE_MAX);

/**
 * Ce qui empêche de montrer une présentation, ou null. (Le brouillon est enregistré tel quel,
 * même trop long : le MJ raccourcit avant de présenter.)
 */
export function erreurPresentation(p: Pick<PresentationPreparee, "titre" | "image" | "texte">): string | null {
  if (!p.image && !p.titre && !p.texte) return "Choisis une image, ou écris un titre ou un texte.";
  if (p.image && p.texte.length > TEXTE_AVEC_IMAGE_MAX) {
    return `Avec une image, le texte est limité à ${TEXTE_AVEC_IMAGE_MAX} caractères (il en a ${p.texte.length}) : raccourcis-le ou retire l'image.`;
  }
  return null;
}
