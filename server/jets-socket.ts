// Jets de dés et journal : réception des demandes et diffusion des résultats.

import { randomInt } from "node:crypto";
import {
  accorder,
  appliquerJetMort,
  appliquerModification,
  cleProgression,
  cocherProgression,
  ErreurFiche,
  etatGenant,
  preparerJetFiche,
  preparerSort,
  pvMax,
  sauverLaVie,
  type CibleJetFiche,
} from "../shared/fiche.ts";
import { ErreurSort, estTour } from "../shared/sorts.ts";
import {
  BONUS_MAX,
  ETATS,
  formuleDegats,
  joueurConcerne,
  LIBELLE_MAX,
  PHRASE_PRESENTATION_MAX,
  oppositionPermetDeForcer,
  peutForcer,
  peutForcerPar,
  peutLancerDegatsPar,
  resoudreOpposition,
  type EntreeJournal,
  type ResultatCompetence,
  type ResultatPresentation,
  type ResultatTour,
  type SortDuJet,
} from "../shared/jets.ts";
import type { MessagesClient, Reponse } from "../shared/messages.ts";
import type { Destinataire } from "../shared/presentations.ts";
import { ErreurJet, jetCompetence, jetLibre, tirageSur } from "./des.ts";
import { estCleTable, ligneDuDe, tableProposee, type ResultatTable } from "../shared/tables.ts";
import { lireUneTable } from "./tables.ts";
import { lirePnj } from "./pnj.ts";
import { base } from "./base.ts";
import { aLeTrait, choixCritiques, CRITIQUES, effetManoeuvre, effetsAttaque, lireModificateurs, manoeuvre, manoeuvresPossibles, tireADistance, type ChoixCritique } from "../shared/manoeuvres.ts";
import { lireAffaiblissement, unDeDeMoins, type Affaiblissement } from "../shared/affaibli.ts";
import { attaqueMonstre, bonusEnDes, ErreurPnj, ESQUIVE_MONSTRE, NIVEAU_PAR_DEFAUT, type FichePnj } from "../shared/pnj.ts";
import {
  derniersJets,
  enregistrerJet,
  majResultat,
  marquerForce,
  opposantDe,
  dernierEssaiDe,
  revelerJet,
  trouverJet,
  viderJournal,
  supprimerJet,
  destinatairesDe,
  vuePourJoueur,
} from "./journal.ts";
import { diffuserFiche, peutGererFiche } from "./fiches-socket.ts";
import { enregistrerFiche, lireFiche } from "./fiches.ts";
import { appliquerEffetManoeuvre, diffuserScenes, etatSelonPs } from "./scenes.ts";
import { listerParticipants, type Participant } from "./partie.ts";
import { numerosDe, personnagesVisibles, tousLesPersonnages } from "./personnages.ts";
import { estASoi, type Acteur, type PersonnageJoueur } from "../shared/personnages.ts";
import { ACTIONS_VOYAGE, type ActionVoyage } from "../shared/voyage.ts";
import { salleJoueurs, salleMj, salleParticipant, sallePartie } from "./salles.ts";
import { nettoyerTexte, proteger as protegerAction, type Io, type SocketBrumeland } from "./socket.ts";


/** Envoie un jet à chacun, dans la version qu'il a le droit de voir. */
export function diffuserEntree(io: Io, partieId: number, entree: EntreeJournal): void {
  io.to(salleMj(partieId)).emit("journal:entree", entree);
  const choisis = destinatairesDe(entree);
  if (choisis) {
    // Présentation à quelques joueurs : les autres ne reçoivent rien.
    for (const d of choisis) io.to(salleParticipant(d.id)).emit("journal:entree", entree);
    return;
  }
  io.to(salleJoueurs(partieId)).emit("journal:entree", vuePourJoueur(entree));
}

/**
 * Joueurs à qui montrer une présentation : null = tous. Refuse une liste vide ou sans joueur de la
 * partie, pour ne jamais montrer à tous ce qui était destiné à quelques-uns.
 */
export function lireDestinataires(partieId: number, brut: unknown): Destinataire[] | null {
  if (brut === null || brut === undefined) return null;
  const ids = Array.isArray(brut) ? brut : [];
  const choisis = listerParticipants(partieId).flatMap((p) =>
    p.role === "joueur" && p.nom !== null && ids.includes(p.id) ? [{ id: p.id, nom: p.nom }] : [],
  );
  if (choisis.length === 0) throw new ErreurJet("Les joueurs choisis ne sont plus dans la partie : choisis à qui montrer la présentation.");
  return choisis;
}

/** Montre une présentation : ligne au journal et fenêtre, chez tous ou chez les joueurs choisis (et le MJ). */
export function presenter(
  io: Io,
  partieId: number,
  moi: Participant,
  libelle: string,
  contenu: Omit<ResultatPresentation, "type" | "destinataires">,
  destinataires: Destinataire[] | null,
): void {
  const resultat: ResultatPresentation = { type: "presentation", ...contenu, ...(destinataires ? { destinataires } : {}) };
  const entree = enregistrerJet({
    partieId,
    auteurId: moi.id,
    auteurNom: moi.nom ?? "Meneur de jeu",
    auteurRole: moi.role,
    libelle: libelle.slice(0, LIBELLE_MAX),
    secret: false,
    resultat,
  });
  diffuserEntree(io, partieId, entree);
  const { type: _type, ...fenetre } = resultat;
  const salles = destinataires ? [salleMj(partieId), ...destinataires.map((d) => salleParticipant(d.id))] : sallePartie(partieId);
  io.to(salles).emit("presentation", { id: entree.id, ...fenetre });
}

/** Envoie le journal à un navigateur qui arrive (ou revient). */
export function envoyerJournal(socket: SocketBrumeland, partieId: number): void {
  const entrees = derniersJets(partieId);
  const pourMj = socket.data.participant.role === "mj";
  const moiId = socket.data.participant.id;
  const visibles = pourMj ? entrees : entrees.filter((e) => destinatairesDe(e)?.some((d) => d.id === moiId) ?? true).map(vuePourJoueur);
  socket.emit("journal", visibles);
}

function nettoyerLibelle(brut: unknown): string | null {
  if (typeof brut !== "string") return null;
  const libelle = brut.normalize("NFC").replace(/\s+/g, " ").trim().slice(0, LIBELLE_MAX);
  return libelle === "" ? null : libelle;
}

/**
 * Marqueur de progression (règle du livre) : un jet de compétence qui tombe sur un dragon ou un
 * démon coche cette compétence sur la fiche du personnage. La compétence est reconnue à son nom
 * (libellé du jet). Pas pour un jet secret, qui trahirait son résultat.
 */
