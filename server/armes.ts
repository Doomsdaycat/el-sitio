// Liste d'armes : tirée du livre, donc jamais dans le dépôt ; le MJ l'importe (Gestion › Armes)
// et elle est rangée dans la base, commune à toutes les parties. Tout le monde la reçoit : elle
// préremplit le formulaire d'arme de la fiche (joueurs compris).

import type { Reponse } from "../shared/messages.ts";
import { ErreurFiche, lireModelesArmes, MODELES_ARMES_MAX, type ModeleArme } from "../shared/fiche.ts";
import { base } from "./base.ts";
import { proteger as protegerAction, type Io, type SocketBrumeland } from "./socket.ts";

export function lireArmesModeles(): ModeleArme[] {
  return (base.prepare("SELECT donnees FROM arme_modele ORDER BY rang").all() as { donnees: string }[]).map(
    (l) => JSON.parse(l.donnees) as ModeleArme,
  );
}

export function envoyerArmes(socket: SocketBrumeland): void {
  socket.emit("armes", lireArmesModeles());
}

function remplacer(armes: ModeleArme[]): void {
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

export function brancherArmes(io: Io, socket: SocketBrumeland): void {
  const proteger = <D>(action: (demande: D) => Reponse) =>
    protegerAction(socket, action, { mj: true, attendues: [ErreurFiche] });
  const diffuser = () => io.emit("armes", lireArmesModeles());

  // Importer remplace toute la liste (le fichier est la référence).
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
      const armes = lireModelesArmes(donnees);
      remplacer(armes);
      diffuser();
      return { ok: true, ids: armes.map((a) => a.nom) };
    }),
  );

  socket.on(
    "mj:viderArmes",
    proteger(() => {
      remplacer([]);
      diffuser();
      return { ok: true };
    }),
  );
}
