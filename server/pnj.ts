// Bibliothèque de PNJ et de monstres : fiches rangées dans la base, communes à toutes les
// parties, envoyées au MJ seulement. Remplie à la main (Gestion › PNJ), par un fichier importé
// (bestiaire préparé dans regles/, jamais dans le dépôt) ou par « PNJ au hasard ».

import { randomBytes, randomInt } from "node:crypto";
import type { Reponse } from "../shared/messages.ts";
import { cleIllustration, lireLiensIllustrations, ajouterEtiquette, ErreurPnj, ETIQUETTE_MODELE, ficheDuPion, fichePnjVide, lireFichePnj, PNJ_MAX, type FichePnj } from "../shared/pnj.ts";
import { ligneDuDe, type CleTable } from "../shared/tables.ts";
import { base } from "./base.ts";
import { salleMj } from "./salles.ts";
import { proteger as protegerAction, type Io, type SocketBrumeland } from "./socket.ts";
import { lireUneTable } from "./tables.ts";
// (Import croisé avec scenes.ts : les fonctions ne servent qu'après le chargement.)
import { diffuserScenes } from "./scenes.ts";
import { diffuserCombat, rattacherDansCombat } from "./combat.ts";
import { lireCadrages } from "./cadrages.ts";

/** Fiche telle qu'elle est rangée dans la base (« etiquettes » ajouté après coup : peut manquer). */
type Enregistree = Omit<FichePnj, "id" | "etiquettes"> & { etiquettes?: string[] };

export function listerPnj(): FichePnj[] {
  return (base.prepare("SELECT id, donnees FROM pnj").all() as { id: string; donnees: string }[])
    .map((l) => ({ etiquettes: [], ...(JSON.parse(l.donnees) as Enregistree), id: l.id }))
    .sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
}

export function lirePnj(id: unknown): FichePnj | undefined {
  if (typeof id !== "string") return undefined;
  const l = base.prepare("SELECT donnees FROM pnj WHERE id = ?").get(id) as { donnees: string } | undefined;
  // (« etiquettes » ajouté après coup : une fiche enregistrée avant n'en a pas.)
  return l ? { etiquettes: [], ...(JSON.parse(l.donnees) as Enregistree), id } : undefined;
}

function ecrire(id: string, fiche: Omit<FichePnj, "id">): void {
  base
    .prepare(
      `INSERT INTO pnj (id, donnees, modifie_le) VALUES (?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET donnees = excluded.donnees, modifie_le = excluded.modifie_le`,
    )
    .run(id, JSON.stringify(fiche), new Date().toISOString());
}

const nouvelId = () => randomBytes(8).toString("hex");

function verifierPortrait(fiche: Omit<FichePnj, "id">): Omit<FichePnj, "id"> {
  if (fiche.image && !base.prepare("SELECT 1 FROM image WHERE id = ? AND avatar = 2").get(fiche.image)) return { ...fiche, image: null };
  return fiche;
}

function verifierPlace(ajouts: number): void {
  const n = (base.prepare("SELECT COUNT(*) AS n FROM pnj").get() as { n: number }).n;
  if (n + ajouts > PNJ_MAX) throw new ErreurPnj(`La bibliothèque est limitée à ${PNJ_MAX} PNJ.`);
}

/** Le MJ de chaque partie reçoit la bibliothèque (elle est commune). */
export function diffuserPnj(io: Io): void {
  const liste = listerPnj();
  for (const { id } of base.prepare("SELECT id FROM partie").all() as { id: number }[]) io.to(salleMj(id)).emit("pnj", liste);
}

export function envoyerPnj(socket: SocketBrumeland): void {
  if (socket.data.participant.role === "mj") socket.emit("pnj", listerPnj());
}

/** PNJ de la partie : fiches de la bibliothèque qui y ont été placées, dans l'ordre d'arrivée. */
export function pnjDeLaPartie(partieId: number): string[] {
  return (
    base
      .prepare("SELECT pp.pnj_id AS id FROM partie_pnj pp JOIN pnj ON pnj.id = pp.pnj_id WHERE pp.partie_id = ? ORDER BY pp.ajoute_le, pp.rowid")
      .all(partieId) as { id: string }[]
  ).map((l) => l.id);
}

/** Note qu'un PNJ a été placé dans la partie (renvoie vrai s'il n'y était pas encore). */
export function noterPnjDansPartie(partieId: number, pnjId: string): boolean {
  return (
    base.prepare("INSERT OR IGNORE INTO partie_pnj (partie_id, pnj_id, ajoute_le) VALUES (?, ?, ?)").run(partieId, pnjId, new Date().toISOString()).changes > 0
  );
}

