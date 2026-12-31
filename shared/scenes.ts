// Scènes et images : définitions partagées entre le serveur et l'interface.
//
// - Une image est un fichier de la bibliothèque du MJ (déposé une fois).
// - Une scène a un nom, un type et une image ; une même image peut servir à plusieurs scènes.
// - Une seule scène est montrée à tous à la fois.
// La grille est liée à l'image (alignée une fois), les pions à la scène.

import { decorsPourJoueurs, type Decors } from "./decors.ts";
import { objetInvisible, objetPourJoueurs, type ObjetGrille } from "./objets.ts";
import { visibleDansBrouillard, type Brouillard } from "./brouillard.ts";
import type { Grille, Pion } from "./carte.ts";
import type { TraitDessin } from "./dessin.ts";

/** Taille maximale d'une image déposée par le MJ. */
export const IMAGE_TAILLE_MAX = 30 * 1024 * 1024;
export const IMAGE_NOM_MAX = 60;
export const SCENE_NOM_MAX = 60;
export const FORMATS_IMAGE = "JPG, PNG, WebP ou GIF";

/** Une image de la bibliothèque du MJ. */
export interface ImageBibliotheque {
  id: string;
  nom: string;
  type: string;
  taille: number;
  creeLe: string;
  /** Noms des scènes qui utilisent cette image. */
  scenes: string[];
  /** Étiquettes choisies par le MJ (mêmes règles que celles des PNJ). */
  etiquettes: string[];
}

/** Portrait de PNJ : image à part de la bibliothèque des scènes, posée sur des pions de PNJ. */
export interface PortraitPnj {
  id: string;
  nom: string;
  /** Nombre de pions (toutes parties) qui l'utilisent. */
  pions: number;
}

export type TypeScene = "illustration" | "immersive";

export const TYPES_SCENE: { id: TypeScene; nom: string; aide: string }[] = [
  { id: "illustration", nom: "Illustration", aide: "Une image en grand, que chacun peut zoomer." },
  { id: "immersive", nom: "Immersive", aide: "Une carte avec grille, pions, règle et pointeur." },
];

/** Une scène, avec tout ce qu'il faut pour l'afficher. */
export interface Scene {
  id: string;
  nom: string;
  type: TypeScene;
  image: { id: string; nom: string };
  /** Grille de l'image (utile pour une scène immersive). */
  grille: Grille;
  /** Pions de la scène (scène immersive). */
  pions: Pion[];
  /** Brouillard de guerre (scène immersive). */
  brouillard: Brouillard;
  /** Joueurs retirés de cette scène par le MJ (leur pion n'y est pas). */
  pjAbsents: number[];
  /** Dessins à main levée (illustration ou carte). */
  dessins: TraitDessin[];
  /** Armes de fortune et coffres posés sur la grille (scène immersive). */
  objets: ObjetGrille[];
  /** Décors du champ de bataille, case par case (scène immersive). */
  decors: Decors;
}

/**
 * Un pion que les joueurs ne doivent pas voir : PNJ caché, ou PNJ entièrement dans le brouillard.
 * Les pions des personnages joueurs restent toujours visibles.
 */
export function invisiblePourJoueurs(p: Pion, scene: Pick<Scene, "type" | "brouillard">): boolean {
  if (p.type === "pj") return false;
  return p.cache || (scene.type === "immersive" && !visibleDansBrouillard(p, scene.brouillard));
}

/** Version d'une scène pour les joueurs : sans les pions invisibles pour eux, ni la fiche et les PS des PNJ. */
export function vuePourJoueurs(scene: Scene | null): Scene | null {
  return (
    scene && {
      ...scene,
      pions: scene.pions.filter((p) => !invisiblePourJoueurs(p, scene)).map((p) => (p.type === "pnj" ? { ...p, pnjId: null, ps: null, affaibli: null } : p)),
      objets: scene.objets.filter((o) => !objetInvisible(o, scene.brouillard)).map(objetPourJoueurs),
      decors: decorsPourJoueurs(scene.decors, scene.brouillard),
    }
  );
}

/** Adresse d'une image (servie par le serveur). */
export const urlImage = (id: string, version?: VersionImage): string =>
  version ? `/api/images/${id}?version=${version}` : `/api/images/${id}`;

/** Versions allégées d'une image : longueur du plus grand côté, en pixels (jamais agrandie). */
export const COTE_VERSION = { vignette: 480, portrait: 1024, ecran: 2560, grande: 4096 } as const;
export type VersionImage = keyof typeof COTE_VERSION;

/** Taille d'une image d'origine, en pixels. */
export interface DimensionsImage {
  largeur: number;
  hauteur: number;
}
