// Cartes du jeu : armes de fortune et trésors. Leur texte vient des cartes du jeu, donc jamais
// dans le dépôt : le MJ importe un fichier (Gestion › Cartes), rangé dans la base, commun à
// toutes les parties, envoyé au MJ seul. Trésor au hasard : carte et dés tirés ici, au journal ;
// le MJ le donne ensuite à un personnage (bourse ou inventaire).

import type { Reponse } from "../shared/messages.ts";
import { ErreurCarte, estPiege, gainTresor, lireCartes, tirerTresor, CARTES_MAX, type CarteJeu, type Piece } from "../shared/cartes.ts";
import { appliquerModification, ErreurFiche, type Bourse } from "../shared/fiche.ts";
import { ajouterDon } from "./articles.ts";
import { base } from "./base.ts";
import { tirageSur } from "./des.ts";
import { diffuserFiche } from "./fiches-socket.ts";
import { enregistrerFiche, lireFiche } from "./fiches.ts";
import { diffuserEntree } from "./jets-socket.ts";
import { enregistrerJet, majResultat, trouverJet } from "./journal.ts";
import { proteger as protegerAction, type Io, type SocketBrumeland } from "./socket.ts";

export function lireCartesModeles(): CarteJeu[] {
  return (base.prepare("SELECT donnees FROM carte_modele ORDER BY rang").all() as { donnees: string }[]).map(
    (l) => JSON.parse(l.donnees) as CarteJeu,
  );
}

export function envoyerCartes(socket: SocketBrumeland): void {
  if (socket.data.participant.role === "mj") socket.emit("cartes", lireCartesModeles());
}

function remplacer(cartes: CarteJeu[]): void {
  base.exec("BEGIN");
  try {
    base.exec("DELETE FROM carte_modele");
    const inserer = base.prepare("INSERT INTO carte_modele (rang, donnees) VALUES (?, ?)");
    cartes.forEach((c, i) => inserer.run(i, JSON.stringify(c)));
    base.exec("COMMIT");
  } catch (e) {
    base.exec("ROLLBACK");
    throw e;
  }
}

const CLES_PIECES: Record<Piece, keyof Bourse> = { PO: "or", PA: "argent", PC: "cuivre" };

export function brancherCartes(io: Io, socket: SocketBrumeland, partieId: number): void {
  const proteger = <D>(action: (demande: D) => Reponse) =>
    protegerAction(socket, action, { mj: true, attendues: [ErreurCarte, ErreurFiche] });
  // Les cartes vont au MJ de chaque partie (salle MJ), jamais aux joueurs.
  const diffuser = () => {
    const cartes = lireCartesModeles();
    for (const salle of io.sockets.adapter.rooms.keys()) if (salle.endsWith(":mj")) io.to(salle).emit("cartes", cartes);
  };

  // Importer remplace toutes les cartes (le fichier est la référence).
  socket.on(
    "mj:importerCartes",
    proteger((d: { contenu: string }) => {
      if (typeof d?.contenu !== "string" || d.contenu.length > CARTES_MAX * 3000) throw new ErreurCarte("Fichier illisible ou trop gros.");
      let donnees: unknown;
      try {
        donnees = JSON.parse(d.contenu);
      } catch {
        throw new ErreurCarte("Ce fichier n'est pas une liste de cartes (JSON attendu).");
      }
      const cartes = lireCartes(donnees);
      remplacer(cartes);
      diffuser();
      return { ok: true, ids: cartes.map((c) => c.id) };
    }),
  );

  socket.on(
    "mj:viderCartes",
    proteger(() => {
      remplacer([]);
      diffuser();
      return { ok: true };
    }),
  );

  socket.on(
    "mj:tresor:tirer",
    proteger((d: { secret?: boolean }) => {
      const resultat = tirerTresor(lireCartesModeles(), tirageSur);
      if (!resultat) throw new ErreurCarte("Aucune carte de trésor (Gestion › Cartes).");
      const moi = socket.data.participant;
      const entree = enregistrerJet({
        partieId,
        auteurId: moi.id,
        auteurNom: moi.nom ?? "Meneur de jeu",
        auteurRole: moi.role,
        libelle: "Trésor",
        secret: d?.secret === true,
        resultat,
        pourId: null,
        pourNom: null,
      });
      diffuserEntree(io, partieId, entree);
      return { ok: true };
    }),
  );

  socket.on(
    "mj:tresor:donner",
    proteger((d: { id: number; joueurId: number }) => {
      const entree = trouverJet(partieId, Number(d?.id));
      const r = entree?.resultat;
      if (!entree || r?.type !== "tresor") throw new ErreurCarte("Ce trésor n'existe plus.");
      if (r.donneA) throw new ErreurCarte(`Déjà donné à ${r.donneA}.`);
      if (estPiege(r)) throw new ErreurCarte("Un piège ne se donne pas.");
      const joueurId = Number(d?.joueurId);
      const fiche = Number.isInteger(joueurId) ? lireFiche(partieId, joueurId) : undefined;
      if (!fiche) throw new ErreurCarte("Ce personnage n'existe plus.");
      const gain = gainTresor(r);
      const apres = gain.pieces
        ? appliquerModification(fiche, {
            champ: "bourse",
            piece: CLES_PIECES[gain.pieces.piece],
            valeur: fiche.bourse[CLES_PIECES[gain.pieces.piece]] + gain.pieces.montant,
          })
        : r.don
          ? ajouterDon(fiche, r.don)
          : appliquerModification(fiche, { champ: "ajouterObjet", nom: gain.objet, poids: 1 });
      enregistrerFiche(partieId, apres);
      diffuserFiche(io, partieId, apres);
      majResultat(partieId, entree.id, { ...r, donneA: apres.nomPersonnage || "son personnage" });
      const maj = trouverJet(partieId, entree.id);
      if (maj) diffuserEntree(io, partieId, maj);
      return { ok: true };
    }),
  );
}