export function diffuserPnjPartie(io: Io, partieId: number): void {
  io.to(salleMj(partieId)).emit("pnj:partie", pnjDeLaPartie(partieId));
}

export function envoyerPnjPartie(socket: SocketBrumeland, partieId: number): void {
  if (socket.data.participant.role === "mj") socket.emit("pnj:partie", pnjDeLaPartie(partieId));
}

/**
 * Donne leur illustration aux fiches sans portrait dont l'image attendue est déposée : seulement les
 * fiches nommées par `ids`, ou celles qui attendent l'image `cle` (elle vient d'arriver). Leurs pions
 * sans image la prennent aussi. Un portrait déjà choisi n'est jamais remplacé.
 */
export function relierIllustrations(io: Io, cible: { ids: Set<string> } | { cle: string }): void {
  const attendent = listerPnj().filter(
    (f) => f.illustration && f.image === null && ("ids" in cible ? cible.ids.has(f.id) : cleIllustration(f.illustration) === cible.cle),
  );
  if (attendent.length === 0) return;
  const portraits = base.prepare("SELECT id, nom, cadrage FROM image WHERE avatar = 2 ORDER BY cree_le, id").all() as {
    id: string;
    nom: string;
    cadrage: string | null;
  }[];
  const parCle = new Map(portraits.map((p) => [cleIllustration(p.nom), p]));
  const parties = new Set<number>();
  let relie = false;
  let recadre = false;
  for (const { id, ...fiche } of attendent) {
    const portrait = parCle.get(cleIllustration(fiche.illustration!));
    if (!portrait) continue;
    relie = true;
    ecrire(id, { ...fiche, image: portrait.id });
    if (portrait.cadrage === null && fiche.cadrageIllustration) {
      portrait.cadrage = JSON.stringify(fiche.cadrageIllustration);
      base.prepare("UPDATE image SET cadrage = ? WHERE id = ?").run(portrait.cadrage, portrait.id);
      recadre = true;
    }
    for (const p of base.prepare("SELECT DISTINCT partie_id AS id FROM pion WHERE pnj_id = ? AND image IS NULL").all(id) as { id: number }[]) parties.add(p.id);
    base.prepare("UPDATE pion SET image = ? WHERE pnj_id = ? AND image IS NULL").run(portrait.id, id);
  }
  if (!relie) return;
  if (recadre) io.emit("cadrages", lireCadrages());
  diffuserPnj(io);
  for (const id of parties) diffuserScenes(io, id);
}

/** Tables de « PNJ au hasard », dans l'ordre où on les lance. */
const TABLES_PNJ: CleTable[] = ["pnj-attitude", "pnj-famille", "pnj-motivation", "pnj-profession", "pnj-trait", "pnj-nom"];

/**
 * PNJ au hasard : lance les six tables de création (attitude, famille, motivation, profession,
 * trait, nom) et en fait une fiche de suppôt, à compléter. Le nom est l'un des noms de la ligne.
 */
export function pnjAuHasard(hasard: (n: number) => number = (n) => randomInt(0, n)): Omit<FichePnj, "id"> {
  const tables = TABLES_PNJ.map((cle) => lireUneTable(cle));
  const vides = tables.filter((t) => t.lignes.length === 0);
  if (vides.length > 0) {
    throw new ErreurPnj(`Remplis d'abord ${vides.length > 1 ? "les tables" : "la table"} ${vides.map((t) => `« ${t.nom} »`).join(", ")} (Gestion › Tables, groupe PNJ).`);
  }
  const tire = (i: number) => {
    const l = ligneDuDe(tables[i].lignes, hasard(tables[i].faces) + 1)!;
    return [l.titre, l.texte].filter((x) => x !== "").join(" : ");
  };
  const [attitude, famille, motivation, profession, trait, noms] = tables.map((_, i) => tire(i));
  const choix = noms.split(/[,/]| ou /).map((n) => n.trim()).filter((n) => n !== "");
  const nom = choix.length > 0 ? choix[hasard(choix.length)] : "PNJ";
  const notes = [`${famille}, ${profession.toLowerCase()}.`, `Attitude : ${attitude.toLowerCase()}.`, `Motivation : ${motivation}.`, `Trait : ${trait}.`].join("\n");
  return lireFichePnj({ ...fichePnjVide("suppot", nom), notes });
}

