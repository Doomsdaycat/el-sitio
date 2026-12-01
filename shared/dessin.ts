// Dessin sur les scènes : traits à main levée, sur les illustrations comme sur les cartes immersives.
// Les points sont en pixels de l'image : un trait reste au même endroit quel que soit le zoom.
// Chacun dessine sur la scène montrée (le MJ, sur toutes) ; chacun efface et déplace ses propres
// traits, le MJ tous les traits.

export interface TraitDessin {
  id: string;
  /** Participant qui a tracé ce trait. */
  auteurId: number;
  couleur: string;
  /** Épaisseur, en pixels de l'image. */
  epaisseur: number;
  /** Points à plat : x1, y1, x2, y2… */
  points: number[];
}

/** Couleurs du pinceau, vives pour rester lisibles sur une carte sombre comme claire. */
export const COULEURS_DESSIN = [
  { id: "#f3d58f", nom: "Or" },
  { id: "#cdee55", nom: "Vert" },
  { id: "#ff6b5e", nom: "Rouge" },
  { id: "#6fb8f0", nom: "Bleu" },
  { id: "#f5efe0", nom: "Blanc" },
  { id: "#16181a", nom: "Noir" },
] as const;

/** Épaisseurs proposées : fraction du plus grand côté de l'image. */
export const EPAISSEURS_DESSIN = [
  { id: "fin", nom: "Fin", part: 1 / 600 },
  { id: "moyen", nom: "Moyen", part: 1 / 250 },
  { id: "epais", nom: "Épais", part: 1 / 100 },
] as const;

/** Nombre de traits par scène, et de valeurs (x et y) par trait. */
export const TRAITS_DESSIN_MAX = 300;
export const POINTS_DESSIN_MAX = 2000;
const COORDONNEE_MAX = 100_000;

export class ErreurDessin extends Error {}

const fini = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
const arrondi = (n: number) => Math.round(n * 10) / 10;

/** Vérifie un trait envoyé par un navigateur ; renvoie sa version propre (sans id ni auteur). */
export function lireTrait(d: unknown): Omit<TraitDessin, "id" | "auteurId"> {
  const x = (d ?? {}) as Record<string, unknown>;
  if (!COULEURS_DESSIN.some((c) => c.id === x.couleur)) throw new ErreurDessin("Couleur inconnue.");
  if (!fini(x.epaisseur) || x.epaisseur <= 0 || x.epaisseur > 2000) throw new ErreurDessin("Épaisseur non valable.");
  const points = x.points;
  if (!Array.isArray(points) || points.length < 2 || points.length % 2 !== 0) throw new ErreurDessin("Trait vide.");
  if (points.length > POINTS_DESSIN_MAX) throw new ErreurDessin("Trait trop long : lève le crayon de temps en temps.");
  if (!points.every((n) => fini(n) && Math.abs(n) <= COORDONNEE_MAX)) throw new ErreurDessin("Trait non valable.");
  return { couleur: x.couleur as string, epaisseur: arrondi(x.epaisseur), points: points.map(arrondi) };
}

/** Ajoute un trait (refusé au-delà de la limite). */
export function ajouterTrait(traits: TraitDessin[], trait: TraitDessin): TraitDessin[] {
  if (traits.length >= TRAITS_DESSIN_MAX) {
    throw new ErreurDessin(`${TRAITS_DESSIN_MAX} traits au plus sur une scène : efface d'abord quelques dessins.`);
  }
  return [...traits, trait];
}

/** Qui peut effacer ou déplacer ce trait : son auteur, ou le MJ. */
export function peutModifierTrait(t: TraitDessin, moi: { id: number; role: "mj" | "joueur" }): boolean {
  return moi.role === "mj" || t.auteurId === moi.id;
}

/** Le trait déplacé de (dx, dy), en pixels de l'image. */
export function deplacerTrait(t: TraitDessin, dx: number, dy: number): TraitDessin {
  if (!fini(dx) || !fini(dy) || Math.abs(dx) > COORDONNEE_MAX || Math.abs(dy) > COORDONNEE_MAX) {
    throw new ErreurDessin("Déplacement non valable.");
  }
  return { ...t, points: t.points.map((n, i) => arrondi(n + (i % 2 === 0 ? dx : dy))) };
}

/** Le dernier trait de cette personne (pour « Annuler »), ou undefined. */
export function dernierTraitDe(traits: TraitDessin[], auteurId: number): TraitDessin | undefined {
  return traits.findLast((t) => t.auteurId === auteurId);
}
