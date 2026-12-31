// Jets de dés : définitions partagées entre le serveur et l'interface.
// Les tirages eux-mêmes sont toujours faits par le serveur.

import type { Affaiblissement } from "./affaibli.ts";
import type { Cadrage } from "./cadrage.ts";
import type { Destinataire, PolicePresentation } from "./presentations.ts";
import type { ResultatFortune } from "./objets.ts";
import { estASoi, type Acteur } from "./personnages.ts";
import type { ResultatTresor } from "./cartes.ts";
import type { CleTable, ResultatTable } from "./tables.ts";
import type { ResultatRepos } from "./repos.ts";
import type { ActionVoyage, ResultatVoyage } from "./voyage.ts";
import { sansDegats, type ChoixCritique, type IdManoeuvre } from "./manoeuvres.ts";

/** Les six états de Dragonbane, chacun lié à une caractéristique. */
export const ETATS = [
  { id: "epuise", nom: "Épuisé", feminin: "Épuisée", carac: "FOR" },
  { id: "malade", nom: "Malade", feminin: "Malade", carac: "CON" },
  { id: "etourdi", nom: "Étourdi", feminin: "Étourdie", carac: "AGI" },
  { id: "furieux", nom: "Furieux", feminin: "Furieuse", carac: "INT" },
  { id: "effraye", nom: "Effrayé", feminin: "Effrayée", carac: "VOL" },
  { id: "decourage", nom: "Découragé", feminin: "Découragée", carac: "CHA" },
] as const;

/** Nom d'un état accordé au personnage (féminin : voir estFeminin dans fiche.ts). */
export function nomEtat(etat: (typeof ETATS)[number], feminin: boolean): string {
  return feminin ? etat.feminin : etat.nom;
}

export type IdEtat = (typeof ETATS)[number]["id"];

export const VALEUR_MIN = 1;
export const VALEUR_MAX = 20;
/** Nombre maximal de faveurs (ou de fléaux) sur un même jet. */
export const BONUS_MAX = 5;
export const LIBELLE_MAX = 40;
export const FORMULE_MAX = 40;

/** Sort lancé depuis la fiche (jet sur l'école). */
export interface SortDuJet {
  nom: string;
  /** École de la fiche utilisée (pour le marqueur de progression), null pour un tour. */
  ecole: string | null;
  /** Niveau de puissance (null : sort sans niveau, ou tour). */
  niveau: number | null;
  /** PV dépensés (même si le sort échoue). */
  pv: number;
  effet: "degats" | "soins" | null;
  /** Dés de l'effet au niveau lancé. */
  formule: string | null;
  /** Armure métallique portée au moment du sort (le métal empêche la magie : le MJ juge). */
  metal: boolean;
  /** Sort non préparé, lancé depuis le grimoire (temps d'incantation doublé). */
  grimoire: boolean;
  /** Dragon : effet choisi (« pv » : PV rendus ; « double » : dégâts ou soins doublés). */
  choixDragon: "pv" | "double" | null;
  /** Dégâts ou soins du sort déjà lancés. */
  effetLance: boolean;
}

/** Tour de magie : réussit d'office et coûte 1 PV (pas de jet). */
export interface ResultatTour {
  type: "tour";
  nom: string;
  pv: number;
  /** Armure métallique portée (le MJ juge). */
  metal: boolean;
}

/** Résultat d'un jet de compétence ou de caractéristique (1D20 sous la valeur). */
export interface ResultatCompetence {
  type: "competence";
  valeur: number;
  faveurs: number;
  fleaux: number;
  /** Tous les D20 lancés. */
  des: number[];
  /** Position, dans `des`, du dé retenu. */
  indexGarde: number;
  garde: number;
  reussi: boolean;
  /** 1 naturel : « tomber sur un dragon ». */
  dragon: boolean;
  /** 20 naturel : « tomber sur un démon ». */
  demon: boolean;
  /** Jet lancé depuis la fiche : état qui a ajouté un fléau (compté dans `fleaux`). */
  fleauEtat?: IdEtat | null;
  /** Jet lancé depuis la fiche : armure ou heaume portés qui ont ajouté un fléau chacun. */
  fleauxEquipement?: string[];
  /** Jet contre la mort (contre la CON, à 0 PS) : on ne peut pas forcer la chance ; compte après ce jet. */
  contreLaMort?: { reussites: number; echecs: number; issue: "sauve" | "mort" | null; psRendus: number | null } | null;
  /** Attaque ou parade lancée depuis une arme de la fiche. */
  arme?: ArmeDuJet | null;
  /** Sort lancé depuis la fiche. */
  sort?: SortDuJet | null;
  /** Table déjà lancée depuis ce jet (incident, terreur) : le bouton ne sert qu'une fois. */
  tableLancee?: CleTable | null;
  /** Jet d'un PNJ lancé depuis son pion : le pion (pour poser l'effet d'une attaque spéciale). */
  pionId?: string | null;
  /** Jet d'un PNJ depuis sa fiche : son nom (camp affiché dans une opposition). */
  pnjNom?: string | null;
  /** Jet lancé par le gestionnaire de voyage (éclaireur, camp, froid, chasse…). */
  voyage?: ActionVoyage | null;
  /** Froid raté : PS et PV perdus (rendus si la chance forcée réussit). */
  perteVoyage?: { ps: number; pv: number; temporaires?: number } | null;
  /** Pêche, glanage : rations à lancer sur une réussite (aussi après la chance forcée). */
  rationsVoyage?: string | null;
}

