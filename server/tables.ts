// Tables aléatoires : rangées dans la base (communes à toutes les parties), remplies par le MJ
// dans l'onglet « Tables » de Gestion, à la main ou par un fichier importé.

import type { Reponse } from "../shared/messages.ts";
import {
  ErreurTable,
  estCleTable,
  lireTable,
  TABLES,
  TEXTE_TABLE_MAX,
  type CleTable,
  type LigneTable,
  type TableAleatoire,
} from "../shared/tables.ts";
import { base } from "./base.ts";
import { proteger as protegerAction, type Io, type SocketBrumeland } from "./socket.ts";

/** Toutes les tables connues, vides tant que le MJ ne les a pas remplies. */
export function lireTables(): TableAleatoire[] {
  const lignes = new Map(
    (base.prepare("SELECT cle, lignes FROM table_aleatoire").all() as { cle: string; lignes: string }[]).map((l) => [
      l.cle,
      JSON.parse(l.lignes) as LigneTable[],
    ]),
  );
  return TABLES.map((t) => ({ cle: t.cle, nom: t.nom, faces: t.faces, groupe: t.groupe, lignes: lignes.get(t.cle) ?? [] }));
}

export function lireUneTable(cle: CleTable): TableAleatoire {
  return lireTables().find((t) => t.cle === cle)!;
}

function enregistrer(cle: CleTable, lignes: LigneTable[]): void {
  if (lignes.length === 0) {
    base.prepare("DELETE FROM table_aleatoire WHERE cle = ?").run(cle);
    return;
  }
  base
    .prepare(
      `INSERT INTO table_aleatoire (cle, lignes, modifie_le) VALUES (?, ?, ?)
       ON CONFLICT (cle) DO UPDATE SET lignes = excluded.lignes, modifie_le = excluded.modifie_le`,
    )
    .run(cle, JSON.stringify(lignes), new Date().toISOString());
}

/** Lit et vérifie le texte d'une table ; l'erreur nomme la table. */
function lignesDe(cle: unknown, texte: unknown): { cle: CleTable; lignes: LigneTable[] } {
  if (!estCleTable(cle)) throw new ErreurTable(`Table inconnue : « ${String(cle).slice(0, 30)} ».`);
  if (typeof texte !== "string") throw new ErreurTable("Texte de table manquant.");
  const infos = TABLES.find((t) => t.cle === cle)!;
  try {
    return { cle, lignes: lireTable(texte, infos.faces) };
  } catch (e) {
    if (e instanceof ErreurTable) throw new ErreurTable(`${infos.nom} : ${e.message}`);
    throw e;
  }
}

export function envoyerTables(socket: SocketBrumeland): void {
  socket.emit("tables", lireTables());
}

export function brancherTables(io: Io, socket: SocketBrumeland): void {
  const proteger = <D>(action: (demande: D) => Reponse) =>
    protegerAction(socket, action, { mj: true, attendues: [ErreurTable] });
  // Les tables sont communes : tous les navigateurs, de toutes les parties, reçoivent la mise à jour.
  const diffuser = () => io.emit("tables", lireTables());

  socket.on(
    "mj:table",
    proteger((d: { cle: string; texte: string }) => {
      const { cle, lignes } = lignesDe(d?.cle, d?.texte);
      enregistrer(cle, lignes);
      diffuser();
      return { ok: true };
    }),
  );

  socket.on(
    "mj:importerTables",
    proteger((d: { contenu: string }) => {
      if (typeof d?.contenu !== "string" || d.contenu.length > TEXTE_TABLE_MAX * TABLES.length * 2) {
        throw new ErreurTable("Fichier illisible ou trop gros.");
      }
      let donnees: unknown;
      try {
        donnees = JSON.parse(d.contenu);
      } catch {
        throw new ErreurTable("Ce fichier n'est pas un fichier de tables (JSON attendu).");
      }
      const liste = Array.isArray(donnees) ? donnees : (donnees as { tables?: unknown })?.tables;
      if (!Array.isArray(liste) || liste.length === 0) throw new ErreurTable("Aucune table dans ce fichier.");
      // Tout est vérifié avant d'enregistrer quoi que ce soit.
      const lues = liste.map((t: { cle?: unknown; texte?: unknown }) => lignesDe(t?.cle, t?.texte));
      base.exec("BEGIN");
      try {
        for (const t of lues) enregistrer(t.cle, t.lignes);
        base.exec("COMMIT");
      } catch (e) {
        base.exec("ROLLBACK");
        throw e;
      }
      diffuser();
      return { ok: true, ids: lues.map((t) => t.cle) };
    }),
  );
}
