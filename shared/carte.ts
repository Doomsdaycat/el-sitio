// Carte de combat : grille, pions et distances. Partagé entre le serveur et l'interface.
//
// Règles du livre (chapitre 4) : une case = 2 m × 2 m ; on peut se déplacer en diagonale.
// Choix validé avec Antoine : une diagonale compte 2 m, comme un pas tout droit
// (le livre compte une case diagonale comme « à moins de deux mètres » pour le corps à corps).

import type { Affaiblissement } from "./affaibli.ts";
import { premierCaractere } from "./emoji.ts";

export const METRES_PAR_CASE = 2;

/** Grille posée sur l'image, en pixels de l'image d'origine. */
export interface Grille {
  /** Côté d'une case. */
  taille: number;
  /** Décalage du coin d'une case par rapport au coin haut-gauche de l'image (0 ≤ décalage < taille). */
  decalageX: number;
  decalageY: number;
  visible: boolean;
}

export const GRILLE_PAR_DEFAUT: Grille = { taille: 70, decalageX: 0, decalageY: 0, visible: true };
export const TAILLE_CASE_MIN = 10;
export const TAILLE_CASE_MAX = 1000;

export type TypePion = "pj" | "pnj";

/**
 * État d'un pion : « mort » pour un PNJ ou un monstre, « à terre » pour un personnage joueur
 * (à zéro PS, il peut encore être sauvé).
 */
export type EtatPion = "normal" | "mort" | "a-terre";

/**
 * Marqueurs de situation posés par le MJ sur un pion (en plus des six états de la fiche) :
 * effets décrits par les règles (poison, terreur, sorts, survie). Simple rappel, rien n'est
 * automatisé. Sur un personnage joueur, le marqueur suit le personnage dans toutes les scènes.
 */
export const MARQUEURS = [
  { id: "empoisonne", nom: "Empoisonné", feminin: "Empoisonnée", icone: "🧪", aide: "Poison mortel : 1D6 dégâts à chacun de ses tours, jusqu'à un antidote." },
  { id: "paralyse", nom: "Paralysé", feminin: "Paralysée", icone: "⛓️", aide: "Ni déplacement ni action ; un jet (CON ou VOL selon la cause) à chaque tour pour s'en libérer." },
  { id: "endormi", nom: "Endormi", feminin: "Endormie", icone: "💤", aide: "Dort profondément ; se réveille s'il subit des dégâts." },
  { id: "agrippe", nom: "Agrippé", feminin: "Agrippée", icone: "✊", aide: "Tenu par un adversaire ; BAGARRE en opposition pour se libérer." },
  { id: "aveugle", nom: "Aveuglé", feminin: "Aveuglée", icone: "🕶️", aide: "Comme dans l'obscurité totale : pas de course ni d'attaque à distance, INTUITION avant le corps à corps." },
  { id: "concentration", nom: "Concentration", feminin: "Concentration", icone: "🔮", aide: "Maintient un sort ; cesse s'il agit, subit des dégâts ou rate un jet de VOL contre la terreur." },
  { id: "blessure", nom: "Blessure grave", feminin: "Blessure grave", icone: "🩸", aide: "Blessure grave en cours de guérison (voir la table)." },
  { id: "affame", nom: "Affamé", feminin: "Affamée", icone: "🍖", aide: "Ne récupère ni PS, ni PV, ni états (sauf magie) ; 1 dégât par jour sans manger." },
  { id: "gele", nom: "Gelé", feminin: "Gelée", icone: "❄️", aide: "A froid : ne récupère ni PS, ni PV, ni états tant qu'il ne s'est pas réchauffé." },
  { id: "sans-sommeil", nom: "Privé de sommeil", feminin: "Privée de sommeil", icone: "🥱", aide: "Ne récupère ni PV ni états ; perd 1D6 PV par intervalle éveillé." },
] as const;

export type IdMarqueur = (typeof MARQUEURS)[number]["id"];

/** Nom d'un marqueur accordé au personnage (« Affamée » pour un personnage au féminin). */
export function nomMarqueur(m: (typeof MARQUEURS)[number], feminin: boolean): string {
  return feminin ? m.feminin : m.nom;
}

/** Garde les marqueurs connus, sans doublon, dans l'ordre de la liste. */
export function lireMarqueurs(brut: unknown): IdMarqueur[] {
  const liste = Array.isArray(brut) ? brut : [];
  return MARQUEURS.map((m) => m.id).filter((id) => liste.includes(id));
}

/**
 * Statut libre d'un pion (« perché », « caché derrière le bar »…) : un emoji et un texte court
 * écrits par le MJ. Il décrit la situation dans cette scène : il reste sur ce pion, même pour un
 * personnage joueur (les marqueurs, eux, le suivent partout).
 */
export interface StatutLibre {
  icone: string;
  texte: string;
}

export const STATUTS_MAX = 3;
export const STATUT_TEXTE_MAX = 24;
export const ICONE_STATUT = "📌";

/** Garde les statuts qui ont un texte, nettoyés, sans doublon de texte. */
export function lireStatuts(brut: unknown): StatutLibre[] {
  const statuts: StatutLibre[] = [];
  for (const s of Array.isArray(brut) ? brut : []) {
    const texte = typeof s?.texte === "string" ? s.texte.replace(/\s+/g, " ").trim().slice(0, STATUT_TEXTE_MAX).trim() : "";
    if (texte === "" || statuts.some((x) => x.texte === texte)) continue;
    statuts.push({ icone: premierCaractere(s.icone) || ICONE_STATUT, texte });
  }
  return statuts.slice(0, STATUTS_MAX);
}

