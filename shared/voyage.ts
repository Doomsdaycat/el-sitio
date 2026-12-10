// Gestionnaire de voyage (V1), d'après le résumé des règles (pages 52 à 54, 101 à 103),
// reformulées : marche par intervalles, éclaireur, camp, froid, se nourrir en pleine nature.
// Les réglages et le compte du jour sont gardés par partie (colonne partie.voyage).

import { INTERVALLES_PAR_JOUR, PERIODES_PAR_INTERVALLE } from "./horloge.ts";

export type ModeVoyage = "pied" | "cheval";
export type Tente = "aucune" | "petite" | "grande";
export type Saison = "autre" | "automne" | "hiver";

/** Distance parcourue en un intervalle de marche. */
export const KM_INTERVALLE: Record<ModeVoyage, number> = { pied: 15, cheval: 30 };
/** Intervalles de marche normaux par jour ; le suivant est une marche forcée (Épuisé). */
export const INTERVALLES_NORMAUX = 2;
/** Personne ne marche plus de trois intervalles le même jour. */
export const INTERVALLES_MAX = 3;
/** Places sous une tente. */
export const PLACES_TENTE: Record<Tente, number> = { aucune: 0, petite: 2, grande: 6 };

export interface EquipementVoyage {
  /** Fait partie du groupe (camp, froid). */
  present: boolean;
  couverture: boolean;
  fourrure: boolean;
}

export interface EtatVoyage {
  mode: ModeVoyage;
  /** Sur un sentier : pas d'éclaireur, pas de jet. */
  sentier: boolean;
  eclaireurId: number | null;
  sansCarte: boolean;
  longueVue: boolean;
  terrainDifficile: boolean;
  tente: Tente;
  /** Qui monte la tente (son jet de SURVIE avec une faveur abrite les autres). */
  tenteParId: number | null;
  saison: Saison;
  /** Par joueur (clé : id du joueur). */
  equipement: Record<string, EquipementVoyage>;
  /** Compte du jour de l'horloge : remis à zéro quand le jour change. */
  jour: number;
  kmJour: number;
  intervallesJour: number;
  kmTotal: number;
}

export const VOYAGE_VIDE: EtatVoyage = {
  mode: "pied",
  sentier: false,
  eclaireurId: null,
  sansCarte: false,
  longueVue: false,
  terrainDifficile: false,
  tente: "aucune",
  tenteParId: null,
  saison: "autre",
  equipement: {},
  jour: 1,
  kmJour: 0,
  intervallesJour: 0,
  kmTotal: 0,
};

export const EQUIPEMENT_VIDE: EquipementVoyage = { present: true, couverture: false, fourrure: false };

export class ErreurVoyage extends Error {}

const entier = (v: unknown, min: number, max: number, defaut: number) =>
  Number.isInteger(v) && (v as number) >= min && (v as number) <= max ? (v as number) : defaut;
const idOuNull = (v: unknown) => (Number.isInteger(v) && (v as number) > 0 ? (v as number) : null);

/** Lit l'état gardé en base (ou envoyé), en corrigeant tout ce qui n'est pas valable. */
export function lireEtatVoyage(brut: unknown): EtatVoyage {
  const b = (brut && typeof brut === "object" ? brut : {}) as Partial<Record<keyof EtatVoyage, unknown>>;
  const equipement: Record<string, EquipementVoyage> = {};
  if (b.equipement && typeof b.equipement === "object") {
    for (const [cle, valeur] of Object.entries(b.equipement as Record<string, unknown>).slice(0, 50)) {
      if (!/^\d+$/.test(cle) || !valeur || typeof valeur !== "object") continue;
      const v = valeur as Record<string, unknown>;
      equipement[cle] = { present: v.present !== false, couverture: v.couverture === true, fourrure: v.fourrure === true };
    }
  }
  return {
    mode: b.mode === "cheval" ? "cheval" : "pied",
    sentier: b.sentier === true,
    eclaireurId: idOuNull(b.eclaireurId),
    sansCarte: b.sansCarte === true,
    longueVue: b.longueVue === true,
    terrainDifficile: b.terrainDifficile === true,
    tente: b.tente === "petite" || b.tente === "grande" ? b.tente : "aucune",
    tenteParId: idOuNull(b.tenteParId),
    saison: b.saison === "automne" || b.saison === "hiver" ? b.saison : "autre",
    equipement,
    jour: entier(b.jour, 1, 9999, 1),
    kmJour: entier(b.kmJour, 0, 999, 0),
    intervallesJour: entier(b.intervallesJour, 0, INTERVALLES_MAX, 0),
    kmTotal: entier(b.kmTotal, 0, 999999, 0),
  };
}

/** Réglages changés par le MJ (le compte du jour ne se change pas ainsi, sauf la remise à zéro du total). */
export function changerReglages(avant: EtatVoyage, d: Record<string, unknown>): EtatVoyage {
  const apres = lireEtatVoyage({ ...avant, ...d, jour: avant.jour, kmJour: avant.kmJour, intervallesJour: avant.intervallesJour, kmTotal: avant.kmTotal });
  if (d.remettreTotal === true) apres.kmTotal = 0;
  return apres;
}

