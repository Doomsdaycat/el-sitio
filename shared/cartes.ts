// Cartes du jeu : armes de fortune (posées sur la grille par le MJ) et trésors (tirés au hasard).
// Le texte vient des cartes du jeu : rangé dans la base, importé par le MJ (Gestion › Cartes),
// jamais dans le dépôt. Ici, seulement la mécanique : lire un fichier, tirer un trésor.

import type { Article } from "./articles.ts";
import type { ModeleArme } from "./fiche.ts";

export type GenreCarte = "fortune" | "tresor";
export type Piece = "PO" | "PA" | "PC";

export interface CarteJeu {
  /** Identifiant stable : rang dans le fichier importé. */
  id: string;
  genre: GenreCarte;
  titre: string;
  /** Icône de l'objet sur la grille (arme de fortune), facultative. */
  icone?: string;
  /** Texte de la carte (une ligne par règle), ou vide. */
  texte: string;
  /** Trésor en pièces : « 2D6×5 PO » (dés, multiplicateur facultatif, pièce). */
  valeur: string | null;
  /** Sous-table : « 1D6 » et une ligne par résultat (« Saphir : 15 PO », « Cape »). */
  de: string | null;
  lignes: string[];
}

export const CARTES_MAX = 200;
export const TITRE_CARTE_MAX = 60;
export const TEXTE_CARTE_MAX = 1500;
export const LIGNE_CARTE_MAX = 120;

export const GENRES_CARTES: { id: GenreCarte; nom: string }[] = [
  { id: "fortune", nom: "Armes de fortune" },
  { id: "tresor", nom: "Trésors" },
];

export class ErreurCarte extends Error {}

const VALEUR = /^(\d*)D(\d+)\s*(?:[×x*]\s*(\d+))?\s*(PO|PA|PC)$/i;
const DE = /^1D(\d+)$/i;

/** Lit « 2D6×5 PO » : nombre de dés, faces, multiplicateur, pièce ; null si illisible. */
export function lireValeur(v: string): { nombre: number; faces: number; fois: number; piece: Piece } | null {
  const m = VALEUR.exec(v.trim());
  if (!m) return null;
  const nombre = m[1] ? Number(m[1]) : 1;
  const faces = Number(m[2]);
  const fois = m[3] ? Number(m[3]) : 1;
  if (nombre < 1 || nombre > 10 || faces < 2 || faces > 100 || fois < 1 || fois > 1000) return null;
  return { nombre, faces, fois, piece: m[4].toUpperCase() as Piece };
}

/** Valeur en pièces écrite au bout d'une ligne de sous-table (« Saphir : 15 PO »), ou null. */
export function valeurDeLigne(ligne: string): { montant: number; piece: Piece } | null {
  const m = /(\d+)\s*(PO|PA|PC)\s*$/i.exec(ligne);
  return m ? { montant: Number(m[1]), piece: m[2].toUpperCase() as Piece } : null;
}

/** Nom de l'objet d'une ligne de sous-table : « Saphir : 15 PO » donne « Saphir ». */
export const nomDeLigne = (ligne: string): string => ligne.split(" : ")[0].trim();

const texteCourt = (v: unknown, max: number, quoi: string): string => {
  if (v === undefined || v === null) return "";
  if (typeof v !== "string") throw new ErreurCarte(`${quoi} : texte attendu.`);
  const t = v.trim();
  if (t.length > max) throw new ErreurCarte(`${quoi} : ${max} caractères au plus.`);
  return t;
};

/** Vérifie un fichier de cartes (liste JSON) ; une erreur dit quelle carte ne va pas. */
export function lireCartes(donnees: unknown): CarteJeu[] {
  if (!Array.isArray(donnees)) throw new ErreurCarte("Le fichier doit contenir une liste de cartes.");
  if (donnees.length > CARTES_MAX) throw new ErreurCarte(`${CARTES_MAX} cartes au plus.`);
  return donnees.map((brut, i) => {
    const b = (brut ?? {}) as Record<string, unknown>;
    const ou = `Carte ${i + 1}`;
    if (b.genre !== "fortune" && b.genre !== "tresor") throw new ErreurCarte(`${ou} : genre « fortune » ou « tresor » attendu.`);
    const titre = texteCourt(b.titre, TITRE_CARTE_MAX, ou);
    if (!titre) throw new ErreurCarte(`${ou} : titre manquant.`);
    const texte = texteCourt(b.texte, TEXTE_CARTE_MAX, `${ou} (${titre})`);
    const valeur = texteCourt(b.valeur, 20, `${ou} (${titre})`) || null;
    if (valeur && !lireValeur(valeur)) throw new ErreurCarte(`${ou} (${titre}) : valeur illisible (exemple : « 2D6×5 PO »).`);
    const de = texteCourt(b.de, 6, `${ou} (${titre})`) || null;
    const lignes = Array.isArray(b.lignes) ? b.lignes.map((l) => texteCourt(l, LIGNE_CARTE_MAX, `${ou} (${titre})`)) : [];
    if (de || lignes.length > 0) {
      const m = de ? DE.exec(de) : null;
      if (!m || Number(m[1]) !== lignes.length) {
        throw new ErreurCarte(`${ou} (${titre}) : la sous-table doit avoir une ligne par face du dé (« 1D6 » et six lignes).`);
      }
    }
    if (b.genre === "fortune" && !texte) throw new ErreurCarte(`${ou} (${titre}) : une arme de fortune a besoin de son texte.`);
    const icone = texteCourt(b.icone, 8, `${ou} (${titre}) : icône`);
    return { id: String(i + 1), genre: b.genre, titre, ...(icone ? { icone } : {}), texte, valeur, de: de ? de.toUpperCase() : null, lignes };
  });
}

