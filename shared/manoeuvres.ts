// Attaques spéciales du combat rapproché (règles du livre, reformulées) : trouver le point faible,
// renverser, désarmer, agripper ; et deux situations qui changent une attaque : cible à terre,
// attaque surprise. L'outil ajoute faveurs, fléaux et dés de dégâts, et guide la résistance de la
// cible (jet en opposition) ; il n'applique pas l'effet : le MJ met à terre, agrippe, etc.

/** Compétence de Bagarre (agripper se joue toujours en Bagarre contre Bagarre). */
export const COMPETENCE_BAGARRE = "bagarre";

export type IdManoeuvre = "point-faible" | "renverser" | "desarmer" | "agripper";

export interface Manoeuvre {
  id: IdManoeuvre;
  nom: string;
  icone: string;
  /** Règle en une phrase, au survol. */
  aide: string;
  /** Compétence avec laquelle la cible résiste (jet en opposition), ou null : attaque ordinaire. */
  resistance: string | null;
  /** Rappel pour qui résiste (monstres, cas particuliers). */
  aideResistance: string | null;
}

export const MANOEUVRES: readonly Manoeuvre[] = [
  {
    id: "point-faible",
    nom: "Trouver le point faible",
    icone: "🔍",
    aide: "Arme perforante : un fléau sur l'attaque ; si elle touche, l'armure de la cible ne compte pas.",
    resistance: null,
    aideResistance: null,
  },
  {
    id: "renverser",
    nom: "Renverser",
    icone: "🤸",
    aide: "Pas de dégâts : la cible résiste avec son ESQUIVE (sans action, ni parade ni esquive). Faveur si l'arme a le trait « renversement ». Réussite : la cible est à terre.",
    resistance: "Esquive",
    aideResistance: "Un monstre résiste avec 15 ; l'attaquant subit un fléau si le monstre a au moins quatre pattes.",
  },
  {
    id: "desarmer",
    nom: "Désarmer",
    icone: "🤚",
    aide: "Pas de dégâts : la cible résiste avec la compétence de son arme. Fléau si elle la tient à deux mains (à ajouter). Réussite : l'arme tombe à 1D6 m. Ni bouclier ni arme naturelle ; jamais un monstre.",
    resistance: "son arme",
    aideResistance: "Avec la compétence de l'arme qu'elle tient. Un monstre ne peut pas être désarmé.",
  },
  {
    id: "agripper",
    nom: "Agripper",
    icone: "✊",
    aide: "Pas de dégâts : BAGARRE contre BAGARRE, cible de taille humaine. Réussite : les deux sont à terre et la cible est agrippée ; échec : l'attaquant tombe seul. Jamais un monstre.",
    resistance: "Bagarre",
    aideResistance: "Un monstre ne peut pas être agrippé.",
  },
];

export const manoeuvre = (id: unknown): Manoeuvre | undefined => MANOEUVRES.find((m) => m.id === id);

/** Une attaque spéciale avec jet en opposition ne fait pas de dégâts. */
export const sansDegats = (id: IdManoeuvre | null | undefined): boolean => !!id && manoeuvre(id)?.resistance !== null;

/** Comparaison sans accents ni casse : « Perforante » ou « perforante, tranchante ». */
const simple = (texte: string) => texte.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export const aLeTrait = (traits: string | null | undefined, trait: string): boolean => simple(traits ?? "").includes(simple(trait));

/**
 * Attaques spéciales possibles avec une arme : aucune à distance ; le point faible seulement
 * avec une arme perforante. (Pour un PNJ, la compétence est inconnue : `distance` à false.)
 */
export function manoeuvresPossibles(arme: { traits?: string | null }, distance: boolean): IdManoeuvre[] {
  if (distance) return [];
  return MANOEUVRES.map((m) => m.id).filter((id) => id !== "point-faible" || aLeTrait(arme.traits, "perforante"));
}

/** Choix d'une attaque : attaque spéciale, cible à terre, attaque surprise. */
export interface ModificateursAttaque {
  manoeuvre: IdManoeuvre | null;
  cibleATerre: boolean;
  surprise: boolean;
}

/** Lit des modificateurs venus du client (inconnus : ignorés). */
export function lireModificateurs(brut: unknown): ModificateursAttaque {
  const b = (brut ?? {}) as Record<string, unknown>;
  return { manoeuvre: manoeuvre(b.manoeuvre)?.id ?? null, cibleATerre: b.cibleATerre === true, surprise: b.surprise === true };
}

/** Un dé de plus aux dés de l'arme : « 1D8 » devient « 2D8 ». */
export const unDeDePlus = (degats: string): string => degats.replace(/^(\d*)D/i, (_, n: string) => `${(Number(n) || 1) + 1}D`);

/** Dégâts ajoutés quand la cible est à terre. */
export const SUPPLEMENT_A_TERRE = "1D6";

/**
 * Effets des modificateurs sur une attaque : faveurs, fléaux (avec leur cause, montrée au
 * journal), dés de l'arme et dégâts ajoutés.
 */
export function effetsAttaque(
  m: ModificateursAttaque,
  arme: { degats: string; traits?: string | null },
): { faveurs: number; fleaux: string[]; degats: string; supplement: string | null } {
  let faveurs = 0;
  const fleaux: string[] = [];
  let degats = arme.degats;
  if (m.manoeuvre === "point-faible") fleaux.push("Point faible");
  if (m.manoeuvre === "renverser" && aLeTrait(arme.traits, "renversement")) faveurs++;
  if (m.cibleATerre) faveurs++;
  if (m.surprise) {
    faveurs++;
    if (aLeTrait(arme.traits, "discrete") && !sansDegats(m.manoeuvre)) degats = unDeDePlus(degats);
  }
  const supplement = m.cibleATerre && !sansDegats(m.manoeuvre) ? SUPPLEMENT_A_TERRE : null;
  return { faveurs, fleaux, degats, supplement };
}

/** Ce que l'arme change à une attaque spéciale, affiché dans le menu : « +1 faveur (renversement) ». */
export function effetDeLArme(id: IdManoeuvre, traits: string | null | undefined): string | null {
  if (id === "renverser") return aLeTrait(traits, "renversement") ? "+1 faveur (renversement)" : "sans faveur (pas le trait renversement)";
  if (id === "point-faible") return "1 fléau";
  if (id === "agripper") return "en Bagarre";
  return null;
}

/** Phrase du journal quand une attaque spéciale est résolue en opposition. */
export function issueManoeuvre(id: IdManoeuvre, reussie: boolean, attaquant: string, cible: string): string | null {
  switch (id) {
    case "renverser":
      return reussie ? `${attaquant} renverse ${cible} : à terre.` : `${attaquant} ne parvient pas à renverser ${cible}.`;
    case "desarmer":
      return reussie ? `${attaquant} désarme ${cible} : l'arme tombe à 1D6 m.` : `${attaquant} ne parvient pas à désarmer ${cible}.`;
    case "agripper":
      return reussie
        ? `${attaquant} agrippe ${cible} : tous deux à terre, la prise tient.`
        : `${attaquant} rate sa prise et tombe à terre.`;
    default:
      return null;
  }
}
