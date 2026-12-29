// Combat : initiative par cartes, ordre des tours, attendre, réactions, déplacement du round.
// Partagé entre le serveur (qui décide et tire les cartes) et l'interface (qui affiche).
//
// Règles du livre (chapitre 4) :
// - 10 cartes d'initiative numérotées de 1 à 10, tirées au hasard au début de chaque round ;
//   le n° 1 agit en premier. Un groupe de PNJ peut partager une carte ; un monstre peut en avoir plusieurs.
// - Surprise : au premier round, les attaquants qui surprennent choisissent leur carte.
// - Attendre (règle optionnelle) : à son tour, échanger sa carte avec celle d'un participant qui
//   agit plus tard, s'il n'a pas encore agi ni attendu.
// - Une réaction (parer, esquiver) compte comme l'action du round : la carte est retournée et
//   le déplacement du round est perdu.
// - Déplacement : jusqu'à sa valeur de déplacement par round, doublée par l'action Course.

import { distanceCases, METRES_PAR_CASE, type Case } from "./carte.ts";

/** Étape du chemin d'un pion ; `parJoueur` : ce déplacement a été fait par le joueur lui-même. */
export interface EtapeTrace extends Case {
  parJoueur?: boolean;
}

export const NB_CARTES = 10;
export const CARTES_MAX_PAR_COMBATTANT = 5;
export const NOM_COMBATTANT_MAX = 30;

export interface Combattant {
  id: string;
  type: "pj" | "pnj";
  /** Personnage joueur : son joueur (nom tiré de la fiche). */
  joueurId: number | null;
  /** PNJ ajouté depuis un pion de la scène (pour le mettre en évidence sur la carte). */
  pionId: string | null;
  /** Nom d'un PNJ ou d'un groupe de PNJ. */
  nom: string;
  /** Nombre de cartes tirées par round (plusieurs pour certains monstres). */
  nbCartes: number;
  /** Points de santé d'un PNJ, suivis par le MJ (jamais envoyés aux joueurs). */
  ps: { actuels: number; max: number } | null;
  /** Attaquant qui surprend : choisit sa carte au premier round. */
  surprise: boolean;
  /** PNJ de la bibliothèque : sa fiche. */
  pnjId?: string | null;
  /**
   * Groupe de suppôts sur une seule carte d'initiative : tous ses pions (le premier est `pionId`).
   * Absent pour un participant seul.
   */
  pionIds?: string[];
  /** Arrivé en plein round : sans carte, il attend le prochain tirage. */
  renfort?: boolean;
}

/** Les pions d'un participant (aucun, le sien, ou ceux de son groupe). */
export function pionsDuCombattant(x: Pick<Combattant, "pionId" | "pionIds">): string[] {
  return x.pionIds && x.pionIds.length > 0 ? x.pionIds : x.pionId ? [x.pionId] : [];
}

export interface CarteTiree {
  valeur: number;
  combattantId: string;
  /** Carte retournée : le tour est joué (ou une réaction a été faite). */
  jouee: boolean;
  /** Carte obtenue en attendant : on ne peut plus l'échanger. */
  attendue: boolean;
}

export interface MouvementRound {
  /** Mètres parcourus pendant le round (déplacements faits par le joueur). */
  parcouru: number;
  /** Action Course : déplacement doublé. */
  course: boolean;
  /** Réaction faite : plus de déplacement ce round. */
  reaction: boolean;
}

export type PhaseCombat = "preparation" | "surprise" | "round";

export interface Combat {
  /** Identifiant de ce combat, noté sur ses jets (absent : combat commencé avant cette version). */
  id?: string;
  phase: PhaseCombat;
  /** 0 pendant la préparation, puis 1, 2… */
  round: number;
  combattants: Combattant[];
  cartes: CarteTiree[];
  /** Cartes choisies par les attaquants qui surprennent (phase « surprise »). */
  choixSurprise: Record<string, number[]>;
  mouvements: Record<string, MouvementRound>;
  /** Chemin de chaque pion pendant le round (identifiant du pion → cases successives). */
  traces: Record<string, EtapeTrace[]>;
  /**
   * Capacité héroïque Vétéran : participants qui gardent leur carte au prochain tirage
   * (au lieu d'en tirer une nouvelle). Coût : 1 PV, retiré au moment du tirage.
   */
  gardes?: string[];
}

