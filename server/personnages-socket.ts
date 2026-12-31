// Gestion › Personnages : créer, jouer, montrer ou cacher, supprimer et dupliquer un personnage.
// Le joueur agit sur les siens, le MJ sur tous.

import { appliquerModification, ErreurFiche, ficheVide } from "../shared/fiche.ts";
import type { MessagesClient } from "../shared/messages.ts";
import { PERSONNAGES_MAX, type DestinationPersonnage, type PersonnageJoueur } from "../shared/personnages.ts";
import { nettoyerAvatars } from "./avatars.ts";
import { diffuserCombat } from "./combat.ts";
import { diffuserFiche } from "./fiches-socket.ts";
import { enregistrerFiche, lireFiche } from "./fiches.ts";
import { listerParties, participantParJeton, partieParId, type Participant } from "./partie.ts";
import {
  ajouterPersonnage,
  changerVisibilite,
  choisirActif,
  copierAvatar,
  numerosDe,
  supprimerPersonnage,
  tousLesPersonnages,
} from "./personnages.ts";
import { salleMj, sallePartie, salleParticipant } from "./salles.ts";
import { apresNouveauJoueur } from "./scenes.ts";
import { proteger as protegerAction, type Io, type SocketBrumeland } from "./socket.ts";

class ErreurPersonnage extends Error {}

/** Ce que cette personne voit : le MJ tout ; un joueur, les siens et ceux que les autres montrent. */
const vusPar = (liste: PersonnageJoueur[], joueurId: number) => liste.filter((p) => !p.cache || p.joueurId === joueurId);

export function envoyerPersonnages(socket: SocketBrumeland, partieId: number): void {
  const moi = socket.data.participant;
  const liste = tousLesPersonnages(partieId);
  socket.emit("personnages", moi.role === "mj" ? liste : vusPar(liste, moi.id));
}

export function diffuserPersonnages(io: Io, partieId: number): void {
  const liste = tousLesPersonnages(partieId);
  io.to(salleMj(partieId)).emit("personnages", liste);
  for (const joueurId of new Set(liste.map((p) => p.joueurId))) io.to(salleParticipant(joueurId)).emit("personnages", vusPar(liste, joueurId));
}

/** Un personnage apparaît ou disparaît : liste, fiche, pions et combat, chez tout le monde. */
function apresChangement(io: Io, partieId: number, personnageId: number): void {
  diffuserPersonnages(io, partieId);
  const p = tousLesPersonnages(partieId).find((x) => x.id === personnageId);
  const fiche = p && !p.cache ? lireFiche(partieId, personnageId) : undefined;
  if (fiche) diffuserFiche(io, partieId, fiche);
  else io.to(sallePartie(partieId)).emit("fiche:supprimee", personnageId);
  apresNouveauJoueur(io, partieId);
  diffuserCombat(io, partieId);
}