/** L'arme d'une attaque ou d'une parade lancée depuis la fiche, de quoi lancer ensuite ses dégâts. */
export interface ArmeDuJet {
  action: "attaque" | "parade";
  nom: string;
  /** Compétence de l'arme (pour le marqueur de progression). */
  competence: string;
  /** Dés de l'arme, par exemple « 2D6 » ou « 1D8+1 ». */
  degats: string;
  /** Bonus aux dégâts (FOR ou AGI selon la compétence), s'il y en a un. */
  bonus: string | null;
  /** Les dégâts de cette attaque ont déjà été lancés. */
  degatsLances: boolean;
  /** Attaque spéciale (renverser, désarmer…), sinon absente. */
  manoeuvre?: IdManoeuvre | null;
  /** Dégâts ajoutés (cible à terre : 1D6). */
  supplement?: string | null;
  cibleATerre?: boolean;
  /** Attaque surprise : ni parade ni esquive. */
  surprise?: boolean;
  /** Arme perforante (coup critique : on peut ignorer l'armure). */
  perforante?: boolean;
  /** Arme à distance (pas d'attaque de plus sur un coup critique, pas de repousser). */
  distance?: boolean;
  /** Effet du coup critique choisi en lançant les dégâts. */
  critique?: ChoixCritique | null;
  /** Le MJ a posé sur les pions l'effet de l'attaque spéciale (à terre, agrippé). */
  effetApplique?: boolean;
  /** PNJ affaibli : ses dégâts sont réduits (rappel pour le MJ, jamais envoyé aux joueurs). */
  affaibli?: Affaiblissement;
}

/**
 * Formule des dégâts d'une attaque : dés de l'arme + bonus aux dégâts.
 * Coup critique (`double`) : on lance deux fois plus de dés de l'arme, avant les bonus
 * (2D6 avec +1D4 devient 4D6+1D4).
 */
export function formuleDegats(arme: Pick<ArmeDuJet, "degats" | "bonus" | "supplement">, double = false): string {
  const des = double ? arme.degats.replace(/^(\d+)D/, (_, n: string) => `${Number(n) * 2}D`) : arme.degats;
  return [des, arme.bonus, arme.supplement].filter(Boolean).join("+");
}

/** Un terme d'une formule libre : « 2D6 », « D3 » ou un nombre fixe. */
export interface TermeFormule {
  signe: 1 | -1;
  /** Nombre de dés (0 pour un nombre fixe). */
  nombre: number;
  /** Faces du dé (0 pour un nombre fixe). */
  faces: number;
  /** Valeur de chaque dé (pour un D3 : déjà divisée par deux). */
  des: number[];
  /** Pour un nombre fixe. */
  fixe: number;
  sousTotal: number;
}

/** Résultat d'un jet libre (dégâts, tables…) : « 2D6+3 », « D8+D4 »… */
export interface ResultatLibre {
  type: "libre";
  formule: string;
  termes: TermeFormule[];
  total: number;
  /** Faveurs et fléaux : la formule entière est relancée, un seul total est gardé. */
  faveurs?: number;
  fleaux?: number;
  /** Lancers écartés (faveur : on garde le plus grand total ; fléau : le plus petit). */
  ecartes?: { termes: TermeFormule[]; total: number }[];
  /** Rations trouvées en voyage : à ajouter à la fiche de ce personnage d'un clic. */
  rations?: { joueurId: number; ajoutees: boolean };
  /** Dégâts divisés par deux (PNJ affaibli) : le total avant division. */
  avantMoitie?: number;
}

/**
 * Le MJ présente un PNJ aux joueurs : portrait, nom et phrase d'accroche (rien de ses chiffres).
 * Présentation libre (`libre`) : une image de la bibliothèque, un titre et un texte au choix du MJ
 * (lieu, objet, lettre…) ; `nom` est alors le titre, vide s'il n'y en a pas.
 */
