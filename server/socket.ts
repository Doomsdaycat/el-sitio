// Outils communs aux modules du serveur qui reçoivent des messages Socket.IO :
// types de la connexion, protection des actions, nettoyage des textes saisis.

import type { Server, Socket } from "socket.io";
import type { MessagesClient, MessagesServeur, Reponse } from "../shared/messages.ts";
import type { Participant } from "./partie.ts";

/** Ce que le serveur retient sur chaque connexion : la personne derrière le lien. */
export interface DonneesSocket {
  participant: Participant;
}
export type Io = Server<MessagesClient, MessagesServeur, Record<string, never>, DonneesSocket>;
export type SocketBrumeland = Socket<MessagesClient, MessagesServeur, Record<string, never>, DonneesSocket>;

/** Classe d'erreur dont le message est destiné à l'interface (règle refusée, donnée invalide…). */
type ClasseErreur = abstract new (...args: never[]) => Error;

export const REFUS_MJ = "Action réservée au Meneur de jeu.";
const ERREUR_INATTENDUE = "Erreur inattendue sur le serveur.";

/**
 * Enveloppe une action reçue du navigateur :
 * - ignore un message sans fonction de réponse ;
 * - refuse si l'action est réservée au MJ (`mj: true`) et que l'appelant ne l'est pas ;
 * - renvoie le message des erreurs attendues (`attendues`), et une erreur générique pour le reste.
 */
export function proteger<D>(
  socket: SocketBrumeland,
  action: (demande: D) => Reponse | Promise<Reponse>,
  options: { mj?: boolean; attendues?: ClasseErreur[] } = {},
) {
  return async (demande: D, reponse: (r: Reponse) => void) => {
    if (typeof reponse !== "function") return;
    if (options.mj && socket.data.participant.role !== "mj") {
      reponse({ ok: false, erreur: REFUS_MJ });
      return;
    }
    try {
      reponse(await action(demande));
    } catch (erreur) {
      if (options.attendues?.some((classe) => erreur instanceof classe)) {
        reponse({ ok: false, erreur: (erreur as Error).message });
      } else {
        console.error(erreur);
        reponse({ ok: false, erreur: ERREUR_INATTENDUE });
      }
    }
  };
}

/** Texte saisi : forme Unicode normalisée, espaces superflus retirés ("" si ce n'est pas un texte). */
export function nettoyerTexte(brut: unknown): string {
  return typeof brut === "string" ? brut.normalize("NFC").replace(/\s+/g, " ").trim() : "";
}