/** Objet ou arme de la bibliothèque du MJ, copié tel qu'il est donné. */
export type DonTresor = { genre: "article"; article: Article } | { genre: "arme"; arme: ModeleArme };

/** Trésor tiré au hasard, tel qu'il entre au journal. */
export interface ResultatTresor {
  type: "tresor";
  titre: string;
  texte: string;
  /** Sous-table : dé lancé, sa valeur et la ligne obtenue. */
  sousTable: { faces: number; de: number; ligne: string } | null;
  /** Pièces : dés lancés, multiplicateur, total et pièce. */
  pieces: { des: number[]; faces: number; fois: number; total: number; piece: Piece } | null;
  /** Personnage qui l'a reçu (bourse ou inventaire), une seule fois. */
  donneA?: string;
  /** Tiré en ouvrant un coffre de la grille. */
  coffre?: boolean;
  /** Contenu écrit par le MJ (pas une carte) : le texte est ce qu'on donne. */
  ecrit?: boolean;
  /** Objet ou arme de la bibliothèque du MJ (copie du moment où le coffre est ouvert). */
  don?: DonTresor;
}

/**
 * Tire un trésor : une carte au hasard parmi les trésors, puis ses dés (valeur en pièces,
 * sous-table). `tirage(faces)` rend un nombre de 1 à faces (le serveur passe son tirage).
 */
export function tirerTresor(cartes: CarteJeu[], tirage: (faces: number) => number): ResultatTresor | null {
  const tresors = cartes.filter((c) => c.genre === "tresor");
  if (tresors.length === 0) return null;
  return tirerCarteTresor(tresors[tirage(tresors.length) - 1], tirage);
}

/** Lance les dés d'une carte de trésor choisie (valeur en pièces, sous-table). */
export function tirerCarteTresor(carte: CarteJeu, tirage: (faces: number) => number): ResultatTresor {
  let pieces: ResultatTresor["pieces"] = null;
  const v = carte.valeur ? lireValeur(carte.valeur) : null;
  if (v) {
    const des = Array.from({ length: v.nombre }, () => tirage(v.faces));
    pieces = { des, faces: v.faces, fois: v.fois, total: des.reduce((a, b) => a + b, 0) * v.fois, piece: v.piece };
  }
  let sousTable: ResultatTresor["sousTable"] = null;
  if (carte.lignes.length > 0) {
    const de = tirage(carte.lignes.length);
    sousTable = { faces: carte.lignes.length, de, ligne: carte.lignes[de - 1] };
  }
  return { type: "tresor", titre: carte.titre, texte: carte.texte, sousTable, pieces };
}

/** Pièces seules écrites par le MJ (« 12 PO ») : elles vont à la bourse. */
const PIECES_SEULES = /^\s*(\d{1,6})\s*(PO|PA|PC)\s*\.?\s*$/i;

/** Contenu écrit par le MJ, tel qu'il entre au journal à l'ouverture du coffre. */
export function contenuEcrit(texte: string): ResultatTresor {
  const m = PIECES_SEULES.exec(texte);
  const pieces = m ? { des: [], faces: 0, fois: 1, total: Number(m[1]), piece: m[2].toUpperCase() as Piece } : null;
  return { type: "tresor", titre: "Contenu du coffre", texte, sousTable: null, pieces, coffre: true, ecrit: true };
}

/** Objet ou arme de la bibliothèque trouvé dans un coffre, tel qu'il entre au journal. */
export function tresorDuDon(don: DonTresor): ResultatTresor {
  const objet = don.genre === "arme" ? don.arme : don.article;
  return { type: "tresor", titre: objet.nom, texte: objet.description ?? "", sousTable: null, pieces: null, don };
}

/**
 * Ce que reçoit le personnage : des pièces (carte de pièces, ou ligne avec une valeur), ou un objet
 * pour l'inventaire (la ligne de la sous-table, sinon le titre de la carte).
 */
export function gainTresor(r: ResultatTresor): { pieces: { montant: number; piece: Piece } | null; objet: string } {
  if (r.pieces) return { pieces: { montant: r.pieces.total, piece: r.pieces.piece }, objet: "" };
  if (r.don) return { pieces: null, objet: r.titre };
  // Contenu écrit : le texte devient l'objet de l'inventaire (60 caractères au plus).
  if (r.ecrit) return { pieces: null, objet: r.texte.replace(/\s+/g, " ").trim().slice(0, 60) };
  const ligne = r.sousTable?.ligne ?? "";
  const valeur = ligne ? valeurDeLigne(ligne) : null;
  const objet = ligne ? `${r.titre} : ${nomDeLigne(ligne)}${valeur ? ` (${valeur.montant} ${valeur.piece})` : ""}` : r.titre;
  return { pieces: null, objet };
}

/** Un piège (jet d'ESQUIVE demandé par la carte) : on ne le « donne » pas. */
export const estPiege = (r: Pick<ResultatTresor, "texte" | "don">): boolean => !r.don && /jet d'ESQUIVE/i.test(r.texte);
