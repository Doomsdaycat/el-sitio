// Point d'entrée du serveur Brumeland VTT.
// Il reçoit les connexions temps réel (Socket.IO) des navigateurs.

import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { resolve } from "node:path";
import express from "express";
import { Server } from "socket.io";
import {
  ERREUR_LIEN_INCONNU,
  ETIQUETTE_MAX,
  NOM_MAX,
  type AuthClient,
  type Identite,
  type Invitation,
  PARTIE_NOM_MAX,
  type PartieMj,
  type Present,
  type MessagesClient,
  type MessagesServeur,
  type Reponse,
} from "../shared/messages.ts";
import { base, CHEMIN_BASE } from "./base.ts";
import { FICHIER_PID } from "./chemins.ts";
import { copierPartie, nomLibre } from "./copie-partie.ts";
import { brancherRoutesExport, brancherRoutesImport } from "./export.ts";
import { demarrerSauvegardesAuto, sauvegarder } from "./sauvegardes.ts";
import { brancherFiches, diffuserFiche, envoyerFiches } from "./fiches-socket.ts";
import { ficheDuJoueur } from "./fiches.ts";
import { brancherCombat, diffuserCombat, envoyerCombat } from "./combat.ts";
import { brancherImages, brancherRoutesImages, diffuserImages, envoyerImages } from "./images.ts";
import { brancherRoutesAvatars, nettoyerAvatars } from "./avatars.ts";
import { apresNouveauJoueur, brancherScenes, diffuserScenes, envoyerScenes } from "./scenes.ts";
import { brancherJets, envoyerJournal } from "./jets-socket.ts";
import { brancherTables, envoyerTables } from "./tables.ts";
import { brancherArmes, envoyerArmes } from "./armes.ts";
import { brancherArticles, envoyerArticles } from "./articles.ts";
import { brancherIcones, brancherRoutesIcones, envoyerIcones } from "./icones.ts";
import { brancherCartes, envoyerCartes } from "./cartes.ts";
import { brancherDecors } from "./decors.ts";
import { brancherObjets } from "./objets.ts";
import { brancherPersonnages, diffuserPersonnages, envoyerPersonnages } from "./personnages-socket.ts";
import { numerosDe } from "./personnages.ts";
import { brancherCadrages, envoyerCadrages } from "./cadrages.ts";
import { brancherHorloge, envoyerHorloge } from "./horloge.ts";
import { brancherVoyage, envoyerVoyage } from "./voyage.ts";
import { brancherRepos } from "./repos.ts";
import { brancherSorts, envoyerSorts } from "./sorts.ts";
import { brancherPnj, envoyerPnj, envoyerPnjPartie } from "./pnj.ts";
import { brancherPresentations, envoyerPresentations } from "./presentations.ts";
import { salleJoueurs, salleMj, salleParticipant, sallePartie } from "./salles.ts";
import { nettoyerTexte, proteger, type DonneesSocket, type SocketBrumeland } from "./socket.ts";
import { lienInvitation, MODE_PARTIE } from "./liens.ts";
import {
  changerNom,
  creerInvitation,
  creerPartie,
  jetonMj,
  listerInvitations,
  listerParticipants,
  listerParties,
  nomDejaPris,
  nomPartieDejaPris,
  noterVisite,
  ordonnerInvitations,
  partieParId,
  partiePrincipale,
  participantParJeton,
  renommerPartie,
  supprimerInvitation,
  supprimerPartie,
  type Participant,
} from "./partie.ts";

const PORT = Number(process.env.PORT ?? 3000);
const VERSION = (JSON.parse(readFileSync(resolve(import.meta.dirname, "../package.json"), "utf8")) as { version: string }).version;



/** Partie principale : créée au premier lancement, c'est elle qu'on installe sur un serveur neuf. */
const partie = partiePrincipale();

const app = express();
const serveurHttp = createServer(app);
const io = new Server<MessagesClient, MessagesServeur, Record<string, never>, DonneesSocket>(
  serveurHttp,
);

app.get("/api/sante", (_req, res) => {
  res.json({ ok: true, version: VERSION });
});

// Images : dépôt par le MJ et lecture (avant l'interface, qui prend toutes les autres adresses).
brancherRoutesImages(app, io);
brancherRoutesAvatars(app, io);
brancherRoutesIcones(app, io);
// Avatars de fiches supprimées depuis le dernier démarrage : à la corbeille.
nettoyerAvatars();
// Export de la partie en .zip (MJ seulement).
brancherRoutesExport(app);
// Import d'un export .zip : ajout de parties (MJ) ; sur un serveur neuf, remplacement après
// redémarrage (code de sortie 75).
brancherRoutesImport(
  app,
  partie.id,
  () => arreter(CODE_REDEMARRAGE),
  () => {
    diffuserParties();
    diffuserImages(io);
  },
);

