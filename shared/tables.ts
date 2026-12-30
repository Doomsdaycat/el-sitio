// Tables aléatoires (terreur, blessures graves, incidents…).
//
// Le texte des tables vient du livre : il ne va jamais dans le dépôt (public). Le MJ le saisit
// ou l'importe dans l'onglet « Tables » de Gestion, et il est rangé dans la base. Ce fichier ne
// contient que la mécanique : liste des tables connues, lecture du texte saisi, tirage.

import type { Affaiblissement } from "./affaibli.ts";
import { COMPETENCES_DISTANCE } from "./fiche.ts";

/** Groupes de tables, dans l'ordre d'affichage. */
export const GROUPES_TABLES = ["Combat", "Voyage", "PNJ"] as const;
export type GroupeTable = (typeof GROUPES_TABLES)[number];

/** Les tables connues de l'outil, dans l'ordre d'affichage. */
export const TABLES = [
  { cle: "terreur", nom: "Terreur", faces: 8, groupe: "Combat" },
  { cle: "blessure-grave", nom: "Blessure grave", faces: 20, groupe: "Combat" },
  { cle: "incident-melee", nom: "Incident en mêlée", faces: 6, groupe: "Combat" },
  { cle: "incident-distance", nom: "Incident à distance", faces: 6, groupe: "Combat" },
  { cle: "incident-magique", nom: "Incident magique", faces: 20, groupe: "Combat" },
  { cle: "incident-voyage", nom: "Incident de voyage", faces: 12, groupe: "Voyage" },
  { cle: "chasse", nom: "Chasse", faces: 6, groupe: "Voyage" },
  // Créer un PNJ : une table par trait (le bouton « PNJ au hasard » les lance toutes).
  { cle: "pnj-attitude", nom: "Attitude d'un PNJ", faces: 4, groupe: "PNJ" },
  { cle: "pnj-famille", nom: "Famille d'un PNJ", faces: 6, groupe: "PNJ" },
  { cle: "pnj-motivation", nom: "Motivation d'un PNJ", faces: 8, groupe: "PNJ" },
  { cle: "pnj-profession", nom: "Profession d'un PNJ", faces: 10, groupe: "PNJ" },
  { cle: "pnj-trait", nom: "Trait d'un PNJ", faces: 12, groupe: "PNJ" },
  { cle: "pnj-nom", nom: "Nom d'un PNJ", faces: 20, groupe: "PNJ" },
] as const satisfies readonly { cle: string; nom: string; faces: number; groupe: GroupeTable }[];

export type CleTable = (typeof TABLES)[number]["cle"];

export const estCleTable = (cle: unknown): cle is CleTable => TABLES.some((t) => t.cle === cle);

export const infosTable = (cle: CleTable) => TABLES.find((t) => t.cle === cle)!;

/** Une ligne de table : les résultats de `min` à `max` donnent cet effet. */
export interface LigneTable {
  min: number;
  max: number;
  /** Titre court (« Paralysé »…), facultatif. */
  titre: string;
  /** Effet. */
  texte: string;
}

/** Une table telle que le serveur l'envoie : vide tant que le MJ ne l'a pas remplie. */
export interface TableAleatoire {
  cle: CleTable;
  nom: string;
  faces: number;
  groupe: GroupeTable;
  lignes: LigneTable[];
}

/** Résultat d'un tirage sur une table, rangé dans le journal comme les autres jets. */
export interface ResultatTable {
  type: "table";
  /** Table lancée (null : attaque monstrueuse, tirée dans la fiche du monstre). */
  cle: CleTable | null;
  nom: string;
  faces: number;
  de: number;
  titre: string;
  texte: string;
  /** Attaque monstrueuse : le dé donnait la même attaque que la précédente, on a pris la suivante. */
  repetee?: boolean;
  /** Attaque monstrueuse choisie par le MJ dans la liste : aucun dé lancé (`de` = son numéro). */
  /** Attaque d'un monstre affaibli : rappel pour le MJ, jamais envoyé aux joueurs. */
  affaibli?: Affaiblissement;
  choisie?: boolean;
}

export const TITRE_MAX = 60;
export const TEXTE_LIGNE_MAX = 1000;
export const TEXTE_TABLE_MAX = 20000;

export class ErreurTable extends Error {}

/**
 * Lit le texte saisi par le MJ : une ligne par résultat, qui commence par son numéro
 * (« 3 », « 3-4 », « 3. », « 3 – 4 : »…), puis « Titre : effet », « **Titre.** effet » ou l'effet seul.
 * Une ligne sans numéro prolonge l'effet de la précédente. Chaque résultat de 1 à `faces`
 * doit apparaître une fois et une seule.
 */
