// Plusieurs personnages par joueur : ce que le menu Gestion › Personnages montre de chacun.

export interface PersonnageJoueur {
  /** Numéro du personnage (« joueurId » de sa fiche, de ses pions, de ses jets). */
  id: number;
  /** Joueur à qui il appartient (le premier personnage d'un joueur porte le même numéro que lui). */
  joueurId: number;
  /** Nom du joueur. */
  joueur: string;
  /** Nom du personnage sur sa fiche, ou "". */
  nom: string;
  famille: string;
  profession: string;
  avatar: string | null;
  /** Caché dans la partie : ni onglet, ni pion, ni carte ; seuls son joueur et le MJ le savent. */
  cache: boolean;
  /** Personnage actif de son joueur : « Lancer les dés » lance pour lui. */
  actif: boolean;
}

/** Autre partie où l'on peut dupliquer un personnage, et le joueur qui l'y recevra. */
export interface DestinationPersonnage {
  /** Le jeton du joueur dans cette partie, ou (pour le MJ) le numéro du joueur. */
  cle: string;
  partie: string;
  joueur: string;
}

/** Personnages au plus par joueur et par partie. */
export const PERSONNAGES_MAX = 10;

/** Celui qui agit : les numéros de tous ses personnages, en plus du sien. */
export interface Acteur {
  id: number;
  role: "mj" | "joueur";
  personnages?: readonly number[];
}

/** Vrai si ce personnage est à cette personne. */
export const estASoi = (moi: Acteur, personnageId: number | null): boolean =>
  personnageId !== null && (personnageId === moi.id || (moi.personnages?.includes(personnageId) ?? false));
