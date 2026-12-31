// Fiches de personnage : contenu, valeurs calculées et modifications autorisées.
// Partagé entre le serveur (qui valide et enregistre) et l'interface (qui affiche).

import { ETATS, type ArmeDuJet, type IdEtat, type SortDuJet } from "./jets.ts";
import { aLeTrait, COMPETENCE_BAGARRE, effetsAttaque, estArmeDeJet, lireModificateurs, manoeuvre, manoeuvresPossibles, type IdManoeuvre, type ModificateursAttaque } from "./manoeuvres.ts";
import {
  coutSort,
  ecolePourSort,
  ErreurSort,
  estTour,
  formuleSort,
  lireModeleSort,
  niveauPuissance,
  SORTS_MAX,
  type ModeleSort,
  type SortFiche,
} from "./sorts.ts";

export const CARACS = ["FOR", "CON", "AGI", "INT", "VOL", "CHA"] as const;
export type Carac = (typeof CARACS)[number];

export const NOMS_CARACS: Record<Carac, string> = {
  FOR: "Force",
  CON: "Constitution",
  AGI: "Agilité",
  INT: "Intelligence",
  VOL: "Volonté",
  CHA: "Charisme",
};

/** `feminin` : formulation au féminin, choisie dans le menu (♂ / ♀) ; absente si le mot ne change pas. */
export const FAMILLES = [
  { id: "humain", nom: "Humain", feminin: "Humaine", deplacement: 10 },
  { id: "halfelin", nom: "Halfelin", feminin: "Halfeline", deplacement: 8 },
  { id: "nain", nom: "Nain", feminin: "Naine", deplacement: 8 },
  { id: "elfe", nom: "Elfe", feminin: null, deplacement: 10 },
  { id: "colvert", nom: "Colvert", feminin: null, deplacement: 8 },
  { id: "lupin", nom: "Lupin", feminin: null, deplacement: 12 },
  // Familles ajoutées à la demande d'Antoine (9 décembre 2026), toutes à 10 de déplacement.
  { id: "grenouille", nom: "Grenouille", feminin: null, deplacement: 10 },
  { id: "gobelin", nom: "Gobelin", feminin: "Gobeline", deplacement: 10 },
  { id: "hobgobelin", nom: "Hobgobelin", feminin: "Hobgobeline", deplacement: 10 },
  { id: "orc", nom: "Orc", feminin: "Orquesse", deplacement: 10 },
  { id: "ogre", nom: "Ogre", feminin: "Ogresse", deplacement: 10 },
  { id: "karkion", nom: "Karkion", feminin: "Karkionne", deplacement: 10 },
  { id: "felin", nom: "Félin", feminin: "Féline", deplacement: 10 },
  { id: "lezard", nom: "Lézard", feminin: "Lézarde", deplacement: 10 },
  { id: "satyre", nom: "Satyre", feminin: null, deplacement: 10 },
] as const;

/** Suffixe de la famille choisie au féminin : « humain:f » = Humaine. */
const FAMILLE_FEMININ = ":f";

/** Famille d'une fiche (la valeur peut porter le suffixe du féminin), ou undefined. */
export function familleDe(valeur: string): (typeof FAMILLES)[number] | undefined {
  const id = valeur.endsWith(FAMILLE_FEMININ) ? valeur.slice(0, -FAMILLE_FEMININ.length) : valeur;
  const f = FAMILLES.find((x) => x.id === id);
  if (!f || (valeur !== id && f.feminin === null)) return undefined;
  return f;
}

/**
 * Personnage au féminin : famille ou profession choisie au féminin (si l'une est au masculin
 * et l'autre au féminin, le féminin l'emporte, choix d'Antoine). Barde, Mage, Elfe, Colvert,
 * Lupin, Grenouille et Satyre ne changent pas : ils ne disent rien du genre.
 */
export function estFeminin(f: { famille: string; profession: string }): boolean {
  return f.famille.endsWith(FAMILLE_FEMININ) || PROFESSIONS.some((p) => p.feminin !== null && p.feminin === f.profession);
}

/** Mot accordé au personnage : « joué » ou « jouée ». Sans fiche : masculin. */
export function accorder(f: { famille: string; profession: string } | null | undefined, masculin: string, feminin: string): string {
  return f && estFeminin(f) ? feminin : masculin;
}

/** Une entrée d'un menu à formulations : la forme masculine, et la féminine si le mot change. */
export interface FormesGenre {
  m: { valeur: string; nom: string };
  f: { valeur: string; nom: string } | null;
}

/** Menu des familles : la valeur enregistrée au féminin porte le suffixe « :f ». */
export const FORMES_FAMILLES: FormesGenre[] = FAMILLES.map((x) => ({
  m: { valeur: x.id, nom: x.nom },
  f: x.feminin === null ? null : { valeur: x.id + FAMILLE_FEMININ, nom: x.feminin },
}));

/** Professions, au masculin et au féminin (la fiche garde le mot choisi). */
export const PROFESSIONS = [
  { nom: "Artisan", feminin: "Artisane" },
  { nom: "Barde", feminin: null },
  { nom: "Chasseur", feminin: "Chasseresse" },
  { nom: "Chevalier", feminin: "Chevalière" },
  { nom: "Combattant", feminin: "Combattante" },
  { nom: "Érudit", feminin: "Érudite" },
  { nom: "Mage", feminin: null },
  { nom: "Marchand", feminin: "Marchande" },
  { nom: "Marin", feminin: "Vogueuse" },
  { nom: "Voleur", feminin: "Voleuse" },
] as const;

export const FORMES_PROFESSIONS: FormesGenre[] = PROFESSIONS.map((x) => ({
  m: { valeur: x.nom, nom: x.nom },
  f: x.feminin === null ? null : { valeur: x.feminin, nom: x.feminin },
}));

export const AGES = ["Jeune", "Adulte", "Âgé"] as const;

/** Les 30 compétences de base du livre, avec leur caractéristique. */
export const COMPETENCES = [
  { id: "acrobatie", nom: "Acrobatie", carac: "AGI", arme: false },
  { id: "artisanat", nom: "Artisanat", carac: "FOR", arme: false },
  { id: "bluff", nom: "Bluff", carac: "CHA", arme: false },
  { id: "chasse-peche", nom: "Chasse et pêche", carac: "AGI", arme: false },
  { id: "connaissance-betes", nom: "Connaissance des bêtes", carac: "INT", arme: false },
  { id: "dexterite", nom: "Dextérité", carac: "AGI", arme: false },
  { id: "discretion", nom: "Discrétion", carac: "AGI", arme: false },
  { id: "equitation", nom: "Équitation", carac: "AGI", arme: false },
  { id: "esquive", nom: "Esquive", carac: "AGI", arme: false },
  { id: "intuition", nom: "Intuition", carac: "INT", arme: false },
  { id: "langues", nom: "Langues", carac: "INT", arme: false },
  { id: "marchandage", nom: "Marchandage", carac: "CHA", arme: false },
  { id: "mythes-legendes", nom: "Mythes et légendes", carac: "INT", arme: false },
  { id: "natation", nom: "Natation", carac: "AGI", arme: false },
  { id: "navigation", nom: "Navigation", carac: "INT", arme: false },
  { id: "perception", nom: "Perception", carac: "INT", arme: false },
  { id: "persuasion", nom: "Persuasion", carac: "CHA", arme: false },
  { id: "representation", nom: "Représentation", carac: "CHA", arme: false },
  { id: "soins", nom: "Soins", carac: "INT", arme: false },
  { id: "survie", nom: "Survie", carac: "INT", arme: false },
  { id: "arbaletes", nom: "Arbalètes", carac: "AGI", arme: true },
  { id: "arcs", nom: "Arcs", carac: "AGI", arme: true },
  { id: "bagarre", nom: "Bagarre", carac: "FOR", arme: true },
  { id: "batons", nom: "Bâtons", carac: "AGI", arme: true },
  { id: "couteaux", nom: "Couteaux", carac: "AGI", arme: true },
  { id: "epees", nom: "Épées", carac: "FOR", arme: true },
  { id: "fronde", nom: "Fronde", carac: "AGI", arme: true },
  { id: "haches", nom: "Haches", carac: "FOR", arme: true },
  { id: "lances", nom: "Lances", carac: "FOR", arme: true },
  { id: "marteaux", nom: "Marteaux", carac: "FOR", arme: true },
] as const satisfies readonly { id: string; nom: string; carac: Carac; arme: boolean }[];

export type IdCompetence = (typeof COMPETENCES)[number]["id"];

