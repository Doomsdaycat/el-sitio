// Connexion temps réel unique entre le navigateur et le serveur.
// Socket.IO se reconnecte tout seul après une coupure.

import { io, type Socket } from "socket.io-client";
import type { AuthClient, MessagesClient, MessagesServeur } from "../../shared/messages.ts";

const CLE_MEMOIRE = "brumeland.jeton";

/**
 * Jeton d'invitation : il vient du lien (/jeu/<jeton>).
 * On le mémorise dans le navigateur pour qu'une visite sur l'adresse
 * de base ramène la personne à sa partie.
 */
function lireJeton(): string | null {
  const correspondance = window.location.pathname.match(/^\/jeu\/([A-Za-z0-9_-]+)\/?$/);
  if (correspondance) {
    const jeton = correspondance[1];
    try {
      localStorage.setItem(CLE_MEMOIRE, jeton);
    } catch {
      // Navigation privée ou stockage bloqué : sans gravité, le lien suffit.
    }
    return jeton;
  }
  try {
    const memorise = localStorage.getItem(CLE_MEMOIRE);
    if (memorise) {
      window.history.replaceState(null, "", `/jeu/${memorise}`);
      return memorise;
    }
  } catch {
    // idem
  }
  return null;
}

const CLE_LIENS = "brumeland.liens";

/** Liens de joueur ouverts dans ce navigateur, toutes parties confondues (pour y dupliquer un personnage). */
export function liensOuverts(): string[] {
  try {
    const l = JSON.parse(localStorage.getItem(CLE_LIENS) ?? "[]") as unknown;
    return Array.isArray(l) ? l.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** Retient le lien de cette partie (30 au plus, le dernier ouvert en tête). */
export function retenirLien(): void {
  if (!jeton) return;
  try {
    localStorage.setItem(CLE_LIENS, JSON.stringify([jeton, ...liensOuverts().filter((x) => x !== jeton)].slice(0, 30)));
  } catch {
    // Sans gravité : cette partie ne sera pas proposée.
  }
}

/** Oublie le jeton mémorisé (par exemple quand le lien n'est plus valide). */
export function oublierJeton(): void {
  try {
    localStorage.removeItem(CLE_MEMOIRE);
  } catch {
    // idem
  }
}

export const jeton = lireJeton();

const auth: AuthClient = jeton ? { jeton } : {};

export const socket: Socket<MessagesServeur, MessagesClient> = io({
  auth,
  autoConnect: jeton !== null,
  reconnection: true,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 5000,
});

// Seuls les liens de joueur servent : le MJ choisit parmi toutes les parties du serveur.
socket.on("bienvenue", (identite) => identite.moi.role === "joueur" && retenirLien());
