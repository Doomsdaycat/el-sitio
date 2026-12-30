// Affaiblir un PNJ en jeu : réglage « Dégâts » de son pion, vu du MJ seul. Il baisse les dégâts de
// ses attaques avec une arme ; pour l'attaque d'un monstre (texte de sa fiche, dés lancés à part),
// c'est un rappel dans le journal du MJ. La fiche du modèle ne change pas.

export type Affaiblissement = "moins-un" | "moitie";

export const AFFAIBLISSEMENTS: { id: Affaiblissement | null; nom: string; aide: string; rappel: string }[] = [
  { id: null, nom: "Normaux", aide: "Dégâts de sa fiche.", rappel: "" },
  { id: "moins-un", nom: "−1 dé", aide: "Un dé de moins à ses dégâts (2D8 devient 1D8) ; s'il n'en a qu'un, un dé plus petit (1D8 devient 1D6).", rappel: "un dé de moins" },
  { id: "moitie", nom: "Moitié", aide: "Le total de ses dégâts est divisé par deux, arrondi au-dessus.", rappel: "moitié des dégâts" },
];

export const lireAffaiblissement = (brut: unknown): Affaiblissement | null => (brut === "moins-un" || brut === "moitie" ? brut : null);

export const rappelAffaibli = (a: Affaiblissement | null | undefined): string | null => AFFAIBLISSEMENTS.find((x) => x.id === a && x.id !== null)?.rappel ?? null;

const PLUS_PETIT: Record<number, number> = { 20: 12, 12: 10, 10: 8, 8: 6, 6: 4, 4: 3 };

/** Un dé de moins : 2D8+1 → 1D8+1 ; un seul dé : le dé plus petit (1D8 → 1D6, 1D3 inchangé). */
export function unDeDeMoins(formule: string): string {
  return formule.replace(/^(\d*)D(\d+)/i, (_, n: string, faces: string) => {
    const nombre = Number(n || 1);
    return nombre > 1 ? `${nombre - 1}D${faces}` : `1D${PLUS_PETIT[Number(faces)] ?? faces}`;
  });
}