export class ErreurCombat extends Error {}

/** Marque des jets d'un combat commencé avant que les combats aient un identifiant. */
const COMBAT_SANS_ID = "combat";

export const idCombat = (c: Combat): string => c.id ?? COMBAT_SANS_ID;

/** Lignes du journal sans rapport avec un combat, même lancées pendant. */
const HORS_COMBAT: ReadonlySet<string> = new Set(["presentation", "horloge", "voyage", "tresor"]);

/**
 * Vrai si une ligne du journal appartient au combat en cours : jet d'un de ses personnages joueurs,
 * d'un PNJ qui y participe, ou du MJ sans pion précis (l'outil ne peut pas savoir pour qui).
 */
export function jetDuCombat(c: Combat, jet: { type: string; joueurId: number | null; pionId: string | null }): boolean {
  if (HORS_COMBAT.has(jet.type)) return false;
  if (jet.joueurId !== null) return c.combattants.some((x) => x.type === "pj" && x.joueurId === jet.joueurId);
  return jet.pionId === null || c.combattants.some((x) => pionsDuCombattant(x).includes(jet.pionId!));
}

export function combatVide(): Combat {
  return { phase: "preparation", round: 0, combattants: [], cartes: [], choixSurprise: {}, mouvements: {}, traces: {}, gardes: [] };
}

/** Cartes du prochain tirage ; `sansCarte` : participants morts, qui n'en tirent pas. */
export function cartesNecessaires(c: Combat, sansCarte: ReadonlySet<string> = new Set()): number {
  return c.combattants.reduce((n, x) => n + (sansCarte.has(x.id) ? 0 : x.nbCartes), 0);
}

/** Carte dont c'est le tour : la plus petite carte pas encore retournée (null si le round est fini). */
export function carteCourante(c: Combat): CarteTiree | null {
  if (c.phase !== "round") return null;
  const restantes = c.cartes.filter((x) => !x.jouee).sort((a, b) => a.valeur - b.valeur);
  return restantes[0] ?? null;
}

/** Vrai si c'est le tour du personnage de ce joueur. */
export function estSonTour(c: Combat | null, joueurId: number): boolean {
  if (!c) return false;
  const courante = carteCourante(c);
  const x = courante ? c.combattants.find((y) => y.id === courante.combattantId) : undefined;
  return x?.type === "pj" && x.joueurId === joueurId;
}

export function cartesDe(c: Combat, combattantId: string): CarteTiree[] {
  return c.cartes.filter((x) => x.combattantId === combattantId).sort((a, b) => a.valeur - b.valeur);
}

/** Mélange au hasard (Fisher-Yates) ; le tirage est remplaçable dans les tests. */
function melanger<T>(liste: T[], hasard: (n: number) => number): T[] {
  const copie = [...liste];
  for (let i = copie.length - 1; i > 0; i--) {
    const j = hasard(i + 1);
    [copie[i], copie[j]] = [copie[j], copie[i]];
  }
  return copie;
}

const mouvementsVides = (c: Combat): Record<string, MouvementRound> =>
  Object.fromEntries(
    c.combattants.filter((x) => x.type === "pj").map((x) => [x.id, { parcouru: 0, course: false, reaction: false }]),
  );

/**
 * Tire l'initiative pour un nouveau round. Les cartes déjà choisies (surprise) sont gardées ;
 * les autres participants reçoivent des cartes au hasard parmi celles qui restent.
 * `hasard(n)` renvoie un entier entre 0 et n − 1. `sansCarte` : participants morts, toujours dans
 * le combat mais sans carte. Les renforts arrivés pendant le round précédent entrent dans l'ordre.
 */
