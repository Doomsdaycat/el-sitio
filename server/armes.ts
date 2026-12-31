// Liste d'armes : tirée du livre, donc jamais dans le dépôt ; le MJ l'importe et la complète
// (Gestion › Objets › Armes). Elle est rangée dans la base, commune à toutes les parties. Tout le
// monde la reçoit, sauf les armes « secrètes » (MJ seul) : elle préremplit le formulaire d'arme de
// la fiche (joueurs compris).

import { randomBytes } from "node:crypto";
import type { Reponse } from "../shared/messages.ts";
import { cleNomObjet, ErreurArticle, lireModeleArme } from "../shared/articles.ts";
import { ErreurFiche, lireModelesArmes, MODELES_ARMES_MAX, type ModeleArme } from "../shared/fiche.ts";
import { base } from "./base.ts";
import { salleJoueurs, salleMj } from "./salles.ts";
import { proteger as protegerAction, type Io, type SocketBrumeland } from "./socket.ts";

const nouvelId = () => randomBytes(8).toString("hex");

/** Image d'un objet ou d'une arme : une image de la bibliothèque doit exister (une icône du jeu passe telle quelle). */
export function verifierImageObjet(image: string | null): string | null {
  if (image === null || image.startsWith("@")) return image;
  if (!base.prepare("SELECT 1 FROM image WHERE id = ? AND avatar = 0").get(image)) throw new ErreurArticle("Cette image n'est plus dans la bibliothèque.");
  return image;
}

export function lireArmesModeles(): ModeleArme[] {
  return (base.prepare("SELECT donnees FROM arme_modele ORDER BY rang").all() as { donnees: string }[]).map((l) => {
    const a = JSON.parse(l.donnees) as Partial<ModeleArme>;
    // Arme importée avant le 31 décembre 2026 : ni prix, ni image, ni étiquettes.
    return { prix: "", image: null, etiquettes: [], secrete: false, ...a } as ModeleArme;
  });
}

const pourJoueurs = (armes: ModeleArme[]) => armes.filter((a) => !a.secrete);

export function envoyerArmes(socket: SocketBrumeland): void {
  const armes = lireArmesModeles();
  socket.emit("armes", socket.data.participant.role === "mj" ? armes : pourJoueurs(armes));
}

function diffuser(io: Io): void {
  const armes = lireArmesModeles();
  for (const { id } of base.prepare("SELECT id FROM partie").all() as { id: number }[]) {
    io.to(salleMj(id)).emit("armes", armes);
    io.to(salleJoueurs(id)).emit("armes", pourJoueurs(armes));
  }
}

function remplacer(armes: ModeleArme[]): void {
  if (armes.length > MODELES_ARMES_MAX) throw new ErreurFiche(`${MODELES_ARMES_MAX} armes au plus.`);
  base.exec("BEGIN");
  try {
    base.exec("DELETE FROM arme_modele");
    const inserer = base.prepare("INSERT INTO arme_modele (rang, donnees) VALUES (?, ?)");
    armes.forEach((a, i) => inserer.run(i, JSON.stringify(a)));
    base.exec("COMMIT");
  } catch (e) {
    base.exec("ROLLBACK");
    throw e;
  }
}

/** Nom pas déjà pris par une autre arme : la fiche et l'import reconnaissent une arme à son nom. */
function verifierNom(armes: ModeleArme[], nom: string, saufId: string | null): void {
  if (armes.some((a) => a.id !== saufId && cleNomObjet(a.nom) === cleNomObjet(nom))) throw new ErreurArticle(`Une arme s'appelle déjà « ${nom} ».`);
}

export function brancherArmes(io: Io, socket: SocketBrumeland): void {
  const proteger = <D>(action: (demande: D) => Reponse) =>
    protegerAction(socket, action, { mj: true, attendues: [ErreurFiche, ErreurArticle] });

  // Importer met à jour les armes du même nom et ajoute les autres : celles créées à la main restent.
  // L'image, les étiquettes et le secret d'une arme sont gardés, comme sa description si le fichier n'en a pas.
  socket.on(
    "mj:importerArmes",
    proteger((d: { contenu: string }) => {
      if (typeof d?.contenu !== "string" || d.contenu.length > MODELES_ARMES_MAX * 2000) {
        throw new ErreurFiche("Fichier illisible ou trop gros.");
      }
      let donnees: unknown;
      try {
        donnees = JSON.parse(d.contenu);
      } catch {
        throw new ErreurFiche("Ce fichier n'est pas une liste d'armes (JSON attendu).");
      }
      const lues = lireModelesArmes(donnees);
      const armes = lireArmesModeles();
      for (const lue of lues) {
        const i = armes.findIndex((a) => cleNomObjet(a.nom) === cleNomObjet(lue.nom));
        if (i >= 0) armes[i] = { ...armes[i], ...lue };
        else armes.push({ prix: "", image: null, etiquettes: [], secrete: false, ...lue, id: nouvelId() });
      }
      remplacer(armes);
      diffuser(io);
      return { ok: true, ids: lues.map((a) => a.nom) };
    }),
  );

  socket.on(
    "mj:arme:enregistrer",
    proteger((d: { id?: string | null; arme: unknown }) => {
      const arme = lireModeleArme(d?.arme);
      arme.image = verifierImageObjet(arme.image);
      const armes = lireArmesModeles();
      const id = typeof d?.id === "string" ? d.id : null;
      const i = armes.findIndex((a) => a.id === id);
      if (id !== null && i < 0) throw new ErreurArticle("Cette arme n'est plus dans la liste.");
      verifierNom(armes, arme.nom, id);
      const complete = { ...arme, id: id ?? nouvelId() };
      if (i >= 0) armes[i] = complete;
      else armes.push(complete);
      remplacer(armes);
      diffuser(io);
      return { ok: true, id: complete.id };
    }),
  );

  socket.on(
    "mj:arme:supprimer",
    proteger((d: { id: string }) => {
      const armes = lireArmesModeles();
      if (!armes.some((a) => a.id === d?.id)) throw new ErreurArticle("Cette arme n'est plus dans la liste.");
      remplacer(armes.filter((a) => a.id !== d.id));
      diffuser(io);
      return { ok: true };
    }),
  );

  socket.on(
    "mj:viderArmes",
    proteger(() => {
      remplacer([]);
      diffuser(io);
      return { ok: true };
    }),
  );
}