export const TEXTES = [
  { id: "capacites", nom: "Capacités et sorts" },
  { id: "armes", nom: "Armes et armure" },
  { id: "inventaire", nom: "Inventaire" },
  { id: "notes", nom: "Notes" },
  { id: "histoire", nom: "Apparence et histoire" },
] as const;
export type IdTexte = (typeof TEXTES)[number]["id"];

export const CARAC_MIN = 1;
export const CARAC_MAX = 18;
export const NIVEAU_MIN = 1;
export const NIVEAU_MAX = 18;
export const TEXTE_COURT_MAX = 60;
export const TEXTE_LONG_MAX = 5000;
/** Apparence détaillée et histoire du personnage : plus long que les autres textes. */
export const HISTOIRE_MAX = 20000;
export const ECOLES_MAX = 6;
/** Apparence et faiblesse : une phrase. */
export const PHRASE_MAX = 200;
export const PIECES_MAX = 99999;
export const RATIONS_MAX = 999;
export const MAX_FIXE_MIN = 1;
export const MAX_FIXE_MAX = 60;
export const DEPLACEMENT_MIN = 0;
export const DEPLACEMENT_MAX = 40;
export const OBJETS_MAX = 40;
/** Objets minuscules et vêtements : liste à part, hors encombrement. */
export const MINUSCULES_MAX = 40;
/** Description (ou effet) d'un objet ou d'une arme. */
export const DESCRIPTION_OBJET_MAX = 1000;
export const POIDS_MAX = 9;
export const ARMES_MAX = 10;
export const ARMES_EN_MAIN_MAX = 3;
export const INDICE_MAX = 10;
/** Armures et heaumes sur la fiche (portés ou au sac). */
export const PROTECTIONS_MAX = 6;
export const SOLIDITE_MAX = 30;
/** Dégâts d'une arme : « 2D6 », « 1D8+1 »… */
export const FORMAT_DEGATS = /^\d{1,2}D\d{1,3}([+-]\d{1,2})?$/;

/** École de magie : compétence secondaire (INT), sans chance de base. */
/**
 * Capacités héroïques que l'outil connaît (il en tient compte en jeu). Les autres s'écrivent
 * en texte libre dans « Capacités et sorts ».
 */
export const HEROIQUES = [
  { id: "veteran", nom: "Vétéran", effet: "garder sa carte d'initiative au round suivant (1 PV)" },
] as const;
export type IdHeroique = (typeof HEROIQUES)[number]["id"];

export interface Ecole {
  id: string;
  nom: string;
  niveau: number;
}

export interface Fiche {
  /** Id du joueur (participant) à qui appartient la fiche. */
  joueurId: number;
  nomPersonnage: string;
  famille: string;
  profession: string;
  age: string;
  caracs: Record<Carac, number>;
  psActuels: number;
  /** PS temporaires (règle maison) : perdus en premier, jamais soignés, non cumulables. */
  psTemporaires: number;
  pvActuels: number;
  etats: IdEtat[];
  /** Niveau de chaque compétence ; absente = chance de base. */
  competences: Partial<Record<IdCompetence, number>>;
  ecoles: Ecole[];
  textes: Record<IdTexte, string>;
  /** Capacités héroïques suivies par l'outil (cochées sur la fiche). */
  heroiques: IdHeroique[];
  /** À 0 PS : jets contre la mort réussis et ratés (remis à zéro dès que les PS remontent). */
  jetsMort: { reussites: number; echecs: number };
  /** Trois jets contre la mort ratés : le personnage est mort. */
  decede: boolean;
  /** Une phrase qui décrit le personnage (sous son nom, en italique). */
  apparence: string;
  faiblesse: string;
  /** Pièces d'or, d'argent et de cuivre (1 PO = 10 PA, 1 PA = 10 PC). */
  bourse: Bourse;
  /** Maximum de PS et de PV choisi à la main (Robustesse, Concentration) ; null = CON ou VOL. */
  psMaxFixe: number | null;
  pvMaxFixe: number | null;
  /** Déplacement saisi à la main (capacité, sort, règle maison) ; null = famille et AGI. */
  deplacementFixe: number | null;
  /**
   * Marqueurs de progression : compétences (id) et écoles de magie (id) cochées. Cochés à la main,
   * ou par le serveur quand un jet de la compétence tombe sur un dragon ou un démon.
   */
  progression: string[];
  /** Inventaire (F2) : un objet par ligne, avec son poids (encombrement). */
  inventaire: Objet[];
  /** Un sac à dos augmente de 2 la capacité de transport. */
  sacADos: boolean;
  /** Objets minuscules et vêtements (hors encombrement), souvenir compris : poids 0. */
  minuscules: Objet[];
  /** Rations de nourriture : quatre comptent pour un objet (encombrement). */
  rations: number;
  /** Armes (F3) : 3 au plus « en main » (à portée de main, hors encombrement). */
  armes: Arme[];
  /** Armures et heaumes : une armure et un heaume portés au plus, les autres au sac. */
  protections: Protection[];
  /** Avatar (F5) : identifiant d'une image déposée pour ce personnage, servie par /api/images. */
  avatar: string | null;
  /** Intervalle de l'horloge du jour (horloge ÷ 24) du dernier round / de la dernière période de repos. */
  reposRound: number | null;
  reposPeriode: number | null;
  /** Sorts et tours de magie connus (copies de la liste du livre), préparés ou non. */
  sorts: SortFiche[];
  /** Onglets de la fiche cachés aux autres joueurs (son joueur et le MJ voient toujours tout). */
  ongletsCaches: IdOngletFiche[];
}

/** Onglets du bas de la fiche, dans l'ordre ; l'en-tête et les caractéristiques sont vus de tous. */
export const ONGLETS_FICHE = [
  { id: "histoire", icone: "🪶", titre: "Portrait" },
  { id: "notes", icone: "📝", titre: "Notes" },
  { id: "competences", icone: "🎲", titre: "Compétences" },
  { id: "capacites", icone: "✨", titre: "Capacités et sorts" },
  { id: "armes", icone: "⚔️", titre: "Armes et armure" },
  { id: "inventaire", icone: "💰", titre: "Inventaire" },
] as const;
export type IdOngletFiche = (typeof ONGLETS_FICHE)[number]["id"];

/**
 * La fiche telle que les autres joueurs la reçoivent : ce que montre un onglet caché est remis à
 * vide avant l'envoi (pas seulement masqué à l'écran). Chaque champ affiché dans un onglet doit
 * être listé ici.
 */
export function ficheVueParAutres(f: Fiche): Fiche {
  if (f.ongletsCaches.length === 0) return f;
  const vide = ficheVide(f.joueurId);
  const vue: Fiche = { ...f, textes: { ...f.textes } };
  for (const onglet of f.ongletsCaches) {
    switch (onglet) {
      case "histoire":
      case "notes":
        vue.textes[onglet] = "";
        break;
      case "competences":
        vue.competences = vide.competences;
        vue.ecoles = vide.ecoles;
        vue.progression = vide.progression;
        break;
      case "capacites":
        vue.textes.capacites = "";
        vue.heroiques = vide.heroiques;
        vue.sorts = vide.sorts;
        break;
      case "armes":
        vue.textes.armes = "";
        vue.armes = vide.armes;
        vue.protections = vide.protections;
        break;
      case "inventaire":
        vue.textes.inventaire = "";
        vue.inventaire = vide.inventaire;
        vue.sacADos = vide.sacADos;
        vue.minuscules = vide.minuscules;
        vue.rations = vide.rations;
        vue.bourse = vide.bourse;
        break;
    }
  }
  return vue;
}

/** Avatar : JPG, PNG, WebP ou GIF (animé compris), 5 Mo au plus. */
export const AVATAR_TAILLE_MAX = 5 * 1024 * 1024;

export interface Arme {
  id: string;
  nom: string;
  /** Compétence d'arme utilisée pour attaquer. */
  competence: IdCompetence;
  /** Dégâts, par exemple « 2D6 ». */
  degats: string;
  /** Portée telle qu'écrite dans le livre : « 2 », « FOR », « 30 »… */
  portee: string;
  solidite: number | null;
  /** FOR requise : en dessous, fléau sur les attaques et les parades ; sous la moitié, inutilisable. */
  forRequise: number | null;
  /** Prise : à une main (1M) ou à deux mains (2M). */
  mains: 1 | 2;
  /** Traits (discrète, perforante, peut se lancer…), en texte court. */
  traits: string;
  /** Arbalètes : pas de bonus aux dégâts. */
  sansBonus: boolean;
  /** À portée de main (ceinture) ; sinon au sac, et compte dans l'encombrement. */
  enMain: boolean;
  /** Description ou effet (arme magique…), lisible au survol ; absente si vide. */
  description?: string;
  /** Arme de jet lancée : elle est aux pieds de la cible, plus en main (coché par le joueur). */
  lancee?: boolean;
}

