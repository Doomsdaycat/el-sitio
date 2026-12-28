// Versions allégées des images : les cartes déposées peuvent peser des dizaines de Mo, trop pour un
// petit PC. L'original n'est jamais modifié ; ses versions plus petites sont fabriquées à la première
// demande et rangées dans data/allegees/ (on peut vider ce dossier : elles seront refaites).

import { existsSync, mkdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { COTE_VERSION, type DimensionsImage, type VersionImage } from "../shared/scenes.ts";
import { DOSSIER_ALLEGEES, DOSSIER_MEDIAS } from "./chemins.ts";

// Le serveur en ligne a peu de mémoire : une image à la fois, rien gardé en réserve.
sharp.cache(false);
sharp.concurrency(1);

/** En dessous de ce poids, une image déjà assez petite est envoyée telle quelle. */
const POIDS_LEGER = 400 * 1024;
const QUALITE = 85;
/** Au-delà (60 millions de pixels), l'original est envoyé : l'alléger prendrait trop de mémoire au serveur. */
const PIXELS_MAX = 60_000_000;

const nomAllegee = (id: string, version: VersionImage): string => `${id}-${version}.webp`;

/** Versions pour lesquelles l'original convient (animé, déjà léger, illisible). */
const originalConvient = new Set<string>();
/** Fabrications en cours : deux joueurs qui demandent la même image attendent le même travail. */
const enCours = new Map<string, Promise<string | null>>();
/** Les fabrications passent l'une après l'autre. */
let file: Promise<unknown> = Promise.resolve();

async function fabriquer(id: string, fichier: string, version: VersionImage): Promise<string | null> {
  const origine = join(DOSSIER_MEDIAS, fichier);
  const cote = COTE_VERSION[version];
  const poids = statSync(origine).size;
  const infos = await sharp(origine).metadata();
  if ((infos.pages ?? 1) > 1) return null; // image animée : gardée telle quelle
  if (Math.max(infos.width, infos.height) <= cote && poids <= POIDS_LEGER) return null;
  const octets = await sharp(origine, { limitInputPixels: PIXELS_MAX })
    .autoOrient()
    .resize({ width: cote, height: cote, fit: "inside", withoutEnlargement: true })
    .webp({ quality: QUALITE })
    .toBuffer();
  // L'image a pu être supprimée pendant la fabrication.
  if (octets.length >= poids || !existsSync(origine)) return null;
  mkdirSync(DOSSIER_ALLEGEES, { recursive: true });
  const chemin = join(DOSSIER_ALLEGEES, nomAllegee(id, version));
  writeFileSync(`${chemin}.tmp`, octets);
  renameSync(`${chemin}.tmp`, chemin);
  return chemin;
}

/** Chemin de la version allégée (fabriquée au besoin), ou null si l'original convient. */
export function versionAllegee(id: string, fichier: string, version: VersionImage): Promise<string | null> {
  const cle = nomAllegee(id, version);
  if (originalConvient.has(cle)) return Promise.resolve(null);
  const chemin = join(DOSSIER_ALLEGEES, cle);
  if (existsSync(chemin)) return Promise.resolve(chemin);
  const deja = enCours.get(cle);
  if (deja) return deja;
  const travail = file
    .then(() => fabriquer(id, fichier, version))
    .catch(() => null) // image que l'outil ne sait pas lire : l'original est envoyé
    .then((resultat) => {
      if (resultat === null) originalConvient.add(cle);
      return resultat;
    })
    .finally(() => enCours.delete(cle));
  enCours.set(cle, travail);
  file = travail;
  return travail;
}

/** Taille de l'original en pixels, telle qu'un navigateur la voit (photo tournée comprise). */
export async function dimensionsImage(fichier: string): Promise<DimensionsImage | null> {
  try {
    const { autoOrient } = await sharp(join(DOSSIER_MEDIAS, fichier)).metadata();
    return { largeur: autoOrient.width, hauteur: autoOrient.height };
  } catch {
    return null;
  }
}

/** Image supprimée : ses versions allégées ne servent plus. */
export function oublierAllegees(fichier: string): void {
  const id = fichier.split(".")[0];
  for (const version of Object.keys(COTE_VERSION) as VersionImage[]) {
    rmSync(join(DOSSIER_ALLEGEES, nomAllegee(id, version)), { force: true });
  }
}
