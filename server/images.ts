// Bibliothèque d'images du MJ : dépôt, envoi aux navigateurs, renommage, suppression.
// Elle est commune à toutes les parties : une carte déposée une fois sert partout.
// Les scènes (qui utilisent ces images) sont gérées dans scenes.ts.
// Les fichiers sont rangés dans data/medias/, à côté de la base (jamais dans le dépôt git).

import { diffuserPnj, oublierPortrait } from "./pnj.ts";
import { ErreurPnj, lireEtiquettes } from "../shared/pnj.ts";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import express, { type Express, type NextFunction, type Request, type Response } from "express";
import type { Reponse } from "../shared/messages.ts";
import {
  COTE_VERSION,
  FORMATS_IMAGE,
  IMAGE_NOM_MAX,
  IMAGE_TAILLE_MAX,
  type ImageBibliotheque, type PortraitPnj, type VersionImage,
} from "../shared/scenes.ts";
import { dimensionsImage, versionAllegee } from "./allegees.ts";
import { base } from "./base.ts";
import { DOSSIER_MEDIAS } from "./chemins.ts";
import { nomDepuisFichier, reconnaitreImage } from "./images-format.ts";
import { participantParJeton } from "./partie.ts";
import { mettreALaCorbeille } from "./sauvegardes.ts";
import { salleMj } from "./salles.ts";
import { diffuserScenes, scenesUtilisant } from "./scenes.ts";
// (Import croisé avec presentations.ts : la fonction ne sert qu'après le chargement.)
import { presentationsUtilisant } from "./presentations.ts";
import { objetsUtilisant } from "./articles.ts";
import { nettoyerTexte, proteger, type Io, type SocketBrumeland } from "./socket.ts";


// ---------------------------------------------------------------------------
// Base de données

interface LigneImage extends Omit<ImageBibliotheque, "scenes" | "etiquettes"> {
  fichier: string;
  /** Liste JSON (vide pour une image déposée avant les étiquettes). */
  etiquettes: string | null;
}

const COLONNES = "id, nom, fichier, type, taille, cree_le AS creeLe, etiquettes";

function etiquettesDe(json: string | null): string[] {
  try {
    return lireEtiquettes(json ? JSON.parse(json) : []);
  } catch {
    return [];
  }
}

/**
 * Genre d'une image (colonne « avatar » de la table image) : bibliothèque des scènes (0),
 * avatar d'une fiche (1), portrait de PNJ (2). Seules les images du genre 0 sont dans la bibliothèque.
 */
export const GENRE_BIBLIOTHEQUE = 0;
export const GENRE_AVATAR = 1;
export const GENRE_PORTRAIT = 2;

/** Portraits de PNJ (communs à toutes les parties, comme la bibliothèque). */
export function listerPortraits(): PortraitPnj[] {
  return base
    .prepare(
      `SELECT id, nom, (SELECT COUNT(*) FROM pion WHERE pion.image = image.id)
                       + (SELECT COUNT(*) FROM pnj WHERE json_extract(pnj.donnees, '$.image') = image.id) AS pions
       FROM image WHERE avatar = ${GENRE_PORTRAIT} ORDER BY cree_le, id`,
    )
    .all() as unknown as PortraitPnj[];
}

function lireImage(id: string): LigneImage | undefined {
  return base.prepare(`SELECT ${COLONNES} FROM image WHERE id = ?`).get(id) as LigneImage | undefined;
}

/** La bibliothèque, vue depuis une partie (scènes de cette partie d'abord, puis des autres). */
export function listerImages(partieId: number): ImageBibliotheque[] {
  const lignes = base
    .prepare(`SELECT ${COLONNES} FROM image WHERE avatar = ${GENRE_BIBLIOTHEQUE} ORDER BY cree_le, id`)
    .all() as unknown as LigneImage[];
  return lignes.map(({ fichier: _fichier, etiquettes, ...image }) => ({
    ...image,
    etiquettes: etiquettesDe(etiquettes),
    scenes: scenesUtilisant(partieId, image.id),
  }));
}

// ---------------------------------------------------------------------------
// Diffusions (la bibliothèque n'est envoyée qu'au MJ)

/** Bibliothèque commune : le MJ de chaque partie la reçoit (avec les scènes vues depuis sa partie). */
export function diffuserImages(io: Io): void {
  const parties = base.prepare("SELECT id FROM partie").all() as { id: number }[];
  const portraits = listerPortraits();
  for (const { id } of parties) {
    io.to(salleMj(id)).emit("images", listerImages(id));
    io.to(salleMj(id)).emit("portraits", portraits);
  }
}

