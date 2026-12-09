// Liste des sorts : tirée du livre, donc jamais dans le dépôt ; le MJ l'importe (Gestion › Sorts)
// et elle est rangée dans la base, commune à toutes les parties. Tout le monde la reçoit : on y
// choisit les sorts de la fiche (joueurs compris).

import type { Reponse } from "../shared/messages.ts";
import { ErreurSort, lireModelesSorts, MODELES_SORTS_MAX, type ModeleSort } from "../shared/sorts.ts";
import { base } from "./base.ts";
import { proteger as protegerAction, type Io, type SocketBrumeland } from "./socket.ts";

export function lireSortsModeles(): ModeleSort[] {
  return (base.prepare("SELECT donnees FROM sort_modele ORDER BY rang").all() as { donnees: string }[]).map(
    (l) => JSON.parse(l.donnees) as ModeleSort,
  );
}

export function envoyerSorts(socket: SocketBrumeland): void {
  socket.emit("sorts", lireSortsModeles());
}

function remplacer(sorts: ModeleSort[]): void {
  base.exec("BEGIN");
  try {
    base.exec("DELETE FROM sort_modele");
    const inserer = base.prepare("INSERT INTO sort_modele (rang, donnees) VALUES (?, ?)");
    sorts.forEach((s, i) => inserer.run(i, JSON.stringify(s)));
    base.exec("COMMIT");
  } catch (e) {
    base.exec("ROLLBACK");
    throw e;
  }
}

export function brancherSorts(io: Io, socket: SocketBrumeland): void {
  const proteger = <D>(action: (demande: D) => Reponse) =>
    protegerAction(socket, action, { mj: true, attendues: [ErreurSort] });
  const diffuser = () => io.emit("sorts", lireSortsModeles());

  // Importer remplace toute la liste (le fichier est la référence). Les sorts déjà copiés sur
  // les fiches ne changent pas.
  socket.on(
    "mj:importerSorts",
    proteger((d: { contenu: string }) => {
      if (typeof d?.contenu !== "string" || d.contenu.length > MODELES_SORTS_MAX * 4000) {
        throw new ErreurSort("Fichier illisible ou trop gros.");
      }
      let donnees: unknown;
      try {
        donnees = JSON.parse(d.contenu);
      } catch {
        throw new ErreurSort("Ce fichier n'est pas une liste de sorts (JSON attendu).");
      }
      const sorts = lireModelesSorts(donnees);
      remplacer(sorts);
      diffuser();
      return { ok: true, ids: sorts.map((s) => s.nom) };
    }),
  );

  socket.on(
    "mj:viderSorts",
    proteger(() => {
      remplacer([]);
      diffuser();
      return { ok: true };
    }),
  );
}