/** Arme de jet : portée « FOR » (ou « FOR×2 »), ou trait « peut se lancer ». */
export const peutSeLancer = (a: Pick<Arme, "portee" | "traits">): boolean => estArmeDeJet(a);

/**
 * Portée en mètres d'une arme de jet : la FOR du personnage (« FOR »), multipliée si le livre le dit
 * (« FOR×2 »). Null pour une portée chiffrée ou vide.
 */
export function porteeEnMetres(f: Pick<Fiche, "caracs">, portee: string): { metres: number; facteur: number } | null {
  const m = /^\s*FOR\s*(?:[x×*]\s*(\d+))?\s*$/i.exec(portee);
  if (!m) return null;
  const facteur = m[1] ? Number(m[1]) : 1;
  return { metres: f.caracs.FOR * facteur, facteur };
}

export type GenreProtection = "armure" | "heaume";
export type Matiere = "cuir" | "mailles" | "plates";

/**
 * Matière d'une armure, si elle est connue : rappel des règles au survol. Seul le fléau en Natation est calculé.
 * Règles reformulées d'après le résumé (types de dégâts : règle optionnelle du livre).
 */
export const MATIERES: readonly { id: Matiere; nom: string; court: string; regles: string[] }[] = [
  {
    id: "cuir",
    nom: "Cuir",
    court: "cuir",
    regles: ["+2 à l'indice contre les dégâts contondants (règle optionnelle des types de dégâts). Vaut aussi pour le cuir clouté."],
  },
  {
    id: "mailles",
    nom: "Cotte de mailles",
    court: "mailles",
    regles: [
      "+2 à l'indice contre les dégâts tranchants (règle optionnelle des types de dégâts).",
      "Dans l'eau : fléau en Natation (compté d'office), et un jet de Natation à chaque round pour rester à la surface.",
    ],
  },
  {
    id: "plates",
    nom: "Armure de plates",
    court: "plates",
    regles: [
      "Pas de bonus selon le type de dégâts.",
      "Dans l'eau : fléau en Natation (compté d'office), et un jet de Natation à chaque round pour rester à la surface.",
    ],
  },
];

/** Armure ou heaume, porté ou au sac. */
export interface Protection {
  id: string;
  genre: GenreProtection;
  nom: string;
  /** Armures seulement : cuir, cotte de mailles ou plates, si on la connaît. */
  matiere: Matiere | null;
  /** Indice d'armure (le heaume s'ajoute à l'armure). */
  indice: number;
  /** Compétences gênées (fléau) quand on la porte ; « attaques-distance » pour toutes les armes à distance. */
  fleaux: string[];
  portee: boolean;
}

/** Fléau particulier du grand heaume : toutes les attaques à distance. */
export const FLEAU_DISTANCE = "attaques-distance";
export const COMPETENCES_DISTANCE: readonly string[] = ["arbaletes", "arcs", "fronde"];

export interface Objet {
  id: string;
  nom: string;
  /** 1 pour un objet ordinaire, plus pour un objet lourd, 0 pour un objet minuscule. */
  poids: number;
  /** Description ou effet, lisible au survol ; absente si vide. */
  description?: string;
}

export interface Bourse {
  or: number;
  argent: number;
  cuivre: number;
}

export function ficheVide(joueurId: number): Fiche {
  return {
    joueurId,
    nomPersonnage: "",
    famille: "",
    profession: "",
    age: "",
    caracs: { FOR: 10, CON: 10, AGI: 10, INT: 10, VOL: 10, CHA: 10 },
    psActuels: 10,
    psTemporaires: 0,
    pvActuels: 10,
    etats: [],
    competences: {},
    ecoles: [],
    textes: { capacites: "", armes: "", inventaire: "", notes: "", histoire: "" },
    heroiques: [],
    jetsMort: { reussites: 0, echecs: 0 },
    decede: false,
    apparence: "",
    faiblesse: "",
    bourse: { or: 0, argent: 0, cuivre: 0 },
    psMaxFixe: null,
    deplacementFixe: null,
    pvMaxFixe: null,
    progression: [],
    inventaire: [],
    sacADos: false,
    minuscules: [],
    rations: 0,
    armes: [],
    protections: [],
    avatar: null,
    reposRound: null,
    reposPeriode: null,
    sorts: [],
    ongletsCaches: [],
  };
}

/** Le personnage possède-t-il cette capacité héroïque (cochée sur sa fiche) ? */
export const possede = (f: Fiche | undefined, id: IdHeroique): boolean => !!f?.heroiques?.includes(id);

// ---------------------------------------------------------------------------
// Valeurs calculées (règles du livre, chapitre 2)

export const PS_TEMPORAIRES_MAX = 99;

/**
 * Nouveau total de PS (PS + temporaires) : ce qui est perdu l'est d'abord sur les temporaires ;
 * ce qui est regagné ne va qu'aux PS, jusqu'au maximum.
 */
export function repartirPs(ps: number, temporaires: number, max: number, total: number): { ps: number; temporaires: number } {
  const perte = ps + temporaires - total;
  if (perte < 0) return { ps: Math.max(ps, Math.min(max, total - temporaires)), temporaires };
  const reste = Math.max(0, temporaires - perte);
  return { ps: Math.max(0, total - reste), temporaires: reste };
}

/** Les PS d'une fiche après être passé à ce total (voir `repartirPs`). */
export function changerPs(f: Fiche, total: number): Pick<Fiche, "psActuels" | "psTemporaires"> {
  const r = repartirPs(f.psActuels, f.psTemporaires, psMax(f), total);
  return { psActuels: r.ps, psTemporaires: r.temporaires };
}

export const psMax = (f: Fiche): number => f.psMaxFixe ?? f.caracs.CON;
export const pvMax = (f: Fiche): number => f.pvMaxFixe ?? f.caracs.VOL;

/** Valeur de la bourse en pièces de cuivre (1 PO = 10 PA = 100 PC). */
export const valeurBourse = (b: Bourse): number => b.or * 100 + b.argent * 10 + b.cuivre;

/**
 * Encombrement (livre, chapitre 2) : objets de l'inventaire selon leur poids, plus les pièces
 * (une ligne par centaine de pièces) et les rations (un objet pour quatre, arrondi au-dessus). Limite : moitié de la FOR arrondie au-dessus, +2 avec un sac
 * à dos, et 1 par arme, armure ou heaume rangé au sac. Les armes à portée de main, l'armure et le
 * heaume portés et les objets minuscules ne comptent pas.
 */
export function encombrement(f: Fiche): {
  porte: number;
  limite: number;
  pieces: number;
  auSac: number;
  rations: number;
  surcharge: boolean;
} {
  const pieces = Math.floor((f.bourse.or + f.bourse.argent + f.bourse.cuivre) / 100);
  const auSac = rangesAuSac(f).length;
  const rations = Math.ceil((f.rations ?? 0) / 4);
  const porte = f.inventaire.reduce((total, o) => total + o.poids, 0) + pieces + auSac + rations;
  const limite = Math.ceil(f.caracs.FOR / 2) + (f.sacADos ? 2 : 0);
  return { porte, limite, pieces, auSac, rations, surcharge: porte > limite };
}

/** Armes et protections rangées au sac : elles comptent pour 1 chacune dans l'encombrement. */
export const rangesAuSac = (f: Fiche): string[] => [
  ...f.armes.filter((a) => !a.enMain).map((a) => a.nom),
  ...f.protections.filter((p) => !p.portee).map((p) => p.nom),
];

/** Indice d'armure total : armure et heaume portés. */
export const indiceArmure = (f: Fiche): number => f.protections.reduce((total, p) => total + (p.portee ? p.indice : 0), 0);

/** Cotte de mailles ou armure de plates : gêne la nage et la magie. */
const enMetal = (p: Protection): boolean => p.genre === "armure" && (p.matiere === "mailles" || p.matiere === "plates");

/**
 * Armure et heaume portés qui gênent cette compétence (un fléau chacun) : ceux cochés sur la protection,
 * et la nage en cotte de mailles ou en plates, d'office.
 */