export function envoyerImages(socket: SocketBrumeland, partieId: number): void {
  if (socket.data.participant.role !== "mj") return;
  socket.emit("images", listerImages(partieId));
  socket.emit("portraits", listerPortraits());
}

// ---------------------------------------------------------------------------
// Adresses HTTP : dépôt (MJ) et lecture des images

/** Le dépôt passe par HTTP (plus adapté aux gros fichiers) : le MJ joint son jeton. */
function exigerMj() {
  return (req: Request, res: Response, suite: NextFunction) => {
    const jeton = req.get("x-brumeland-jeton");
    const participant = jeton ? participantParJeton(jeton) : undefined;
    if (!participant || participant.role !== "mj") {
      res.status(403).json({ ok: false, erreur: "Seul le Meneur de jeu peut déposer des images." });
      return;
    }
    suite();
  };
}

export function brancherRoutesImages(app: Express, io: Io): void {
  mkdirSync(DOSSIER_MEDIAS, { recursive: true });

  app.post(
    "/api/images",
    exigerMj(),
    express.raw({ type: () => true, limit: IMAGE_TAILLE_MAX }),
    (req, res) => {
      const octets = req.body;
      if (!Buffer.isBuffer(octets) || octets.length === 0) {
        res.status(400).json({ ok: false, erreur: "Fichier vide." });
        return;
      }
      const format = reconnaitreImage(octets);
      if (!format) {
        res.status(415).json({ ok: false, erreur: `Format non accepté : ${FORMATS_IMAGE} seulement.` });
        return;
      }
      let nomFichier = "";
      try {
        nomFichier = decodeURIComponent(req.get("x-nom-fichier") ?? "");
      } catch {
        // Nom illisible : on garde « Image ».
      }
      const id = randomBytes(16).toString("hex");
      const fichier = `${id}.${format.extension}`;
      writeFileSync(join(DOSSIER_MEDIAS, fichier), octets);
      base
        .prepare(
          "INSERT INTO image (id, nom, fichier, type, taille, cree_le) VALUES (?, ?, ?, ?, ?, ?)",
        )
        .run(id, nomDepuisFichier(nomFichier), fichier, format.type, octets.length, new Date().toISOString());
      diffuserImages(io);
      res.json({ ok: true, id });
      // Versions pour la scène préparées d'avance : le premier joueur n'attend pas.
      void versionAllegee(id, fichier, "ecran");
      void versionAllegee(id, fichier, "grande");
    },
  );

  // Les identifiants d'images sont aléatoires et impossibles à deviner : un joueur ne connaît
  // que ceux des images des scènes que le MJ lui a montrées. Le navigateur les garde en cache.
  // « ?version=ecran » (ou grande, portrait, vignette) : version allégée ; sans rien, l'original.
  app.get("/api/images/:id", async (req, res) => {
    const image = /^[0-9a-f]{32}$/.test(req.params.id) ? lireImage(req.params.id) : undefined;
    const chemin = image && join(DOSSIER_MEDIAS, image.fichier);
    if (!image || !chemin || !existsSync(chemin)) {
      res.status(404).json({ ok: false, erreur: "Image introuvable." });
      return;
    }
    const version = req.query.version;
    const allegee =
      typeof version === "string" && Object.hasOwn(COTE_VERSION, version)
        ? await versionAllegee(image.id, image.fichier, version as VersionImage)
        : null;
    res.set("Cache-Control", "private, max-age=31536000, immutable");
    res.set("X-Content-Type-Options", "nosniff");
    res.type(allegee ? "image/webp" : image.type);
    res.sendFile(allegee ?? chemin);
  });

  // Taille de l'original : la grille et les pions sont placés en pixels de l'image d'origine.
  app.get("/api/images/:id/dimensions", async (req, res) => {
    const image = /^[0-9a-f]{32}$/.test(req.params.id) ? lireImage(req.params.id) : undefined;
    const dimensions = image ? await dimensionsImage(image.fichier) : null;
    if (!dimensions) {
      res.status(404).json({ ok: false, erreur: "Image introuvable ou illisible." });
      return;
    }
    res.set("Cache-Control", "private, max-age=31536000, immutable");
    res.json(dimensions);
  });

  // Fichier trop gros ou envoi interrompu : réponse claire en français.
  app.use("/api/images", (erreur: { type?: string; status?: number }, _req: Request, res: Response, suite: NextFunction) => {
    if (erreur?.type === "entity.too.large") {
      res.status(413).json({ ok: false, erreur: `Image trop lourde : ${IMAGE_TAILLE_MAX / 1024 / 1024} Mo au plus.` });
      return;
    }
    if (erreur) {
      res.status(erreur.status ?? 400).json({ ok: false, erreur: "L'envoi de l'image a échoué." });
      return;
    }
    suite();
  });
}