export interface ResultatPresentation {
  type: "presentation";
  nom: string;
  /** Portrait ou image de la bibliothèque (identifiant), ou null : initiales (PNJ), rien (libre). */
  image: string | null;
  phrase: string | null;
  libre?: boolean;
  /** Objet ou arme de la bibliothèque du MJ (image entière, effet dans `texte` s'il est montré). */
  objet?: boolean;
  /** Texte de la présentation libre, ou effet d'un objet, sur plusieurs lignes. */
  texte?: string | null;
  /** Présentation libre : zoom et centre de l'image, ou absent (image entière). */
  cadrage?: Cadrage | null;
  /** Présentation libre : police du titre et du texte. */
  police?: PolicePresentation;
  /** Montrée seulement à ces joueurs (absent : à tous) ; les autres n'en reçoivent rien. */
  destinataires?: Destinataire[];
}

/** Longueur maximale de la phrase d'accroche d'une présentation. */
export const PHRASE_PRESENTATION_MAX = 200;

/** Le MJ fait avancer l'horloge du jour et un nouvel intervalle commence. */
export interface ResultatHorloge {
  type: "horloge";
  /** Valeur de l'horloge (périodes depuis le jour 1 à 6 h 00, voir shared/horloge.ts). */
  horloge: number;
  /** Météo à ce moment (absente : dégagé). */
  meteo?: "degage" | "nuageux" | "pluvieux" | "neigeux";
}

export type Resultat = ResultatCompetence | ResultatLibre | ResultatTable | ResultatTresor | ResultatFortune | ResultatPresentation | ResultatHorloge | ResultatRepos | ResultatTour | ResultatVoyage;

/** Une ligne du journal, telle que le serveur l'envoie. */
export interface EntreeJournal {
  id: number;
  auteurId: number;
  auteurNom: string;
  auteurRole: "mj" | "joueur";
  creeLe: string;
  libelle: string | null;
  /** Jet lancé par le MJ pour le personnage d'un joueur (sinon null). */
  pourId: number | null;
  pourNom: string | null;
  /** Jet secret du MJ. */
  secret: boolean;
  /** Jet secret que le MJ a rendu visible. */
  revele: boolean;
  /** null quand un joueur regarde un jet secret pas encore révélé. */
  resultat: Resultat | null;
  /** Ce que voit un joueur à la place d'un secret qui ne roule pas de dés (arme de fortune, coffre, attaque choisie). */
  indice?: string;
  /** Si ce jet est une nouvelle tentative : le jet d'origine et l'état choisi. */
  forceDe: number | null;
  etat: IdEtat | null;
  /** Le joueur a déjà forcé la chance sur ce jet. */
  dejaForce: boolean;
  /** Jet en opposition : id du jet (d'origine) auquel celui-ci s'oppose, sinon null. */
  opposeA: number | null;
  /** Opposition ouverte (personne n'agit : bras de fer, poison…), décidée par le MJ. */
  ouverte: boolean;
  /** Combat auquel ce jet appartient (voir jetDuCombat dans combat.ts), sinon absent. */
  combat?: string | null;
}

/**
 * Le joueur dont le personnage a fait ce jet, ou null pour un jet de PNJ ou de monstre.
 * C'est l'auteur s'il est joueur, ou le joueur pour qui le MJ a lancé.
 */
export function joueurConcerne(entree: EntreeJournal): number | null {
  if (entree.pourId !== null) return entree.pourId;
  return entree.auteurRole === "joueur" ? entree.auteurId : null;
}

/**
 * Jets en opposition et forcer la chance (règle du livre) :
 * - celui qui agit ne peut forcer la chance qu'avant le jet de son adversaire ;
 * - l'adversaire (qui ne fait que réagir) ne le peut pas ;
 * - en opposition ouverte, chacun le peut.
 * `opposant` : le jet qui s'oppose à celui-ci, s'il existe.
 */
export function oppositionPermetDeForcer(
  entree: EntreeJournal,
  opposant: EntreeJournal | undefined,
): boolean {
  if (entree.opposeA !== null && !entree.ouverte) return false;
  if (opposant && !opposant.ouverte) return false;
  return true;
}

/** Le jet qui s'oppose au jet d'origine `id`, s'il est dans la liste. */
export function trouverOpposant(id: number, journal: EntreeJournal[]): EntreeJournal | undefined {
  return journal.find((e) => e.opposeA === id);
}

/**
 * Pour chaque jet, les jets de la même histoire (lui compris) : relances en forçant la chance et
 * réponses en opposition, de proche en proche, dans l'ordre du journal.
 */
