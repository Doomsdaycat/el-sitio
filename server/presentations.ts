// Présentations préparées par le MJ (onglet « Présentations ») : rangées avec la partie, envoyées
// au MJ seul, montrées aux joueurs d'un clic (même fenêtre que « Présenter un PNJ », plus une
// ligne au journal). Règles dans shared/presentations.ts.

import { randomBytes } from "node:crypto";
import { LIBELLE_MAX } from "../shared/jets.ts";
import type { Reponse } from "../shared/messages.ts";
import {
  erreurPresentation,
  lireTextePresentation,
  lirePolice,
  lireTitrePresentation,
  PRESENTATIONS_MAX,
  type PresentationPreparee,
} from "../shared/presentations.ts";
import { ErreurCadrage, fenetreBornee, lireCadrage } from "../shared/cadrage.ts";
import { base } from "./base.ts";
import { GENRE_BIBLIOTHEQUE } from "./images.ts";
import { diffuserEntree } from "./jets-socket.ts";
import { enregistrerJet } from "./journal.ts";
import { salleMj, sallePartie } from "./salles.ts";
import { proteger as protegerAction, type Io, type SocketBrumeland } from "./socket.ts";

class ErreurPresentation extends Error {}

type Contenu = Omit<PresentationPreparee, "id">;

export function listerPresentations(partieId: number): PresentationPreparee[] {
  return (base.prepare("SELECT id, donnees FROM presentation WHERE partie_id = ? ORDER BY ordre, rowid").all(partieId) as { id: string; donnees: string }[]).map(
    (l) => ({ ...(JSON.parse(l.donnees) as Contenu), id: l.id }),
  );
}

function lirePresentation(partieId: number, id: unknown): PresentationPreparee {
  const l =
    typeof id === "string"
      ? (base.prepare("SELECT donnees FROM presentation WHERE partie_id = ? AND id = ?").get(partieId, id) as { donnees: string } | undefined)
      : undefined;
  if (!l) throw new ErreurPresentation("Cette présentation n'existe plus.");
  return { ...(JSON.parse(l.donnees) as Contenu), id: id as string };
}

/** Image de la bibliothèque, ou null (une image inconnue est refusée). */
function lireImage(brut: unknown): string | null {
  if (brut == null || brut === "") return null;
  if (typeof brut !== "string" || !base.prepare(`SELECT 1 FROM image WHERE id = ? AND avatar = ${GENRE_BIBLIOTHEQUE}`).get(brut)) {
    throw new ErreurPresentation("Cette image n'est plus dans la bibliothèque.");
  }
  return brut;
}

function ecrire(id: string, contenu: Contenu): void {
  base.prepare("UPDATE presentation SET donnees = ?, modifie_le = ? WHERE id = ?").run(JSON.stringify(contenu), new Date().toISOString(), id);
}

/** Titres des présentations (de toutes les parties) qui montrent cette image. */
export function presentationsUtilisant(partieId: number, imageId: string): string[] {
  const lignes = base
    .prepare(
      `SELECT json_extract(p.donnees, '$.titre') AS titre, p.partie_id AS partieId, partie.nom AS partie FROM presentation p
       JOIN partie ON partie.id = p.partie_id
       WHERE json_extract(p.donnees, '$.image') = ? ORDER BY p.partie_id <> ?, p.partie_id, p.ordre`,
    )
    .all(imageId, partieId) as { titre: string; partieId: number; partie: string }[];
  return lignes.map((l) => `${l.titre || "Sans titre"}${l.partieId === partieId ? "" : ` (partie « ${l.partie} »)`}`);
}

export function diffuserPresentations(io: Io, partieId: number): void {
  io.to(salleMj(partieId)).emit("presentations", listerPresentations(partieId));
}

export function envoyerPresentations(socket: SocketBrumeland, partieId: number): void {
  if (socket.data.participant.role === "mj") socket.emit("presentations", listerPresentations(partieId));
}

