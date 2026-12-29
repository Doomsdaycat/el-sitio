// Icônes du jeu (équipement, trésors) : déposées par le MJ (Gestion › Cartes), jamais dans le
// dépôt. Toutes petites, elles sont rangées dans la base elle-même (sauvegardes comprises),
// communes à toutes les parties. Tout le monde reçoit la liste ; l'adresse d'une icône porte sa
// version, tirée au hasard : on ne peut pas la deviner depuis l'extérieur.

import { randomBytes } from "node:crypto";
import express, { type Express, type NextFunction, type Request, type Response } from "express";
import type { Reponse } from "../shared/messages.ts";
import { cleIcone, ICONE_TAILLE_MAX, type IconesDeposees } from "../shared/icones.ts";
import { base } from "./base.ts";
import { reconnaitreImage } from "./images-format.ts";
import { participantParJeton } from "./partie.ts";
import { proteger, type Io, type SocketBrumeland } from "./socket.ts";

function lireIcones(): IconesDeposees {
  const lignes = base.prepare("SELECT cle, version FROM icone_jeu ORDER BY cle").all() as { cle: string; version: string }[];
  return Object.fromEntries(lignes.map((l) => [l.cle, l.version]));
}

export function envoyerIcones(socket: SocketBrumeland): void {
  socket.emit("icones", lireIcones());
}

export function brancherRoutesIcones(app: Express, io: Io): void {
  app.post(
    "/api/icones",
    (req: Request, res: Response, suite: NextFunction) => {
      const jeton = req.get("x-brumeland-jeton");
      if (!jeton || participantParJeton(jeton)?.role !== "mj") {
        res.status(403).json({ ok: false, erreur: "Seul le Meneur de jeu peut déposer des icônes." });
        return;
      }
      suite();
    },
    express.raw({ type: () => true, limit: ICONE_TAILLE_MAX }),
    (req, res) => {
      const cle = cleIcone(req.get("x-nom-fichier") ?? "");
      const octets = req.body;
      const format = Buffer.isBuffer(octets) ? reconnaitreImage(octets) : null;
      if (!cle || !format) {
        res.status(400).json({ ok: false, erreur: cle ? "Format d'image non accepté." : "Cette icône n'est pas utilisée par l'outil." });
        return;
      }
      const deja = base.prepare("SELECT donnees FROM icone_jeu WHERE cle = ?").get(cle) as { donnees: Uint8Array } | undefined;
      if (!deja || !octets.equals(deja.donnees)) {
        base
          .prepare("INSERT OR REPLACE INTO icone_jeu (cle, type, version, donnees) VALUES (?, ?, ?, ?)")
          .run(cle, format.type, randomBytes(8).toString("hex"), octets);
        io.emit("icones", lireIcones());
      }
      res.json({ ok: true, id: cle });
    },
  );

  app.use("/api/icones", (erreur: { type?: string }, _req: Request, res: Response, _suite: NextFunction) => {
    const lourde = erreur?.type === "entity.too.large";
    res.status(lourde ? 413 : 400).json({ ok: false, erreur: lourde ? `Icône trop lourde : ${ICONE_TAILLE_MAX / 1024} Ko au plus.` : "L'envoi a échoué." });
  });

  app.get("/api/icones/:cle", (req, res) => {
    const icone = base.prepare("SELECT type, donnees FROM icone_jeu WHERE cle = ? AND version = ?").get(req.params.cle, String(req.query.v ?? "")) as
      | { type: string; donnees: Uint8Array }
      | undefined;
    if (!icone) {
      res.status(404).json({ ok: false, erreur: "Icône introuvable." });
      return;
    }
    res.set({ "Content-Type": icone.type, "Cache-Control": "private, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" });
    res.send(Buffer.from(icone.donnees));
  });
}

export function brancherIcones(io: Io, socket: SocketBrumeland): void {
  socket.on(
    "mj:viderIcones",
    proteger(
      socket,
      (): Reponse => {
        base.exec("DELETE FROM icone_jeu");
        io.emit("icones", {});
        return { ok: true };
      },
      { mj: true },
    ),
  );
}
