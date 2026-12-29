// Avatars des personnages (F5) : une image déposée par le joueur (pour sa fiche) ou par le MJ.
// Portraits de PNJ : images déposées par le MJ pour ses pions de PNJ.
// Les deux sont rangés dans la table des images (colonne avatar = 1 ou 2) : mêmes fichiers dans
// data/medias/, mêmes sauvegardes, corbeille et export, mais hors de la bibliothèque des scènes.

import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import express, { type Express, type NextFunction, type Request, type Response } from "express";
import { AVATAR_TAILLE_MAX } from "../shared/fiche.ts";
import { FORMATS_IMAGE } from "../shared/scenes.ts";
import { base } from "./base.ts";
import { DOSSIER_MEDIAS } from "./chemins.ts";
import { diffuserFiche, peutGererFiche } from "./fiches-socket.ts";
import { enregistrerFiche, lireFiche } from "./fiches.ts";
import { nomDepuisFichier, reconnaitreImage } from "./images-format.ts";
import { diffuserImages, GENRE_PORTRAIT } from "./images.ts";
import { relierIllustrations } from "./pnj.ts";
import { cleIllustration } from "../shared/pnj.ts";
import { diffuserScenes } from "./scenes.ts";
import { participantParJeton } from "./partie.ts";
import { mettreALaCorbeille } from "./sauvegardes.ts";
import type { Io } from "./socket.ts";

/**
 * Met à la corbeille les avatars qu'aucune fiche n'utilise plus (avatar remplacé ou retiré,
 * fiche supprimée). Une partie dupliquée partage les avatars de l'original : ils restent tant
 * qu'une fiche, dans n'importe quelle partie, les utilise.
 */
export function nettoyerAvatars(): void {
  const orphelins = base
    .prepare(
      `SELECT id, fichier FROM image WHERE avatar = 1 AND id NOT IN (
         SELECT json_extract(donnees, '$.avatar') FROM personnage
         WHERE json_extract(donnees, '$.avatar') IS NOT NULL)`,
    )
    .all() as { id: string; fichier: string }[];
  const supprimer = base.prepare("DELETE FROM image WHERE id = ?");
  for (const { id, fichier } of orphelins) {
    supprimer.run(id);
    mettreALaCorbeille(fichier);
  }
}

export function brancherRoutesAvatars(app: Express, io: Io): void {
  // POST /api/avatar/<joueurId> : le corps est l'image ; le jeton du lien en en-tête.
  // Le joueur ne change que l'avatar de son personnage ; le MJ, celui de n'importe quel personnage.
  app.post(
    "/api/avatar/:joueurId",
    (req: Request, res: Response, suite: NextFunction) => {
      const jeton = req.get("x-brumeland-jeton");
      const moi = jeton ? participantParJeton(jeton) : undefined;
      const joueurId = Number(req.params.joueurId);
      if (!moi || !Number.isInteger(joueurId) || !peutGererFiche(moi, joueurId)) {
        res.status(403).json({ ok: false, erreur: "Tu ne peux changer que l'avatar de ton personnage." });
        return;
      }
      if (!lireFiche(moi.partieId, joueurId)) {
        res.status(404).json({ ok: false, erreur: "Cette fiche n'existe plus." });
        return;
      }
      res.locals.partieId = moi.partieId;
      suite();
    },
    express.raw({ type: () => true, limit: AVATAR_TAILLE_MAX }),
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
      const partieId = res.locals.partieId as number;
      const fiche = lireFiche(partieId, Number(req.params.joueurId));
      if (!fiche) {
        res.status(404).json({ ok: false, erreur: "Cette fiche n'existe plus." });
        return;
      }
      const id = randomBytes(16).toString("hex");
      const fichier = `${id}.${format.extension}`;
      writeFileSync(join(DOSSIER_MEDIAS, fichier), octets);
      base
        .prepare(
          "INSERT INTO image (id, nom, fichier, type, taille, cree_le, avatar) VALUES (?, 'Avatar', ?, ?, ?, ?, 1)",
        )
        .run(id, fichier, format.type, octets.length, new Date().toISOString());
      const nouvelle = { ...fiche, avatar: id };
      enregistrerFiche(partieId, nouvelle);
      diffuserFiche(io, partieId, nouvelle);
      nettoyerAvatars();
      // L'identifiant sert à ouvrir l'éditeur de cadrage juste après le dépôt.
      res.json({ ok: true, id });
    },
  );

  // POST /api/portraits?pion=<id> (MJ) : ajoute un portrait de PNJ ; avec « pion », le pose aussi
  // sur ce pion de PNJ de la partie du MJ.
  app.post(
    "/api/portraits",
    (req: Request, res: Response, suite: NextFunction) => {
      const jeton = req.get("x-brumeland-jeton");
      const moi = jeton ? participantParJeton(jeton) : undefined;
      if (!moi || moi.role !== "mj") {
        res.status(403).json({ ok: false, erreur: "Seul le Meneur de jeu peut déposer des portraits." });
        return;
      }
      const pion = typeof req.query.pion === "string" ? req.query.pion : null;
      if (pion !== null && !base.prepare("SELECT 1 FROM pion WHERE id = ? AND partie_id = ? AND type = 'pnj'").get(pion, moi.partieId)) {
        res.status(404).json({ ok: false, erreur: "Ce pion de PNJ n'existe plus." });
        return;
      }
      res.locals.partieId = moi.partieId;
      res.locals.pion = pion;
      suite();
    },
    express.raw({ type: () => true, limit: AVATAR_TAILLE_MAX }),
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
      const nom = nomDepuisFichier(nomFichier);
      const cle = cleIllustration(nom);
      // Dossier d'illustrations déposé une nouvelle fois : la même image n'est pas rangée en double.
      if (req.query.lot === "1") {
        const deja = (
          base.prepare("SELECT id, nom FROM image WHERE avatar = ? AND taille = ?").all(GENRE_PORTRAIT, octets.length) as { id: string; nom: string }[]
        ).find((i) => cleIllustration(i.nom) === cle);
        if (deja) {
          relierIllustrations(io, { cle });
          res.json({ ok: true, id: deja.id });
          return;
        }
      }
      const id = randomBytes(16).toString("hex");
      const fichier = `${id}.${format.extension}`;
      writeFileSync(join(DOSSIER_MEDIAS, fichier), octets);
      base
        .prepare("INSERT INTO image (id, nom, fichier, type, taille, cree_le, avatar) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .run(id, nom, fichier, format.type, octets.length, new Date().toISOString(), GENRE_PORTRAIT);
      const pion = res.locals.pion as string | null;
      const partieId = res.locals.partieId as number;
      if (pion !== null) base.prepare("UPDATE pion SET image = ? WHERE id = ? AND partie_id = ?").run(id, pion, partieId);
      relierIllustrations(io, { cle });
      diffuserImages(io);
      if (pion !== null) diffuserScenes(io, partieId);
      res.json({ ok: true, id });
    },
  );

  app.use(["/api/avatar", "/api/portraits"], (erreur: { type?: string; status?: number }, _req: Request, res: Response, suite: NextFunction) => {
    if (erreur?.type === "entity.too.large") {
      res.status(413).json({ ok: false, erreur: `Image trop lourde : ${AVATAR_TAILLE_MAX / 1024 / 1024} Mo au plus.` });
      return;
    }
    if (erreur) {
      res.status(erreur.status ?? 400).json({ ok: false, erreur: "L'envoi de l'image a échoué." });
      return;
    }
    suite();
  });
}