function progressionSiBesoin(io: Io, partieId: number, entree: EntreeJournal): void {
  const r = entree.resultat;
  if (r?.type !== "competence" || !(r.dragon || r.demon) || r.contreLaMort || entree.secret) return;
  const joueurId = joueurConcerne(entree);
  const fiche = joueurId !== null ? lireFiche(partieId, joueurId) : undefined;
  // Attaque ou parade : la compétence de l'arme ; sinon, la compétence reconnue à son nom.
  // Sort : l'école utilisée.
  const cle = fiche ? (r.sort ? r.sort.ecole : r.arme ? r.arme.competence : cleProgression(fiche, entree.libelle)) : null;
  if (!fiche || !cle || fiche.progression.includes(cle)) return;
  const apres = cocherProgression(fiche, cle);
  enregistrerFiche(partieId, apres);
  diffuserFiche(io, partieId, apres);
}

/**
 * Jet de compétence lancé par le MJ depuis la fiche d'un personnage, pour le gestionnaire de
 * voyage : niveau, état et équipement lus sur la fiche, faveurs et fléaux du voyage en plus.
 * Enregistré « pour » ce joueur et envoyé à tous ; marqueur de progression comme un jet de fiche.
 */
export function jetDeVoyage(
  io: Io,
  partieId: number,
  auteur: Participant,
  joueurId: number,
  action: ActionVoyage,
  mods: { faveurs: number; fleaux: string[] },
  rations: string | null = null,
): { r: ResultatCompetence; id: number } {
  const fiche = lireFiche(partieId, joueurId);
  if (!fiche) throw new ErreurFiche("Cette fiche n'existe plus.");
  const { libelle, valeur, etat, equipement } = preparerJetFiche(fiche, { type: "competence", id: ACTIONS_VOYAGE[action].competence });
  const fleaux = [...equipement, ...mods.fleaux];
  const resultat = jetCompetence({
    valeur,
    faveurs: Math.min(BONUS_MAX, mods.faveurs),
    fleaux: Math.min(BONUS_MAX, fleaux.length + (etat ? 1 : 0)),
  });
  resultat.fleauEtat = etat;
  if (fleaux.length > 0) resultat.fleauxEquipement = fleaux;
  resultat.voyage = action;
  if (rations) resultat.rationsVoyage = rations;
  const joueur = tousLesPersonnages(partieId).find((p) => p.id === joueurId);
  const entree = enregistrerJet({
    partieId,
    auteurId: auteur.id,
    auteurNom: auteur.nom ?? "Meneur de jeu",
    auteurRole: auteur.role,
    libelle,
    secret: false,
    resultat,
    pourId: joueur?.id ?? null,
    pourNom: joueur ? joueur.nom || joueur.joueur : null,
  });
  diffuserEntree(io, partieId, entree);
  progressionSiBesoin(io, partieId, entree);
  return { r: resultat, id: entree.id };
}

/**
 * Suites d'une chance forcée, branchées par d'autres modules (voyage : PS rendus, sommeil…),
 * appelées après l'enregistrement de la nouvelle tentative.
 */
export const apresChanceForcee: ((io: Io, partieId: number, auteur: Participant, origine: EntreeJournal, tentative: EntreeJournal) => void)[] = [];

/** Jet libre enregistré par le MJ (rations trouvées…), envoyé à tous. */
export function jetLibreDuMj(
  io: Io,
  partieId: number,
  auteur: Participant,
  formule: string,
  libelle: string,
  pourId: number | null,
  rations = false,
): void {
  const joueur = pourId !== null ? tousLesPersonnages(partieId).find((p) => p.id === pourId) : undefined;
  const resultat = jetLibre(formule);
  if (rations && joueur) resultat.rations = { joueurId: joueur.id, ajoutees: false };
  const entree = enregistrerJet({
    partieId,
    auteurId: auteur.id,
    auteurNom: auteur.nom ?? "Meneur de jeu",
    auteurRole: auteur.role,
    libelle,
    secret: false,
    resultat,
    pourId: joueur?.id ?? null,
    pourNom: joueur ? joueur.nom || joueur.joueur : null,
  });
  diffuserEntree(io, partieId, entree);
}

/** Dernière attaque d'un monstre lancé depuis sa fiche, sans pion (le temps de la séance). */
const dernieresAttaques = new Map<string, number>();

