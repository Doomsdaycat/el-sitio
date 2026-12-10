// Horloge du jour : une valeur et une météo par partie (colonnes partie.horloge, partie.meteo),
// changées par le MJ et envoyées à tous. Une ligne entre au journal quand un nouvel intervalle
// commence.

import {
  avancerHorloge,
  ErreurHorloge,
  libelleIntervalle,
  lireMeteo,
  momentDe,
  nouvelIntervalle,
  type ActionHorloge,
  type EtatHorloge,
  type Meteo,
} from "../shared/horloge.ts";
import type { Reponse } from "../shared/messages.ts";
import { base } from "./base.ts";
import { diffuserEntree } from "./jets-socket.ts";
import { enregistrerJet } from "./journal.ts";
import { sallePartie } from "./salles.ts";
import { proteger, type Io, type SocketBrumeland } from "./socket.ts";

export function lireHorloge(partieId: number): EtatHorloge {
  const ligne = base.prepare("SELECT horloge, meteo FROM partie WHERE id = ?").get(partieId) as
    | { horloge: number; meteo: string }
    | undefined;
  let meteo: Meteo = "degage";
  try {
    meteo = lireMeteo(ligne?.meteo);
  } catch {
    // valeur inconnue en base : ciel dégagé
  }
  return { valeur: ligne?.horloge ?? 0, meteo };
}

export function envoyerHorloge(socket: SocketBrumeland, partieId: number): void {
  socket.emit("horloge", lireHorloge(partieId));
}

/** Suites d'un changement d'horloge vers l'avant (voyage : faim, sommeil, lumières). */
export const apresHorloge: ((io: Io, socket: SocketBrumeland, partieId: number, avant: number, apres: number) => void)[] = [];

/**
 * Change l'horloge (MJ) : envoyée à tous, et une ligne au journal quand un nouvel intervalle
 * commence. Renvoie la nouvelle valeur.
 */
export function changerHorloge(io: Io, socket: SocketBrumeland, partieId: number, action: ActionHorloge, sens: number): number {
  const { valeur: avant, meteo } = lireHorloge(partieId);
  const apres = avancerHorloge(avant, action, sens);
  if (apres === avant) return apres;
  base.prepare("UPDATE partie SET horloge = ? WHERE id = ?").run(apres, partieId);
  io.to(sallePartie(partieId)).emit("horloge", { valeur: apres, meteo });
  if (nouvelIntervalle(avant, apres)) {
    const moi = socket.data.participant;
    const entree = enregistrerJet({
      partieId,
      auteurId: moi.id,
      auteurNom: moi.nom ?? "Meneur de jeu",
      auteurRole: moi.role,
      libelle: libelleIntervalle(momentDe(apres)),
      secret: false,
      resultat: { type: "horloge", horloge: apres, meteo },
    });
    diffuserEntree(io, partieId, entree);
  }
  if (apres > avant) for (const suite of apresHorloge) suite(io, socket, partieId, avant, apres);
  return apres;
}

export function brancherHorloge(io: Io, socket: SocketBrumeland, partieId: number): void {
  socket.on(
    "mj:horloge",
    proteger(
      socket,
      (d: { action: ActionHorloge; sens: 1 | -1 }): Reponse => {
        changerHorloge(io, socket, partieId, d?.action, d?.sens ?? 1);
        return { ok: true };
      },
      { mj: true, attendues: [ErreurHorloge] },
    ),
  );

  socket.on(
    "mj:meteo",
    proteger(
      socket,
      (d: { meteo: Meteo }): Reponse => {
        const meteo = lireMeteo(d?.meteo);
        base.prepare("UPDATE partie SET meteo = ? WHERE id = ?").run(meteo, partieId);
        io.to(sallePartie(partieId)).emit("horloge", lireHorloge(partieId));
        return { ok: true };
      },
      { mj: true, attendues: [ErreurHorloge] },
    ),
  );
}
