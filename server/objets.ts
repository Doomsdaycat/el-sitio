// Objets de la grille (scène immersive) : armes de fortune, coffres et objets libres, posés par le MJ.
// Arme de fortune : les joueurs n'en lisent que le nom ; le MJ l'utilise (carte au journal, en
// secret, puis retirée). Coffre : ouvert à la main par le MJ ; un trésor est tiré à ce moment,
// au journal en secret, puis le coffre disparaît. Le MJ révèle l'un ou l'autre s'il le veut.
// Objet libre : nom, description et emoji choisis par le MJ, modifiables, sans action.

import { randomBytes } from "node:crypto";
import { refDeCoffre } from "../shared/articles.ts";
import { contenuEcrit, tirerCarteTresor, tirerTresor, tresorDuDon, type ResultatTresor } from "../shared/cartes.ts";
import { CONTENU_COFFRE_MAX, degatsDeCarte, ICONES_OBJETS, lireIconeLibre, lireTexteLibre, texteIcone, OBJETS_MAX, TITRE_COFFRE, type GenreObjet, type ObjetGrille, type ResultatFortune } from "../shared/objets.ts";
import type { Scene } from "../shared/scenes.ts";
import { lireDon } from "./articles.ts";
import { base } from "./base.ts";
import { lireCartesModeles } from "./cartes.ts";
import { tirageSur } from "./des.ts";
import { diffuserEntree } from "./jets-socket.ts";
import { enregistrerJet } from "./journal.ts";
import { diffuserScenes, lireCase, lireScene } from "./scenes.ts";
import { proteger as protegerAction, type Io, type SocketBrumeland } from "./socket.ts";

export class ErreurObjet extends Error {}

function ecrireObjets(io: Io, partieId: number, sceneId: string, objets: ObjetGrille[]): void {
  base.prepare("UPDATE scene SET objets = ? WHERE id = ?").run(JSON.stringify(objets), sceneId);
  diffuserScenes(io, partieId);
}

interface Auteur {
  id: number;
  nom: string;
  role: "mj" | "joueur";
}

/** Ce que contient un coffre à l'ouverture : le texte écrit, sinon l'objet de la bibliothèque ou la carte choisie, sinon une carte au hasard. */
function contenuDuCoffre(coffre: ObjetGrille): ResultatTresor | null {
  if (coffre.contenu.trim()) return contenuEcrit(coffre.contenu.trim());
  const ref = refDeCoffre(coffre.tresor);
  const don = lireDon(ref);
  if (don) return tresorDuDon(don);
  // Retiré de la bibliothèque depuis : le MJ choisit autre chose plutôt qu'un trésor surprise.
  if (ref) throw new ErreurObjet("L'objet de ce coffre n'est plus dans la bibliothèque : choisis un autre contenu.");
  const cartes = lireCartesModeles();
  const choisie = coffre.tresor ? cartes.find((c) => c.genre === "tresor" && c.id === coffre.tresor) : undefined;
  return choisie ? tirerCarteTresor(choisie, tirageSur) : tirerTresor(cartes, tirageSur);
}

/**
 * Ouvre un coffre : son contenu (un seul trésor) entre au journal en secret, et le coffre est
 * retiré. Sans contenu possible (ni texte ni carte de trésor), le coffre reste.
 */
function ouvrir(io: Io, partieId: number, scene: Scene, coffre: ObjetGrille, auteur: Auteur): boolean {
  const tire = contenuDuCoffre(coffre);
  if (!tire) return false;
  const resultat = { ...tire, coffre: true };
  ecrireObjets(io, partieId, scene.id, scene.objets.filter((o) => o.id !== coffre.id));
  const entree = enregistrerJet({
    partieId,
    auteurId: auteur.id,
    auteurNom: auteur.nom,
    auteurRole: auteur.role,
    libelle: `${texteIcone(coffre.icone)}Coffre ouvert`,
    secret: true,
    resultat,
    pourId: null,
    pourNom: null,
  });
  diffuserEntree(io, partieId, entree);
  return true;
}