export function tirerInitiative(
  c: Combat,
  hasard: (n: number) => number,
  choisies: Record<string, number[]> = {},
  sansCarte: ReadonlySet<string> = new Set(),
): Combat {
  if (c.combattants.length === 0) throw new ErreurCombat("Ajoute d'abord des participants au combat.");
  const total = cartesNecessaires(c, sansCarte);
  if (total === 0) throw new ErreurCombat("Plus personne n'est en état de combattre.");
  if (total > NB_CARTES) {
    throw new ErreurCombat(
      `Il faut ${total} cartes, mais le paquet n'en compte que ${NB_CARTES} : regroupe des PNJ (une carte pour un groupe).`,
    );
  }
  const prises = new Set(Object.values(choisies).flat());
  let paquet = melanger(
    Array.from({ length: NB_CARTES }, (_, i) => i + 1).filter((v) => !prises.has(v)),
    hasard,
  );
  const cartes: CarteTiree[] = [];
  for (const x of c.combattants) {
    if (sansCarte.has(x.id)) continue;
    const deja = choisies[x.id] ?? [];
    for (const valeur of deja) cartes.push({ valeur, combattantId: x.id, jouee: false, attendue: false });
    const manque = x.nbCartes - deja.length;
    for (const valeur of paquet.slice(0, manque)) cartes.push({ valeur, combattantId: x.id, jouee: false, attendue: false });
    paquet = paquet.slice(manque);
  }
  return {
    ...c,
    combattants: c.combattants.map(({ renfort: _renfort, ...x }) => x),
    phase: "round",
    round: c.round + 1,
    cartes: cartes.sort((a, b) => a.valeur - b.valeur),
    choixSurprise: {},
    mouvements: mouvementsVides(c),
    traces: {},
    gardes: [],
  };
}

/**
 * Vétéran : peut-on garder sa carte au prochain tirage ? Seulement pendant un round, avec une
 * seule carte par round (pas un monstre à plusieurs cartes). Renvoie la carte gardée, ou une erreur.
 */
export function carteGardable(c: Combat, combattantId: string): number {
  if (c.phase !== "round") throw new ErreurCombat("On ne garde sa carte qu'à la fin d'un round, avant le tirage suivant.");
  const x = c.combattants.find((y) => y.id === combattantId);
  if (!x) throw new ErreurCombat("Ce participant n'est plus dans le combat.");
  const siennes = cartesDe(c, combattantId);
  if (x.nbCartes !== 1 || siennes.length !== 1) {
    throw new ErreurCombat("Seul un participant avec une seule carte peut la garder.");
  }
  return siennes[0].valeur;
}

/** Vétéran : garder (ou ne plus garder) sa carte au prochain tirage. */
export function garderCarte(c: Combat, combattantId: string, garder: boolean): Combat {
  const autres = (c.gardes ?? []).filter((id) => id !== combattantId);
  if (!garder) return { ...c, gardes: autres };
  carteGardable(c, combattantId);
  return { ...c, gardes: [...autres, combattantId] };
}

/** Ajoute des participants ; en plein round, ce sont des renforts : pas de carte avant le prochain tirage. */
export function ajouterCombattants(c: Combat, nouveaux: Combattant[]): Combat {
  const arrives = c.phase === "round" ? nouveaux.map((x) => ({ ...x, renfort: true })) : nouveaux;
  return { ...c, combattants: [...c.combattants, ...arrives] };
}

/** Retire un participant, avec ses cartes. */
export function retirerCombattant(c: Combat, id: string): Combat {
  if (!c.combattants.some((x) => x.id === id)) throw new ErreurCombat("Ce participant n'est plus dans le combat.");
  return {
    ...c,
    combattants: c.combattants.filter((x) => x.id !== id),
    cartes: c.cartes.filter((x) => x.combattantId !== id),
    gardes: (c.gardes ?? []).filter((x) => x !== id),
  };
}

/**
 * Retire un pion du combat. Dans un groupe, les autres gardent la carte : `nommer` donne le
 * nouveau nom du groupe (ou celui du dernier pion, qui redevient seul).
 */