export function fleauxEquipement(f: Fiche, competence: string): string[] {
  return f.protections
    .filter((p) => p.portee)
    .filter((p) => (competence === "natation" && enMetal(p)) || p.fleaux.includes(competence) || (p.fleaux.includes(FLEAU_DISTANCE) && COMPETENCES_DISTANCE.includes(competence)))
    .map((p) => p.nom);
}

/** FOR requise d'une arme (règle du livre) : sous la valeur, fléau ; sous la moitié, inutilisable. */
export function forceArme(f: Fiche, a: Arme): "ok" | "fleau" | "inutilisable" {
  if (a.forRequise === null || f.caracs.FOR >= a.forRequise) return "ok";
  return f.caracs.FOR < a.forRequise / 2 ? "inutilisable" : "fleau";
}

/** Reprend un ancien inventaire écrit en texte libre : une ligne non vide = un objet de poids 1. */
export function objetsDuTexte(texteLibre: string): Objet[] {
  return texteLibre
    .split("\n")
    .map((l) => l.replace(/^\s*[-•*]\s*/, "").replace(/\s+/g, " ").trim().slice(0, TEXTE_COURT_MAX))
    .filter((l) => l !== "")
    .slice(0, OBJETS_MAX)
    .map((nom, i) => ({ id: `t${i + 1}`, nom, poids: 1 }));
}

/**
 * Reprend l'ancien texte des objets minuscules : une ligne non vide = un objet. Rien n'est perdu : une
 * ligne trop longue pour un nom garde son texte entier en description, et les lignes de trop sont
 * réunies dans la description d'un dernier objet.
 */
export function minusculesDuTexte(texteLibre: string): Objet[] {
  const lignes = texteLibre
    .split("\n")
    .map((l) => l.replace(/^\s*[-•*]\s*/, "").replace(/\s+/g, " ").trim())
    .filter((l) => l !== "");
  const gardees = lignes.length > MINUSCULES_MAX ? lignes.slice(0, MINUSCULES_MAX - 1) : lignes;
  const objets: Objet[] = gardees.map((l, i) => {
    const objet = { id: `m${i + 1}`, nom: l, poids: 0 };
    return l.length <= TEXTE_COURT_MAX ? objet : { ...objet, nom: `${l.slice(0, TEXTE_COURT_MAX - 1).trimEnd()}…`, description: l };
  });
  const reste = lignes.slice(gardees.length);
  if (reste.length > 0) objets.push({ id: `m${gardees.length + 1}`, nom: "Autres objets", poids: 0, description: reste.join("\n") });
  return objets;
}

/** Compétence ou école de magie dont le nom est ce libellé (casse et accents ignorés), ou null. */
export function cleProgression(f: Fiche, libelle: string | null): string | null {
  if (!libelle) return null;
  const simple = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
  const cherche = simple(libelle);
  const competence = COMPETENCES.find((c) => simple(c.nom) === cherche);
  if (competence) return competence.id;
  return f.ecoles.find((e) => simple(e.nom) === cherche)?.id ?? null;
}

/** La fiche avec ce marqueur de progression coché (inchangée s'il l'était déjà). */
export function cocherProgression(f: Fiche, cle: string): Fiche {
  return f.progression.includes(cle) ? f : { ...f, progression: [...f.progression, cle] };
}

/** Chance de base d'une compétence selon la caractéristique : 3, 4, 5, 6 ou 7. */
export function chanceDeBase(valeurCarac: number): number {
  if (valeurCarac <= 5) return 3;
  if (valeurCarac <= 8) return 4;
  if (valeurCarac <= 12) return 5;
  if (valeurCarac <= 15) return 6;
  return 7;
}

/** Déplacement : base de la famille, modifiée par l'AGI. null si la famille n'est pas choisie. */
export function deplacement(f: Fiche): number | null {
  return f.deplacementFixe ?? deplacementCalcule(f);
}

/** Déplacement de la famille, modifié par l'AGI (sans la valeur saisie à la main). */
export function deplacementCalcule(f: Fiche): number | null {
  const famille = familleDe(f.famille);
  if (!famille) return null;
  const agi = f.caracs.AGI;
  let modif = 0;
  if (agi <= 6) modif = -4;
  else if (agi <= 9) modif = -2;
  else if (agi >= 16) modif = 4;
  else if (agi >= 13) modif = 2;
  return famille.deplacement + modif;
}

/** Bonus aux dégâts d'une caractéristique (FOR ou AGI) : null, « 1D4 » ou « 1D6 ». */
export function bonusDegats(valeur: number): "1D4" | "1D6" | null {
  if (valeur >= 17) return "1D6";
  if (valeur >= 13) return "1D4";
  return null;
}

/** Niveau d'une compétence : celui de la fiche, sinon la chance de base. */
export function niveauCompetence(f: Fiche, id: IdCompetence): { niveau: number; base: boolean } {
  const competence = COMPETENCES.find((c) => c.id === id)!;
  const niveau = f.competences[id];
  if (niveau !== undefined) return { niveau, base: false };
  return { niveau: chanceDeBase(f.caracs[competence.carac]), base: true };
}

/** État qui inflige un fléau aux jets de cette caractéristique, s'il est subi. */
export function etatGenant(f: Fiche, carac: Carac): IdEtat | null {
  const etat = ETATS.find((e) => e.carac === carac);
  return etat && f.etats.includes(etat.id) ? etat.id : null;
}

/** La liste dans l'ordre donné ; refusé si les identifiants ne sont pas exactement ceux de la liste. */
function reordonner<T extends { id: string }>(liste: T[], ids: unknown): T[] {
  const voulus = Array.isArray(ids) ? ids : [];
  const ordre = voulus.map((id) => liste.find((x) => x.id === id));
  if (ordre.length !== liste.length || new Set(voulus).size !== voulus.length || ordre.some((x) => !x)) {
    throw new ErreurFiche("La liste a changé entre-temps : réessaie.");
  }
  return ordre as T[];
}

// ---------------------------------------------------------------------------
// Sorts (chapitre 5)

/** Sorts préparés au plus : la chance de base de l'INT (les tours de magie ne comptent pas). */
export const sortsPreparesMax = (f: Fiche): number => chanceDeBase(f.caracs.INT);
export const sortsPrepares = (f: Fiche): number => f.sorts.filter((s) => s.prepare && !estTour(s)).length;

/** Armure métallique portée (cotte de mailles, plates) : pas de magie (le métal l'empêche). */
export const armureMetallique = (f: Fiche): boolean =>
  f.protections.some((p) => p.portee && enMetal(p));

/**
 * Lancer un sort de la fiche : école utilisée et sa valeur, état gênant (INT), coût en PV, dés de
 * l'effet. Refusé sans école qui convienne ou sans assez de PV (l'énergie du corps viendra plus tard).
 */
export function preparerSort(
  f: Fiche,
  sortId: string,
  niveauDemande: unknown,
): { sort: SortFiche; libelle: string; valeur: number; etat: IdEtat | null; duJet: SortDuJet } {
  const sort = f.sorts.find((x) => x.id === sortId);
  if (!sort) throw new ErreurSort("Ce sort n'est plus sur la fiche.");
  const niveau = niveauPuissance(sort, niveauDemande);
  const cout = coutSort(sort, niveau);
  if (f.pvActuels < cout) {
    throw new ErreurSort(`Pas assez de PV : ${sort.nom} en coûte ${cout} (l'énergie du corps n'est pas encore dans l'outil).`);
  }
  const tour = estTour(sort);
  const ecole = ecolePourSort(f.ecoles, sort.ecole);
  if (!ecole && !tour) throw new ErreurSort(`Il faut une école de magie sur la fiche pour lancer ${sort.nom}.`);
  return {
    sort,
    libelle: `${tour ? "Tour" : "Sort"} : ${sort.nom}${sort.puissance && !tour ? ` (niveau ${niveau})` : ""}`,
    valeur: ecole?.niveau ?? 0,
    etat: etatGenant(f, "INT"),
    duJet: {
      nom: sort.nom,
      ecole: ecole?.id ?? null,
      niveau: sort.puissance && !tour ? niveau : null,
      pv: cout,
      effet: sort.effet,
      formule: formuleSort(sort, niveau),
      metal: armureMetallique(f),
      grimoire: !tour && !sort.prepare,
      choixDragon: null,
      effetLance: false,
    },
  };
}

/** Nom affiché d'une fiche : le nom du personnage, ou à défaut celui du joueur. */
export function nomFiche(f: Fiche, nomJoueur: string | null): string {
  return f.nomPersonnage.trim() || `Personnage de ${nomJoueur ?? "?"}`;
}