// ---------------------------------------------------------------------------
// Commandes du MJ

export function brancherImages(io: Io, socket: SocketBrumeland, partieId: number): void {
  const reserveMj = <D>(action: (d: D) => Reponse) => proteger(socket, action, { mj: true });

  socket.on(
    "mj:renommerImage",
    reserveMj((d: { id: string; nom: string }) => {
      const image = typeof d?.id === "string" ? lireImage(d.id) : undefined;
      if (!image) return { ok: false, erreur: "Cette image n'existe plus." };
      const nom = nettoyerTexte(d.nom);
      if (nom === "") return { ok: false, erreur: "Donne un nom à l'image." };
      if (nom.length > IMAGE_NOM_MAX) return { ok: false, erreur: `${IMAGE_NOM_MAX} caractères au plus.` };
      base.prepare("UPDATE image SET nom = ? WHERE id = ?").run(nom, image.id);
      diffuserScenes(io, partieId); // envoie aussi la bibliothèque
      diffuserImages(io); // (à toutes les parties)
      return { ok: true };
    }),
  );

  socket.on(
    "mj:image:etiquettes",
    reserveMj((d: { id: string; etiquettes: string[] }) => {
      const image = typeof d?.id === "string" ? lireImage(d.id) : undefined;
      if (!image) return { ok: false, erreur: "Cette image n'existe plus." };
      let etiquettes: string[];
      try {
        etiquettes = lireEtiquettes(d.etiquettes);
      } catch (e) {
        return { ok: false, erreur: e instanceof ErreurPnj ? e.message : "Étiquettes illisibles." };
      }
      base.prepare("UPDATE image SET etiquettes = ? WHERE id = ?").run(JSON.stringify(etiquettes), image.id);
      diffuserImages(io); // (à toutes les parties)
      return { ok: true };
    }),
  );

  socket.on(
    "mj:supprimerImage",
    reserveMj((d: { id: string }) => {
      const image = typeof d?.id === "string" ? lireImage(d.id) : undefined;
      if (!image) return { ok: false, erreur: "Cette image n'existe plus." };
      // Une image utilisée par des scènes (de n'importe quelle partie) ne peut pas être supprimée.
      const utilisee = scenesUtilisant(partieId, image.id);
      if (utilisee.length > 0) {
        const liste = utilisee.map((n) => `« ${n} »`).join(", ");
        return {
          ok: false,
          erreur: `Image utilisée par ${utilisee.length > 1 ? "les scènes" : "la scène"} ${liste} : supprime ou modifie d'abord ${utilisee.length > 1 ? "ces scènes" : "cette scène"}.`,
        };
      }
      // Ni une image d'une présentation préparée.
      const presentations = presentationsUtilisant(partieId, image.id);
      if (presentations.length > 0) {
        const liste = presentations.map((n) => `« ${n} »`).join(", ");
        return {
          ok: false,
          erreur: `Image utilisée par ${presentations.length > 1 ? "les présentations" : "la présentation"} ${liste} : retire-la d'abord de l'onglet Présentations.`,
        };
      }
      // Ni l'image d'un objet ou d'une arme de la bibliothèque.
      const objets = objetsUtilisant(image.id);
      if (objets.length > 0) {
        return { ok: false, erreur: `Image utilisée par ${objets.map((n) => `« ${n} »`).join(", ")} : change-la d'abord dans Gestion › Objets.` };
      }
      // Les pions de PNJ qui la portaient redeviennent des pastilles de couleur.
      const parties = base.prepare("SELECT DISTINCT partie_id AS id FROM pion WHERE image = ?").all(image.id) as { id: number }[];
      base.prepare("UPDATE pion SET image = NULL WHERE image = ?").run(image.id);
      // Les fiches de PNJ qui l'avaient pour portrait n'en ont plus.
      if (oublierPortrait(image.id)) diffuserPnj(io);
      base.prepare("DELETE FROM image WHERE id = ?").run(image.id);
      for (const p of parties) diffuserScenes(io, p.id);
      // Le fichier n'est pas effacé : les sauvegardes précédentes peuvent en avoir besoin.
      mettreALaCorbeille(image.fichier);
      diffuserImages(io);
      return { ok: true };
    }),
  );
}
