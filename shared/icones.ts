// Icônes du jeu (équipement, trésors) : petites images déposées par le MJ (Gestion › Cartes), jamais
// dans le dépôt. Ici, seulement la correspondance : quels fichiers sont pris, et quelle image
// illustre un trésor. Elles ne remplacent pas les icônes de l'interface (choix d'Antoine).
// Dans un objet de la grille, une icône du jeu s'écrit « @jeu:potion ».

import { lireValeur, type Piece, type ResultatTresor } from "./cartes.ts";

/** Fichiers reconnus (sans extension) et leur nom ; l'ordre est celui du choix d'une icône. */
export const ICONES_JEU: { cle: string; nom: string }[] = [
  { cle: "copper-chest", nom: "Coffre de cuivre" },
  { cle: "silver-chest", nom: "Coffre d'argent" },
  { cle: "gold-chest", nom: "Coffre d'or" },
  { cle: "potion", nom: "Potion" },
  { cle: "book", nom: "Livre" },
  { cle: "grimoire", nom: "Grimoire" },
  { cle: "map", nom: "Carte" },
  { cle: "gem", nom: "Gemme" },
  { cle: "chalice", nom: "Calice" },
  { cle: "crown", nom: "Couronne" },
  { cle: "ring-gold", nom: "Anneau en or" },
  { cle: "ring-silver", nom: "Anneau en argent" },
  { cle: "amulet-gold", nom: "Amulette" },
  { cle: "necklace-gold", nom: "Collier en or" },
  { cle: "necklace-silver", nom: "Collier en argent" },
  { cle: "bracelet-gold", nom: "Bracelet en or" },
  { cle: "bracelet-silver", nom: "Bracelet en argent" },
  { cle: "brooch-silver", nom: "Broche" },
  { cle: "gold-1", nom: "Pièces d'or" },
  { cle: "gold-2", nom: "Pièces d'or" },
  { cle: "gold-3", nom: "Bourse d'or" },
  { cle: "gold-4", nom: "Sacs d'or" },
  { cle: "silver-1", nom: "Pièces d'argent" },
  { cle: "silver-2", nom: "Pièces d'argent" },
  { cle: "silver-3", nom: "Bourse d'argent" },
  { cle: "silver-4", nom: "Sacs d'argent" },
  { cle: "silver-5", nom: "Sacs d'argent" },
  { cle: "copper-1", nom: "Pièces de cuivre" },
  { cle: "copper-2", nom: "Pièces de cuivre" },
  { cle: "copper-3", nom: "Bourse de cuivre" },
  { cle: "copper-4", nom: "Sacs de cuivre" },
  { cle: "sword", nom: "Épée" },
  { cle: "axe", nom: "Hache" },
  { cle: "hammer", nom: "Marteau" },
  { cle: "dagger-poison", nom: "Dague" },
  { cle: "bow", nom: "Arc" },
  { cle: "shield", nom: "Bouclier" },
  { cle: "shield-crested", nom: "Bouclier peint" },
  { cle: "armor", nom: "Armure" },
  { cle: "helmet", nom: "Heaume" },
  { cle: "boots", nom: "Bottes" },
  { cle: "lute", nom: "Lyre" },
  { cle: "monocular", nom: "Longue-vue" },
  { cle: "nail", nom: "Clou" },
  { cle: "rat", nom: "Rat" },
  { cle: "skull", nom: "Crâne" },
  { cle: "statue1", nom: "Statue" },
  { cle: "statue2", nom: "Statue" },
  { cle: "statue3", nom: "Statue" },
  { cle: "statue4", nom: "Statue" },
];

/** Dos des cartes d'initiative (animation du tirage) : dossier « decks » du jeu, pas une icône à choisir. */
export const DOS_INITIATIVE = "initiative-back";

const CLES = new Set([...ICONES_JEU.map((i) => i.cle), DOS_INITIATIVE]);

/** 200 Ko au plus par icône (celles du jeu font quelques Ko). */
export const ICONE_TAILLE_MAX = 200 * 1024;

/** Icônes déposées : clé et version (l'adresse change quand l'image change). */
export type IconesDeposees = Record<string, string>;

/** Clé d'icône d'un nom de fichier (« gold-chest.webp »), ou null s'il n'est pas reconnu. */
export function cleIcone(fichier: string): string | null {
  const cle = fichier.replace(/^.*[\\/]/, "").replace(/\.(webp|png|jpe?g|gif)$/i, "").toLowerCase();
  return CLES.has(cle) ? cle : null;
}

