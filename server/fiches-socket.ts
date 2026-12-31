// Fiches de personnage : réception des modifications et diffusion à tous.
// Tout le monde voit toutes les fiches, sauf les onglets que leur joueur (ou le MJ) a cachés : leur
// contenu n'est jamais envoyé aux autres joueurs. Seuls le joueur concerné et le MJ les modifient.

import { nettoyerAvatars } from "./avatars.ts";
import { appliquerModification, ErreurFiche, ficheVueParAutres, type Fiche, type ModificationFiche } from "../shared/fiche.ts";
import type { MessagesClient, Reponse } from "../shared/messages.ts";
import { enregistrerFiche, lireFiche, toutesLesFiches } from "./fiches.ts";
import type { Participant } from "./partie.ts";
import { estCache, proprietaireDe } from "./personnages.ts";
import { etatSelonPs } from "./scenes.ts";
import { ErreurSort } from "../shared/sorts.ts";
import { salleJoueurs, salleMj, salleParticipant } from "./salles.ts";
import { proteger, type Io, type SocketBrumeland } from "./socket.ts";


export function diffuserFiche(io: Io, partieId: number, fiche: Fiche): void {
  // Personnage caché : il n'est dans l'écran de personne (Gestion › Personnages a sa propre liste).
  if (estCache(fiche.joueurId)) return;
  const joueur = salleParticipant(proprietaireDe(fiche.joueurId));
  io.to([salleMj(partieId), joueur]).emit("fiche", fiche);
  io.to(salleJoueurs(partieId)).except(joueur).emit("fiche", ficheVueParAutres(fiche));
}

export function envoyerFiches(socket: SocketBrumeland, partieId: number): void {
  const moi = socket.data.participant;
  socket.emit("fiches", toutesLesFiches(partieId).map((f) => (peutGererFiche(moi, f.joueurId) ? f : ficheVueParAutres(f))));
}

/** Vrai si cette personne peut modifier (et lancer depuis) cette fiche : la sienne, une de ses autres, ou le MJ. */
export function peutGererFiche(moi: Participant, joueurId: number): boolean {
  return moi.role === "mj" || moi.id === proprietaireDe(joueurId);
}

export function brancherFiches(io: Io, socket: SocketBrumeland, partieId: number): void {
  socket.on(
    "fiche:modifier",
    proteger(
      socket,
      (demande: Parameters<MessagesClient["fiche:modifier"]>[0]): Reponse => {
        const joueurId = Number(demande?.joueurId);
        const fiche = Number.isInteger(joueurId) ? lireFiche(partieId, joueurId) : undefined;
        if (!fiche) return { ok: false, erreur: "Cette fiche n'existe plus." };
        if (!peutGererFiche(socket.data.participant, joueurId)) {
          return { ok: false, erreur: "Tu ne peux modifier que la fiche de ton personnage." };
        }
        // Annuler un décès (correction) : réservé au MJ.
        if (demande.modification?.champ === "mortRemiseAZero" && socket.data.participant.role !== "mj") {
          return { ok: false, erreur: "Seul le Meneur de jeu peut annuler un décès." };
        }
        // PS temporaires : donnés et retirés par le MJ (les dégâts les entament, qui que ce soit qui les note).
        if (demande.modification?.champ === "psTemporaires" && socket.data.participant.role !== "mj") {
          return { ok: false, erreur: "Seul le Meneur de jeu peut donner ou retirer des PS temporaires." };
        }
        const nouvelle = appliquerModification(fiche, demande.modification as ModificationFiche);
        enregistrerFiche(partieId, nouvelle);
        diffuserFiche(io, partieId, nouvelle);
        // PS à 0 : le pion du personnage passe « à terre » (et se relève si les PS remontent).
        etatSelonPs(io, partieId, { joueurId }, fiche.psActuels, nouvelle.psActuels);
        if (demande.modification?.champ === "retirerAvatar") nettoyerAvatars();
        return { ok: true };
      },
      { attendues: [ErreurFiche, ErreurSort] },
    ),
  );
}