export function lireTable(texte: string, faces: number): LigneTable[] {
  if (texte.length > TEXTE_TABLE_MAX) throw new ErreurTable("Texte trop long.");
  const lignes: LigneTable[] = [];
  for (const brute of texte.normalize("NFC").split(/\r?\n/)) {
    const l = brute.replace(/\s+/g, " ").trim();
    if (l === "") continue;
    const m = /^(\d{1,2})(?:\s*[-–—à]\s*(\d{1,2}))?\s*[.):–—-]?\s+(.+)$/.exec(l);
    if (!m) {
      const derniere = lignes.at(-1);
      if (!derniere) throw new ErreurTable(`La première ligne doit commencer par un numéro : « ${l.slice(0, 30)} ».`);
      derniere.texte = `${derniere.texte} ${l}`.slice(0, TEXTE_LIGNE_MAX);
      continue;
    }
    const min = Number(m[1]);
    const max = m[2] ? Number(m[2]) : min;
    if (min < 1 || max > faces || max < min) throw new ErreurTable(`Résultat hors du dé (1 à ${faces}) : « ${l.slice(0, 30)} ».`);
    // Titre : « **Titre.** effet » (gras, comme dans le livre) ou « Titre : effet » (titre court,
    // sans point) ; sinon tout est l'effet.
    const t = /^\*\*([^*]{1,60}?)[.:]?\*\*\s*(.+)$/.exec(m[3]) ?? /^([^:.*]{1,60}?)\s*:\s+(.+)$/.exec(m[3]);
    const corps = m[3].replace(/\*\*/g, "");
    lignes.push({
      min,
      max,
      titre: t ? t[1].trim().slice(0, TITRE_MAX) : "",
      texte: (t ? t[2].replace(/\*\*/g, "") : corps).trim().slice(0, TEXTE_LIGNE_MAX),
    });
  }
  if (lignes.length === 0) return [];
  for (let n = 1; n <= faces; n++) {
    const couvrent = lignes.filter((x) => x.min <= n && n <= x.max).length;
    if (couvrent === 0) throw new ErreurTable(`Il manque le résultat ${n}.`);
    if (couvrent > 1) throw new ErreurTable(`Le résultat ${n} apparaît deux fois.`);
  }
  return lignes.sort((a, b) => a.min - b.min);
}

/** Le texte d'une table, dans le format que `lireTable` relit. */
export function ecrireTable(lignes: LigneTable[]): string {
  return lignes
    .map((l) => `${l.min === l.max ? l.min : `${l.min}-${l.max}`} ${l.titre ? `${l.titre} : ` : ""}${l.texte}`)
    .join("\n");
}

/** La ligne qui correspond à un résultat du dé. */
export function ligneDuDe(lignes: LigneTable[], de: number): LigneTable | undefined {
  return lignes.find((l) => l.min <= de && de <= l.max);
}

/**
 * Table proposée en un clic sous un jet du journal (T3) :
 * - Démon sur une attaque : incident en mêlée, ou à distance pour un arc, une arbalète, une fronde ;
 * - jet de VOL raté (reconnu à son libellé) : terreur.
 * La blessure grave et l'incident magique se lancent à la main (mode Table).
 */
export function tableProposee(jet: {
  libelle: string | null;
  reussi: boolean;
  demon: boolean;
  arme?: { action: "attaque" | "parade"; competence: string } | null;
  /** Sort lancé depuis la fiche : un Démon propose l'incident magique. */
  sort?: unknown;
  /** Jet du voyage : l'éclaireur qui échoue propose un incident ; une traque réussie, la chasse. */
  voyage?: string | null;
}): CleTable | null {
  if (jet.voyage === "eclaireur" && !jet.reussi) return "incident-voyage";
  if (jet.voyage === "chasser" && jet.reussi) return "chasse";
  if (jet.sort && jet.demon) return "incident-magique";
  if (jet.arme?.action === "attaque" && jet.demon) {
    return COMPETENCES_DISTANCE.includes(jet.arme.competence) ? "incident-distance" : "incident-melee";
  }
  // « VOL » en majuscules (pas « Vol à la tire »), ou « Volonté ».
  const vol = jet.libelle !== null && (/(^|[^\p{L}])VOL([^\p{L}]|$)/u.test(jet.libelle) || /volonté/iu.test(jet.libelle));
  if (!jet.reussi && !jet.arme && vol) return "terreur";
  return null;
}