// En mode partie, le serveur sert aussi l'interface compilée (un seul port à ouvrir).
const DOSSIER_INTERFACE = resolve(import.meta.dirname, "../dist/client");
if (MODE_PARTIE) {
  if (!existsSync(resolve(DOSSIER_INTERFACE, "index.html"))) {
    console.error("\nL'interface n'est pas compilée. Lance plutôt : npm start\n");
    process.exit(1);
  }
  app.use(express.static(DOSSIER_INTERFACE, { index: false }));
  // Lien d'invitation tapé autrement (majuscules, sans tirets) ou ancien lien long :
  // redirection vers le lien exact, que le navigateur mémorise ensuite.
  app.get("/jeu/:jeton", (req, res, suite) => {
    const participant = participantParJeton(req.params.jeton);
    if (participant && participant.jeton !== req.params.jeton) res.redirect(302, `/jeu/${participant.jeton}`);
    else suite();
  });
  // Toute autre adresse (par exemple /jeu/<jeton>) affiche la page de l'application.
  // Sur un lien d'invitation, le titre porte le nom de la partie : c'est aussi l'aperçu
  // qu'affiche Discord quand on y colle le lien (titre, description, couleur).
  const page = readFileSync(resolve(DOSSIER_INTERFACE, "index.html"), "utf8");
  app.get("/{*chemin}", (req, res) => {
    const jeton = /^\/jeu\/([^/]+)$/.exec(req.path)?.[1];
    const participant = jeton ? participantParJeton(jeton) : undefined;
    const partie = participant ? partieParId(participant.partieId) : undefined;
    if (!partie) {
      res.type("html").send(page);
      return;
    }
    const nom = echapperHtml(partie.nom);
    const apercu = [
      `<meta property="og:title" content="${nom}" />`,
      `<meta property="og:site_name" content="Brumeland VTT" />`,
      `<meta property="og:description" content="Partie de Dragonbane : clique pour rejoindre la table." />`,
      `<meta property="og:type" content="website" />`,
    ].join("\n    ");
    res.type("html").send(page.replace(/<title>[^<]*<\/title>/, `<title>${nom}</title>\n    ${apercu}`));
  });
}

// ---------------------------------------------------------------------------
// Diffusions

// Chaque partie a ses propres salles : rien ne passe d'une partie à l'autre.

function invitationsPourMj(partieId: number): Invitation[] {
  return listerInvitations(partieId).map(({ jeton, ...reste }) => ({
    ...reste,
    lien: lienInvitation(jeton),
  }));
}

function diffuserInvitations(partieId: number): void {
  io.to(salleMj(partieId)).emit("invitations", invitationsPourMj(partieId));
}

/** Menu des parties : le MJ de chaque partie reçoit la liste complète (avec « actuelle »). */
function diffuserParties(): void {
  const lignes = listerParties();
  for (const actuelle of lignes) {
    const liste: PartieMj[] = lignes.map((p, rang) => ({
      id: p.id,
      nom: p.nom,
      principale: rang === 0,
      actuelle: p.id === actuelle.id,
      lien: lienInvitation(p.jetonMj),
      joueurs: p.joueurs,
    }));
    io.to(salleMj(actuelle.id)).emit("parties", liste);
  }
}

/** Vrai si au moins un onglet de ce participant est connecté. */
function estConnecte(participantId: number): boolean {
  return (io.sockets.adapter.rooms.get(salleParticipant(participantId))?.size ?? 0) > 0;
}

/**
 * Liste des présents, pour tout le monde. On n'y montre pas les invitations jamais utilisées :
 * un joueur y apparaît dès qu'il a choisi son nom, ou tant qu'il est connecté.
 */
function listePresents(partieId: number): Present[] {
  return listerParticipants(partieId)
    .map((p) => ({ ...p, connecte: estConnecte(p.id) }))
    .filter((p) => p.nom !== null || p.connecte);
}

function diffuserPresents(partieId: number): void {
  io.to(sallePartie(partieId)).emit("presents", listePresents(partieId));
}

function identite(participant: Participant): Identite {
  return {
    version: VERSION,
    partie: { nom: partieParId(participant.partieId)?.nom ?? "" },
    moi: { id: participant.id, role: participant.role, nom: participant.nom },
  };
}