// ---------------------------------------------------------------------------
// Modifications

export type ModificationFiche =
  | { champ: "nomPersonnage" | "famille" | "profession" | "age"; valeur: string }
  | { champ: "carac"; carac: Carac; valeur: number }
  | { champ: "ps" | "pv"; valeur: number }
  /** PS et PS temporaires ensemble (boutons − / +) : une perte prend d'abord les temporaires. */
  | { champ: "psTotal"; valeur: number }
  /** Donner des PS temporaires (le plus grand nombre est gardé) ; 0 : les retirer. */
  | { champ: "psTemporaires"; valeur: number }
  | { champ: "etat"; etat: IdEtat; actif: boolean }
  | { champ: "competence"; id: IdCompetence; valeur: number | null }
  | { champ: "ajouterEcole"; nom: string; niveau: number }
  | { champ: "ecole"; id: string; nom: string; niveau: number }
  | { champ: "retirerEcole"; id: string }
  | { champ: "texte"; id: IdTexte; valeur: string }
  | { champ: "heroique"; id: IdHeroique; actif: boolean }
  | { champ: "apparence" | "faiblesse"; valeur: string }
  | { champ: "bourse"; piece: keyof Bourse; valeur: number }
  | { champ: "rations"; valeur: number }
  /** null : le maximum revient à la CON (PS) ou à la VOL (PV). */
  | { champ: "psMax" | "pvMax"; valeur: number | null }
  /** Déplacement saisi à la main ; null revient au calcul (famille et AGI). */
  | { champ: "deplacement"; valeur: number | null }
  | { champ: "progression"; id: string; actif: boolean }
  /** Retirer l'avatar (le dépôt d'un avatar passe par HTTP, /api/avatar). */
  | { champ: "retirerAvatar" }
  /** `minuscule` : dans la liste « Objets minuscules et vêtements » (le poids ne compte pas). */
  | { champ: "ajouterObjet"; nom: string; poids: number; minuscule?: boolean; description?: string }
  /** Description absente : inchangée ; vide : retirée. */
  | { champ: "objet"; id: string; nom: string; poids: number; description?: string }
  | { champ: "retirerObjet"; id: string }
  | { champ: "sacADos"; actif: boolean }
  /** Cacher un onglet aux autres joueurs, ou le montrer de nouveau. */
  | { champ: "ongletCache"; onglet: IdOngletFiche; actif: boolean }
  /** Ajoute (sans id) ou remplace une arme. */
  | { champ: "arme"; arme: Omit<Arme, "id" | "enMain" | "mains"> & { id?: string; mains?: 1 | 2 } }
  | { champ: "retirerArme"; id: string }
  /** Nouvel ordre des armes ou des protections : tous les identifiants, chacun une fois. */
  | { champ: "ordreArmes" | "ordreProtections" | "ordreSorts"; ids: string[] }
  | { champ: "ajouterSort"; sort: ModeleSort }
  | { champ: "retirerSort"; id: string }
  | { champ: "preparerSort"; id: string; prepare: boolean }
  | { champ: "armeEnMain"; id: string; actif: boolean }
  | { champ: "armeLancee"; id: string; actif: boolean }
  /** Ajoute (sans id) ou remplace une armure ou un heaume. */
  | { champ: "protection"; protection: Omit<Protection, "id" | "portee"> & { id?: string } }
  | { champ: "retirerProtection"; id: string }
  /** Porter une protection range au sac celle du même genre qu'on portait. */
  | { champ: "protectionPortee"; id: string; actif: boolean }
  /** À 0 PS : un échec automatique (dégâts reçus), ou correction du MJ (remise à zéro, décès annulé). */
  | { champ: "mortDegats" }
  | { champ: "mortRemiseAZero" };

export class ErreurFiche extends Error {}

function entier(valeur: unknown, min: number, max: number, quoi: string): number {
  const n = Number(valeur);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new ErreurFiche(`${quoi} : un nombre entier de ${min} à ${max}.`);
  }
  return n;
}

function texte(valeur: unknown, max: number, quoi: string): string {
  if (typeof valeur !== "string") throw new ErreurFiche(`${quoi} : texte attendu.`);
  const propre = valeur.normalize("NFC");
  if (propre.length > max) throw new ErreurFiche(`${quoi} : ${max} caractères au plus.`);
  return propre;
}

const ligne = (valeur: unknown, quoi: string) =>
  texte(valeur, TEXTE_COURT_MAX, quoi).replace(/\s+/g, " ").trim();

/** Description d'un objet ou d'une arme : { description } si elle n'est pas vide, sinon rien. */
function lireDescription(valeur: unknown): { description?: string } {
  const description = texte(valeur ?? "", DESCRIPTION_OBJET_MAX, "Description").replace(/\r\n?/g, "\n").trim();
  return description === "" ? {} : { description };
}

/** Vérifie une arme saisie (formulaire de la fiche ou liste d'armes importée). */
export function lireArmeSaisie(a: Partial<Arme>): Omit<Arme, "id" | "enMain"> {
  const nom = ligne(a.nom, "Arme");
  if (nom === "") throw new ErreurFiche("Donne un nom à l'arme.");
  const competence = COMPETENCES.find((c) => c.arme && c.id === a.competence);
  if (!competence) throw new ErreurFiche("Choisis la compétence d'arme.");
  const degats = String(a.degats ?? "").toUpperCase().replace(/\s+/g, "");
  if (!FORMAT_DEGATS.test(degats)) throw new ErreurFiche("Dégâts : une formule comme 2D6 ou 1D8+1.");
  return {
    nom,
    competence: competence.id,
    degats,
    portee: ligne(a.portee ?? "", "Portée").slice(0, 10),
    solidite: a.solidite === null || a.solidite === undefined ? null : entier(a.solidite, 0, SOLIDITE_MAX, "Solidité"),
    forRequise: a.forRequise === null || a.forRequise === undefined ? null : entier(a.forRequise, CARAC_MIN, CARAC_MAX, "FOR requise"),
    mains: a.mains === 2 ? 2 : 1,
    traits: ligne(a.traits ?? "", "Traits"),
    sansBonus: a.sansBonus === true,
    ...lireDescription(a.description),
  };
}

// ---------------------------------------------------------------------------
// Liste d'armes (tirée du livre) : importée par le MJ, jamais dans le dépôt ; elle préremplit le
// formulaire d'arme de la fiche.

/** Une arme lue dans un fichier : ce qu'on recopie dans la fiche, plus son groupe (« Corps à corps »…). */
export type ArmeImportee = Omit<Arme, "id" | "enMain" | "lancee"> & { groupe: string; prix?: string };

/** Une arme de la liste du MJ (Gestion › Objets › Armes). */
export type ModeleArme = Omit<Arme, "id" | "enMain" | "lancee"> & {
  id: string;
  groupe: string;
  prix: string;
  /** Image de la bibliothèque, icône du jeu (« @jeu:sword »), ou null. */
  image: string | null;
  etiquettes: string[];
  /** Secrète : jamais envoyée aux joueurs (elle n'est pas dans la liste de leur fiche). */
  secrete: boolean;
};

export const MODELES_ARMES_MAX = 200;

/** Compare deux noms sans accents ni casse (« Épées » = « epees »). */
const cleNom = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

/**
 * Lit un fichier de liste d'armes (JSON : liste, ou { armes: liste }). Chaque arme : nom, groupe,
 * competence (identifiant ou nom : « Épées »), mains (1 ou 2), forRequise, portee, degats,
 * solidite (null ou absent si sans objet), traits, sansBonus. Tout est vérifié ; l'erreur nomme l'arme.
 */