/** Ce que montre un pion : ses statuts libres d'abord, puis ses marqueurs. */
export function rappelsPion(pion: Pick<Pion, "statuts" | "marqueurs">, feminin: boolean): { icone: string; nom: string }[] {
  return [
    ...pion.statuts.map((s) => ({ icone: s.icone, nom: s.texte })),
    ...MARQUEURS.filter((m) => pion.marqueurs.includes(m.id)).map((m) => ({ icone: m.icone, nom: nomMarqueur(m, feminin) })),
  ];
}

/**
 * Ce que les pions d'un personnage joueur disent de lui, montré sur sa fiche : ses marqueurs (les
 * mêmes dans toutes les scènes) ; à terre et statuts libres, d'après son pion de la scène montrée.
 */
export interface Situation {
  marqueurs: IdMarqueur[];
  aTerre: boolean;
  statuts: StatutLibre[];
}

/** États possibles selon le type de pion. */
export const ETATS_PION: Record<TypePion, EtatPion[]> = {
  pnj: ["normal", "mort", "a-terre"],
  pj: ["normal", "a-terre"],
};

export interface Pion {
  id: string;
  type: TypePion;
  /** Pion de personnage joueur : son joueur (son nom vient de la fiche). */
  joueurId: number | null;
  /** Nom d'un pion de PNJ ou de monstre (vide pour un personnage joueur). */
  nom: string;
  couleur: string;
  /** Côté en cases : 1 (humanoïde), 2, 3 ou 4 (monstres grands et énormes). */
  taille: TaillePion;
  /** Case du coin haut-gauche. */
  col: number;
  lig: number;
  etat: EtatPion;
  /** PNJ caché aux joueurs (le MJ le voit en transparence ; les joueurs ne le reçoivent pas). */
  cache: boolean;
  /** Image d'un pion de PNJ (bibliothèque du MJ), ou rien. Un PJ prend l'avatar de sa fiche. */
  image: string | null;
  /** Marqueurs de situation (Empoisonné, Endormi…), posés par le MJ. */
  marqueurs: IdMarqueur[];
  /** Statuts libres écrits par le MJ, propres à ce pion (à cette scène). */
  statuts: StatutLibre[];
  /** Dégâts affaiblis d'un PNJ (MJ seulement ; absent ou null : normaux). */
  affaibli?: Affaiblissement | null;
  /** PNJ placé depuis la bibliothèque : sa fiche (MJ seulement). */
  pnjId: string | null;
  /** PS d'un PNJ placé depuis la bibliothèque, portés par le pion (MJ seulement). */
  ps: { actuels: number; max: number } | null;
}

export type TaillePion = 1 | 2 | 3 | 4;
export const TAILLES_PION: TaillePion[] = [1, 2, 3, 4];

export interface EtatCarte {
  image: { id: string; nom: string } | null;
  grille: Grille;
  pions: Pion[];
}

export interface Case {
  col: number;
  lig: number;
}

export const COULEURS_PIONS = [
  { id: "#c9a25b", nom: "Or" },
  { id: "#4f8fd9", nom: "Bleu" },
  { id: "#6fbf73", nom: "Vert" },
  { id: "#b07cd8", nom: "Violet" },
  { id: "#e08a4f", nom: "Orange" },
  { id: "#4fc1c1", nom: "Turquoise" },
  { id: "#d9645a", nom: "Rouge" },
  { id: "#8a8a8a", nom: "Gris" },
  { id: "#3a3a3a", nom: "Noir" },
  { id: "#f0f0f0", nom: "Blanc" },
] as const;

/** Couleur des pions de personnages joueurs, attribuée dans l'ordre des joueurs. */
export const COULEURS_PJ = COULEURS_PIONS.slice(0, 6).map((c) => c.id);
export const COULEUR_PNJ = "#d9645a";

export const CASE_MAX = 999;
export const NOM_PION_MAX = 30;

/** Distance en cases entre deux cases : une diagonale compte comme un pas. */
export function distanceCases(a: Case, b: Case): number {
  return Math.max(Math.abs(a.col - b.col), Math.abs(a.lig - b.lig));
}

export function distanceMetres(a: Case, b: Case): number {
  return distanceCases(a, b) * METRES_PAR_CASE;
}

/** Case qui contient un point de l'image (en pixels de l'image). */
export function caseSous(x: number, y: number, g: Grille): Case {
  return {
    col: Math.floor((x - g.decalageX) / g.taille),
    lig: Math.floor((y - g.decalageY) / g.taille),
  };
}

/** Coin haut-gauche d'une case, en pixels de l'image. */
export function coinCase(c: Case, g: Grille): { x: number; y: number } {
  return { x: g.decalageX + c.col * g.taille, y: g.decalageY + c.lig * g.taille };
}

/** Ramène un décalage entre 0 et la taille d'une case (la grille se répète). */
export function normaliserDecalage(decalage: number, taille: number): number {
  return ((decalage % taille) + taille) % taille;
}

