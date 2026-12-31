// Repos : round, période ou intervalle de repos d'un personnage, demandé par son joueur ou par
// le MJ. Dés tirés ici, fiche mise à jour, une ligne au journal.

import type { Reponse } from "../shared/messages.ts";
import { PERIODES_PAR_INTERVALLE } from "../shared/horloge.ts";
import { ErreurRepos, NOMS_REPOS, prendreRepos, type OptionsRepos, type SorteRepos } from "../shared/repos.ts";
import { tirageSur } from "./des.ts";
import { diffuserFiche, peutGererFiche } from "./fiches-socket.ts";
import { enregistrerFiche, lireFiche } from "./fiches.ts";
import { lireHorloge } from "./horloge.ts";
import { diffuserEntree } from "./jets-socket.ts";
import { enregistrerJet } from "./journal.ts";
import { tousLesPersonnages } from "./personnages.ts";
import { proteger, type Io, type SocketBrumeland } from "./socket.ts";

export interface DemandeRepos extends OptionsRepos {
  joueurId: number;
  sorte: SorteRepos;
}

export function brancherRepos(io: Io, socket: SocketBrumeland, partieId: number): void {
  socket.on(
    "repos:prendre",
    proteger(
      socket,
      (d: DemandeRepos): Reponse => {
        const moi = socket.data.participant;
        const joueurId = Number(d?.joueurId);
        const fiche = Number.isInteger(joueurId) ? lireFiche(partieId, joueurId) : undefined;
        if (!fiche) throw new ErreurRepos("Cette fiche n'existe plus.");
        if (!peutGererFiche(moi, joueurId)) throw new ErreurRepos("Seuls le joueur de ce personnage et le MJ le font se reposer.");
        const intervalle = Math.floor(lireHorloge(partieId).valeur / PERIODES_PAR_INTERVALLE);
        const options: OptionsRepos = {
          soigne: d?.soigne === true,
          meditation: d?.meditation === true,
          etats: Array.isArray(d?.etats) ? d.etats : [],
        };
        const { fiche: apres, resultat } = prendreRepos(fiche, d?.sorte, options, intervalle, () => tirageSur(6), moi.role === "mj");
        enregistrerFiche(partieId, apres);
        diffuserFiche(io, partieId, apres);
        // Le MJ qui fait reposer un personnage : « pour » ce joueur, comme pour un jet.
        const joueur = moi.id === joueurId ? null : tousLesPersonnages(partieId).find((p) => p.id === joueurId);
        const entree = enregistrerJet({
          partieId,
          auteurId: moi.id,
          auteurNom: moi.nom ?? "Meneur de jeu",
          auteurRole: moi.role,
          libelle: NOMS_REPOS[resultat.sorte],
          secret: false,
          resultat,
          pourId: joueur?.id ?? null,
          pourNom: joueur ? joueur.nom || joueur.joueur : null,
        });
        diffuserEntree(io, partieId, entree);
        return { ok: true };
      },
      { attendues: [ErreurRepos] },
    ),
  );
}