export function brancherJets(io: Io, socket: SocketBrumeland, partieId: number): void {
  /** Les refus des règles (jet, fiche) sont renvoyés tels quels à l'interface. */
  const proteger = <D>(action: (demande: D) => Reponse) =>
    protegerAction(socket, action, { attendues: [ErreurJet, ErreurFiche, ErreurPnj, ErreurSort] });
  const moi = () => socket.data.participant;
  const estMj = () => moi().role === "mj";
  /** Moi et tous mes personnages : pour savoir si un jet est à moi. */
  const acteur = (): Acteur => ({ id: moi().id, role: moi().role, personnages: estMj() ? [] : numerosDe(moi().id) });

  /** Vérifications communes à tous les jets. Renvoie un message d'erreur, ou null. */
  function refusJet(secret: unknown): string | null {
    if (moi().role === "joueur" && moi().nom === null) return "Choisis d'abord ton nom.";
    if (secret === true && !estMj()) return "Seul le Meneur de jeu peut lancer en secret.";
    return null;
  }

  /** Un personnage de la partie, tel qu'on l'écrit sur un jet ; null pour le premier d'un joueur qui lance lui-même. */
  const camp = (p: PersonnageJoueur) => (!estMj() && p.id === moi().id ? null : { id: p.id, nom: p.nom || p.joueur });

  /**
   * Personnage pour qui on lance. MJ : celui qu'il a choisi, ou null (PNJ, monstre). Joueur : son
   * personnage actif, sans le choisir ici. Renvoie un message d'erreur si la demande n'est pas valable.
   */
  function lirePour(pourId: unknown): { id: number; nom: string } | null | string {
    const visibles = personnagesVisibles(partieId);
    if (!estMj()) {
      if (pourId !== null && pourId !== undefined) return "Seul le Meneur de jeu peut lancer pour quelqu'un d'autre.";
      const actif = visibles.find((p) => p.joueurId === moi().id && p.actif);
      return actif ? camp(actif) : null;
    }
    if (pourId === null || pourId === undefined) return null;
    const p = visibles.find((x) => x.id === Number(pourId));
    return p ? camp(p) : "Ce personnage n'est plus dans la partie.";
  }

  /** Jet lancé depuis une fiche (droits déjà vérifiés) : pour ce personnage-là, actif ou non. */
  function pourFiche(personnageId: number): { id: number; nom: string } | null | string {
    const p = personnagesVisibles(partieId).find((x) => x.id === personnageId);
    return p ? camp(p) : "Ce personnage est caché : montre-le d'abord (Gestion › Personnages).";
  }

  /**
   * Jet en opposition : vérifie le jet visé et renvoie son id d'origine,
   * null pour un jet ordinaire, ou un message d'erreur.
   */
  function lireOpposition(
    opposeA: unknown,
    ouverte: unknown,
    acteurId: number,
  ): { id: number; ouverte: boolean } | null | string {
    if (opposeA === null || opposeA === undefined) return null;
    const vise = trouverJet(partieId, Number(opposeA));
    // On s'oppose toujours au jet d'origine, même si on a cliqué sur sa nouvelle tentative.
    const cible = vise && vise.forceDe !== null ? trouverJet(partieId, vise.forceDe) : vise;
    if (!cible) return "Ce jet n'existe plus.";
    if (cible.resultat?.type !== "competence") {
      return "On ne peut s'opposer qu'à un jet de compétence ou de caractéristique.";
    }
    if (cible.opposeA !== null) return "Ce jet est déjà une réponse à un autre jet.";
    if (opposantDe(partieId, cible.id)) return "Quelqu'un s'oppose déjà à ce jet.";
    if (cible.secret && !cible.revele && !estMj()) return "Ce jet est secret.";
    if (!estMj() && joueurConcerne(cible) === acteurId) {
      return "Un personnage ne peut pas s'opposer à son propre jet.";
    }
    if (ouverte === true && !estMj()) return "Seul le Meneur de jeu décide d'une opposition ouverte.";
    return { id: cible.id, ouverte: ouverte === true };
  }

  function enregistrerEtDiffuser(
    libelle: unknown,
    secret: boolean,
    resultat: Parameters<typeof enregistrerJet>[0]["resultat"],
    pour: { id: number; nom: string } | null,
    opposition: { id: number; ouverte: boolean } | null = null,
  ): void {
    const entree = enregistrerJet({
      partieId,
      auteurId: moi().id,
      auteurNom: moi().nom ?? "Meneur de jeu",
      auteurRole: moi().role,
      libelle: nettoyerLibelle(libelle),
      secret,
      resultat,
      pourId: pour?.id ?? null,
      pourNom: pour?.nom ?? null,
      opposeA: opposition?.id ?? null,
      ouverte: opposition?.ouverte ?? false,
    });
    diffuserEntree(io, partieId, entree);
    progressionSiBesoin(io, partieId, entree);
  }

  socket.on(
    "jet:competence",
    proteger((d: Parameters<MessagesClient["jet:competence"]>[0]) => {
      const refus = refusJet(d?.secret);
      if (refus) return { ok: false, erreur: refus };
      const pour = lirePour(d?.pourId);
      if (typeof pour === "string") return { ok: false, erreur: pour };
      const opposition = lireOpposition(d?.opposeA, d?.ouverte, pour?.id ?? moi().id);
      if (typeof opposition === "string") return { ok: false, erreur: opposition };
      const resultat = jetCompetence({
        valeur: Number(d?.valeur),
        faveurs: Number(d?.faveurs ?? 0),
        fleaux: Number(d?.fleaux ?? 0),
      });
      try {
        enregistrerEtDiffuser(d?.libelle, d?.secret === true, resultat, pour, opposition);
      } catch (erreur) {
        // Deux réponses au même jet presque en même temps : la base n'en garde qu'une.
        if (opposition && String(erreur).includes("UNIQUE")) {
          return { ok: false, erreur: "Quelqu'un s'oppose déjà à ce jet." };
        }
        throw erreur;
      }
      return { ok: true };
    }),
  );

  socket.on(
    "jet:fiche",
    proteger((d: Parameters<MessagesClient["jet:fiche"]>[0]) => {
      const refus = refusJet(d?.secret);
      if (refus) return { ok: false, erreur: refus };
      const joueurId = Number(d?.joueurId);
      const fiche = Number.isInteger(joueurId) ? lireFiche(partieId, joueurId) : undefined;
      if (!fiche) return { ok: false, erreur: "Cette fiche n'existe plus." };
      if (!peutGererFiche(moi(), joueurId)) {
        return { ok: false, erreur: "Tu ne peux lancer que depuis la fiche de ton personnage." };
      }
      const opposition = lireOpposition(d?.opposeA, d?.ouverte, joueurId);
      if (typeof opposition === "string") return { ok: false, erreur: opposition };

      // Valeur et états lus sur la fiche, côté serveur : un état ajoute un fléau.
      // L'armure et le heaume portés en ajoutent un chacun sur les compétences qu'ils gênent.
      // Attaque ou parade : la FOR requise de l'arme peut ajouter un fléau (ou la rendre inutilisable).
      // Attaque spéciale, cible à terre, attaque surprise : faveurs et fléaux ajoutés d'office.
      const { libelle, valeur, etat, equipement, arme, faveurs } = preparerJetFiche(fiche, d?.cible as CibleJetFiche);
      const fleauxDemandes = Number(d?.fleaux ?? 0);
      const resultat = jetCompetence({
        valeur,
        faveurs: Math.min(BONUS_MAX, Number(d?.faveurs ?? 0) + (faveurs ?? 0)),
        fleaux: Math.min(BONUS_MAX, fleauxDemandes + (etat ? 1 : 0) + equipement.length),
      });
      resultat.fleauEtat = etat;
      if (equipement.length > 0) resultat.fleauxEquipement = equipement;
      if (arme) resultat.arme = arme;

      // Le MJ qui lance depuis la fiche d'un joueur lance « pour » ce joueur.
      const pour = pourFiche(joueurId);
      if (typeof pour === "string") return { ok: false, erreur: pour };
      try {
        enregistrerEtDiffuser(libelle, d?.secret === true, resultat, pour, opposition);
      } catch (erreur) {
        if (opposition && String(erreur).includes("UNIQUE")) {
          return { ok: false, erreur: "Quelqu'un s'oppose déjà à ce jet." };
        }
        throw erreur;
      }
      // Arme lancée : elle est aux pieds de la cible, marquée « lancé » jusqu'à ce qu'on la ramasse.
      if (arme?.manoeuvre === "lancer") {
        const cible = d?.cible as { armeId?: string };
        const apres = appliquerModification(fiche, { champ: "armeLancee", id: String(cible.armeId), actif: true });
        enregistrerFiche(partieId, apres);
        diffuserFiche(io, partieId, apres);
      }
      return { ok: true };
    }),
  );

  // Jet contre la mort : à 0 PS, un jet de CON (fléau si Malade), sans chance forcée possible.
  // Dragon = deux réussites, Démon = deux échecs ; trois réussites rendent 1D6 PS, trois échecs tuent.
  socket.on(
    "jet:mort",
    proteger((d: { joueurId: number; secret?: boolean }) => {
      const joueurId = Number(d?.joueurId);
      const fiche = Number.isInteger(joueurId) ? lireFiche(partieId, joueurId) : undefined;
      if (!fiche) return { ok: false, erreur: "Cette fiche n'existe plus." };
      if (!peutGererFiche(moi(), joueurId)) return { ok: false, erreur: "Seulement pour ton personnage." };
      if (fiche.psActuels > 0 || fiche.decede) return { ok: false, erreur: "Seulement pour un personnage à 0 PS, encore en vie." };
      const etat = etatGenant(fiche, "CON");
      const resultat = jetCompetence({ valeur: fiche.caracs.CON, faveurs: 0, fleaux: etat ? 1 : 0 });
      resultat.fleauEtat = etat;
      const { fiche: apres, issue } = appliquerJetMort(fiche, resultat, () => randomInt(1, 7));
      resultat.contreLaMort = issue;
      const pour = pourFiche(joueurId);
      if (typeof pour === "string") return { ok: false, erreur: pour };
      enregistrerEtDiffuser("Jet contre la mort", false, resultat, pour);
      enregistrerFiche(partieId, apres);
      diffuserFiche(io, partieId, apres);
      if (apres.psActuels > 0) etatSelonPs(io, partieId, { joueurId }, 0, apres.psActuels);
      return { ok: true };
    }),
  );

  // Sauvé par des SOINS réussis (ou la magie) : fin des jets contre la mort, 1D6 PS rendus.
  socket.on(
    "mort:sauver",
    proteger((d: { joueurId: number }) => {
      const joueurId = Number(d?.joueurId);
      const fiche = Number.isInteger(joueurId) ? lireFiche(partieId, joueurId) : undefined;
      if (!fiche) return { ok: false, erreur: "Cette fiche n'existe plus." };
      if (fiche.psActuels > 0 || fiche.decede) return { ok: false, erreur: "Seulement pour un personnage à 0 PS, encore en vie." };
      const resultat = jetLibre("1D6");
      const { fiche: apres } = sauverLaVie(fiche, () => resultat.total);
      const pour = lirePour(joueurId);
      enregistrerEtDiffuser(`${accorder(fiche, "Sauvé", "Sauvée")} de la mort : PS rendus`, false, resultat, typeof pour === "string" ? null : pour);
      enregistrerFiche(partieId, apres);
      diffuserFiche(io, partieId, apres);
      etatSelonPs(io, partieId, { joueurId }, 0, apres.psActuels);
      return { ok: true };
    }),
  );

  socket.on(
    "jet:libre",
    proteger((d: Parameters<MessagesClient["jet:libre"]>[0]) => {
      const refus = refusJet(d?.secret);
      if (refus) return { ok: false, erreur: refus };
      const pour = lirePour(d?.pourId);
      if (typeof pour === "string") return { ok: false, erreur: pour };
      const resultat = jetLibre(d?.formule, undefined, { faveurs: Number(d?.faveurs ?? 0), fleaux: Number(d?.fleaux ?? 0) });
      enregistrerEtDiffuser(d?.libelle, d?.secret === true, resultat, pour);
      return { ok: true };
    }),
  );

  socket.on(
    "jet:forcer",
    proteger((d: Parameters<MessagesClient["jet:forcer"]>[0]) => {
      const id = Number(d?.id);
      const origine = Number.isInteger(id) ? trouverJet(partieId, id) : undefined;
      if (!origine) return { ok: false, erreur: "Ce jet n'existe plus." };
      if (origine.dejaForce) return { ok: false, erreur: "La chance a déjà été forcée sur ce jet." };
      if (origine.resultat?.type !== "competence" || !peutForcer(origine)) {
        return { ok: false, erreur: "On ne peut pas forcer la chance sur ce jet." };
      }
      if (!peutForcerPar(origine, acteur())) {
        return { ok: false, erreur: "Tu ne peux forcer la chance que sur les jets de ton personnage." };
      }
      if (origine.secret && !origine.revele && !estMj()) {
        return { ok: false, erreur: "Ce jet est secret." };
      }
      if (!oppositionPermetDeForcer(origine, opposantDe(partieId, id))) {
        return {
          ok: false,
          erreur:
            origine.opposeA !== null
              ? "Dans un jet en opposition, seul celui qui agit peut forcer la chance."
              : "Ton adversaire a déjà lancé : il est trop tard pour forcer la chance.",
        };
      }
      const etat = ETATS.find((e) => e.id === d?.etat);
      if (!etat) return { ok: false, erreur: "Choisis un état dans la liste." };

      // L'état est noté sur la fiche du personnage : il ne doit pas déjà le subir.
      const concerne = joueurConcerne(origine);
      const fiche = concerne !== null ? lireFiche(partieId, concerne) : undefined;
      if (fiche && fiche.etats.length >= ETATS.length) {
        return { ok: false, erreur: "Les six états sont déjà subis : impossible de forcer la chance." };
      }
      if (fiche?.etats.includes(etat.id)) {
        return { ok: false, erreur: `${etat.nom} est déjà subi : choisis un autre état.` };
      }
      if (!marquerForce(partieId, id)) {
        return { ok: false, erreur: "La chance a déjà été forcée sur ce jet." };
      }

      // Nouvelle tentative : on relance tous les dés, avec les mêmes faveurs et fléaux.
      const { valeur, faveurs, fleaux } = origine.resultat;
      const resultat = jetCompetence({ valeur, faveurs, fleaux });
      // Même jet : on garde ce qui l'explique (état, équipement) et l'arme de l'attaque.
      const { fleauEtat, fleauxEquipement, arme, sort } = origine.resultat;
      if (fleauEtat) resultat.fleauEtat = fleauEtat;
      if (fleauxEquipement) resultat.fleauxEquipement = fleauxEquipement;
      if (arme) resultat.arme = { ...arme, degatsLances: false };
      // Sort : les PV ne sont pas dépensés une seconde fois.
      if (sort) resultat.sort = { ...sort, effetLance: false, choixDragon: null };
      // Jet de voyage : même action (incident, table de chasse proposés sur la nouvelle tentative).
      if (origine.resultat.voyage) resultat.voyage = origine.resultat.voyage;
      if (origine.resultat.rationsVoyage) resultat.rationsVoyage = origine.resultat.rationsVoyage;
      diffuserEntree(io, partieId, { ...origine, dejaForce: true });
      // La nouvelle tentative appartient au même personnage que le jet d'origine,
      // quelle que soit la personne qui a cliqué (le joueur ou le MJ).
      const tentative = enregistrerJet({
        partieId,
        auteurId: origine.auteurId,
        auteurNom: origine.auteurNom,
        auteurRole: origine.auteurRole,
        libelle: origine.libelle,
        secret: origine.secret && !origine.revele,
        resultat,
        forceDe: id,
        etat: etat.id,
        pourId: origine.pourId,
        pourNom: origine.pourNom,
      });
      diffuserEntree(io, partieId, tentative);
      if (fiche) {
        const avecEtat = appliquerModification(fiche, { champ: "etat", etat: etat.id, actif: true });
        enregistrerFiche(partieId, avecEtat);
        diffuserFiche(io, partieId, avecEtat);
      }
      progressionSiBesoin(io, partieId, tentative);
      for (const suite of apresChanceForcee) suite(io, partieId, moi(), origine, tentative);
      return { ok: true };
    }),
  );

  // Dégâts d'une attaque réussie : dés de l'arme + bonus aux dégâts, doublés sur un coup critique.
  // Une seule fois par attaque ; le jet appartient au même personnage que l'attaque.
  socket.on(
    "jet:degats",
    proteger((d: Parameters<MessagesClient["jet:degats"]>[0]) => {
      const id = Number(d?.id);
      const attaque = Number.isInteger(id) ? trouverJet(partieId, id) : undefined;
      const r = attaque?.resultat;
      if (attaque && r?.type === "competence" && r.sort) return effetDuSort(attaque, r, r.sort, d?.double === true);
      if (!attaque || r?.type !== "competence" || !r.arme) return { ok: false, erreur: "Cette attaque n'existe plus." };
      if (r.arme.degatsLances) return { ok: false, erreur: "Les dégâts de cette attaque sont déjà lancés." };
      if (!peutLancerDegatsPar(attaque, acteur())) {
        return {
          ok: false,
          erreur: r.arme.action === "parade"
            ? "Pas de contre-attaque ici : seulement sur une parade tombée sur un Dragon, par le joueur concerné ou le MJ."
            : "Seuls le joueur concerné et le MJ lancent les dégâts d'une attaque réussie.",
        };
      }
      if (attaque.secret && !attaque.revele && !estMj()) return { ok: false, erreur: "Ce jet est secret." };
      // Coup critique : dégâts doublés, armure ignorée (arme perforante) ou attaque de plus.
      const critique: ChoixCritique | null =
        d?.critique !== undefined && d.critique !== null ? d.critique : d?.double === true ? "double" : null;
      const contre = r.arme.action === "parade";
      if (critique && (!r.dragon || contre)) {
        return { ok: false, erreur: contre ? "Une contre-attaque fait des dégâts normaux." : "Coup critique seulement sur un Dragon." };
      }
      if (critique && !choixCritiques(r.arme).includes(critique)) {
        return { ok: false, erreur: `${CRITIQUES[critique]?.nom ?? "Cet effet"} : impossible avec cette arme.` };
      }
      const double = critique === "double";

      const resultat = jetLibre(formuleDegats(r.arme, double));
      if (r.arme.affaibli === "moitie") {
        resultat.avantMoitie = resultat.total;
        resultat.total = Math.ceil(resultat.total / 2);
      }
      majResultat(partieId, id, { ...r, arme: { ...r.arme, degatsLances: true, ...(critique ? { critique } : {}) } });
      const maj = trouverJet(partieId, id);
      if (maj) diffuserEntree(io, partieId, maj);
      const entree = enregistrerJet({
        partieId,
        auteurId: attaque.auteurId,
        auteurNom: attaque.auteurNom,
        auteurRole: attaque.auteurRole,
        libelle: nettoyerLibelle(
          contre
            ? `Contre-attaque : ${r.arme.nom}`
            : critique === "armure"
              ? `Dégâts, armure ignorée : ${r.arme.nom}`
              : critique === "attaque"
                ? `Dégâts, puis une attaque de plus : ${r.arme.nom}`
                : `Dégâts${double ? " ×2" : ""} : ${r.arme.nom}`,
        ),
        secret: attaque.secret && !attaque.revele,
        resultat,
        pourId: attaque.pourId,
        pourNom: attaque.pourNom,
      });
      diffuserEntree(io, partieId, entree);
      return { ok: true };
    }),
  );

  /** Dégâts ou soins d'un sort réussi (doublés sur un Dragon si on n'a pas repris ses PV). */
  function effetDuSort(jet: EntreeJournal, r: ResultatCompetence, sort: SortDuJet, double: boolean): Reponse {
    if (!sort.formule) return { ok: false, erreur: "Ce sort n'a ni dégâts ni soins à lancer." };
    if (sort.effetLance) return { ok: false, erreur: "Déjà lancés pour ce sort." };
    if (!peutLancerDegatsPar(jet, moi())) return { ok: false, erreur: "Seuls le joueur concerné et le MJ lancent l'effet d'un sort réussi." };
    if (jet.secret && !jet.revele && !estMj()) return { ok: false, erreur: "Ce jet est secret." };
    if (double && !r.dragon) return { ok: false, erreur: "Effet doublé seulement sur un Dragon." };
    if (double && sort.choixDragon === "pv") return { ok: false, erreur: "Les PV ont déjà été repris : un seul effet du Dragon." };
    const resultat = jetLibre(formuleDegats({ degats: sort.formule, bonus: null }, double));
    majResultat(partieId, jet.id, { ...r, sort: { ...sort, effetLance: true, choixDragon: double ? "double" : sort.choixDragon } });
    const maj = trouverJet(partieId, jet.id);
    if (maj) diffuserEntree(io, partieId, maj);
    const entree = enregistrerJet({
      partieId,
      auteurId: jet.auteurId,
      auteurNom: jet.auteurNom,
      auteurRole: jet.auteurRole,
      libelle: nettoyerLibelle(`${sort.effet === "soins" ? "Soins" : "Dégâts"}${double ? " ×2" : ""} : ${sort.nom}`),
      secret: jet.secret && !jet.revele,
      resultat,
      pourId: jet.pourId,
      pourNom: jet.pourNom,
    });
    diffuserEntree(io, partieId, entree);
    return { ok: true };
  }

  // Lancer un sort de la fiche : PV dépensés (même en cas d'échec), jet sur l'école (fléau si
  // l'état de l'INT est subi) ; un tour de magie réussit d'office pour 1 PV.
  socket.on(
    "jet:sort",
    proteger((d: Parameters<MessagesClient["jet:sort"]>[0]) => {
      const refus = refusJet(d?.secret);
      if (refus) return { ok: false, erreur: refus };
      const joueurId = Number(d?.joueurId);
      const fiche = Number.isInteger(joueurId) ? lireFiche(partieId, joueurId) : undefined;
      if (!fiche) return { ok: false, erreur: "Cette fiche n'existe plus." };
      if (!peutGererFiche(moi(), joueurId)) return { ok: false, erreur: "Tu ne peux lancer que les sorts de ton personnage." };
      const pour = pourFiche(joueurId);
      if (typeof pour === "string") return { ok: false, erreur: pour };
      const { sort, libelle, valeur, etat, duJet } = preparerSort(fiche, String(d?.sortId ?? ""), d?.niveau);
      let resultat: ResultatCompetence | ResultatTour;
      if (estTour(sort)) {
        resultat = { type: "tour", nom: sort.nom, pv: duJet.pv, metal: duJet.metal };
      } else {
        resultat = jetCompetence({
          valeur,
          faveurs: Number(d?.faveurs ?? 0),
          fleaux: Math.min(BONUS_MAX, Number(d?.fleaux ?? 0) + (etat ? 1 : 0)),
        });
        resultat.fleauEtat = etat;
        resultat.sort = duJet;
      }
      const apres = { ...fiche, pvActuels: fiche.pvActuels - duJet.pv };
      enregistrerFiche(partieId, apres);
      diffuserFiche(io, partieId, apres);
      enregistrerEtDiffuser(libelle, d?.secret === true, resultat, pour);
      return { ok: true };
    }),
  );

  // Dragon sur un sort : ne pas dépenser de PV (un des trois effets au choix) : on les rend.
  socket.on(
    "sort:rendrePv",
    proteger((d: { id: number }) => {
      const jet = trouverJet(partieId, Number(d?.id));
      const r = jet?.resultat;
      if (!jet || r?.type !== "competence" || !r.sort) return { ok: false, erreur: "Ce sort n'existe plus." };
      if (!r.dragon) return { ok: false, erreur: "Seulement sur un Dragon." };
      if (r.sort.choixDragon) return { ok: false, erreur: "L'effet du Dragon est déjà choisi." };
      const joueurId = joueurConcerne(jet);
      if (!estMj() && !estASoi(acteur(), joueurId)) return { ok: false, erreur: "Seuls le joueur concerné et le MJ choisissent l'effet du Dragon." };
      const fiche = joueurId !== null ? lireFiche(partieId, joueurId) : undefined;
      if (!fiche) return { ok: false, erreur: "Cette fiche n'existe plus." };
      const apres = { ...fiche, pvActuels: Math.min(pvMax(fiche), fiche.pvActuels + r.sort.pv) };
      enregistrerFiche(partieId, apres);
      diffuserFiche(io, partieId, apres);
      majResultat(partieId, jet.id, { ...r, sort: { ...r.sort, choixDragon: "pv" } });
      const maj = trouverJet(partieId, jet.id);
      if (maj) diffuserEntree(io, partieId, maj);
      return { ok: true };
    }),
  );

  socket.on(
    "jet:table",
    proteger((d: Parameters<MessagesClient["jet:table"]>[0]) => {
      const refus = refusJet(d?.secret);
      if (refus) return { ok: false, erreur: refus };
      if (!estCleTable(d?.cle)) return { ok: false, erreur: "Table inconnue." };
      const table = lireUneTable(d.cle);
      /** Tirage (après les vérifications) ; une table vide ne se lance pas. */
      const tirer = (): ResultatTable | string => {
        if (table.lignes.length === 0) return `La table « ${table.nom} » n'est pas encore remplie (Gestion › Tables).`;
        const de = tirageSur(table.faces);
        const ligne = ligneDuDe(table.lignes, de)!;
        return { type: "table", cle: table.cle, nom: table.nom, faces: table.faces, de, titre: ligne.titre, texte: ligne.texte };
      };

      // Proposée sous un jet du journal (incident, terreur) : une seule fois, par le joueur
      // concerné ou le MJ, et le tirage prend le camp et le secret de ce jet.
      if (d?.depuis !== null && d?.depuis !== undefined) {
        const id = Number(d.depuis);
        const origine = Number.isInteger(id) ? trouverJet(partieId, id) : undefined;
        const r = origine?.resultat;
        if (!origine || r?.type !== "competence") return { ok: false, erreur: "Ce jet n'existe plus." };
        if (tableProposee({ libelle: origine.libelle, reussi: r.reussi, demon: r.demon, arme: r.arme, sort: r.sort, voyage: r.voyage }) !== table.cle) {
          return { ok: false, erreur: "Cette table ne suit pas ce jet." };
        }
        if (r.tableLancee) return { ok: false, erreur: "Cette table est déjà lancée pour ce jet." };
        if (!estMj() && !estASoi(acteur(), joueurConcerne(origine))) {
          return { ok: false, erreur: "Seuls le joueur concerné et le MJ lancent cette table." };
        }
        if (origine.secret && !origine.revele && !estMj()) return { ok: false, erreur: "Ce jet est secret." };
        const resultat = tirer();
        if (typeof resultat === "string") return { ok: false, erreur: resultat };
        majResultat(partieId, id, { ...r, tableLancee: table.cle });
        const maj = trouverJet(partieId, id);
        if (maj) diffuserEntree(io, partieId, maj);
        const entree = enregistrerJet({
          partieId,
          auteurId: origine.auteurId,
          auteurNom: origine.auteurNom,
          auteurRole: origine.auteurRole,
          libelle: nettoyerLibelle(table.nom),
          secret: origine.secret && !origine.revele,
          resultat,
          pourId: origine.pourId,
          pourNom: origine.pourNom,
        });
        diffuserEntree(io, partieId, entree);
        return { ok: true };
      }

      // Lancer une table à la main (mode Table) : réservé au MJ.
      if (!estMj()) return { ok: false, erreur: "Seul le Meneur de jeu lance une table." };
      const pour = lirePour(d?.pourId);
      if (typeof pour === "string") return { ok: false, erreur: pour };
      const resultat = tirer();
      if (typeof resultat === "string") return { ok: false, erreur: resultat };
      enregistrerEtDiffuser(table.nom, d?.secret === true, resultat, pour);
      return { ok: true };
    }),
  );

  // Présenter un PNJ aux joueurs : une ligne dans le journal (qu'un retardataire retrouve) et une
  // fenêtre chez tous, envoyée une seule fois (pas renvoyée à qui arrive ensuite).
  socket.on(
    "mj:presenter",
    proteger((d: Parameters<MessagesClient["mj:presenter"]>[0]) => {
      if (!estMj()) return { ok: false, erreur: "Seul le Meneur de jeu présente un PNJ." };
      let nom: string;
      let image: string | null;
      if (typeof d?.pionId === "string") {
        const pion = base
          .prepare("SELECT nom, image, pnj_id AS pnjId FROM pion WHERE partie_id = ? AND id = ? AND type = 'pnj'")
          .get(partieId, d.pionId) as { nom: string; image: string | null; pnjId: string | null } | undefined;
        if (!pion) throw new ErreurPnj("Ce pion n'existe plus.");
        nom = pion.nom;
        image = pion.image ?? lirePnj(pion.pnjId)?.image ?? null;
      } else {
        const fiche = lirePnj(d?.pnjId);
        if (!fiche) throw new ErreurPnj("Ce PNJ n'est plus dans la bibliothèque.");
        nom = fiche.nom;
        image = fiche.image;
      }
      const phrase = nettoyerTexte(d?.phrase).slice(0, PHRASE_PRESENTATION_MAX) || null;
      presenter(io, partieId, moi(), `présente ${nom}`, { nom, image, phrase }, lireDestinataires(partieId, d?.destinataires));
      return { ok: true };
    }),
  );

  socket.on(
    "mj:presentation:fermer",
    proteger(() => {
      if (!estMj()) return { ok: false, erreur: "Seul le Meneur de jeu ferme la présentation chez tous." };
      io.to(sallePartie(partieId)).emit("presentation:fermer");
      return { ok: true };
    }),
  );

  /**
   * PNJ d'un jet du MJ : le pion (son nom, sa fiche) ou directement la fiche de la bibliothèque.
   */
  function lirePnjDuJet(d: { pionId?: unknown; pnjId?: unknown }): { fiche: FichePnj; nom: string; pionId: string | null; derniere: number | null; affaibli: Affaiblissement | null } {
    if (!estMj()) throw new ErreurPnj("Seul le Meneur de jeu lance pour un PNJ.");
    if (typeof d?.pionId === "string") {
      const pion = base
        .prepare("SELECT nom, pnj_id AS pnjId, derniere_attaque AS derniere, affaibli FROM pion WHERE partie_id = ? AND id = ? AND type = 'pnj'")
        .get(partieId, d.pionId) as { nom: string; pnjId: string | null; derniere: number | null; affaibli: string | null } | undefined;
      if (!pion) throw new ErreurPnj("Ce pion n'existe plus.");
      const fiche = lirePnj(pion.pnjId);
      if (!fiche) throw new ErreurPnj(`« ${pion.nom} » n'a pas de fiche dans la bibliothèque.`);
      return { fiche, nom: pion.nom, pionId: d.pionId, derniere: pion.derniere, affaibli: lireAffaiblissement(pion.affaibli) };
    }
    const fiche = lirePnj(d?.pnjId);
    if (!fiche) throw new ErreurPnj("Ce PNJ n'est plus dans la bibliothèque.");
    return { fiche, nom: fiche.nom, pionId: null, derniere: dernieresAttaques.get(fiche.id) ?? null, affaibli: null };
  }

  // Jet d'un PNJ : compétence, attaque ou parade avec une arme, esquive d'un monstre. Comme un jet
  // de PNJ ordinaire (pas de chance forcée) ; une attaque réussie propose ensuite ses dégâts.
  socket.on(
    "jet:pnj",
    proteger((d: Parameters<MessagesClient["jet:pnj"]>[0]) => {
      const { fiche, nom, pionId: pionDuJet, affaibli } = lirePnjDuJet(d);
      const cible = d?.cible;
      let libelle: string;
      let valeur: number;
      let arme: ResultatCompetence["arme"] = null;
      let faveursAuto = 0;
      let fleauxAuto: string[] = [];
      if (cible?.type === "competence") {
        const c = fiche.competences.find((x) => x.nom.toLowerCase() === String(cible.nom).toLowerCase());
        libelle = c?.nom ?? String(cible.nom).slice(0, 30);
        valeur = c?.niveau ?? NIVEAU_PAR_DEFAUT;
      } else if (cible?.type === "esquive") {
        const c = fiche.competences.find((x) => x.nom.toLowerCase() === "esquive");
        libelle = "Esquive";
        valeur = c?.niveau ?? (fiche.categorie === "monstre" ? ESQUIVE_MONSTRE : NIVEAU_PAR_DEFAUT);
      } else if (cible?.type === "attaque" || cible?.type === "parade") {
        const a = fiche.armes[Number(cible.index)];
        if (!a) throw new ErreurPnj("Cette arme n'est plus sur la fiche.");
        const mods = cible.type === "attaque" ? lireModificateurs(cible) : null;
        if (mods?.manoeuvre === "agripper") {
          // Agripper : Bagarre du PNJ (5 si elle n'est pas notée).
          const c = fiche.competences.find((x) => x.nom.toLowerCase() === "bagarre");
          libelle = "Agripper (Bagarre)";
          valeur = c?.niveau ?? NIVEAU_PAR_DEFAUT;
          arme = { action: "attaque", nom: "Agripper", competence: "", degats: "", bonus: null, degatsLances: false, manoeuvre: "agripper" };
          faveursAuto = effetsAttaque(mods, { degats: "" }).faveurs;
          if (mods.cibleATerre) arme.cibleATerre = true;
          if (mods.surprise) arme.surprise = true;
        } else {
          const effets = mods ? effetsAttaque(mods, a) : { faveurs: 0, fleaux: [], degats: a.degats, supplement: null };
          const nomManoeuvre = mods?.manoeuvre === "point-faible" ? "Point faible" : mods?.manoeuvre ? manoeuvre(mods.manoeuvre)?.nom : null;
          libelle = cible.type === "parade" ? `Parade : ${a.nom}` : nomManoeuvre ? `${nomManoeuvre} : ${a.nom}` : a.nom;
          valeur = a.niveau;
          faveursAuto = effets.faveurs;
          fleauxAuto = effets.fleaux;
          arme = { action: cible.type, nom: a.nom, competence: "", degats: effets.degats, bonus: bonusEnDes(fiche), degatsLances: false };
          if (mods?.manoeuvre && !manoeuvresPossibles(a, tireADistance(a.portee)).includes(mods.manoeuvre)) {
            throw new ErreurPnj(`${manoeuvre(mods.manoeuvre)?.nom} : impossible avec ${a.nom}.`);
          }
          if (aLeTrait(a.traits, "perforant")) arme.perforante = true;
          if (mods?.manoeuvre) arme.manoeuvre = mods.manoeuvre;
          if (mods?.manoeuvre === "lancer" || tireADistance(a.portee)) arme.distance = true;
          if (effets.supplement) arme.supplement = effets.supplement;
          if (mods?.cibleATerre) arme.cibleATerre = true;
          if (mods?.surprise) arme.surprise = true;
        }
      } else {
        throw new ErreurPnj("Jet inconnu.");
      }
      const opposition = lireOpposition(d?.opposeA, d?.ouverte, moi().id);
      if (typeof opposition === "string") return { ok: false, erreur: opposition };
      const resultat = jetCompetence({
        valeur,
        faveurs: Math.min(BONUS_MAX, Number(d?.faveurs ?? 0) + faveursAuto),
        fleaux: Math.min(BONUS_MAX, Number(d?.fleaux ?? 0) + fleauxAuto.length),
      });
      if (fleauxAuto.length > 0) resultat.fleauxEquipement = fleauxAuto;
      if (arme && affaibli && arme.degats) {
        arme.affaibli = affaibli;
        if (affaibli === "moins-un") arme.degats = unDeDeMoins(arme.degats);
      }
      if (arme) resultat.arme = arme;
      if (pionDuJet) resultat.pionId = pionDuJet;
      resultat.pnjNom = nom;
      try {
        enregistrerEtDiffuser(`${nom} : ${libelle}`, d?.secret === true, resultat, null, opposition);
      } catch (erreur) {
        if (opposition && String(erreur).includes("UNIQUE")) return { ok: false, erreur: "Quelqu'un s'oppose déjà à ce jet." };
        throw erreur;
      }
      return { ok: true };
    }),
  );

  // Attaque monstrueuse : 1D6 dans la table du monstre ; jamais deux fois de suite la même
  // (on prend l'attaque suivante, le 6 devient le 1). Toujours réussie : rien d'autre à lancer ici.
  socket.on(
    "jet:attaqueMonstre",
    proteger((d: Parameters<MessagesClient["jet:attaqueMonstre"]>[0]) => {
      const { fiche, nom, pionId, derniere, affaibli } = lirePnjDuJet(d);
      if (fiche.categorie !== "monstre") throw new ErreurPnj(`« ${fiche.nom} » n'est pas un monstre.`);
      if (fiche.attaques.length === 0) throw new ErreurPnj(`Remplis d'abord les attaques de « ${fiche.nom} » (Gestion › PNJ).`);
      // Attaque choisie dans la liste par le MJ : pas de dé, et il peut reprendre la même.
      const choisie = d?.choix !== undefined && d.choix !== null;
      const voulue = choisie ? fiche.attaques.find((l) => l.min === d.choix) : undefined;
      if (choisie && !voulue) throw new ErreurPnj("Cette attaque n'est plus dans la fiche.");
      const de = voulue ? voulue.min : tirageSur(6);
      const { ligne, repetee } = voulue ? { ligne: voulue, repetee: false } : attaqueMonstre(fiche.attaques, de, derniere);
      if (pionId) base.prepare("UPDATE pion SET derniere_attaque = ? WHERE id = ?").run(ligne.min, pionId);
      else dernieresAttaques.set(fiche.id, ligne.min);
      const resultat: ResultatTable = {
        type: "table",
        cle: null,
        nom: fiche.nom,
        faces: 6,
        de,
        titre: ligne.titre,
        texte: ligne.texte,
        ...(repetee ? { repetee: true } : {}),
        ...(choisie ? { choisie: true } : {}),
        ...(affaibli ? { affaibli } : {}),
      };
      enregistrerEtDiffuser(`${nom} : attaque`, d?.secret === true, resultat, null);
      return { ok: true };
    }),
  );

  // Attaque spéciale résolue (renverser, agripper) : le MJ pose l'effet sur les pions d'un clic.
  socket.on(
    "mj:manoeuvre:appliquer",
    proteger((d: { id: number }) => {
      if (!estMj()) return { ok: false, erreur: "Action réservée au Meneur de jeu." };
      const id = Number(d?.id);
      const actif = Number.isInteger(id) ? trouverJet(partieId, id) : undefined;
      const opposant = actif ? opposantDe(partieId, actif.id) : undefined;
      const r = actif?.resultat;
      if (!actif || !opposant || r?.type !== "competence" || !r.arme?.manoeuvre || opposant.ouverte) {
        return { ok: false, erreur: "Cette attaque spéciale n'existe plus." };
      }
      if (r.arme.effetApplique) return { ok: false, erreur: "L'effet est déjà posé." };
      const essaiA = dernierEssaiDe(partieId, actif.id)?.resultat;
      const essaiO = dernierEssaiDe(partieId, opposant.id)?.resultat;
      if (essaiA?.type !== "competence" || essaiO?.type !== "competence") return { ok: false, erreur: "L'opposition n'est pas finie." };
      const effet = effetManoeuvre(r.arme.manoeuvre, resoudreOpposition(essaiA, essaiO, false) === "actif");
      if (!effet) return { ok: false, erreur: "Rien à poser sur les pions pour cette attaque spéciale." };
      const camp = (e: EntreeJournal) => {
        const joueurId = joueurConcerne(e);
        if (joueurId !== null) return { joueurId };
        const pionId = e.resultat?.type === "competence" ? e.resultat.pionId : null;
        return pionId ? { pionId } : null;
      };
      const cible = camp(opposant);
      const attaquant = camp(actif);
      if ((effet.cibleATerre || effet.cibleAgrippee) && !cible) {
        return { ok: false, erreur: "Pion de la cible introuvable : jet lancé hors de sa fiche. Pose l'effet à la main." };
      }
      if (effet.attaquantATerre && !attaquant) {
        return { ok: false, erreur: "Pion de l'attaquant introuvable : jet lancé hors de sa fiche. Pose l'effet à la main." };
      }
      if (cible) appliquerEffetManoeuvre(partieId, cible, { aTerre: effet.cibleATerre, agrippe: effet.cibleAgrippee });
      if (attaquant && effet.attaquantATerre) appliquerEffetManoeuvre(partieId, attaquant, { aTerre: true, agrippe: false });
      majResultat(partieId, actif.id, { ...r, arme: { ...r.arme, effetApplique: true } });
      const maj = trouverJet(partieId, actif.id);
      if (maj) diffuserEntree(io, partieId, maj);
      diffuserScenes(io, partieId);
      return { ok: true };
    }),
  );

  socket.on(
    "mj:revelerJet",
    proteger((d: { id: number }) => {
      if (!estMj()) return { ok: false, erreur: "Action réservée au Meneur de jeu." };
      const id = Number(d?.id);
      if (!Number.isInteger(id) || !revelerJet(partieId, id)) {
        return { ok: false, erreur: "Ce jet n'est plus à révéler." };
      }
      const entree = trouverJet(partieId, id);
      if (entree) diffuserEntree(io, partieId, entree);
      return { ok: true };
    }),
  );

  // Une carte du journal supprimée (MJ), avec ses relances et ses réponses.
  socket.on(
    "mj:journal:supprimer",
    proteger((d: { id: number }) => {
      if (!estMj()) return { ok: false, erreur: "Action réservée au Meneur de jeu." };
      const ids = supprimerJet(partieId, Number(d?.id));
      if (ids.length === 0) return { ok: false, erreur: "Ce jet n'existe plus." };
      io.to(sallePartie(partieId)).emit("journal:retirer", ids);
      return { ok: true };
    }),
  );

  socket.on(
    "mj:viderJournal",
    proteger(() => {
      if (!estMj()) return { ok: false, erreur: "Action réservée au Meneur de jeu." };
      viderJournal(partieId);
      io.to(sallePartie(partieId)).emit("journal:vide");
      return { ok: true };
    }),
  );
}