export function lireModelesArmes(donnees: unknown): ArmeImportee[] {
  const liste = Array.isArray(donnees) ? donnees : (donnees as { armes?: unknown } | null)?.armes;
  if (!Array.isArray(liste) || liste.length === 0) throw new ErreurFiche("Aucune arme dans ce fichier.");
  if (liste.length > MODELES_ARMES_MAX) throw new ErreurFiche(`${MODELES_ARMES_MAX} armes au plus.`);
  const vus = new Set<string>();
  return liste.map((brut, i) => {
    const d = (brut ?? {}) as Record<string, unknown>;
    const quoi = typeof d.nom === "string" && d.nom.trim() ? `« ${d.nom.trim().slice(0, 40)} »` : `arme n° ${i + 1}`;
    try {
      const competence = typeof d.competence === "string" ? COMPETENCES.find((c) => c.arme && (c.id === d.competence || cleNom(c.nom) === cleNom(d.competence as string)))?.id : undefined;
      const nombre = (v: unknown) => (v === null || v === undefined || v === "" || v === "—" ? null : v);
      const arme = lireArmeSaisie({
        nom: d.nom as string,
        competence,
        degats: d.degats as string,
        portee: d.portee === undefined || d.portee === null ? "" : String(d.portee),
        solidite: nombre(d.solidite) as number | null,
        forRequise: nombre(d.forRequise) as number | null,
        mains: d.mains === 2 || d.mains === "2" || d.mains === "2M" ? 2 : 1,
        traits: typeof d.traits === "string" ? d.traits : "",
        sansBonus: d.sansBonus === true,
        description: typeof d.description === "string" ? d.description : "",
      });
      const prix = typeof d.prix === "string" ? ligne(d.prix, "Prix").slice(0, 30) : "";
      if (vus.has(cleNom(arme.nom))) throw new ErreurFiche("présente deux fois.");
      vus.add(cleNom(arme.nom));
      return { ...arme, groupe: typeof d.groupe === "string" && d.groupe.trim() ? ligne(d.groupe, "Groupe") : "Armes", ...(prix ? { prix } : {}) };
    } catch (e) {
      if (e instanceof ErreurFiche) throw new ErreurFiche(`Arme ${quoi} : ${e.message}`);
      throw e;
    }
  });
}

/**
 * Applique une modification à une fiche et renvoie la nouvelle fiche.
 * Lance ErreurFiche si la modification n'est pas valable. La fiche d'origine n'est pas modifiée.
 */