export function brancherPnj(io: Io, socket: SocketBrumeland, partieId: number): void {
  const proteger = <D>(action: (demande: D) => Reponse) => protegerAction(socket, action, { mj: true, attendues: [ErreurPnj] });

  socket.on(
    "mj:pnj:enregistrer",
    proteger((d: { id?: string | null; fiche: unknown }) => {
      const fiche = verifierPortrait(lireFichePnj(d?.fiche));
      let id = typeof d?.id === "string" ? d.id : null;
      if (id !== null && !lirePnj(id)) throw new ErreurPnj("Cette fiche n'existe plus.");
      if (id === null) {
        verifierPlace(1);
        id = nouvelId();
      }
      const ancienne = lirePnj(id);
      const avant = ancienne?.image;
      ecrire(id, fiche);
      diffuserPnj(io);
      // Nouveau portrait : les pions qui avaient l'ancien (ou aucun) le prennent ; ceux qui ont
      // reçu leur propre image la gardent.
      if (avant !== undefined && avant !== fiche.image) {
        const parties = base
          .prepare("SELECT DISTINCT partie_id AS id FROM pion WHERE pnj_id = ? AND image IS ?")
          .all(id, avant) as { id: number }[];
        base.prepare("UPDATE pion SET image = ? WHERE pnj_id = ? AND image IS ?").run(fiche.image, id, avant);
        for (const p of parties) diffuserScenes(io, p.id);
      }
      // Autre illustration notée : prise tout de suite si elle est déjà déposée.
      if (fiche.illustration && fiche.illustration !== ancienne?.illustration) relierIllustrations(io, { ids: new Set([id]) });
      return { ok: true, id };
    }),
  );

  socket.on(
    "mj:pnj:dupliquer",
    proteger((d: { id: string }) => {
      const fiche = lirePnj(d?.id);
      if (!fiche) throw new ErreurPnj("Cette fiche n'existe plus.");
      verifierPlace(1);
      const { id: _id, ...reste } = fiche;
      const id = nouvelId();
      ecrire(id, { ...reste, nom: `${reste.nom} (copie)`.slice(0, 40) });
      diffuserPnj(io);
      return { ok: true, id };
    }),
  );

  socket.on(
    "mj:pnj:supprimer",
    proteger((d: { id: string }) => {
      if (!lirePnj(d?.id)) throw new ErreurPnj("Cette fiche n'existe plus.");
      // Les pions déjà placés restent (nom, portrait, PS), simplement sans fiche.
      const parties = base.prepare("SELECT DISTINCT partie_id AS id FROM pion WHERE pnj_id = ?").all(d.id) as { id: number }[];
      const suivies = base.prepare("SELECT partie_id AS id FROM partie_pnj WHERE pnj_id = ?").all(d.id) as { id: number }[];
      base.prepare("DELETE FROM pnj WHERE id = ?").run(d.id);
      base.prepare("UPDATE pion SET pnj_id = NULL WHERE pnj_id = ?").run(d.id);
      base.prepare("DELETE FROM partie_pnj WHERE pnj_id = ?").run(d.id);
      diffuserPnj(io);
      for (const p of parties) diffuserScenes(io, p.id);
      for (const p of suivies) diffuserPnjPartie(io, p.id);
      return { ok: true };
    }),
  );

  socket.on(
    "mj:pnj:oublier",
    proteger((d: { id: string }) => {
      base.prepare("DELETE FROM partie_pnj WHERE partie_id = ? AND pnj_id = ?").run(partieId, String(d?.id));
      diffuserPnjPartie(io, partieId);
      return { ok: true };
    }),
  );

  // « Ce pion seulement » : copie la fiche du pion (nom du pion, étiquette « en jeu ») et y
  // rattache le pion ; le modèle et les autres pions ne changent pas.
  socket.on(
    "mj:pnj:fichePropre",
    proteger((d: { pionId: string }) => {
      const pion = base.prepare("SELECT nom, pnj_id AS pnjId FROM pion WHERE partie_id = ? AND id = ? AND type = 'pnj'").get(partieId, String(d?.pionId)) as
        | { nom: string; pnjId: string | null }
        | undefined;
      if (!pion) throw new ErreurPnj("Ce pion n'existe plus.");
      const modele = lirePnj(pion.pnjId);
      if (!modele) throw new ErreurPnj("Ce pion n'a pas de fiche dans la bibliothèque.");
      verifierPlace(1);
      const { id: _id, ...reste } = modele;
      const id = nouvelId();
      base.exec("BEGIN");
      let combatChange = false;
      try {
        combatChange = rattacherDansCombat(partieId, String(d.pionId), id);
        ecrire(id, ficheDuPion(reste, pion.nom));
        base.prepare("UPDATE pion SET pnj_id = ? WHERE id = ?").run(id, String(d.pionId));
        noterPnjDansPartie(partieId, id);
        base.exec("COMMIT");
      } catch (e) {
        base.exec("ROLLBACK");
        throw e;
      }
      diffuserPnj(io);
      diffuserPnjPartie(io, partieId);
      diffuserScenes(io, partieId);
      if (combatChange) diffuserCombat(io, partieId);
      return { ok: true, id };
    }),
  );

  socket.on(
    "mj:pnj:auHasard",
    proteger(() => {
      verifierPlace(1);
      const id = nouvelId();
      ecrire(id, pnjAuHasard());
      diffuserPnj(io);
      return { ok: true, id };
    }),
  );

  // Import d'un bestiaire : liste de fiches (ou { pnj: [...] }). Tout est vérifié d'abord ; une
  // fiche du même nom que l'une de la bibliothèque la remplace (réimporter ne crée pas de doublon).
  socket.on(
    "mj:pnj:importer",
    proteger((d: { contenu: string }) => {
      if (typeof d?.contenu !== "string" || d.contenu.length > 5_000_000) throw new ErreurPnj("Fichier illisible ou trop gros.");
      let donnees: unknown;
      try {
        donnees = JSON.parse(d.contenu);
      } catch {
        throw new ErreurPnj("Ce fichier n'est pas un bestiaire (JSON attendu).");
      }
      const liste = Array.isArray(donnees) ? donnees : (donnees as { pnj?: unknown })?.pnj;
      if (!Array.isArray(liste) || liste.length === 0) throw new ErreurPnj("Aucun PNJ dans ce fichier.");
      const lues = liste.map((f) => lireFichePnj(f));
      const parNom = new Map(listerPnj().map((f) => [f.nom.toLowerCase(), f]));
      const nouveaux = lues.filter((f) => !parNom.has(f.nom.toLowerCase())).length;
      verifierPlace(nouveaux);
      const ids: string[] = [];
      base.exec("BEGIN");
      try {
        for (const f of lues) {
          const existant = parNom.get(f.nom.toLowerCase());
          const id = existant?.id ?? nouvelId();
          // Un portrait et des étiquettes déjà choisis sont gardés si le fichier n'en a pas ; une
          // fiche importée est un modèle (étiquette « modèle » d'office).
          const etiquettes = f.etiquettes.length > 0 ? f.etiquettes : (existant?.etiquettes ?? []);
          const lien = f.illustration ? {} : { illustration: existant?.illustration, cadrageIllustration: existant?.cadrageIllustration };
          ecrire(id, { ...f, ...lien, image: f.image ?? existant?.image ?? null, etiquettes: ajouterEtiquette(etiquettes, ETIQUETTE_MODELE) });
          ids.push(id);
        }
        base.exec("COMMIT");
      } catch (e) {
        base.exec("ROLLBACK");
        throw e;
      }
      diffuserPnj(io);
      relierIllustrations(io, { ids: new Set(ids) });
      return { ok: true, ids };
    }),
  );

  // Table des illustrations : note sur chaque fiche nommée le fichier de son image, sans rien
  // changer d'autre. Les noms sans fiche sont ignorés.
  socket.on(
    "mj:pnj:illustrations",
    proteger((d: { contenu: string }) => {
      const liens = new Map(lireLiensIllustrations(d?.contenu).map((l) => [cleIllustration(l.nom), l]));
      const ids: string[] = [];
      base.exec("BEGIN");
      try {
        for (const { id, ...fiche } of listerPnj()) {
          const lien = liens.get(cleIllustration(fiche.nom));
          if (!lien) continue;
          ecrire(id, { ...fiche, illustration: lien.illustration, cadrageIllustration: lien.cadrageIllustration });
          ids.push(id);
        }
        base.exec("COMMIT");
      } catch (e) {
        base.exec("ROLLBACK");
        throw e;
      }
      if (ids.length === 0) throw new ErreurPnj("Aucun de tes PNJ ne porte un nom de cette table : importe d'abord le bestiaire.");
      diffuserPnj(io);
      relierIllustrations(io, { ids: new Set(ids) });
      return { ok: true, ids };
    }),
  );
}

/** Retire un portrait supprimé des fiches qui l'utilisaient. Renvoie vrai si une fiche a changé. */
export function oublierPortrait(imageId: string): boolean {
  const r = base.prepare("UPDATE pnj SET donnees = json_set(donnees, '$.image', NULL) WHERE json_extract(donnees, '$.image') = ?").run(imageId);
  return r.changes > 0;
}
