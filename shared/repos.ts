// Repos (règles de Dragonbane, « Guérison et repos ») : round de repos (1D6 PV), période de repos
// (1D6 PS, 2D6 si quelqu'un d'autre a réussi un jet de SOINS ; 1D6 PV ; un état), intervalle de
// repos (tout : PS, PV, états). Round et période : une seule fois par intervalle de l'horloge du
// jour (le MJ peut passer outre). Les dés sont tirés par le serveur et passés ici.

import { familleDe, psMax, pvMax, type Fiche } from "./fiche.ts";
import { ETATS, type IdEtat } from "./jets.ts";

export type SorteRepos = "round" | "periode" | "intervalle";

export const NOMS_REPOS: Record<SorteRepos, string> = {
  round: "Round de repos",
  periode: "Période de repos",
  intervalle: "Intervalle de repos",
};

export interface OptionsRepos {
  /** Période : quelqu'un d'autre s'occupe du personnage et a réussi un jet de SOINS (2D6 PS). */
  soigne?: boolean;
  /** Période : méditation profonde d'un elfe (capacité innée) : +1D6 PS, +1D6 PV, un état de plus. */
  meditation?: boolean;
  /** Période : états dont on récupère (un, deux avec la méditation). */
  etats?: IdEtat[];
}

/** Points rendus : dés lancés, valeur avant et après (le maximum n'est jamais dépassé). */
export interface GainRepos {
  des: number[];
  avant: number;
  apres: number;
}

/** Ligne du journal d'un repos. */
export interface ResultatRepos {
  type: "repos";
  sorte: SorteRepos;
  ps: GainRepos | null;
  pv: GainRepos | null;
  /** États dont le personnage a récupéré. */
  etats: IdEtat[];
  soigne: boolean;
  meditation: boolean;
  /** Le MJ a passé outre la limite d'une fois par intervalle. */
  horsLimite: boolean;
  /** Intervalle : PS temporaires qui prennent fin. */
  temporaires?: number;
}

export class ErreurRepos extends Error {}

/** Le personnage peut-il méditer pendant une période de repos (elfe) ? */
export const peutMediter = (f: Pick<Fiche, "famille">): boolean => familleDe(f.famille)?.id === "elfe";

/** Repos déjà pris pendant cet intervalle de l'horloge (round ou période) ? */
export function dejaPris(f: Pick<Fiche, "reposRound" | "reposPeriode">, sorte: SorteRepos, intervalle: number): boolean {
  if (sorte === "round") return f.reposRound === intervalle;
  if (sorte === "periode") return f.reposPeriode === intervalle;
  return false;
}

/**
 * Applique un repos à une fiche.
 * @param intervalle numéro de l'intervalle en cours (horloge du jour ÷ 24).
 * @param d6 lance un D6 (le serveur passe son tirage).
 * @param mj le MJ peut passer outre la limite d'une fois par intervalle.
 */
export function prendreRepos(
  avant: Fiche,
  sorte: SorteRepos,
  options: OptionsRepos,
  intervalle: number,
  d6: () => number,
  mj: boolean,
): { fiche: Fiche; resultat: ResultatRepos } {
  if (!(sorte in NOMS_REPOS)) throw new ErreurRepos("Repos inconnu.");
  if (avant.decede) throw new ErreurRepos("Ce personnage est mort.");
  if (avant.psActuels === 0) throw new ErreurRepos("À 0 PS, il faut d'abord être sauvé (jets contre la mort, Soins).");
  const horsLimite = dejaPris(avant, sorte, intervalle);
  if (horsLimite && !mj) {
    throw new ErreurRepos(
      `${NOMS_REPOS[sorte]} déjà pris pendant cet intervalle : une seule fois par intervalle (le MJ fait avancer l'horloge, ou passe outre).`,
    );
  }
  const f: Fiche = structuredClone(avant);
  const lancer = (n: number) => Array.from({ length: n }, () => d6());
  const gagner = (actuel: number, max: number, des: number[]): GainRepos => ({
    des,
    avant: actuel,
    apres: Math.min(max, actuel + des.reduce((a, b) => a + b, 0)),
  });
  let ps: GainRepos | null = null;
  let pv: GainRepos | null = null;
  let etats: IdEtat[] = [];
  let temporaires = 0;
  const soigne = sorte === "periode" && options.soigne === true;
  const meditation = sorte === "periode" && options.meditation === true;

  if (sorte === "round") {
    pv = gagner(f.pvActuels, pvMax(f), lancer(1));
    f.reposRound = intervalle;
  } else if (sorte === "periode") {
    if (meditation && !peutMediter(f)) throw new ErreurRepos("Seul un elfe peut méditer pendant son repos.");
    const voulus = [...new Set(options.etats ?? [])];
    if (voulus.some((e) => !ETATS.some((x) => x.id === e))) throw new ErreurRepos("État inconnu.");
    if (voulus.some((e) => !f.etats.includes(e))) throw new ErreurRepos("On ne récupère que d'un état subi.");
    const permis = meditation ? 2 : 1;
    if (voulus.length > permis) {
      throw new ErreurRepos(meditation ? "Deux états au plus avec la méditation." : "Un seul état par période de repos.");
    }
    ps = gagner(f.psActuels, psMax(f), lancer((soigne ? 2 : 1) + (meditation ? 1 : 0)));
    pv = gagner(f.pvActuels, pvMax(f), lancer(meditation ? 2 : 1));
    etats = voulus;
    f.reposPeriode = intervalle;
  } else {
    ps = { des: [], avant: f.psActuels, apres: psMax(f) };
    pv = { des: [], avant: f.pvActuels, apres: pvMax(f) };
    etats = [...f.etats];
    temporaires = f.psTemporaires;
    f.psTemporaires = 0;
  }
  if (ps) f.psActuels = ps.apres;
  if (pv) f.pvActuels = pv.apres;
  f.etats = f.etats.filter((e) => !etats.includes(e));
  return { fiche: f, resultat: { type: "repos", sorte, ps, pv, etats, soigne, meditation, horsLimite, ...(temporaires > 0 ? { temporaires } : {}) } };
}