export function brancherPresentations(io: Io, socket: SocketBrumeland, partieId: number): void {
  const proteger = <D>(action: (demande: D) => Reponse) =>
    protegerAction(socket, action, { mj: true, attendues: [ErreurPresentation, ErreurCadrage] });

  socket.on(
    "mj:presentation:creer",
    proteger((d: { image?: string | null }): Reponse => {
      const { n, ordre } = base.prepare("SELECT COUNT(*) AS n, COALESCE(MAX(ordre), -1) + 1 AS ordre FROM presentation WHERE partie_id = ?").get(partieId) as {
        n: number;
        ordre: number;
      };
      if (n >= PRESENTATIONS_MAX) return { ok: false, erreur: `${PRESENTATIONS_MAX} présentations au plus par partie.` };
      const id = randomBytes(8).toString("hex");
      const contenu: Contenu = { titre: "", image: lireImage(d?.image), texte: "" };
      base
        .prepare("INSERT INTO presentation (id, partie_id, ordre, donnees, modifie_le) VALUES (?, ?, ?, ?, ?)")
        .run(id, partieId, ordre, JSON.stringify(contenu), new Date().toISOString());
      diffuserPresentations(io, partieId);
      return { ok: true, id };
    }),
  );

  socket.on(
    "mj:presentation:modifier",
    proteger((d: { id: string; titre?: unknown; image?: unknown; texte?: unknown; cadrage?: unknown; police?: unknown }): Reponse => {
      const avant = lirePresentation(partieId, d?.id);
      const image = d?.image === undefined ? avant.image : lireImage(d.image);
      // Une autre image repart entière ; sinon, le cadrage envoyé (null = l'image entière).
      const cadrage =
        image !== avant.image || !image
          ? null
          : d?.cadrage === undefined
            ? (avant.cadrage ?? null)
            : d.cadrage === null
              ? null
              : fenetreBornee(lireCadrage(d.cadrage));
      const contenu: Contenu = {
        titre: d?.titre === undefined ? avant.titre : lireTitrePresentation(d.titre),
        image,
        cadrage,
        texte: d?.texte === undefined ? avant.texte : lireTextePresentation(d.texte),
        police: d?.police === undefined ? lirePolice(avant.police) : lirePolice(d.police),
      };
      ecrire(avant.id, contenu);
      diffuserPresentations(io, partieId);
      return { ok: true };
    }),
  );

  socket.on(
    "mj:presentation:supprimer",
    proteger((d: { id: string }): Reponse => {
      const { id } = lirePresentation(partieId, d?.id);
      base.prepare("DELETE FROM presentation WHERE id = ?").run(id);
      diffuserPresentations(io, partieId);
      return { ok: true };
    }),
  );

  socket.on(
    "mj:presentation:ordre",
    proteger((d: { ids: string[] }): Reponse => {
      const actuels = listerPresentations(partieId).map((p) => p.id);
      const ids = Array.isArray(d?.ids) ? d.ids : [];
      if (ids.length !== actuels.length || !actuels.every((id) => ids.includes(id))) {
        return { ok: false, erreur: "La liste a changé entre-temps : réessaie." };
      }
      const placer = base.prepare("UPDATE presentation SET ordre = ? WHERE id = ?");
      ids.forEach((id, rang) => placer.run(rang, id));
      diffuserPresentations(io, partieId);
      return { ok: true };
    }),
  );

  // Montrer aux joueurs : fenêtre chez tous (une seule fois) et ligne au journal (« Revoir »).
  socket.on(
    "mj:presentation:montrer",
    proteger((d: { id: string }): Reponse => {
      const p = lirePresentation(partieId, d?.id);
      // L'image a pu être retirée de la bibliothèque depuis.
      const image = p.image && base.prepare("SELECT 1 FROM image WHERE id = ?").get(p.image) ? p.image : null;
      const erreur = erreurPresentation({ ...p, image });
      if (erreur) return { ok: false, erreur };
      const moi = socket.data.participant;
      const texte = p.texte || null;
      const cadrage = image ? (p.cadrage ?? null) : null;
      const police = lirePolice(p.police);
      const entree = enregistrerJet({
        partieId,
        auteurId: moi.id,
        auteurNom: moi.nom ?? "Meneur de jeu",
        auteurRole: moi.role,
        libelle: (p.titre ? `présente « ${p.titre} »` : image ? "présente une image" : "présente un texte").slice(0, LIBELLE_MAX),
        secret: false,
        resultat: { type: "presentation", libre: true, nom: p.titre, image, phrase: null, texte, cadrage, police },
      });
      diffuserEntree(io, partieId, entree);
      io.to(sallePartie(partieId)).emit("presentation", { id: entree.id, libre: true, nom: p.titre, image, phrase: null, texte, cadrage, police });
      return { ok: true };
    }),
  );
}