export function retirerPion(c: Combat, pionId: string, nommer: (restants: string[]) => string): Combat {
  const x = c.combattants.find((y) => pionsDuCombattant(y).includes(pionId));
  if (!x) throw new ErreurCombat("Ce pion n'est pas dans le combat.");
  const restants = pionsDuCombattant(x).filter((p) => p !== pionId);
  if (restants.length === 0) return retirerCombattant(c, x.id);
  const reste: Combattant = { ...x, nom: nommer(restants), pionId: restants[0], pionIds: restants.length > 1 ? restants : undefined };
  return { ...c, combattants: c.combattants.map((y) => (y.id === x.id ? reste : y)) };
}

/** Cartes gardées (Vétéran) pour le tirage : participant → [sa carte du round qui s'achève]. */
export function cartesGardees(c: Combat, retenus: string[]): Record<string, number[]> {
  const choisies: Record<string, number[]> = {};
  for (const id of retenus) {
    try {
      choisies[id] = [carteGardable(c, id)];
    } catch {
      // Plus possible (participant retiré, nombre de cartes changé) : il tire normalement.
    }
  }
  return choisies;
}

/** Attaquants qui surprennent et n'ont pas encore choisi toutes leurs cartes. */
export function surpriseEnAttente(c: Combat): Combattant[] {
  return c.combattants.filter((x) => x.surprise && (c.choixSurprise[x.id]?.length ?? 0) < x.nbCartes);
}

/** Un attaquant qui surprend choisit une carte (phase « surprise »). */
export function choisirCarteSurprise(c: Combat, combattantId: string, valeur: number): Combat {
  if (c.phase !== "surprise") throw new ErreurCombat("Ce n'est pas le moment de choisir une carte.");
  const x = c.combattants.find((y) => y.id === combattantId);
  if (!x?.surprise) throw new ErreurCombat("Seuls les attaquants qui surprennent choisissent leur carte.");
  if (!Number.isInteger(valeur) || valeur < 1 || valeur > NB_CARTES) throw new ErreurCombat("Carte invalide.");
  if (Object.values(c.choixSurprise).flat().includes(valeur)) throw new ErreurCombat(`La carte ${valeur} est déjà prise.`);
  const deja = c.choixSurprise[x.id] ?? [];
  if (deja.length >= x.nbCartes) throw new ErreurCombat("Toutes ses cartes sont déjà choisies.");
  return { ...c, choixSurprise: { ...c.choixSurprise, [x.id]: [...deja, valeur] } };
}

/** Retourne une carte (tour joué) ; ou la remet face visible (correction du MJ). */
export function retournerCarte(c: Combat, valeur: number, jouee = true): Combat {
  if (c.phase !== "round") throw new ErreurCombat("Aucun round en cours.");
  if (!c.cartes.some((x) => x.valeur === valeur)) throw new ErreurCombat("Cette carte n'est pas en jeu.");
  return { ...c, cartes: c.cartes.map((x) => (x.valeur === valeur ? { ...x, jouee } : x)) };
}

/** Cartes avec lesquelles celui dont c'est le tour peut échanger la sienne (attendre). */
export function cartesPourAttendre(c: Combat): CarteTiree[] {
  const courante = carteCourante(c);
  if (!courante) return [];
  return c.cartes.filter(
    (x) => x.valeur > courante.valeur && !x.jouee && !x.attendue && x.combattantId !== courante.combattantId,
  );
}

/**
 * Attendre : celui dont c'est le tour échange sa carte avec une carte plus tardive.
 * L'autre participant prend sa place et agit maintenant.
 */
export function attendre(c: Combat, valeurVisee: number): Combat {
  const courante = carteCourante(c);
  if (!courante) throw new ErreurCombat("Aucun tour en cours.");
  const visee = cartesPourAttendre(c).find((x) => x.valeur === valeurVisee);
  if (!visee) {
    throw new ErreurCombat("Impossible d'échanger avec cette carte (déjà jouée, déjà échangée, ou plus tôt dans l'ordre).");
  }
  return {
    ...c,
    cartes: c.cartes.map((x) => {
      if (x.valeur === courante.valeur) return { ...x, combattantId: visee.combattantId };
      if (x.valeur === visee.valeur) return { ...x, combattantId: courante.combattantId, attendue: true };
      return x;
    }),
  };
}

