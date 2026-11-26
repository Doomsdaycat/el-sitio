// Fin de séance (MJ) : les joueurs répondent aux questions du livre (un marqueur de progression
// par « oui », sur une compétence de leur choix pas déjà cochée), puis lancent leurs jets de
// progression : 1D20 par marqueur, la compétence monte de 1 si le dé dépasse son niveau (18 au
// plus). Les marqueurs sont alors effacés et le résultat va dans le journal.

import { randomInt } from "node:crypto";
import type { Server, Socket } from "socket.io";
import { appliquerModification, cleMarqueurValide, ErreurFiche, jetsDeProgression, QUESTIONS_FIN_SEANCE } from "../shared/fiche.ts";
import type { FinSeance, MessagesClient, MessagesServeur, Reponse } from "../shared/messages.ts";
import { base } from "./base.ts";
import { diffuserFiche, peutGererFiche } from "./fiches-socket.ts";
import { enregistrerFiche, lireFiche } from "./fiches.ts";
import { diffuserEntree } from "./jets-socket.ts";
import { enregistrerJet } from "./journal.ts";
import type { Participant } from "./partie.ts";
import { sallePartie } from "./salles.ts";

interface DonneesSocket {
  participant: Participant;
}
type Io = Server<MessagesClient, MessagesServeur, Record<string, never>, DonneesSocket>;
type SocketBrumeland = Socket<MessagesClient, MessagesServeur, Record<string, never>, DonneesSocket>;

function lireFinSeance(partieId: number): FinSeance | null {
  const ligne = base.prepare("SELECT fin_seance FROM partie WHERE id = ?").get(partieId) as { fin_seance: string | null };
  return ligne?.fin_seance ? (JSON.parse(ligne.fin_seance) as FinSeance) : null;
}

function ecrireFinSeance(partieId: number, f: FinSeance | null): void {
  base.prepare("UPDATE partie SET fin_seance = ? WHERE id = ?").run(f ? JSON.stringify(f) : null, partieId);
}

export function envoyerFinSeance(socket: SocketBrumeland, partieId: number): void {
  socket.emit("finSeance", lireFinSeance(partieId));
}

function nomJoueur(partieId: number, joueurId: number): string | null {
  const l = base
    .prepare("SELECT nom FROM participant WHERE id = ? AND partie_id = ? AND role = 'joueur'")
    .get(joueurId, partieId) as { nom: string | null } | undefined;
  return l?.nom ?? null;
}

export function brancherFinSeance(io: Io, socket: SocketBrumeland, partieId: number): void {
  const moi = () => socket.data.participant;
  const diffuser = () => io.to(sallePartie(partieId)).emit("finSeance", lireFinSeance(partieId));

  function proteger<D>(action: (d: D) => Reponse) {
    return (d: D, reponse: (r: Reponse) => void) => {
      if (typeof reponse !== "function") return;
      try {
        reponse(action(d));
      } catch (erreur) {
        if (erreur instanceof ErreurFiche) {
          reponse({ ok: false, erreur: erreur.message });
          return;
        }
        console.error(erreur);
        reponse({ ok: false, erreur: "Erreur inattendue sur le serveur." });
      }
    };
  }

  /** Fin de séance ouverte, et fiche que la personne a le droit de gérer. */
  function verifier(joueurId: number): { fin: FinSeance; etat: { repondu: boolean; lance: boolean } } | string {
    const fin = lireFinSeance(partieId);
    if (!fin) return "Pas de fin de séance en cours.";
    if (!peutGererFiche(moi(), joueurId)) return "Tu ne peux le faire que pour ton personnage.";
    return { fin, etat: fin.joueurs[String(joueurId)] ?? { repondu: false, lance: false } };
  }

  socket.on(
    "mj:finSeance",
    proteger((d: { ouvrir: boolean }) => {
      if (moi().role !== "mj") return { ok: false, erreur: "Action réservée au Meneur de jeu." };
      ecrireFinSeance(partieId, d?.ouvrir === true ? (lireFinSeance(partieId) ?? { joueurs: {} }) : null);
      diffuser();
      return { ok: true };
    }),
  );

  socket.on(
    "progression:repondre",
    proteger((d: { joueurId: number; cles: string[] }) => {
      const joueurId = Number(d?.joueurId);
      const v = verifier(joueurId);
      if (typeof v === "string") return { ok: false, erreur: v };
      if (v.etat.lance) return { ok: false, erreur: "Les jets de progression sont déjà faits." };
      const fiche = lireFiche(partieId, joueurId);
      if (!fiche) return { ok: false, erreur: "Cette fiche n'existe plus." };
      const cles = Array.isArray(d?.cles) ? d.cles : [];
      if (cles.length > QUESTIONS_FIN_SEANCE.length) return { ok: false, erreur: "Une compétence par question, au plus." };
      if (new Set(cles).size !== cles.length) return { ok: false, erreur: "Choisis une compétence différente pour chaque « oui »." };
      for (const cle of cles) {
        if (!cleMarqueurValide(fiche, cle)) return { ok: false, erreur: "Compétence inconnue." };
        if (fiche.marqueurs.includes(cle)) return { ok: false, erreur: "Choisis une compétence pas encore cochée." };
      }
      const apres = cles.reduce((f, cle) => appliquerModification(f, { champ: "marqueur", cle, actif: true }), fiche);
      enregistrerFiche(partieId, apres);
      diffuserFiche(io, partieId, apres);
      v.fin.joueurs[String(joueurId)] = { ...v.etat, repondu: true };
      ecrireFinSeance(partieId, v.fin);
      diffuser();
      return { ok: true };
    }),
  );

  socket.on(
    "progression:lancer",
    proteger((d: { joueurId: number }) => {
      const joueurId = Number(d?.joueurId);
      const v = verifier(joueurId);
      if (typeof v === "string") return { ok: false, erreur: v };
      if (v.etat.lance) return { ok: false, erreur: "Les jets de progression sont déjà faits." };
      const fiche = lireFiche(partieId, joueurId);
      if (!fiche) return { ok: false, erreur: "Cette fiche n'existe plus." };
      const { fiche: apres, lignes } = jetsDeProgression(fiche, () => randomInt(1, 21));
      enregistrerFiche(partieId, apres);
      diffuserFiche(io, partieId, apres);
      // Trace dans le journal, au nom du personnage (le MJ qui lance le fait « pour » le joueur).
      const nom = nomJoueur(partieId, joueurId);
      const parMj = moi().role === "mj";
      const entree = enregistrerJet({
        partieId,
        auteurId: moi().id,
        auteurNom: moi().nom ?? "Meneur de jeu",
        auteurRole: moi().role,
        libelle: "Progression",
        secret: false,
        resultat: { type: "progression", lignes },
        pourId: parMj ? joueurId : null,
        pourNom: parMj ? nom : null,
      });
      diffuserEntree(io, partieId, entree);
      v.fin.joueurs[String(joueurId)] = { repondu: true, lance: true };
      ecrireFinSeance(partieId, v.fin);
      diffuser();
      return { ok: true };
    }),
  );
}
