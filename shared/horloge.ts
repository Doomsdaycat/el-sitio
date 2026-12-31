// Horloge du jour : le temps de la partie, avancé par le MJ (règles de Dragonbane : une
// période = 15 minutes, un intervalle = 6 heures). Rangée en un seul nombre : les périodes
// écoulées depuis le jour 1 à 6 h 00 (début du Matin).

/** Périodes de 15 minutes dans un intervalle de 6 heures. */
export const PERIODES_PAR_INTERVALLE = 24;
/** Intervalles dans une journée. */
export const INTERVALLES_PAR_JOUR = 4;
export const PERIODES_PAR_JOUR = PERIODES_PAR_INTERVALLE * INTERVALLES_PAR_JOUR;
/** Heure à laquelle commence le premier intervalle (le Matin). */
export const HEURE_DEBUT = 6;
/** Limite haute (un peu plus de 27 ans de partie) : protège la base des valeurs absurdes. */
export const HORLOGE_MAX = PERIODES_PAR_JOUR * 9999 - 1;

/** Noms des intervalles, dans l'ordre de la journée (choix d'Antoine du 9 décembre 2026). */
export const INTERVALLES = ["Matin", "Journée", "Soir", "Nuit"] as const;

export interface Moment {
  /** Jour de la partie, à partir de 1. */
  jour: number;
  /** 0 Matin, 1 Journée, 2 Soir, 3 Nuit. */
  intervalle: number;
  nomIntervalle: (typeof INTERVALLES)[number];
  /** Période dans l'intervalle, de 0 à 23. */
  periode: number;
  /** Heure (0 à 23) et minutes (0, 15, 30, 45). */
  heure: number;
  minute: number;
}

export function momentDe(horloge: number): Moment {
  const p = Math.max(0, Math.floor(horloge));
  const dansJour = p % PERIODES_PAR_JOUR;
  const intervalle = Math.floor(dansJour / PERIODES_PAR_INTERVALLE);
  const minutes = HEURE_DEBUT * 60 + dansJour * 15;
  return {
    jour: Math.floor(p / PERIODES_PAR_JOUR) + 1,
    intervalle,
    nomIntervalle: INTERVALLES[intervalle],
    periode: dansJour % PERIODES_PAR_INTERVALLE,
    heure: Math.floor(minutes / 60) % 24,
    minute: minutes % 60,
  };
}

/** « 19 h 30 », « 6 h 00 ». */
export function texteHeure(m: Moment): string {
  return `${m.heure} h ${String(m.minute).padStart(2, "0")}`;
}

/** Heures couvertes par un intervalle : « 18 h – 24 h ». */
export function plageIntervalle(intervalle: number): string {
  const debut = (HEURE_DEBUT + intervalle * 6) % 24;
  const fin = debut + 6;
  return `${debut} h – ${fin} h`;
}

/** Heure en nombre décimal (19,5 pour 19 h 30) : sert au dessin du ciel. */
export function heureDecimale(m: Moment): number {
  return m.heure + m.minute / 60;
}

export type ActionHorloge = "periode" | "intervalle" | "matin";

/** Météo choisie par le MJ : change seulement le dessin du ciel. */
export const METEOS = [
  { id: "degage", nom: "Dégagé" },
  { id: "nuageux", nom: "Nuageux" },
  { id: "pluvieux", nom: "Pluvieux" },
  { id: "neigeux", nom: "Neigeux" },
] as const;

export type Meteo = (typeof METEOS)[number]["id"];

/** Météo lue en base ou reçue du navigateur ; une valeur inconnue est refusée. */
export function lireMeteo(valeur: unknown): Meteo {
  const m = METEOS.find((x) => x.id === valeur);
  if (!m) throw new ErreurHorloge("Météo inconnue.");
  return m.id;
}

/** Horloge envoyée à tous : sa valeur et la météo. */
export interface EtatHorloge {
  valeur: number;
  meteo: Meteo;
}

export class ErreurHorloge extends Error {}

/**
 * Nouvelle valeur de l'horloge. « periode » et « intervalle » avancent (sens 1) ou reculent
 * (sens −1, correction) de 15 minutes ou de 6 heures ; « matin » va au début du Matin suivant.
 * On ne recule jamais avant le jour 1 à 6 h 00.
 */
export function avancerHorloge(horloge: number, action: ActionHorloge, sens: number = 1): number {
  if (sens !== 1 && sens !== -1) throw new ErreurHorloge("Sens inconnu.");
  let suivante: number;
  if (action === "periode") suivante = horloge + sens;
  else if (action === "intervalle") suivante = horloge + sens * PERIODES_PAR_INTERVALLE;
  else if (action === "matin") {
    if (sens !== 1) throw new ErreurHorloge("On ne revient pas au matin précédent : recule plutôt d'un intervalle.");
    suivante = (Math.floor(horloge / PERIODES_PAR_JOUR) + 1) * PERIODES_PAR_JOUR;
  } else throw new ErreurHorloge("Action inconnue.");
  if (suivante > HORLOGE_MAX) throw new ErreurHorloge("L'horloge ne va pas plus loin.");
  return Math.max(0, suivante);
}

/** Libellé du journal quand un nouvel intervalle commence : « Soir du jour 3 ». */
export function libelleIntervalle(m: Moment): string {
  return `${m.nomIntervalle} du jour ${m.jour}`;
}

/** Vrai si l'horloge est entrée dans un nouvel intervalle en avançant. */
export function nouvelIntervalle(avant: number, apres: number): boolean {
  return apres > avant && Math.floor(apres / PERIODES_PAR_INTERVALLE) !== Math.floor(avant / PERIODES_PAR_INTERVALLE);
}
