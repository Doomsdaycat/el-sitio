// Gestionnaire de voyage, d'après le résumé des règles (pages 52 à 54, 78, 101 à 103),
// reformulées : marche par intervalles, éclaireur, camp, froid, se nourrir en pleine nature (V1) ;
// mode voyage, faim, manque de sommeil, sources de lumière (V2). Les réglages, le compte du jour
// et le suivi sont gardés par partie (colonne partie.voyage).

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

/** Faim et sommeil d'un personnage (mode voyage). */
export interface SuiviVoyageur {
  /** Jour de l'horloge du dernier repas. */
  mange: number;
  affame: boolean;
  /** Intervalles de suite sans dormir. */
  veille: number;
  /** Dort pendant l'intervalle en cours (camp réussi, ou coché par le MJ). */
  dort: boolean;
}

export type SorteLumiere = "torche" | "lampe" | "lanterne" | "bougie";

/** Sources de lumière : dé lancé après chaque période, sur un 1 la flamme s'éteint. */
export const LUMIERES: Record<SorteLumiere, { nom: string; de: number; icone: string }> = {
  torche: { nom: "Torche", de: 6, icone: "🔥" },
  lampe: { nom: "Lampe à huile", de: 6, icone: "🪔" },
  lanterne: { nom: "Lanterne", de: 8, icone: "🏮" },
  bougie: { nom: "Bougie", de: 4, icone: "🕯️" },
};

export interface Lumiere {
  id: string;
  sorte: SorteLumiere;
  /** Qui la porte (texte libre, peut être vide). */
  porteur: string;
  allumee: boolean;
}

export const LUMIERES_MAX = 12;
export const PORTEUR_MAX = 30;
/** Au-delà de trois intervalles de suite sans dormir : privé de sommeil (1D6 PV par intervalle). */
export const VEILLE_MAX = 3;

export interface EtatVoyage {
  /** Mode voyage : faim et sommeil suivis, marche et camp proposés. Les lumières sont suivies toujours. */
  actif: boolean;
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
  /** Par joueur (clé : id du joueur). */
  suivi: Record<string, SuiviVoyageur>;
  lumieres: Lumiere[];
}

export const VOYAGE_VIDE: EtatVoyage = {
  actif: false,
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
  suivi: {},
  lumieres: [],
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
  const suivi: Record<string, SuiviVoyageur> = {};
  if (b.suivi && typeof b.suivi === "object") {
    for (const [cle, valeur] of Object.entries(b.suivi as Record<string, unknown>).slice(0, 50)) {
      if (!/^\d+$/.test(cle) || !valeur || typeof valeur !== "object") continue;
      const v = valeur as Record<string, unknown>;
      suivi[cle] = { mange: entier(v.mange, 0, 9999, 1), affame: v.affame === true, veille: entier(v.veille, 0, 999, 0), dort: v.dort === true };
    }
  }
  const lumieres: Lumiere[] = [];
  if (Array.isArray(b.lumieres)) {
    for (const l of b.lumieres.slice(0, LUMIERES_MAX) as Record<string, unknown>[]) {
      if (!l || typeof l.id !== "string" || !/^[\w-]{1,40}$/.test(l.id) || !(String(l.sorte) in LUMIERES)) continue;
      lumieres.push({
        id: l.id,
        sorte: l.sorte as SorteLumiere,
        porteur: typeof l.porteur === "string" ? l.porteur.replace(/\s+/g, " ").trim().slice(0, PORTEUR_MAX) : "",
        allumee: l.allumee !== false,
      });
    }
  }
  return {
    actif: b.actif === true,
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
    suivi,
    lumieres,
  };
}