export function brancherObjets(io: Io, socket: SocketBrumeland, partieId: number): void {
  const proteger = <D>(action: (demande: D) => { ok: true }) => protegerAction(socket, action, { mj: true, attendues: [ErreurObjet] });

  function scene(sceneId: unknown): Scene {
    const s = typeof sceneId === "string" ? lireScene(partieId, sceneId) : undefined;
    if (!s) throw new ErreurObjet("Cette scène n'existe plus.");
    if (s.type !== "immersive") throw new ErreurObjet("Seulement sur une scène immersive.");
    return s;
  }
  function objet(s: Scene, id: unknown): ObjetGrille {
    const o = s.objets.find((x) => x.id === id);
    if (!o) throw new ErreurObjet("Cet objet n'est plus sur la carte.");
    return o;
  }
  const auteur = (): Auteur => ({ id: socket.data.participant.id, nom: socket.data.participant.nom ?? "Meneur de jeu", role: "mj" });

  /** Case libre : un seul objet par case (un clic de trop ne pose pas deux coffres). */
  function caseLibre(s: Scene, d: unknown, sauf?: string) {
    const position = lireCase(d);
    if (!position) throw new ErreurObjet("Case invalide.");
    if (s.objets.some((o) => o.id !== sauf && o.col === position.col && o.lig === position.lig)) {
      throw new ErreurObjet("Il y a déjà un objet sur cette case.");
    }
    return position;
  }

  /** Contenu d'un coffre demandé par le MJ : carte de trésor (qui doit exister) ou texte. */
  function lireContenu(d: { tresorId?: unknown; contenu?: unknown }): { tresor: string | null; contenu: string } {
    const contenu = typeof d?.contenu === "string" ? d.contenu.replace(/\s+/g, " ").trim() : "";
    if (contenu.length > CONTENU_COFFRE_MAX) throw new ErreurObjet(`Contenu : ${CONTENU_COFFRE_MAX} caractères au plus.`);
    const tresor = typeof d?.tresorId === "string" && d.tresorId ? d.tresorId : null;
    const ref = refDeCoffre(tresor);
    if (ref && !lireDon(ref)) throw new ErreurObjet("Cet objet n'est plus dans la bibliothèque.");
    if (tresor && !ref && !lireCartesModeles().some((c) => c.genre === "tresor" && c.id === tresor)) {
      throw new ErreurObjet("Cette carte de trésor n'existe plus.");
    }
    return { tresor: contenu ? null : tresor, contenu };
  }

  // Poser : une arme de fortune choisie (ou tirée au hasard), ou un coffre et son contenu ; mystère ou non.
  socket.on(
    "mj:objet:poser",
    proteger(
      (d: {
        sceneId: string;
        genre: GenreObjet;
        carteId?: string | null;
        tresorId?: string | null;
        contenu?: string;
        titre?: string;
        texte?: string;
        icone?: string;
        col: number;
        lig: number;
        mystere?: boolean;
      }) => {
        const s = scene(d?.sceneId);
        if (s.objets.length >= OBJETS_MAX) throw new ErreurObjet(`${OBJETS_MAX} objets au plus sur une carte.`);
        const position = caseLibre(s, d);
        let titre = TITRE_COFFRE;
        let texte = "";
        let icone = ICONES_OBJETS.coffre;
        if (d?.genre === "fortune") {
          const fortunes = lireCartesModeles().filter((c) => c.genre === "fortune");
          if (fortunes.length === 0) throw new ErreurObjet("Aucune arme de fortune (Gestion › Cartes).");
          const carte = d.carteId ? fortunes.find((c) => c.id === d.carteId) : fortunes[tirageSur(fortunes.length) - 1];
          if (!carte) throw new ErreurObjet("Cette carte n'existe plus.");
          titre = carte.titre;
          texte = carte.texte;
          icone = carte.icone || ICONES_OBJETS.fortune;
        } else if (d?.genre === "libre") {
          ({ titre, texte } = lireTexteLibre(d));
          icone = lireIconeLibre(d.icone);
        } else if (d?.genre !== "coffre") {
          throw new ErreurObjet("Objet inconnu.");
        }
        const nouveau: ObjetGrille = {
          id: randomBytes(8).toString("hex"),
          genre: d.genre,
          ...position,
          titre,
          texte,
          icone,
          cache: false,
          mystere: d.mystere === true,
          ...(d.genre === "coffre" ? lireContenu(d) : { tresor: null, contenu: "" }),
        };
        ecrireObjets(io, partieId, s.id, [...s.objets, nouveau]);
        return { ok: true };
      },
    ),
  );

  // Objet libre déjà posé : nom, description et emoji.
  socket.on(
    "mj:objet:modifier",
    proteger((d: { sceneId: string; id: string; titre: string; texte: string; icone: string }) => {
      const s = scene(d?.sceneId);
      const o = objet(s, d?.id);
      if (o.genre !== "libre") throw new ErreurObjet("Seul un objet libre se modifie.");
      const change = { ...lireTexteLibre(d ?? {}), icone: lireIconeLibre(d?.icone) };
      ecrireObjets(io, partieId, s.id, s.objets.map((x) => (x.id === o.id ? { ...x, ...change } : x)));
      return { ok: true };
    }),
  );

  // Changer le contenu d'un coffre déjà posé.
  socket.on(
    "mj:objet:contenu",
    proteger((d: { sceneId: string; id: string; tresorId: string | null; contenu: string }) => {
      const s = scene(d?.sceneId);
      const o = objet(s, d?.id);
      if (o.genre !== "coffre") throw new ErreurObjet("Seul un coffre a un contenu.");
      const contenu = lireContenu(d);
      ecrireObjets(io, partieId, s.id, s.objets.map((x) => (x.id === o.id ? { ...x, ...contenu } : x)));
      return { ok: true };
    }),
  );

  socket.on(
    "mj:objet:deplacer",
    proteger((d: { sceneId: string; id: string; col: number; lig: number }) => {
      const s = scene(d?.sceneId);
      const o = objet(s, d?.id);
      const position = caseLibre(s, d, o.id);
      ecrireObjets(io, partieId, s.id, s.objets.map((x) => (x.id === o.id ? { ...x, ...position } : x)));
      return { ok: true };
    }),
  );

  socket.on(
    "mj:objet:cacher",
    proteger((d: { sceneId: string; id: string; cache: boolean }) => {
      const s = scene(d?.sceneId);
      const o = objet(s, d?.id);
      ecrireObjets(io, partieId, s.id, s.objets.map((x) => (x.id === o.id ? { ...x, cache: d.cache === true } : x)));
      return { ok: true };
    }),
  );

  socket.on(
    "mj:objet:mystere",
    proteger((d: { sceneId: string; id: string; mystere: boolean }) => {
      const s = scene(d?.sceneId);
      const o = objet(s, d?.id);
      ecrireObjets(io, partieId, s.id, s.objets.map((x) => (x.id === o.id ? { ...x, mystere: d.mystere === true } : x)));
      return { ok: true };
    }),
  );

  socket.on(
    "mj:objet:retirer",
    proteger((d: { sceneId: string; id: string }) => {
      const s = scene(d?.sceneId);
      const o = objet(s, d?.id);
      ecrireObjets(io, partieId, s.id, s.objets.filter((x) => x.id !== o.id));
      return { ok: true };
    }),
  );

  // Utiliser : arme de fortune au journal en secret (avec ses dégâts), ou coffre ouvert ; l'objet est retiré.
  socket.on(
    "mj:objet:utiliser",
    proteger((d: { sceneId: string; id: string }) => {
      const s = scene(d?.sceneId);
      const o = objet(s, d?.id);
      if (o.genre === "libre") throw new ErreurObjet("Un objet libre n'a pas d'action.");
      if (o.genre === "coffre") {
        if (!ouvrir(io, partieId, s, o, auteur())) throw new ErreurObjet("Aucune carte de trésor (Gestion › Cartes) : écris le contenu du coffre.");
        return { ok: true };
      }
      ecrireObjets(io, partieId, s.id, s.objets.filter((x) => x.id !== o.id));
      const resultat: ResultatFortune = { type: "fortune", titre: o.titre, texte: o.texte, degats: degatsDeCarte(o.texte) };
      const a = auteur();
      const entree = enregistrerJet({
        partieId,
        auteurId: a.id,
        auteurNom: a.nom,
        auteurRole: a.role,
        libelle: `${texteIcone(o.icone)}${o.titre}`,
        secret: true,
        resultat,
        pourId: null,
        pourNom: null,
      });
      diffuserEntree(io, partieId, entree);
      return { ok: true };
    }),
  );
}

