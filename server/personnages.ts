// Plusieurs personnages par joueur. Un personnage est désigné partout par un numéro (« joueurId » dans
// les fiches, les pions, le combat, le journal) : pour le premier personnage d'un joueur, c'est le
// numéro du joueur lui-même ; chaque personnage de plus a sa propre ligne « participant », rattachée
// au joueur par proprietaire_id (jamais de lien pour elle, elle ne se connecte pas).

import { copyFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { join } from "node:path";
import type { PersonnageJoueur } from "../shared/personnages.ts";
import { base } from "./base.ts";
import { DOSSIER_MEDIAS } from "./chemins.ts";
import { nouveauJeton } from "./jetons.ts";

interface LignePersonnage extends PersonnageJoueur {
  actifId: number | null;
}

/** Tous les personnages de la partie, cachés compris, dans l'ordre des invitations. */
export function tousLesPersonnages(partieId: number): PersonnageJoueur[] {
  const lignes = base
    .prepare(
      `SELECT p.id, j.id AS joueurId, j.nom AS joueur, j.actif_id AS actifId, p.personnage_cache AS cache,
              trim(coalesce(json_extract(f.donnees, '$.nomPersonnage'), '')) AS nom,
              coalesce(json_extract(f.donnees, '$.famille'), '') AS famille,
              coalesce(json_extract(f.donnees, '$.profession'), '') AS profession,
              json_extract(f.donnees, '$.avatar') AS avatar
       FROM participant p JOIN participant j ON j.id = coalesce(p.proprietaire_id, p.id)
       LEFT JOIN personnage f ON f.joueur_id = p.id
       WHERE p.partie_id = ? AND p.role = 'joueur' AND j.nom IS NOT NULL ORDER BY j.id, p.id`,
    )
    .all(partieId) as unknown as (Omit<LignePersonnage, "cache" | "actif"> & { cache: number })[];
  return lignes.map(({ actifId, ...l }) => {
    const siens = lignes.filter((x) => x.joueurId === l.joueurId && x.cache === 0);
    // Actif : celui que le joueur a choisi ; sinon son premier personnage visible.
    const actif = siens.find((x) => x.id === actifId) ?? siens[0];
    return { ...l, cache: l.cache === 1, actif: actif?.id === l.id };
  });
}

/** Personnages visibles dans la partie : ceux qui ont un pion, une carte, un onglet. */
export const personnagesVisibles = (partieId: number): PersonnageJoueur[] => tousLesPersonnages(partieId).filter((p) => !p.cache);

/** Joueur à qui appartient ce personnage. */
export function proprietaireDe(personnageId: number): number {
  const l = base.prepare("SELECT coalesce(proprietaire_id, id) AS id FROM participant WHERE id = ?").get(personnageId) as { id: number } | undefined;
  return l?.id ?? personnageId;
}

export function estCache(personnageId: number): boolean {
  const l = base.prepare("SELECT personnage_cache AS c FROM participant WHERE id = ?").get(personnageId) as { c: number } | undefined;
  return l?.c === 1;
}

/** Numéros de tous les personnages d'un joueur (le premier est son propre numéro). */
export function numerosDe(joueurId: number): number[] {
  return (base.prepare("SELECT id FROM participant WHERE id = ? OR proprietaire_id = ? ORDER BY id").all(joueurId, joueurId) as { id: number }[]).map((l) => l.id);
}

/** Nom à écrire au journal : celui de la fiche, ou null si elle n'en a pas (le nom du joueur sert alors). */
export function nomSurFiche(personnageId: number): string | null {
  const l = base.prepare("SELECT trim(json_extract(donnees, '$.nomPersonnage')) AS nom FROM personnage WHERE joueur_id = ?").get(personnageId) as
    | { nom: string | null }
    | undefined;
  return l?.nom || null;
}

/** Nouvelle ligne pour un personnage de plus. Il arrive caché : son joueur le montre quand il veut. */
export function ajouterPersonnage(partieId: number, joueurId: number, nom: string): number {
  const { id } = base
    .prepare(
      `INSERT INTO participant (partie_id, role, jeton, nom, cree_le, proprietaire_id, personnage_cache)
       VALUES (?, 'joueur', ?, ?, ?, ?, 1) RETURNING id`,
    )
    .get(partieId, nouveauJeton(), nom, new Date().toISOString(), joueurId) as { id: number };
  return id;
}

export function choisirActif(joueurId: number, personnageId: number): void {
  base.prepare("UPDATE participant SET personnage_cache = 0 WHERE id = ?").run(personnageId);
  base.prepare("UPDATE participant SET actif_id = ? WHERE id = ?").run(personnageId, joueurId);
}

export function changerVisibilite(personnageId: number, visible: boolean): void {
  base.prepare("UPDATE participant SET personnage_cache = ? WHERE id = ?").run(visible ? 0 : 1, personnageId);
}

/** Supprime un personnage de plus (fiche et pions compris) ; jamais le premier d'un joueur. */
export function supprimerPersonnage(personnageId: number): boolean {
  return base.prepare("DELETE FROM participant WHERE id = ? AND proprietaire_id IS NOT NULL").run(personnageId).changes > 0;
}

/** Copie d'un avatar (fichier et cadrage), pour qu'un personnage dupliqué ait le sien. */
export function copierAvatar(imageId: string | null): string | null {
  if (!imageId) return null;
  const image = base.prepare("SELECT * FROM image WHERE id = ?").get(imageId) as Record<string, string | number | null> | undefined;
  if (!image) return null;
  const id = randomBytes(16).toString("hex");
  const fichier = String(image.fichier).replace(/^[^.]+/, id);
  try {
    copyFileSync(join(DOSSIER_MEDIAS, String(image.fichier)), join(DOSSIER_MEDIAS, fichier));
  } catch {
    return null; // Fichier absent : la copie aura ses initiales.
  }
  const copie = { ...image, id, fichier };
  const cles = Object.keys(copie);
  base.prepare(`INSERT INTO image (${cles.join(", ")}) VALUES (${cles.map(() => "?").join(", ")})`).run(...Object.values(copie));
  return id;
}