/** Nettoie un nom saisi : espaces superflus retirés, caractères invisibles refusés. */
function nettoyerNom(brut: unknown): string | null {
  if (typeof brut !== "string") return null;
  const nom = nettoyerTexte(brut);
  if (/[\p{Cc}\p{Cf}]/u.test(nom)) return null;
  return nom;
}

// ---------------------------------------------------------------------------
// Connexions

// Chaque connexion doit présenter un jeton d'invitation valide.
io.use((socket, suivant) => {
  const { jeton } = socket.handshake.auth as AuthClient;
  const participant = typeof jeton === "string" ? participantParJeton(jeton) : undefined;
  if (!participant) {
    suivant(new Error(ERREUR_LIEN_INCONNU));
    return;
  }
  socket.data.participant = participant;
  suivant();
});

/** Enveloppe une action réservée au MJ : refuse si l'appelant n'est pas MJ. */
const reserveMj = <D>(socket: SocketBrumeland, action: (demande: D) => Reponse | Promise<Reponse>) =>
  proteger(socket, action, { mj: true });

io.on("connection", (socket) => {
  const { participant } = socket.data;
  const partieId = participant.partieId;
  const qui = () =>
    `${participant.nom ?? participant.etiquette ?? "(sans nom)"} [${participant.role}]`;
  console.log(`Connexion : ${qui()}`);
  noterVisite(participant.id);

  socket.join([sallePartie(partieId), salleParticipant(participant.id)]);
  socket.emit("bienvenue", identite(participant));

  if (participant.role === "mj") {
    socket.join(salleMj(partieId));
    socket.emit("invitations", invitationsPourMj(partieId));
    diffuserParties();
  } else {
    socket.join(salleJoueurs(partieId));
    // Un joueur vient d'arriver : le MJ voit qu'il est « déjà venu ».
    diffuserInvitations(partieId);
  }
  // Tout le monde voit arriver cette personne, et elle reçoit la liste complète.
  diffuserPresents(partieId);
  envoyerJournal(socket, partieId);
  // Avant les fiches et la scène : à qui est chaque personnage.
  envoyerPersonnages(socket, partieId);
  envoyerFiches(socket, partieId);
  envoyerImages(socket, partieId);
  envoyerScenes(socket, partieId);
  envoyerCombat(socket, partieId);
  envoyerTables(socket);
  envoyerArmes(socket);
  envoyerArticles(socket);
  envoyerIcones(socket);
  envoyerCartes(socket);
  envoyerSorts(socket);
  envoyerCadrages(socket);
  envoyerHorloge(socket, partieId);
  envoyerVoyage(socket, partieId);
  envoyerPnj(socket);
  envoyerPnjPartie(socket, partieId);
  envoyerPresentations(socket, partieId);
  brancherJets(io, socket, partieId);
  brancherTables(io, socket);
  brancherArmes(io, socket);
  brancherArticles(io, socket, partieId);
  brancherIcones(io, socket);
  brancherCartes(io, socket, partieId);
  brancherObjets(io, socket, partieId);
  brancherDecors(io, socket, partieId);
  brancherSorts(io, socket);
  brancherCadrages(io, socket, partieId);
  brancherHorloge(io, socket, partieId);
  brancherVoyage(io, socket, partieId);
  brancherRepos(io, socket, partieId);
  brancherPnj(io, socket, partieId);
  brancherPresentations(io, socket, partieId);
  brancherFiches(io, socket, partieId);
  brancherPersonnages(io, socket, partieId);
  brancherImages(io, socket, partieId);
  brancherScenes(io, socket, partieId);
  brancherCombat(io, socket, partieId);

  socket.on("ping", (reponse) => {
    if (typeof reponse === "function") reponse(new Date().toISOString());
  });

  // --- Parties (étape 9) : le MJ crée, renomme et supprime les parties du serveur.

  /** Nom de partie saisi : nettoyé, non vide, pas trop long, pas déjà pris. Renvoie le nom ou l'erreur. */
  function lireNomPartie(brut: unknown, saufId: number | null): { nom: string } | { erreur: string } {
    const nom = nettoyerNom(brut);
    if (nom === null || nom === "") return { erreur: "Donne un nom à la partie." };
    if (nom.length > PARTIE_NOM_MAX) return { erreur: `Nom trop long (${PARTIE_NOM_MAX} caractères au plus).` };
    if (nomPartieDejaPris(nom, saufId)) return { erreur: `Une partie s'appelle déjà « ${nom} ».` };
    return { nom };
  }

  socket.on(
    "mj:creerPartie",
    reserveMj(socket, (demande: { nom: string }) => {
      const lu = lireNomPartie(demande?.nom, null);
      if ("erreur" in lu) return { ok: false, erreur: lu.erreur };
      const cree = creerPartie(lu.nom);
      console.log(`Nouvelle partie : ${cree.nom}`);
      diffuserParties();
      return { ok: true, id: String(cree.id) };
    }),
  );

  socket.on(
    "mj:dupliquerPartie",
    reserveMj(socket, (demande: { id: number }) => {
      const id = Number(demande?.id);
      const source = Number.isInteger(id) ? partieParId(id) : undefined;
      if (!source) return { ok: false, erreur: "Cette partie n'existe plus." };
      const nom = nomLibre(source.nom, (n) => nomPartieDejaPris(n, null), "copie", PARTIE_NOM_MAX);
      // Nouveaux liens : les joueurs ne risquent pas d'arriver dans la copie par erreur.
      const { partieId: copie } = copierPartie(base, id, base, { nom, liens: "nouveaux", images: false });
      console.log(`Partie dupliquée : ${source.nom} → ${nom}`);
      diffuserParties();
      diffuserImages(io); // les scènes de la copie utilisent les mêmes images
      return { ok: true, id: String(copie) };
    }),
  );

  socket.on(
    "mj:renommerPartie",
    reserveMj(socket, (demande: { id: number; nom: string }) => {
      const id = Number(demande?.id);
      const lu = lireNomPartie(demande?.nom, id);
      if ("erreur" in lu) return { ok: false, erreur: lu.erreur };
      if (!Number.isInteger(id) || !renommerPartie(id, lu.nom)) return { ok: false, erreur: "Cette partie n'existe plus." };
      io.to(sallePartie(id)).emit("partie:nom", lu.nom);
      diffuserParties();
      return { ok: true };
    }),
  );

  socket.on(
    "mj:supprimerPartie",
    reserveMj(socket, (demande: { id: number }) => {
      const id = Number(demande?.id);
      if (id === partieId) {
        return { ok: false, erreur: "Tu ne peux pas supprimer la partie ouverte : ouvre d'abord une autre partie." };
      }
      if (!Number.isInteger(id) || !listerParties().some((p) => p.id === id)) {
        return { ok: false, erreur: "Cette partie n'existe plus." };
      }
      // Filet de sécurité : la partie reste dans les sauvegardes (« npm run restaurer »).
      sauvegarder(base, "avant-suppression");
      supprimerPartie(id);
      console.log(`Partie supprimée (n° ${id})`);
      // Ceux qui étaient dans cette partie (joueurs, autre onglet du MJ) en sont sortis.
      io.to(sallePartie(id)).emit("exclu");
      io.in(sallePartie(id)).disconnectSockets(true);
      diffuserParties();
      diffuserImages(io); // les scènes de cette partie n'utilisent plus d'images
      return { ok: true };
    }),
  );

  socket.on(
    "mj:creerInvitation",
    reserveMj(socket, (demande: { etiquette: string }) => {
      const brute = typeof demande?.etiquette === "string" ? demande.etiquette.trim() : "";
      if (brute.length > ETIQUETTE_MAX) {
        return { ok: false, erreur: `Étiquette trop longue (${ETIQUETTE_MAX} caractères au plus).` };
      }
      creerInvitation(partieId, brute === "" ? null : brute);
      diffuserInvitations(partieId);
      diffuserParties(); // nombre de joueurs dans le menu des parties
      return { ok: true };
    }),
  );

  socket.on(
    "mj:ordonnerInvitations",
    reserveMj(socket, (demande: { ids: number[] }) => {
      const ids = Array.isArray(demande?.ids) ? demande.ids.map(Number) : [];
      if (!ordonnerInvitations(partieId, ids)) {
        return { ok: false, erreur: "La liste des invitations a changé entre-temps : réessaie." };
      }
      diffuserInvitations(partieId);
      return { ok: true };
    }),
  );

  socket.on(
    "mj:supprimerInvitation",
    reserveMj(socket, async (demande: { id: number }) => {
      const id = Number(demande?.id);
      // Tous les personnages de ce joueur partent avec son invitation.
      const personnages = Number.isInteger(id) ? numerosDe(id) : [];
      if (!Number.isInteger(id) || !supprimerInvitation(partieId, id)) {
        return { ok: false, erreur: "Cette invitation n'existe plus." };
      }
      // Le joueur concerné est déconnecté tout de suite, sur tous ses onglets.
      const salle = salleParticipant(id);
      io.to(salle).emit("exclu");
      io.in(salle).disconnectSockets(true);
      diffuserInvitations(partieId);
      diffuserPresents(partieId);
      for (const p of personnages) io.to(sallePartie(partieId)).emit("fiche:supprimee", p);
      diffuserPersonnages(io, partieId);
      diffuserParties();
      diffuserScenes(io, partieId);
      diffuserCombat(io, partieId);
      return { ok: true };
    }),
  );

  socket.on("joueur:choisirNom", async (demande, reponse) => {
    if (typeof reponse !== "function") return;
    if (participant.role !== "joueur") {
      reponse({ ok: false, erreur: "Seuls les joueurs choisissent leur nom." });
      return;
    }
    const nom = nettoyerNom(demande?.nom);
    if (nom === null || nom === "") {
      reponse({ ok: false, erreur: "Écris un nom (lettres, chiffres, espaces…)." });
      return;
    }
    if (nom.length > NOM_MAX) {
      reponse({ ok: false, erreur: `Nom trop long (${NOM_MAX} caractères au plus).` });
      return;
    }
    if (nomDejaPris(partieId, nom, participant.id)) {
      reponse({ ok: false, erreur: `« ${nom} » est déjà pris par quelqu'un d'autre.` });
      return;
    }
    changerNom(participant.id, nom);
    console.log(`Nom choisi : ${nom} [joueur]`);

    // Tous les onglets de ce joueur reçoivent sa nouvelle identité.
    const sockets = await io.in(salleParticipant(participant.id)).fetchSockets();
    for (const s of sockets) s.data.participant.nom = nom;
    io.to(salleParticipant(participant.id)).emit("bienvenue", identite({ ...participant, nom }));
    diffuserInvitations(partieId);
    diffuserPresents(partieId);
    // Première fois que le joueur choisit son nom : sa fiche (vide) apparaît chez tout le monde.
    const fiche = ficheDuJoueur(partieId, participant.id);
    diffuserPersonnages(io, partieId);
    diffuserFiche(io, partieId, fiche);
    apresNouveauJoueur(io, partieId);
    reponse({ ok: true });
  });

  socket.on("disconnect", (raison) => {
    console.log(`Déconnexion : ${qui()} (${raison})`);
    // À ce moment, l'onglet a déjà quitté ses salles : le statut calculé est à jour.
    diffuserPresents(partieId);
  });
});