export function appliquerModification(
  avant: Fiche,
  m: ModificationFiche,
  nouvelId: () => string = () => Math.random().toString(36).slice(2, 10),
): Fiche {
  const f: Fiche = structuredClone(avant);
  switch (m?.champ) {
    case "nomPersonnage":
      f.nomPersonnage = ligne(m.valeur, "Nom du personnage");
      break;
    case "famille": {
      const v = String(m.valeur ?? "");
      if (v !== "" && !familleDe(v)) throw new ErreurFiche("Famille inconnue.");
      f.famille = v;
      break;
    }
    case "profession":
      f.profession = ligne(m.valeur, "Profession");
      break;
    case "age": {
      const v = String(m.valeur ?? "");
      if (v !== "" && !(AGES as readonly string[]).includes(v)) throw new ErreurFiche("Âge inconnu.");
      f.age = v;
      break;
    }
    case "carac": {
      if (!CARACS.includes(m.carac)) throw new ErreurFiche("Caractéristique inconnue.");
      f.caracs[m.carac] = entier(m.valeur, CARAC_MIN, CARAC_MAX, m.carac);
      // Les PS et PV actuels ne peuvent pas dépasser leur maximum.
      f.psActuels = Math.min(f.psActuels, psMax(f));
      f.pvActuels = Math.min(f.pvActuels, pvMax(f));
      break;
    }
    case "psTemporaires": {
      const n = entier(m.valeur, 0, PS_TEMPORAIRES_MAX, "PS temporaires");
      if (n > 0 && f.psActuels === 0) throw new ErreurFiche("À 0 PS, il faut d'abord être sauvé.");
      if (n > 0 && n <= f.psTemporaires) {
        throw new ErreurFiche(`Déjà ${f.psTemporaires} PS temporaires : ils ne se cumulent pas, on garde le plus grand nombre.`);
      }
      f.psTemporaires = n;
      break;
    }
    case "ps":
    case "psTotal":
      if (m.champ === "psTotal") {
        const total = entier(m.valeur, 0, psMax(f) + f.psTemporaires, "Points de santé");
        Object.assign(f, changerPs(f, total));
      } else {
        f.psActuels = entier(m.valeur, 0, psMax(f), "Points de santé");
      }
      // PS qui remontent : fin des jets contre la mort (et le personnage n'est plus mort).
      if (f.psActuels > 0) {
        f.jetsMort = { reussites: 0, echecs: 0 };
        f.decede = false;
      }
      break;
    case "mortDegats":
      if (f.psActuels > 0 || f.decede) throw new ErreurFiche("Seulement pour un personnage à 0 PS, encore en vie.");
      Object.assign(f, compterJetMort(f, 0, 1));
      break;
    case "mortRemiseAZero":
      f.jetsMort = { reussites: 0, echecs: 0 };
      f.decede = false;
      break;
    case "pv":
      f.pvActuels = entier(m.valeur, 0, pvMax(f), "Points de volonté");
      break;
    case "etat": {
      if (!ETATS.some((e) => e.id === m.etat)) throw new ErreurFiche("État inconnu.");
      const sans = f.etats.filter((e) => e !== m.etat);
      f.etats = m.actif === true ? [...sans, m.etat] : sans;
      // Ordre du livre, pour un affichage stable.
      f.etats = ETATS.map((e) => e.id).filter((id) => f.etats.includes(id));
      break;
    }
    case "competence": {
      if (!COMPETENCES.some((c) => c.id === m.id)) throw new ErreurFiche("Compétence inconnue.");
      if (m.valeur === null) delete f.competences[m.id];
      else f.competences[m.id] = entier(m.valeur, NIVEAU_MIN, NIVEAU_MAX, "Niveau");
      break;
    }
    case "ajouterEcole": {
      if (f.ecoles.length >= ECOLES_MAX) throw new ErreurFiche(`${ECOLES_MAX} écoles au plus.`);
      const nom = ligne(m.nom, "École de magie");
      if (nom === "") throw new ErreurFiche("Donne un nom à l'école de magie.");
      f.ecoles.push({ id: nouvelId(), nom, niveau: entier(m.niveau, NIVEAU_MIN, NIVEAU_MAX, "Niveau") });
      break;
    }
    case "ecole": {
      const ecole = f.ecoles.find((e) => e.id === m.id);
      if (!ecole) throw new ErreurFiche("Cette école n'existe plus.");
      const nom = ligne(m.nom, "École de magie");
      if (nom === "") throw new ErreurFiche("Donne un nom à l'école de magie.");
      ecole.nom = nom;
      ecole.niveau = entier(m.niveau, NIVEAU_MIN, NIVEAU_MAX, "Niveau");
      break;
    }
    case "heroique": {
      if (!HEROIQUES.some((h) => h.id === m.id)) throw new ErreurFiche("Capacité héroïque inconnue.");
      const sans = (f.heroiques ?? []).filter((h) => h !== m.id);
      f.heroiques = m.actif === true ? [...sans, m.id] : sans;
      break;
    }
    case "retirerEcole":
      f.ecoles = f.ecoles.filter((e) => e.id !== m.id);
      f.progression = f.progression.filter((cle) => cle !== m.id);
      break;
    case "apparence":
    case "faiblesse":
      f[m.champ] = texte(m.valeur, PHRASE_MAX, m.champ === "apparence" ? "Apparence" : "Faiblesse")
        .replace(/\s+/g, " ")
        .trim();
      break;
    case "rations":
      f.rations = entier(m.valeur, 0, RATIONS_MAX, "Rations");
      break;
    case "bourse": {
      if (!["or", "argent", "cuivre"].includes(m.piece)) throw new ErreurFiche("Pièce inconnue.");
      f.bourse[m.piece] = entier(m.valeur, 0, PIECES_MAX, "Pièces");
      break;
    }
    case "deplacement":
      f.deplacementFixe = m.valeur === null ? null : entier(m.valeur, DEPLACEMENT_MIN, DEPLACEMENT_MAX, "Déplacement");
      break;
    case "psMax":
    case "pvMax": {
      const fixe = m.valeur === null ? null : entier(m.valeur, MAX_FIXE_MIN, MAX_FIXE_MAX, "Maximum");
      if (m.champ === "psMax") f.psMaxFixe = fixe;
      else f.pvMaxFixe = fixe;
      f.psActuels = Math.min(f.psActuels, psMax(f));
      f.pvActuels = Math.min(f.pvActuels, pvMax(f));
      break;
    }
    case "ajouterObjet": {
      const minuscule = m.minuscule === true;
      const liste = minuscule ? f.minuscules : f.inventaire;
      const max = minuscule ? MINUSCULES_MAX : OBJETS_MAX;
      if (liste.length >= max) throw new ErreurFiche(minuscule ? `${max} objets minuscules au plus.` : `${max} objets au plus.`);
      const nom = ligne(m.nom, "Objet");
      if (nom === "") throw new ErreurFiche("Donne un nom à l'objet.");
      liste.push({ id: nouvelId(), nom, poids: minuscule ? 0 : entier(m.poids, 1, POIDS_MAX, "Poids"), ...lireDescription(m.description) });
      break;
    }
    case "objet": {
      const minuscule = f.minuscules.find((o) => o.id === m.id);
      const objet = minuscule ?? f.inventaire.find((o) => o.id === m.id);
      if (!objet) throw new ErreurFiche("Cet objet n'est plus dans l'inventaire.");
      const nom = ligne(m.nom, "Objet");
      if (nom === "") throw new ErreurFiche("Donne un nom à l'objet.");
      objet.nom = nom;
      objet.poids = minuscule ? 0 : entier(m.poids, 1, POIDS_MAX, "Poids");
      if (m.description !== undefined) {
        delete objet.description;
        Object.assign(objet, lireDescription(m.description));
      }
      break;
    }
    case "retirerObjet":
      f.inventaire = f.inventaire.filter((o) => o.id !== m.id);
      f.minuscules = f.minuscules.filter((o) => o.id !== m.id);
      break;
    case "ongletCache": {
      if (!ONGLETS_FICHE.some((o) => o.id === m.onglet)) throw new ErreurFiche("Onglet inconnu.");
      const autres = f.ongletsCaches.filter((o) => o !== m.onglet);
      f.ongletsCaches = m.actif === true ? [...autres, m.onglet] : autres;
      break;
    }
    case "sacADos":
      f.sacADos = m.actif === true;
      break;
    case "arme": {
      const a = m.arme ?? ({} as Partial<Arme>);
      const propre = lireArmeSaisie(a);
      const existante = a.id ? f.armes.find((x) => x.id === a.id) : undefined;
      if (a.id && !existante) throw new ErreurFiche("Cette arme n'est plus sur la fiche.");
      if (existante) {
        delete existante.description;
        Object.assign(existante, propre);
      }
      else {
        if (f.armes.length >= ARMES_MAX) throw new ErreurFiche(`${ARMES_MAX} armes au plus.`);
        const enMain = f.armes.filter((x) => x.enMain).length < ARMES_EN_MAIN_MAX;
        f.armes.push({ id: nouvelId(), ...propre, enMain });
      }
      break;
    }
    case "retirerArme":
      f.armes = f.armes.filter((a) => a.id !== m.id);
      break;
    case "ajouterSort": {
      const s = lireModeleSort(m.sort);
      if (f.sorts.length >= SORTS_MAX) throw new ErreurFiche(`${SORTS_MAX} sorts au plus.`);
      if (f.sorts.some((x) => x.nom.toLowerCase() === s.nom.toLowerCase())) throw new ErreurFiche(`${s.nom} est déjà sur la fiche.`);
      // Préparé d'office s'il reste de la place (un tour de magie l'est toujours).
      f.sorts.push({ id: nouvelId(), ...s, prepare: estTour(s) || sortsPrepares(f) < sortsPreparesMax(f) });
      break;
    }
    case "retirerSort":
      f.sorts = f.sorts.filter((x) => x.id !== m.id);
      break;
    case "preparerSort": {
      const s = f.sorts.find((x) => x.id === m.id);
      if (!s) throw new ErreurFiche("Ce sort n'est plus sur la fiche.");
      if (estTour(s)) throw new ErreurFiche("Un tour de magie est toujours préparé.");
      if (m.prepare === true && !s.prepare && sortsPrepares(f) >= sortsPreparesMax(f)) {
        throw new ErreurFiche(`${sortsPreparesMax(f)} sorts préparés au plus (chance de base de l'INT) : retire d'abord la préparation d'un autre.`);
      }
      s.prepare = m.prepare === true;
      break;
    }
    case "ordreArmes":
      f.armes = reordonner(f.armes, m.ids);
      break;
    case "ordreProtections":
      f.protections = reordonner(f.protections, m.ids);
      break;
    case "ordreSorts":
      f.sorts = reordonner(f.sorts, m.ids);
      break;
    case "armeEnMain": {
      const arme = f.armes.find((a) => a.id === m.id);
      if (!arme) throw new ErreurFiche("Cette arme n'est plus sur la fiche.");
      if (m.actif === true && !arme.enMain && f.armes.filter((a) => a.enMain).length >= ARMES_EN_MAIN_MAX) {
        throw new ErreurFiche(`${ARMES_EN_MAIN_MAX} armes à portée de main au plus : range d'abord une arme au sac.`);
      }
      arme.enMain = m.actif === true;
      break;
    }
    case "armeLancee": {
      const arme = f.armes.find((a) => a.id === m.id);
      if (!arme) throw new ErreurFiche("Cette arme n'est plus sur la fiche.");
      if (!peutSeLancer(arme)) throw new ErreurFiche("Cette arme ne se lance pas.");
      arme.lancee = m.actif === true;
      break;
    }
    case "protection": {
      const p = m.protection ?? ({} as Partial<Protection>);
      if (p.genre !== "armure" && p.genre !== "heaume") throw new ErreurFiche("Armure ou heaume ?");
      const nom = ligne(p.nom ?? "", p.genre === "armure" ? "Armure" : "Heaume");
      if (nom === "") throw new ErreurFiche(p.genre === "armure" ? "Donne un nom à l'armure." : "Donne un nom au heaume.");
      const connus = [...COMPETENCES.map((c) => c.id as string), FLEAU_DISTANCE];
      const fleaux = Array.isArray(p.fleaux) ? p.fleaux.map(String) : [];
      if (fleaux.some((x) => !connus.includes(x))) throw new ErreurFiche("Compétence inconnue.");
      const matiere = p.genre === "armure" && p.matiere ? p.matiere : null;
      if (matiere !== null && !MATIERES.some((x) => x.id === matiere)) throw new ErreurFiche("Matière inconnue.");
      const propre: Omit<Protection, "id" | "portee"> = {
        genre: p.genre,
        nom,
        matiere,
        indice: entier(p.indice ?? 0, 0, INDICE_MAX, "Indice d'armure"),
        fleaux: [...new Set(fleaux)],
      };
      const existante = p.id ? f.protections.find((x) => x.id === p.id) : undefined;
      if (p.id && !existante) throw new ErreurFiche("Cette protection n'est plus sur la fiche.");
      if (existante) {
        Object.assign(existante, propre);
        if (existante.portee) porterSeule(f, existante);
      } else {
        if (f.protections.length >= PROTECTIONS_MAX) throw new ErreurFiche(`${PROTECTIONS_MAX} armures et heaumes au plus.`);
        // Portée d'office si l'on ne porte rien de ce genre, sinon rangée au sac.
        const portee = !f.protections.some((x) => x.portee && x.genre === propre.genre);
        f.protections.push({ id: nouvelId(), ...propre, portee });
      }
      break;
    }
    case "retirerProtection":
      f.protections = f.protections.filter((p) => p.id !== m.id);
      break;
    case "protectionPortee": {
      const p = f.protections.find((x) => x.id === m.id);
      if (!p) throw new ErreurFiche("Cette protection n'est plus sur la fiche.");
      p.portee = m.actif === true;
      if (p.portee) porterSeule(f, p);
      break;
    }
    case "retirerAvatar":
      f.avatar = null;
      break;
    case "progression": {
      const connue = COMPETENCES.some((c) => c.id === m.id) || f.ecoles.some((e) => e.id === m.id);
      if (!connue) throw new ErreurFiche("Compétence inconnue.");
      const sans = f.progression.filter((cle) => cle !== m.id);
      f.progression = m.actif === true ? [...sans, m.id] : sans;
      break;
    }
    case "texte": {
      if (!TEXTES.some((t) => t.id === m.id)) throw new ErreurFiche("Zone de texte inconnue.");
      f.textes[m.id] = texte(m.valeur, m.id === "histoire" ? HISTOIRE_MAX : TEXTE_LONG_MAX, "Texte");
      break;
    }
    default:
      throw new ErreurFiche("Modification inconnue.");
  }
  return f;
}

// ---------------------------------------------------------------------------
// Jets depuis la fiche

export type CibleJetFiche =
  | { type: "competence"; id: IdCompetence }
  | { type: "carac"; carac: Carac }
  | { type: "ecole"; id: string }
  /** Attaque ou parade avec une arme de la fiche. */
  | { type: "attaque"; armeId: string; manoeuvre?: IdManoeuvre | null; cibleATerre?: boolean; surprise?: boolean }
  | { type: "parade"; armeId: string };

/**
 * Ce qu'on lance en cliquant sur la fiche : libellé, valeur, et l'état qui ajoute un fléau.
 * Les écoles de magie dépendent de l'INT.
 */