export function jetsLies(journal: EntreeJournal[]): Map<number, EntreeJournal[]> {
  const groupes = new Map<number, EntreeJournal[]>(journal.map((e) => [e.id, [e]]));
  for (const e of journal) {
    for (const autre of [e.forceDe, e.opposeA]) {
      const a = groupes.get(e.id)!;
      const b = autre === null ? undefined : groupes.get(autre);
      if (!b || a === b) continue;
      const reunis = [...a, ...b];
      for (const x of reunis) groupes.set(x.id, reunis);
    }
  }
  const rang = new Map(journal.map((e, i) => [e.id, i]));
  for (const g of new Set(groupes.values())) g.sort((x, y) => rang.get(x.id)! - rang.get(y.id)!);
  return groupes;
}

/** Le dernier essai d'un jet : sa nouvelle tentative s'il y en a une, sinon lui-même. */
export function dernierEssai(id: number, journal: EntreeJournal[]): EntreeJournal | undefined {
  return journal.find((e) => e.forceDe === id) ?? journal.find((e) => e.id === id);
}

export type IssueOpposition = "actif" | "opposant" | "egalite";

/**
 * Résultat d'un jet en opposition, à partir des derniers essais de chaque camp.
 * - Normal : si celui qui agit rate, il échoue ; s'il réussit et l'adversaire rate, il l'emporte ;
 *   si les deux réussissent, il l'emporte avec un dé inférieur ou égal.
 * - Ouvert : on relance (« egalite ») si les deux ratent, ou réussissent avec le même dé.
 */
export function resoudreOpposition(
  actif: ResultatCompetence,
  opposant: ResultatCompetence,
  ouverte: boolean,
): IssueOpposition {
  if (ouverte) {
    if (!actif.reussi && !opposant.reussi) return "egalite";
    if (actif.reussi !== opposant.reussi) return actif.reussi ? "actif" : "opposant";
    if (actif.garde === opposant.garde) return "egalite";
    return actif.garde < opposant.garde ? "actif" : "opposant";
  }
  if (!actif.reussi) return "opposant";
  if (!opposant.reussi) return "actif";
  return actif.garde <= opposant.garde ? "actif" : "opposant";
}

/** Nom affiché du camp d'un jet : le joueur concerné, « le MJ » pour un PNJ, ou l'auteur. */
export function nomCamp(entree: EntreeJournal): string {
  if (entree.pourNom) return entree.pourNom;
  return entree.auteurRole === "mj" ? "le MJ" : entree.auteurNom;
}

/** Vrai si on peut encore forcer la chance sur ce jet (règles seulement, sans les droits). */
export function peutForcer(entree: EntreeJournal): boolean {
  const r = entree.resultat;
  return (
    joueurConcerne(entree) !== null &&
    !entree.dejaForce &&
    entree.forceDe === null &&
    r !== null &&
    r.type === "competence" &&
    !r.reussi &&
    !r.demon &&
    // Pas de chance forcée sur un jet contre la mort.
    !r.contreLaMort
  );
}

/** Vrai si cette personne a le droit de forcer la chance sur ce jet : le joueur concerné, ou le MJ. */
export function peutForcerPar(entree: EntreeJournal, moi: Acteur): boolean {
  return peutForcer(entree) && (moi.role === "mj" || estASoi(moi, joueurConcerne(entree)));
}

/** Vrai si l'on peut lancer les dégâts de ce jet : une attaque réussie dont les dégâts n'ont pas été lancés. */
export function peutLancerDegats(entree: EntreeJournal): boolean {
  const r = entree.resultat;
  if (r?.type === "competence" && r.sort) return r.reussi && !!r.sort.formule && !r.sort.effetLance;
  if (r?.type !== "competence" || !r.arme || r.arme.degatsLances || sansDegats(r.arme.manoeuvre)) return false;
  return r.arme.action === "attaque" ? r.reussi : estContreAttaque(r);
}

/**
 * Parade réussie sur un Dragon : contre-attaque immédiate, qui touche d'office (dégâts normaux,
 * choix d'Antoine). Pas de contre-attaque si l'attaquant a aussi fait un Dragon, ni contre une
 * attaque à distance : l'outil ne le sait pas toujours, le MJ juge (rappel au survol du bouton).
 */
export function estContreAttaque(r: Resultat | null): boolean {
  return r?.type === "competence" && r.arme?.action === "parade" && r.dragon;
}

/** Rappel affiché au survol du bouton de contre-attaque. */
export const AIDE_CONTRE_ATTAQUE =
  "Parade sur un Dragon : contre-attaque qui touche d'office (ni esquive ni parade). Pas de contre-attaque si l'attaquant a aussi fait un Dragon, ni contre une attaque à distance.";

/** Les dégâts se lancent par le joueur concerné ou par le MJ. */
export function peutLancerDegatsPar(entree: EntreeJournal, moi: Acteur): boolean {
  return peutLancerDegats(entree) && (moi.role === "mj" || estASoi(moi, joueurConcerne(entree)));
}