// ---------------------------------------------------------------------------
// Démarrage

// Sauvegardes automatiques : au démarrage, toutes les 30 minutes si la partie a changé,
// et à l'arrêt. Elles sont rangées dans data/sauvegardes/.
const sauvegardeFinale = demarrerSauvegardesAuto(base);

// Arrêt propre (Ctrl + C) : dernière sauvegarde, puis la base est refermée, ce qui range
// toutes les dernières écritures dans data/brumeland.db.
/** Code de sortie qui demande à être relancé (après un import de partie). */
const CODE_REDEMARRAGE = 75;

let arretEnCours = false;
function arreter(code = 0): void {
  if (arretEnCours) return;
  arretEnCours = true;
  io.close();
  try {
    sauvegardeFinale();
    if (readFileSync(FICHIER_PID, "utf8").trim() === String(process.pid)) rmSync(FICHIER_PID);
  } catch {
    // Fichier déjà absent : rien à faire.
  }
  try {
    base.close();
  } catch (erreur) {
    console.error(erreur);
  }
  if (code === CODE_REDEMARRAGE) console.log("\nPartie importée : redémarrage du serveur…\n");
  process.exit(code);
}
process.on("SIGINT", () => arreter());
process.on("SIGTERM", () => arreter());

serveurHttp.on("error", (erreur: NodeJS.ErrnoException) => {
  if (erreur.code === "EADDRINUSE") {
    console.error(
      `\nLe port ${PORT} est déjà utilisé : Brumeland tourne sans doute déjà dans un autre terminal.\n` +
        `Ferme-le (Ctrl + C dans ce terminal), puis relance la commande.\n`,
    );
    process.exit(1);
  }
  throw erreur;
});

serveurHttp.listen(PORT, () => {
  // Signale que le serveur tourne : la commande de restauration refuse alors d'agir.
  writeFileSync(FICHIER_PID, String(process.pid));
  console.log(`Serveur Brumeland VTT démarré sur le port ${PORT}`);
  console.log(`Base de données : ${CHEMIN_BASE}`);
  console.log(`\nLien MJ de la partie « ${partie.nom} » :\n\n  ${lienInvitation(jetonMj(partie.id))}\n`);
  if (MODE_PARTIE) {
    console.log("La partie est lancée. Ouvre le lien MJ ci-dessus dans ton navigateur.");
    console.log("Pour arrêter : Ctrl + C dans ce terminal.\n");
  }
});

/** Texte sûr à placer dans une page HTML. */
function echapperHtml(texte: string): string {
  return texte.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
