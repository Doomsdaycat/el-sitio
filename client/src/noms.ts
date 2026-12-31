// Noms affichés dans le journal : celui du personnage s'il est noté sur sa fiche,
// sinon celui du joueur (enregistré avec le jet).

import type { Fiche } from "../../shared/fiche.ts";
import type { EntreeJournal } from "../../shared/jets.ts";
import type { PersonnageJoueur } from "../../shared/personnages.ts";
import { useEtat } from "./etat.ts";

export function nomPersonnage(fiches: Fiche[] | null, joueurId: number, defaut: string): string {
  const nom = fiches?.find((f) => f.joueurId === joueurId)?.nomPersonnage.trim();
  return nom || defaut;
}

/** Joueur à qui est ce personnage (le premier personnage d'un joueur porte son numéro). */
export const joueurDe = (personnages: PersonnageJoueur[], personnageId: number | null): number | null =>
  personnages.find((p) => p.id === personnageId)?.joueurId ?? personnageId;

/** Numéros de mes personnages, le premier (mon propre numéro) toujours compris. */
export function useMiens(moiId: number): number[] {
  const personnages = useEtat("personnages");
  return [moiId, ...personnages.filter((p) => p.joueurId === moiId && p.id !== moiId).map((p) => p.id)];
}

/** Auteur d'un jet : le personnage du joueur, ou le MJ. */
export function nomAuteur(entree: EntreeJournal, fiches: Fiche[] | null): string {
  if (entree.auteurRole === "mj") return entree.auteurNom;
  // Un joueur qui a plusieurs personnages : celui pour qui il a lancé.
  if (entree.pourId !== null) return nomPersonnage(fiches, entree.pourId, entree.pourNom ?? entree.auteurNom);
  return nomPersonnage(fiches, entree.auteurId, entree.auteurNom);
}

/** Personnage pour qui le MJ a lancé, s'il y en a un. */
export function nomPour(entree: EntreeJournal, fiches: Fiche[] | null): string | null {
  if (entree.pourId === null || entree.auteurRole === "joueur") return null;
  return nomPersonnage(fiches, entree.pourId, entree.pourNom ?? "?");
}

/** Camp d'un jet dans une opposition : le personnage concerné, le PNJ, ou « le MJ ». */
export function nomCampAffiche(entree: EntreeJournal, fiches: Fiche[] | null): string {
  const pour = nomPour(entree, fiches);
  if (pour) return pour;
  if (entree.resultat?.type === "competence" && entree.resultat.pnjNom) return entree.resultat.pnjNom;
  return entree.auteurRole === "mj" ? "le MJ" : nomAuteur(entree, fiches);
}