export const equipementDe = (e: EtatVoyage, joueurId: number): EquipementVoyage => e.equipement[String(joueurId)] ?? EQUIPEMENT_VIDE;

/** Jour de l'horloge (à partir de 1). */
export const jourHorloge = (horloge: number) => Math.floor(Math.max(0, horloge) / (PERIODES_PAR_INTERVALLE * INTERVALLES_PAR_JOUR)) + 1;

/** Le compte du jour, remis à zéro si l'horloge est passée à un autre jour. */
export function duJour(e: EtatVoyage, horloge: number): EtatVoyage {
  const jour = jourHorloge(horloge);
  return jour === e.jour ? e : { ...e, jour, kmJour: 0, intervallesJour: 0 };
}

/** Faveurs et fléaux du jet de SURVIE de l'éclaireur. */
export function modsEclaireur(e: EtatVoyage): { faveurs: number; fleaux: string[] } {
  return {
    faveurs: e.longueVue ? 1 : 0,
    fleaux: [...(e.sansCarte ? ["sans carte"] : []), ...(e.terrainDifficile ? ["terrain difficile"] : [])],
  };
}

/**
 * Un intervalle de marche : distance (doublée si l'éclaireur trouve un raccourci), compte du jour.
 * Refusé au-delà de trois intervalles le même jour.
 */
export function marcher(e: EtatVoyage, horloge: number, raccourci: boolean): { etat: EtatVoyage; km: number; forcee: boolean } {
  const jour = duJour(e, horloge);
  if (jour.intervallesJour >= INTERVALLES_MAX) {
    throw new ErreurVoyage("Trois intervalles de marche aujourd'hui : personne ne peut aller plus loin avant demain.");
  }
  const km = KM_INTERVALLE[e.mode] * (raccourci ? 2 : 1);
  const intervalles = jour.intervallesJour + 1;
  return {
    etat: { ...jour, kmJour: jour.kmJour + km, intervallesJour: intervalles, kmTotal: jour.kmTotal + km },
    km,
    forcee: intervalles > INTERVALLES_NORMAUX,
  };
}

/** Camp : fléau sans fourrure, faveur pour qui monte la tente. */
export function modsCamp(eq: EquipementVoyage, monteLaTente: boolean): { faveurs: number; fleaux: string[] } {
  return { faveurs: monteLaTente ? 1 : 0, fleaux: eq.fourrure ? [] : ["sans fourrure"] };
}

/** Froid : fourrure = faveur ; sans couverture (ni fourrure) = fléau. */
export function modsFroid(eq: EquipementVoyage): { faveurs: number; fleaux: string[] } {
  if (eq.fourrure) return { faveurs: 1, fleaux: [] };
  return { faveurs: 0, fleaux: eq.couverture ? [] : ["sans couverture"] };
}

/** Glaner : fléau en hiver, faveur en automne. */
export function modsGlaner(saison: Saison): { faveurs: number; fleaux: string[] } {
  return { faveurs: saison === "automne" ? 1 : 0, fleaux: saison === "hiver" ? ["hiver"] : [] };
}

export type ActionVoyage = "eclaireur" | "camp" | "froid" | "chasser" | "pecher" | "glaner" | "cuisiner";

export const ACTIONS_VOYAGE: Record<ActionVoyage, { icone: string; nom: string; competence: "survie" | "chasse-peche" }> = {
  eclaireur: { icone: "🧭", nom: "éclaireur", competence: "survie" },
  camp: { icone: "⛺", nom: "établir le camp", competence: "survie" },
  froid: { icone: "❄️", nom: "résister au froid", competence: "survie" },
  chasser: { icone: "🏹", nom: "chasser", competence: "chasse-peche" },
  pecher: { icone: "🎣", nom: "pêcher", competence: "chasse-peche" },
  glaner: { icone: "🍄", nom: "glaner", competence: "survie" },
  cuisiner: { icone: "🍲", nom: "cuisiner", competence: "survie" },
};

/** Rations trouvées après un jet réussi (pêche, glanage), sinon null. */
export function formuleRations(action: ActionVoyage, filet: boolean): string | null {
  if (action === "pecher") return filet ? "1D6" : "1D4";
  if (action === "glaner") return "1D3";
  return null;
}

/** Ligne de voyage au journal. */
export type ResultatVoyage =
  | {
      type: "voyage";
      sorte: "etape";
      km: number;
      kmJour: number;
      /** Rang de l'intervalle de marche dans le jour (1 à 3). */
      intervalle: number;
      mode: ModeVoyage;
      raccourci: boolean;
      forcee: boolean;
    }
  | { type: "voyage"; sorte: "camp"; dorment: string[]; abrites: string[]; eveilles: string[] }
  | { type: "voyage"; sorte: "froid"; resistent: string[]; pertes: { nom: string; ps: number; pv: number }[] }
  | { type: "voyage"; sorte: "epuise"; noms: string[] }
  /** Après une chance forcée réussie : ce qui change (« X dort finalement »…). */
  | { type: "voyage"; sorte: "chance"; texte: string };
