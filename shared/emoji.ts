// Emoji tapé par le MJ (objet libre de la grille, statut libre d'un pion).

/** Premier caractère d'un texte (un emoji composé compte pour un), ou rien. */
export function premierCaractere(brut: unknown): string {
  const texte = typeof brut === "string" ? brut.trim() : "";
  return [...new Intl.Segmenter("fr", { granularity: "grapheme" }).segment(texte)][0]?.segment ?? "";
}