/**
 * Réaction d'un personnage joueur (parer, esquiver) : sa carte est retournée s'il n'a pas encore
 * joué, et il perd son déplacement pour le round.
 */
export function reagir(c: Combat, combattantId: string): Combat {
  if (c.phase !== "round") throw new ErreurCombat("Aucun round en cours.");
  const carte = cartesDe(c, combattantId).find((x) => !x.jouee);
  if (!carte) throw new ErreurCombat("Action déjà utilisée ce round : pas de réaction possible.");
  const m = c.mouvements[combattantId];
  return {
    ...c,
    cartes: c.cartes.map((x) => (x.valeur === carte.valeur ? { ...x, jouee: true } : x)),
    mouvements: m ? { ...c.mouvements, [combattantId]: { ...m, reaction: true } } : c.mouvements,
  };
}

/** Déplacement restant ce round, en mètres (null si inconnu). */
export function deplacementRestant(m: MouvementRound | undefined, deplacement: number | null): number | null {
  if (!m || deplacement === null) return null;
  if (m.reaction) return 0;
  return Math.max(0, deplacement * (m.course ? 2 : 1) - m.parcouru);
}

/** Déplacement total du round (doublé par la Course), en mètres. */
export function deplacementDuRound(m: MouvementRound | undefined, deplacement: number | null): number | null {
  if (!m || deplacement === null) return null;
  return deplacement * (m.course ? 2 : 1);
}

/** Ajoute un déplacement au chemin d'un pion pendant le round. */
export function ajouterATrace(c: Combat, pionId: string, de: Case, a: Case, parJoueur = false): Combat {
  const avant = c.traces[pionId] ?? [{ col: de.col, lig: de.lig }];
  return { ...c, traces: { ...c.traces, [pionId]: [...avant, { col: a.col, lig: a.lig, parJoueur }] } };
}

/** Morceau de chemin à dessiner, en cases (les extrémités peuvent tomber entre deux cases). */
export interface MorceauTrace {
  de: { col: number; lig: number };
  a: { col: number; lig: number };
  /** Au-delà du déplacement autorisé du round. */
  depasse: boolean;
}

/**
 * Découpe le chemin d'un pion en morceaux « dans la limite » et « au-delà ».
 * Seuls les déplacements faits par le joueur consomment son déplacement du round ;
 * un déplacement qui franchit la limite est coupé pile à la limite.
 * `limiteMetres` null : pas de limite (PNJ, ou déplacement inconnu).
 */
export function decouperTrace(points: EtapeTrace[], limiteMetres: number | null): {
  morceaux: MorceauTrace[];
  metres: number;
  depassement: number;
} {
  const morceaux: MorceauTrace[] = [];
  const limite = limiteMetres === null ? Infinity : limiteMetres / METRES_PAR_CASE;
  let utilise = 0;
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const de = points[i - 1];
    const a = points[i];
    const cases = distanceCases(de, a);
    total += cases;
    if (!a.parJoueur || cases === 0) {
      morceaux.push({ de, a, depasse: false });
      continue;
    }
    const reste = limite - utilise;
    utilise += cases;
    if (reste >= cases) {
      morceaux.push({ de, a, depasse: false });
    } else if (reste <= 0) {
      morceaux.push({ de, a, depasse: true });
    } else {
      const t = reste / cases;
      const milieu = { col: de.col + (a.col - de.col) * t, lig: de.lig + (a.lig - de.lig) * t };
      morceaux.push({ de, a: milieu, depasse: false }, { de: milieu, a, depasse: true });
    }
  }
  return {
    morceaux,
    metres: total * METRES_PAR_CASE,
    depassement: Math.max(0, utilise - limite) * METRES_PAR_CASE,
  };
}

/**
 * Groupe en un seul participant les suppôts d'une même fiche (une carte pour tout le groupe), ou
 * l'inverse. Seulement entre deux tirages : en préparation, ou une fois toutes les cartes jouées.
 */