/** Ce que l'arme du jet retient des modificateurs (pour le journal et les dégâts). */
function drapeaux(m: ModificateursAttaque, supplement: string | null): Partial<ArmeDuJet> {
  return {
    ...(m.manoeuvre ? { manoeuvre: m.manoeuvre } : {}),
    ...(supplement ? { supplement } : {}),
    ...(m.cibleATerre ? { cibleATerre: true } : {}),
    ...(m.surprise ? { surprise: true } : {}),
  };
}

export function preparerJetFiche(
  f: Fiche,
  cible: CibleJetFiche,
): { libelle: string; valeur: number; etat: IdEtat | null; equipement: string[]; faveurs?: number; arme?: ArmeDuJet } {
  if (cible?.type === "carac") {
    if (!CARACS.includes(cible.carac)) throw new ErreurFiche("Caractéristique inconnue.");
    return {
      libelle: `${NOMS_CARACS[cible.carac]} (${cible.carac})`,
      valeur: f.caracs[cible.carac],
      etat: etatGenant(f, cible.carac),
      equipement: [],
    };
  }
  if (cible?.type === "competence") {
    const c = COMPETENCES.find((x) => x.id === cible.id);
    if (!c) throw new ErreurFiche("Compétence inconnue.");
    return {
      libelle: c.nom,
      valeur: niveauCompetence(f, c.id).niveau,
      etat: etatGenant(f, c.carac),
      equipement: fleauxEquipement(f, c.id),
    };
  }
  if (cible?.type === "ecole") {
    const e = f.ecoles.find((x) => x.id === cible.id);
    if (!e) throw new ErreurFiche("Cette école n'existe plus.");
    return { libelle: e.nom, valeur: e.niveau, etat: etatGenant(f, "INT"), equipement: [] };
  }
  if (cible?.type === "attaque" || cible?.type === "parade") {
    const a = f.armes.find((x) => x.id === cible.armeId);
    if (!a) throw new ErreurFiche("Cette arme n'est plus sur la fiche.");
    if (a.lancee) throw new ErreurFiche(`${a.nom} : lancé. Ramasse l'arme d'abord (décoche « lancé »).`);
    const c = COMPETENCES.find((x) => x.id === a.competence);
    if (!c) throw new ErreurFiche("Compétence inconnue.");
    const mods = cible.type === "attaque" ? lireModificateurs(cible) : null;
    if (mods?.manoeuvre && !manoeuvresPossibles(a, COMPETENCES_DISTANCE.includes(c.id)).includes(mods.manoeuvre)) {
      throw new ErreurFiche(`${manoeuvre(mods.manoeuvre)?.nom} : impossible avec ${a.nom}.`);
    }
    // Agripper : toujours en Bagarre, quelle que soit l'arme en main.
    if (mods?.manoeuvre === "agripper") {
      const effets = effetsAttaque(mods, { degats: "", traits: "" });
      return {
        libelle: "Agripper (Bagarre)",
        valeur: niveauCompetence(f, COMPETENCE_BAGARRE).niveau,
        etat: etatGenant(f, "FOR"),
        equipement: fleauxEquipement(f, COMPETENCE_BAGARRE),
        faveurs: effets.faveurs,
        arme: { action: "attaque", nom: "Agripper", competence: COMPETENCE_BAGARRE, degats: "", bonus: null, degatsLances: false, ...drapeaux(mods, null) },
      };
    }
    // FOR requise (règle du livre) : fléau sur les attaques et les parades, ou arme inutilisable.
    const force = forceArme(f, a);
    if (force === "inutilisable") throw new ErreurFiche(`FOR ${a.forRequise} requise : ${a.nom} est inutilisable.`);
    const effets = mods ? effetsAttaque(mods, a) : { faveurs: 0, fleaux: [], degats: a.degats, supplement: null };
    const action = cible.type === "parade" ? "Parade" : mods?.manoeuvre ? (manoeuvre(mods.manoeuvre)?.nom ?? "Attaque") : "Attaque";
    return {
      libelle: `${action === "Trouver le point faible" ? "Point faible" : action} : ${a.nom}`,
      valeur: niveauCompetence(f, c.id).niveau,
      etat: etatGenant(f, c.carac),
      equipement: [...fleauxEquipement(f, c.id), ...(force === "fleau" ? [`FOR ${a.forRequise} requise`] : []), ...effets.fleaux],
      faveurs: effets.faveurs,
      arme: {
        action: cible.type,
        nom: a.nom,
        competence: c.id,
        degats: effets.degats,
        bonus: a.sansBonus ? null : bonusDegats(f.caracs[c.carac]),
        degatsLances: false,
        ...(aLeTrait(a.traits, "perforant") ? { perforante: true } : {}),
        // Une arme lancée est une attaque à distance (ni attaque de plus sur un Dragon, ni repousser).
        ...(COMPETENCES_DISTANCE.includes(c.id) || mods?.manoeuvre === "lancer" ? { distance: true } : {}),
        ...(mods ? drapeaux(mods, effets.supplement) : {}),
      },
    };
  }
  throw new ErreurFiche("Jet inconnu.");
}

// ---------------------------------------------------------------------------
// Jets contre la mort (à 0 PS)

/** Trois réussites : le personnage récupère 1D6 PS ; trois échecs : il meurt. */
export const JETS_MORT_LIMITE = 3;

/** Ajoute des réussites et des échecs ; le personnage meurt au troisième échec. */
function compterJetMort(f: Fiche, reussites: number, echecs: number): Pick<Fiche, "jetsMort" | "decede"> {
  const jetsMort = {
    reussites: Math.min(JETS_MORT_LIMITE, f.jetsMort.reussites + reussites),
    echecs: Math.min(JETS_MORT_LIMITE, f.jetsMort.echecs + echecs),
  };
  return { jetsMort, decede: jetsMort.echecs >= JETS_MORT_LIMITE };
}

/** Issue d'un jet contre la mort, pour le journal. */
export interface IssueJetMort {
  reussites: number;
  echecs: number;
  /** « sauve » : trois réussites, PS rendus ; « mort » : trois échecs ; null : on continue. */
  issue: "sauve" | "mort" | null;
  psRendus: number | null;
}

/**
 * Applique un jet contre la mort (jet de CON déjà lancé) : un Dragon compte pour deux réussites,
 * un Démon pour deux échecs. Trois réussites : 1D6 PS rendus (`d6()`) et compteurs remis à zéro.
 */
export function appliquerJetMort(
  avant: Fiche,
  jet: { reussi: boolean; dragon: boolean; demon: boolean },
  d6: () => number,
): { fiche: Fiche; issue: IssueJetMort } {
  if (avant.psActuels > 0 || avant.decede) throw new ErreurFiche("Seulement pour un personnage à 0 PS, encore en vie.");
  const f: Fiche = structuredClone(avant);
  const reussites = jet.dragon ? 2 : jet.reussi ? 1 : 0;
  const echecs = jet.demon ? 2 : jet.reussi ? 0 : 1;
  Object.assign(f, compterJetMort(f, reussites, echecs));
  const compte = { ...f.jetsMort };
  if (f.decede) return { fiche: f, issue: { ...compte, issue: "mort", psRendus: null } };
  if (f.jetsMort.reussites >= JETS_MORT_LIMITE) {
    const psRendus = Math.min(psMax(f), d6());
    f.psActuels = psRendus;
    f.jetsMort = { reussites: 0, echecs: 0 };
    return { fiche: f, issue: { ...compte, issue: "sauve", psRendus } };
  }
  return { fiche: f, issue: { ...compte, issue: null, psRendus: null } };
}

/** Sauvé par des SOINS réussis (ou la magie) : fin des jets contre la mort, 1D6 PS rendus. */
export function sauverLaVie(avant: Fiche, d6: () => number): { fiche: Fiche; psRendus: number } {
  if (avant.psActuels > 0 || avant.decede) throw new ErreurFiche("Seulement pour un personnage à 0 PS, encore en vie.");
  const f: Fiche = structuredClone(avant);
  const psRendus = Math.min(psMax(f), d6());
  f.psActuels = psRendus;
  f.jetsMort = { reussites: 0, echecs: 0 };
  return { fiche: f, psRendus };
}

/** Une seule armure et un seul heaume portés : les autres du même genre vont au sac. */
function porterSeule(f: Fiche, portee: Protection): void {
  for (const x of f.protections) if (x !== portee && x.genre === portee.genre) x.portee = false;
}