export const urlIconeJeu = (cle: string, version: string) => `/api/icones/${cle}?v=${version}`;

/** « @jeu:potion » donne « potion » (clé connue), sinon null. */
export function iconeJeuDe(icone: string): string | null {
  const cle = icone.startsWith("@jeu:") ? icone.slice(5) : "";
  return CLES.has(cle) ? cle : null;
}

/** Mots reconnus dans le nom d'un trésor, du plus précis au plus général. */
const MOTS: [RegExp, string][] = [
  [/bouclier/i, "shield"],
  [/heaume|casque/i, "helmet"],
  [/cuir|mailles|armure|plates/i, "armor"],
  [/bottes/i, "boots"],
  [/arbalète/i, ""],
  [/\barcs?\b/i, "bow"],
  [/hache/i, "axe"],
  [/marteau|masse|fléau|étoile du matin/i, "hammer"],
  [/dague|couteau/i, "dagger-poison"],
  [/épée|cimeterre|espadon/i, "sword"],
  [/calice/i, "chalice"],
  [/bracelet.*argent/i, "bracelet-silver"],
  [/bracelet/i, "bracelet-gold"],
  [/collier.*argent/i, "necklace-silver"],
  [/collier/i, "necklace-gold"],
  [/(anneau|bague).*argent/i, "ring-silver"],
  [/anneau|bague/i, "ring-gold"],
  [/broche/i, "brooch-silver"],
  [/amulette/i, "amulet-gold"],
  [/gemme/i, "gem"],
  [/grimoire/i, "grimoire"],
  [/livre/i, "book"],
  [/bouteille|potion/i, "potion"],
  [/lyre|harpe|instrument/i, "lute"],
  [/longue-vue|marchandise/i, "monocular"],
  [/vêtement/i, "boots"],
  [/clou/i, "nail"],
  [/\brat\b/i, "rat"],
  [/à distance/i, "bow"],
  [/^arme/i, "sword"],
];
const parMots = (texte: string): string | null => MOTS.find(([mot]) => mot.test(texte))?.[1] || null;

/** Tas de pièces, du plus petit au plus gros ; les bornes sont des montants moyens. */
const TAS: Record<Piece, { bornes: number[]; cles: string[] }> = {
  PC: { bornes: [5, 10, 40, 100], cles: ["copper-1", "copper-2", "copper-3", "copper-4", "copper-chest"] },
  PA: { bornes: [5, 14, 25, 50, 90], cles: ["silver-1", "silver-2", "silver-3", "silver-4", "silver-5", "silver-chest"] },
  PO: { bornes: [5, 10, 20, 50], cles: ["gold-1", "gold-2", "gold-3", "gold-4", "gold-chest"] },
};
const tasDePieces = (montant: number, piece: Piece) => TAS[piece].cles[TAS[piece].bornes.filter((b) => montant > b).length];

/**
 * Icône d'un trésor : ses pièces, sinon l'objet que dit son titre. Quand la carte est une famille
 * d'objets (« Arme… », « Vêtement »…) et qu'un objet a été tiré, c'est l'objet qui compte.
 */
export function iconeTresor(t: { titre: string; valeur?: string | null; pieces?: { total: number; piece: Piece } | null; objet?: string | null }): string | null {
  if (/^(pièces|bourse)/i.test(t.titre)) {
    if (t.pieces) return tasDePieces(t.pieces.total, t.pieces.piece);
    const v = t.valeur ? lireValeur(t.valeur) : null;
    if (v) return tasDePieces(((v.nombre * (v.faces + 1)) / 2) * v.fois, v.piece);
  }
  if (t.objet && /^(arme|armure|vêtement|instrument|marchandise)/i.test(t.titre)) return parMots(t.objet);
  return parMots(t.titre);
}

/** Illustration d'un trésor du journal ; un coffre dont le contenu ne dit rien montre un coffre. */
export function illustrationTresor(r: ResultatTresor): string | null {
  const cle = r.ecrit
    ? r.pieces
      ? tasDePieces(r.pieces.total, r.pieces.piece)
      : parMots(r.texte)
    : iconeTresor({ titre: r.titre, pieces: r.pieces, objet: r.sousTable?.ligne });
  return cle ?? (r.coffre ? "copper-chest" : null);
}
