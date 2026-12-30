// Attaques spéciales du combat rapproché (règles du livre, reformulées) : trouver le point faible,
// renverser, désarmer, agripper ; et deux situations qui changent une attaque : cible à terre,
// attaque surprise. L'outil ajoute faveurs, fléaux et dés de dégâts, et guide la résistance de la
// cible (jet en opposition) ; il n'applique pas l'effet : le MJ met à terre, agrippe, etc.

/** Compétence de Bagarre (agripper se joue toujours en Bagarre contre Bagarre). */
export const COMPETENCE_BAGARRE = "bagarre";

export type IdManoeuvre = "point-faible" | "renverser" | "desarmer" | "agripper" | "lancer";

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
  {
    id: "lancer",
    nom: "Lancer",
    icone: "🎯",
    aide: "Arme de jet : portée égale à la FOR en mètres. Attaque normale avec la compétence de l'arme, la cible peut parer ou esquiver. L'arme atterrit à ses pieds : elle est marquée « lancé ».",
    resistance: null,
    aideResistance: null,
  },
];

export const manoeuvre = (id: unknown): Manoeuvre | undefined => MANOEUVRES.find((m) => m.id === id);

/** Une attaque spéciale avec jet en opposition ne fait pas de dégâts. */
export const sansDegats = (id: IdManoeuvre | null | undefined): boolean => !!id && manoeuvre(id)?.resistance !== null;

/** Comparaison sans accents ni casse : « Perforante » ou « perforante, tranchante ». */
const simple = (texte: string) => texte.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export const aLeTrait = (traits: string | null | undefined, trait: string): boolean => simple(traits ?? "").includes(simple(trait));

/** Arme de jet : portée « FOR » (ou « FOR×2 »), ou trait « peut se lancer ». */
export const estArmeDeJet = (arme: { portee?: string | null; traits?: string | null }): boolean =>
  /^\s*FOR\b/i.test(arme.portee ?? "") || aLeTrait(arme.traits, "peut se lancer");

/** Arme de tir d'après sa portée en mètres (« 30 », « 30 m ») : les armes de mêlée vont à 4 m au plus. */
export const tireADistance = (portee: string | null | undefined): boolean => parseInt(portee ?? "", 10) >= 10;

/**
 * Attaques spéciales possibles avec une arme : aucune à distance ; le point faible seulement
 * avec une arme perforante ; lancer seulement une arme de jet. (Pour un PNJ, la compétence est
 * inconnue : `distance` vient de la portée, `tireADistance`.)
 */
export function manoeuvresPossibles(arme: { traits?: string | null; portee?: string | null }, distance: boolean): IdManoeuvre[] {
  if (distance) return [];
  return MANOEUVRES.map((m) => m.id).filter(
    (id) => (id !== "point-faible" || aLeTrait(arme.traits, "perforante")) && (id !== "lancer" || estArmeDeJet(arme)),
  );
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

// ---------------------------------------------------------------------------
// V2 : effets appliqués d'un clic, coup critique, repousser.

/** Ce qu'une attaque spéciale fait aux pions, selon qu'elle réussit ou non (null : rien à poser). */
export interface EffetManoeuvre {
  cibleATerre: boolean;
  /** Marqueur « Agrippé » sur la cible. */
  cibleAgrippee: boolean;
  attaquantATerre: boolean;
}

/**
 * Renverser réussi : la cible tombe. Agripper réussi : tous deux au sol, la cible agrippée ;
 * raté : l'attaquant tombe seul. Désarmer : l'arme tombe, rien à poser sur un pion.
 */
export function effetManoeuvre(id: IdManoeuvre, reussie: boolean): EffetManoeuvre | null {
  if (id === "renverser") return reussie ? { cibleATerre: true, cibleAgrippee: false, attaquantATerre: false } : null;
  if (id === "agripper") return { cibleATerre: reussie, cibleAgrippee: reussie, attaquantATerre: true };
  return null;
}

/** Texte du bouton qui applique l'effet : « Y à terre », « Y agrippé, tous deux à terre »… */
export function texteEffet(e: EffetManoeuvre, attaquant: string, cible: string): string {
  if (e.cibleAgrippee) return `${cible} agrippé(e), tous deux à terre`;
  if (e.cibleATerre) return `${cible} à terre`;
  return `${attaquant} à terre`;
}

/** Les effets au choix d'un coup critique (Dragon sur une attaque). */
export type ChoixCritique = "double" | "armure" | "attaque";

export const CRITIQUES: Record<ChoixCritique, { nom: string; icone: string; aide: string }> = {
  double: { nom: "Dégâts ×2", icone: "💥", aide: "Coup critique : dés de l'arme doublés, avant les bonus." },
  armure: { nom: "Armure ignorée", icone: "🔓", aide: "Coup critique (arme perforante) : l'armure ne compte pas contre ce coup ; dégâts normaux." },
  attaque: { nom: "Attaque de plus", icone: "⚔️", aide: "Coup critique : dégâts normaux, puis une attaque gratuite contre un autre ennemi." },
};

/**
 * Effets possibles d'un coup critique avec cette arme : toujours les dégâts doublés ; ignorer
 * l'armure avec une arme perforante ; une attaque de plus au corps à corps seulement.
 */
export function choixCritiques(arme: { perforante?: boolean; distance?: boolean }): ChoixCritique[] {
  return ["double", ...(arme.perforante ? (["armure"] as const) : []), ...(!arme.distance ? (["attaque"] as const) : [])];
}

/** Rappel « Repousser » : coup au corps à corps qui fait des dégâts. */
export const AIDE_REPOUSSER =
  "Repousser : si ton bonus aux dégâts de FOR est supérieur ou égal à celui de la cible, tu peux la faire reculer d'une case (2 m), en plus des dégâts. Ni déplacement compté ni attaque gratuite. Pas avec les monstres.";

export function peutRepousser(arme: { action: string; distance?: boolean; manoeuvre?: IdManoeuvre | null }): boolean {
  return arme.action === "attaque" && !arme.distance && !sansDegats(arme.manoeuvre ?? null);
}