export function brancherPersonnages(io: Io, socket: SocketBrumeland, partieId: number): void {
  const proteger = <D>(action: (demande: D) => { ok: true; id?: string }) =>
    protegerAction(socket, action, { attendues: [ErreurPersonnage, ErreurFiche] });
  const moi = () => socket.data.participant;
  const estMj = () => moi().role === "mj";

  function personnage(id: unknown): PersonnageJoueur {
    const p = tousLesPersonnages(partieId).find((x) => x.id === Number(id));
    if (!p) throw new ErreurPersonnage("Ce personnage n'existe plus.");
    if (!estMj() && p.joueurId !== moi().id) throw new ErreurPersonnage("Ce personnage n'est pas à toi.");
    return p;
  }

  function verifierPlace(joueurId: number): void {
    if (numerosDe(joueurId).length >= PERSONNAGES_MAX) throw new ErreurPersonnage(`${PERSONNAGES_MAX} personnages au plus par joueur et par partie.`);
  }

  socket.on(
    "personnage:creer",
    proteger((d: Parameters<MessagesClient["personnage:creer"]>[0]) => {
      const joueurId = estMj() ? Number(d?.joueurId) : moi().id;
      if (!tousLesPersonnages(partieId).some((p) => p.joueurId === joueurId)) throw new ErreurPersonnage("Ce joueur n'a pas encore choisi son nom.");
      verifierPlace(joueurId);
      const modele = appliquerModification(ficheVide(0), { champ: "nomPersonnage", valeur: String(d?.nom ?? "") });
      if (!modele.nomPersonnage.trim()) throw new ErreurPersonnage("Donne un nom au personnage.");
      const id = ajouterPersonnage(partieId, joueurId, modele.nomPersonnage);
      enregistrerFiche(partieId, { ...modele, joueurId: id });
      diffuserPersonnages(io, partieId);
      return { ok: true, id: String(id) };
    }),
  );

  // Jouer un personnage : il devient l'actif et se montre. Celui d'avant garde sa place et son pion.
  socket.on(
    "personnage:jouer",
    proteger((d: { id: number }) => {
      const p = personnage(d?.id);
      choisirActif(p.joueurId, p.id);
      apresChangement(io, partieId, p.id);
      return { ok: true };
    }),
  );

  socket.on(
    "personnage:montrer",
    proteger((d: { id: number; visible: boolean }) => {
      const p = personnage(d?.id);
      changerVisibilite(p.id, d.visible === true);
      apresChangement(io, partieId, p.id);
      return { ok: true };
    }),
  );

  socket.on(
    "personnage:supprimer",
    proteger((d: { id: number }) => {
      const p = personnage(d?.id);
      if (!supprimerPersonnage(p.id)) throw new ErreurPersonnage("Le premier personnage d'un joueur ne se supprime pas : cache-le.");
      apresChangement(io, partieId, p.id);
      nettoyerAvatars();
      return { ok: true };
    }),
  );

  /** Joueurs des autres parties : tous pour le MJ, ceux des liens ouverts par ce navigateur pour un joueur. */
  function destinations(jetons: unknown): (DestinationPersonnage & { partieId: number; joueurId: number })[] {
    if (estMj()) {
      return listerParties()
        .filter((p) => p.id !== partieId)
        .flatMap((p) =>
          tousLesPersonnages(p.id)
            .filter((x) => x.id === x.joueurId)
            .map((x) => ({ cle: String(x.id), partie: p.nom, joueur: x.joueur, partieId: p.id, joueurId: x.id })),
        );
    }
    const liens = Array.isArray(jetons) ? jetons.filter((j): j is string => typeof j === "string").slice(0, 30) : [];
    const joueurs = liens.map((j) => participantParJeton(j)).filter((p): p is Participant => p?.role === "joueur" && p.nom !== null && p.partieId !== partieId);
    return joueurs
      .filter((p, i) => joueurs.findIndex((x) => x.id === p.id) === i)
      .map((p) => ({ cle: p.jeton, partie: partieParId(p.partieId)?.nom ?? "?", joueur: p.nom!, partieId: p.partieId, joueurId: p.id }));
  }

  socket.on("personnage:destinations", (d, reponse) => {
    if (typeof reponse !== "function") return;
    reponse(destinations(d?.jetons).map(({ cle, partie, joueur }) => ({ cle, partie, joueur })));
  });

  // Copie indépendante dans une autre partie : même fiche à cet instant, son propre avatar, cachée.
  socket.on(
    "personnage:dupliquer",
    proteger((d: { id: number; vers: string }) => {
      const p = personnage(d?.id);
      const cible = destinations([d?.vers]).find((x) => x.cle === d?.vers);
      if (!cible) throw new ErreurPersonnage("Cette partie n'est plus disponible.");
      verifierPlace(cible.joueurId);
      const fiche = lireFiche(partieId, p.id);
      if (!fiche) throw new ErreurPersonnage("Cette fiche n'existe plus.");
      const nom = fiche.nomPersonnage.trim() || p.joueur;
      const id = ajouterPersonnage(cible.partieId, cible.joueurId, nom);
      // Les repos pris dépendent de l'horloge de la partie d'origine : ils ne suivent pas.
      enregistrerFiche(cible.partieId, { ...fiche, joueurId: id, nomPersonnage: nom, avatar: copierAvatar(fiche.avatar), reposRound: null, reposPeriode: null });
      diffuserPersonnages(io, cible.partieId);
      return { ok: true, id: String(id) };
    }),
  );
}
