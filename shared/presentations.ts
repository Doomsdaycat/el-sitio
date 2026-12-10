// Présentations préparées par le MJ (onglet « Présentations ») : une image de la bibliothèque, un
// titre et un texte (lieu, objet, lettre…), enregistrés avec la partie et montrés aux joueurs d'un
// clic. Avec une image, le texte d'accompagnement est court ; sans image, il peut être long.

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
  texte: string;
}

/** Texte sur plusieurs lignes : fins de ligne unifiées, espaces resserrés, trois lignes vides au plus. */
export function lireTextePresentation(brut: unknown, max = TEXTE_SANS_IMAGE_MAX): string {
  if (typeof brut !== "string") return "";
  return brut
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/[^\S\n]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{4,}/g, "\n\n\n")
    .trim()
    .slice(0, max);
}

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