function verifierEntreDeuxTirages(c: Combat): void {
  if (c.phase === "surprise" || (c.phase === "round" && carteCourante(c))) {
    throw new ErreurCombat("On groupe ou sépare avant un tirage : en préparation, ou une fois toutes les cartes jouées.");
  }
}

/** `parmi` : des renforts à grouper entre eux (sans carte, donc possible en plein round). */
export function grouperSuppots(c: Combat, pnjId: string, nomGroupe: string, parmi?: ReadonlySet<string>): Combat {
  if (!parmi) verifierEntreDeuxTirages(c);
  const membres = c.combattants.filter(
    (x) => x.type === "pnj" && x.pnjId === pnjId && pionsDuCombattant(x).length > 0 && (!parmi || parmi.has(x.id)),
  );
  if (membres.length < 2) throw new ErreurCombat("Il faut au moins deux participants de cette fiche pour les grouper.");
  const [chef, ...autres] = membres;
  const partis = new Set(autres.map((x) => x.id));
  const pionIds = membres.flatMap(pionsDuCombattant);
  const groupe: Combattant = { ...chef, nom: nomGroupe, pionId: pionIds[0], pionIds, nbCartes: 1, ps: null, surprise: membres.some((x) => x.surprise) };
  return {
    ...c,
    combattants: c.combattants.filter((x) => !partis.has(x.id)).map((x) => (x.id === chef.id ? groupe : x)),
    cartes: c.cartes.filter((x) => !partis.has(x.combattantId)),
    gardes: (c.gardes ?? []).filter((id) => !partis.has(id)),
  };
}

/** Sépare un groupe : chaque pion redevient un participant avec sa propre carte (au prochain tirage). */
export function separerGroupe(c: Combat, id: string, nomDuPion: (pionId: string) => string, nouvelId: () => string): Combat {
  verifierEntreDeuxTirages(c);
  const groupe = c.combattants.find((x) => x.id === id);
  if (!groupe || pionsDuCombattant(groupe).length < 2) throw new ErreurCombat("Ce participant n'est pas un groupe.");
  const [premier, ...autres] = pionsDuCombattant(groupe);
  const seul = (pionId: string, idSeul: string): Combattant => ({
    ...groupe,
    id: idSeul,
    nom: nomDuPion(pionId),
    pionId,
    pionIds: undefined,
    nbCartes: 1,
  });
  const i = c.combattants.indexOf(groupe);
  return {
    ...c,
    combattants: [
      ...c.combattants.slice(0, i),
      seul(premier, groupe.id),
      ...autres.map((p) => seul(p, nouvelId())),
      ...c.combattants.slice(i + 1),
    ],
  };
}

/**
 * Version pour les joueurs : sans les PS des PNJ ; les PNJ cachés deviennent « ??? »,
 * et le chemin d'un pion caché n'est pas envoyé. Un PNJ caché sans carte pendant un round (renfort
 * en attente, mort) n'est pas envoyé du tout : rien ne doit annoncer son arrivée.
 */
export function vueCombatJoueurs(c: Combat | null, pionsCaches: Set<string>): Combat | null {
  if (!c) return null;
  const enAttente = (x: Combattant) => c.phase === "round" && !c.cartes.some((y) => y.combattantId === x.id);
  const cache = (x: Combattant) => {
    const pions = pionsDuCombattant(x);
    return pions.length > 0 && pions.every((p) => pionsCaches.has(p));
  };
  return {
    ...c,
    traces: Object.fromEntries(Object.entries(c.traces).filter(([pionId]) => !pionsCaches.has(pionId))),
    combattants: c.combattants.filter((x) => !(enAttente(x) && cache(x))).map((x) => {
      const visibles = pionsDuCombattant(x).filter((p) => !pionsCaches.has(p));
      // Un PNJ caché : ni son nom, ni le lien vers son pion (ni sa fiche).
      return {
        ...x,
        ps: null,
        pnjId: null,
        nom: cache(x) ? "???" : x.nom,
        pionId: visibles[0] ?? null,
        pionIds: x.pionIds ? visibles : undefined,
      };
    }),
  };
}