/** Réglages changés par le MJ (le compte du jour ne se change pas ainsi, sauf la remise à zéro du total). */
export function changerReglages(avant: EtatVoyage, d: Record<string, unknown>): EtatVoyage {
  // Le suivi et les lumières ont leurs propres actions.
  const apres = lireEtatVoyage({
    ...avant,
    ...d,
    actif: avant.actif,
    jour: avant.jour,
    kmJour: avant.kmJour,
    intervallesJour: avant.intervallesJour,
    kmTotal: avant.kmTotal,
    suivi: avant.suivi,
    lumieres: avant.lumieres,
  });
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
  | { type: "voyage"; sorte: "chance"; texte: string }
  /** Le temps a passé : faim, sommeil, lumières éteintes (à retirer à la main par le MJ). */
  | {
      type: "voyage";
      sorte: "temps";
      faim: { nom: string; jours: number[] }[];
      sommeil: { nom: string; veille: number; des: number[] }[];
      reposes: string[];
      eteintes: { nom: string; minutes: number }[];
    }
  | { type: "voyage"; sorte: "repas"; mangent: string[]; dejaRassasies: string[]; sansRation: string[] }
  | { type: "voyage"; sorte: "lumiere"; nom: string; de: number; resultat: number };

// ---------------------------------------------------------------------------
// V2 : mode voyage, faim, sommeil, lumières

/** Suivi d'un personnage ; sans suivi : il a mangé aujourd'hui et n'a pas veillé. */
export const suiviDe = (e: EtatVoyage, joueurId: number): SuiviVoyageur =>
  e.suivi[String(joueurId)] ?? { mange: e.jour, affame: false, veille: 0, dort: false };

/**
 * Active ou coupe le mode voyage. En l'activant, le groupe part rassasié et reposé : le compte de la
 * faim et de la veille repart de zéro (les marqueurs déjà posés restent, le MJ les retire).
 */
export function activerVoyage(e: EtatVoyage, actif: boolean, horloge: number): EtatVoyage {
  if (!actif) return { ...e, actif: false };
  return { ...duJour(e, horloge), actif: true, suivi: {} };
}

/** Change le suivi d'un personnage à la main (MJ) : dort, a mangé aujourd'hui. */
export function changerSuivi(e: EtatVoyage, joueurId: number, d: { dort?: unknown; mange?: unknown }): EtatVoyage {
  const s = { ...suiviDe(e, joueurId) };
  if (typeof d.dort === "boolean") s.dort = d.dort;
  if (d.mange === true) {
    s.mange = e.jour;
    s.affame = false;
  } else if (d.mange === false) s.mange = Math.min(s.mange, e.jour - 1);
  return { ...e, suivi: { ...e.suivi, [String(joueurId)]: s } };
}

/** Marque les personnages qui dorment (camp réussi) pendant l'intervalle qui vient. */
export function endormir(e: EtatVoyage, ids: number[], dort = true): EtatVoyage {
  const suivi = { ...e.suivi };
  for (const id of ids) suivi[String(id)] = { ...suiviDe(e, id), dort };
  return { ...e, suivi };
}

/** Un repas : une ration, une fois par jour ; lève la faim. */
export function manger(e: EtatVoyage, joueurId: number): EtatVoyage {
  return changerSuivi(e, joueurId, { mange: true });
}

export const aMangeAujourdhui = (e: EtatVoyage, joueurId: number) => suiviDe(e, joueurId).mange >= e.jour;

export const nomLumiere = (l: Lumiere) => `${LUMIERES[l.sorte].nom}${l.porteur ? ` de ${l.porteur}` : ""}`;

/** Ce que le temps qui passe a changé (ligne du journal, marqueurs des pions). */
export interface BilanTemps {
  etat: EtatVoyage;
  /** Jours sans manger : 1 dégât par jour, à retirer par le MJ. */
  faim: { joueurId: number; nom: string; jours: number[] }[];
  /** Privés de sommeil : 1D6 PV par intervalle de veille au-delà de trois, à retirer par le MJ. */
  sommeil: { joueurId: number; nom: string; veille: number; des: number[] }[];
  /** Réveillés après avoir dormi : plus privés de sommeil. */
  reposes: { joueurId: number; nom: string }[];
  /** Lumières éteintes, après combien de minutes. */
  eteintes: { nom: string; minutes: number }[];
  /** Marqueurs à changer sur les pions des personnages. */
  marqueurs: { joueurId: number; marqueur: "affame" | "sans-sommeil"; actif: boolean }[];
}

/**
 * Le temps passe de `avant` à `apres` (horloge en périodes de 15 min) : dé de chaque lumière allumée
 * après chaque période ; en mode voyage, pour chaque personnage du groupe, un intervalle sans dormir
 * de plus à chaque nouvel intervalle (au-delà de trois : privé de sommeil, 1D6 PV), et un jour sans
 * manger à chaque nouveau jour (affamé, 1 dégât). Rien n'est retiré des fiches : le MJ s'en charge.
 */
export function faireLeTemps(
  e: EtatVoyage,
  avant: number,
  apres: number,
  groupe: { id: number; nom: string }[],
  de: (faces: number) => number,
): BilanTemps {
  const bilan: BilanTemps = { etat: e, faim: [], sommeil: [], reposes: [], eteintes: [], marqueurs: [] };
  if (apres <= avant) return bilan;
  const periodes = Math.min(apres - avant, 4 * PERIODES_PAR_INTERVALLE * INTERVALLES_PAR_JOUR);
  const lumieres = e.lumieres.map((l) => {
    if (!l.allumee) return l;
    for (let k = 1; k <= periodes; k++) {
      if (de(LUMIERES[l.sorte].de) === 1) {
        bilan.eteintes.push({ nom: nomLumiere(l), minutes: k * 15 });
        return { ...l, allumee: false };
      }
    }
    return l;
  });
  let etat: EtatVoyage = { ...e, lumieres };
  if (e.actif) {
    const suivi = { ...e.suivi };
    const intervalle = (h: number) => Math.floor(h / PERIODES_PAR_INTERVALLE);
    for (const p of groupe) {
      const s = { ...suiviDe(e, p.id) };
      const prive = s.veille > VEILLE_MAX;
      const des: number[] = [];
      for (let i = intervalle(avant) + 1; i <= intervalle(apres); i++) {
        if (s.dort) {
          s.dort = false;
          s.veille = 0;
        } else {
          s.veille += 1;
          if (s.veille > VEILLE_MAX) des.push(de(6));
        }
      }
      if (des.length > 0) bilan.sommeil.push({ joueurId: p.id, nom: p.nom, veille: s.veille, des });
      if (prive !== s.veille > VEILLE_MAX) {
        bilan.marqueurs.push({ joueurId: p.id, marqueur: "sans-sommeil", actif: !prive });
        if (prive) bilan.reposes.push({ joueurId: p.id, nom: p.nom });
      }
      const jours: number[] = [];
      for (let j = jourHorloge(avant); j < jourHorloge(apres); j++) if (s.mange < j) jours.push(j);
      if (jours.length > 0) {
        bilan.faim.push({ joueurId: p.id, nom: p.nom, jours });
        if (!s.affame) bilan.marqueurs.push({ joueurId: p.id, marqueur: "affame", actif: true });
        s.affame = true;
      }
      suivi[String(p.id)] = s;
    }
    etat = { ...etat, suivi };
  }
  bilan.etat = etat;
  return bilan;
}
