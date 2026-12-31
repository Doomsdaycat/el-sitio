// Combat : participants, tirage de l'initiative (par le serveur), tours, attendre, réactions,
// et déplacement de chaque personnage joueur pendant le round. Enregistré en JSON dans la partie.

import { randomBytes, randomInt } from "node:crypto";
import {
  ajouterATrace,
  ajouterCombattants,
  attendre,
  carteCourante,
  CARTES_MAX_PAR_COMBATTANT,
  cartesGardees,
  choisirCarteSurprise,
  combatVide,
  ErreurCombat,
  garderCarte,
  grouperSuppots,
  NOM_COMBATTANT_MAX,
  pionsDuCombattant,
  separerGroupe,
  reagir,
  retirerCombattant,
  retirerPion,
  retournerCarte,
  surpriseEnAttente,
  tirerInitiative,
  vueCombatJoueurs,
  type Combat,
  type Combattant,
} from "../shared/combat.ts";
import { distanceMetres, type Case } from "../shared/carte.ts";
import { possede } from "../shared/fiche.ts";
import type { Reponse } from "../shared/messages.ts";
import { base } from "./base.ts";
import { diffuserFiche } from "./fiches-socket.ts";
import { enregistrerFiche, lireFiche } from "./fiches.ts";
import { etatSelonPs, pionsInvisiblesPourJoueurs } from "./scenes.ts";
import { lirePnj } from "./pnj.ts";
import { ErreurPnj, FEROCITE_MAX } from "../shared/pnj.ts";
import { salleJoueurs, salleMj } from "./salles.ts";
import { personnagesVisibles, proprietaireDe } from "./personnages.ts";
import { sallePartie } from "./salles.ts";
import { nettoyerTexte, proteger, type Io, type SocketBrumeland } from "./socket.ts";


// ---------------------------------------------------------------------------
// Lecture et écriture

/** Personnages joueurs qui peuvent combattre : tous ceux qui ne sont pas cachés. */
function joueursNommes(partieId: number): number[] {
  return personnagesVisibles(partieId).map((p) => p.id);
}

export function lireCombat(partieId: number): Combat | null {
  const ligne = base.prepare("SELECT combat FROM partie WHERE id = ?").get(partieId) as { combat: string | null };
  if (!ligne.combat) return null;
  // (« traces » ajouté après coup : un combat enregistré avant n'en a pas.)
  const c = { traces: {}, ...(JSON.parse(ligne.combat) as Partial<Combat>) } as Combat;
  // Un personnage caché ou supprimé (ou dont l'invitation l'est) quitte le combat (avec ses cartes).
  const joueurs = new Set(joueursNommes(partieId));
  const partis = new Set(c.combattants.filter((x) => x.type === "pj" && !joueurs.has(x.joueurId ?? -1)).map((x) => x.id));
  if (partis.size === 0) return c;
  return {
    ...c,
    combattants: c.combattants.filter((x) => !partis.has(x.id)),
    cartes: c.cartes.filter((x) => !partis.has(x.combattantId)),
  };
}

function ecrireCombat(partieId: number, c: Combat | null): void {
  base.prepare("UPDATE partie SET combat = ? WHERE id = ?").run(c ? JSON.stringify(c) : null, partieId);
}

/** Un pion de PNJ renommé : le combattant qui n'a que lui prend son nouveau nom (un groupe garde le sien). */
export function renommerDansCombat(partieId: number, pionId: string, nom: string): boolean {
  const c = lireCombat(partieId);
  if (!c || !c.combattants.some((x) => x.pionId === pionId && !x.pionIds)) return false;
  ecrireCombat(partieId, { ...c, combattants: c.combattants.map((x) => (x.pionId === pionId && !x.pionIds ? { ...x, nom } : x)) });
  return true;
}

/**
 * Un pion passe sur une autre fiche (« ce pion seulement ») : son combattant suit. Refusé si le
 * pion partage la carte d'un groupe (il faut l'en séparer d'abord). Renvoie vrai si le combat a changé.
 */
export function rattacherDansCombat(partieId: number, pionId: string, pnjId: string): boolean {
  const c = lireCombat(partieId);
  if (!c) return false;
  if (c.combattants.some((x) => x.pionIds?.includes(pionId))) {
    throw new ErreurPnj("Ce pion partage la carte d'un groupe : sépare d'abord le groupe dans le combat.");
  }
  if (!c.combattants.some((x) => x.pionId === pionId)) return false;
  ecrireCombat(partieId, { ...c, combattants: c.combattants.map((x) => (x.pionId === pionId ? { ...x, pnjId } : x)) });
  return true;
}

/** Pions que les joueurs ne voient pas (cachés, ou PNJ dans le brouillard). */
const pionsCaches = (partieId: number): Set<string> => pionsInvisiblesPourJoueurs(partieId);

// ---------------------------------------------------------------------------
// Diffusions

/** Le MJ voit tout ; les joueurs ne voient ni les PS des PNJ ni le nom des PNJ cachés. */
export function diffuserCombat(io: Io, partieId: number): void {
  const c = lireCombat(partieId);
  io.to(salleMj(partieId)).emit("combat", c);
  io.to(salleJoueurs(partieId)).emit("combat", vueCombatJoueurs(c, pionsCaches(partieId)));
}

export function envoyerCombat(socket: SocketBrumeland, partieId: number): void {
  const c = lireCombat(partieId);
  socket.emit("combat", socket.data.participant.role === "mj" ? c : vueCombatJoueurs(c, pionsCaches(partieId)));
}

/**
 * Un pion a bougé dans la scène montrée pendant un round :
 * - son chemin du round s'allonge (tracé sur la carte) ;
 * - si c'est un joueur qui a bougé son propre pion, les mètres comptent pour son déplacement du round.
 */
export function noterDeplacement(
  io: Io,
  partieId: number,
  d: { pionId: string; de: Case; a: Case; joueurQuiBouge: number | null },
): number | null {
  let c = lireCombat(partieId);
  if (!c || c.phase !== "round") return null;
  const metres = distanceMetres(d.de, d.a);
  if (metres === 0) return null;
  c = ajouterATrace(c, d.pionId, d.de, d.a, d.joueurQuiBouge !== null);
  const x = d.joueurQuiBouge === null ? undefined : c.combattants.find((y) => y.type === "pj" && y.joueurId === d.joueurQuiBouge);
  const m = x && c.mouvements[x.id];
  if (x && m) c = { ...c, mouvements: { ...c.mouvements, [x.id]: { ...m, parcouru: m.parcouru + metres } } };
  ecrireCombat(partieId, c);
  diffuserCombat(io, partieId);
  return c.round;
}

/**
 * Annulation d'un déplacement fait pendant un round : la dernière étape du chemin est retirée,
 * et les mètres sont rendus au joueur s'ils avaient compté. Renvoie un message d'erreur, ou null.
 */
export function annulerDansCombat(
  io: Io,
  partieId: number,
  d: { pionId: string; a: Case; round: number; joueurId: number | null },
): string | null {
  const c = lireCombat(partieId);
  const trace = c?.traces[d.pionId];
  const derniere = trace?.at(-1);
  if (!c || c.phase !== "round" || c.round !== d.round || !trace || !derniere) {
    return "Ce déplacement date d'un round précédent : il ne peut plus être annulé.";
  }
  if (derniere.col !== d.a.col || derniere.lig !== d.a.lig) return "Ce pion a été déplacé depuis.";
  const raccourcie = trace.slice(0, -1);
  const traces = { ...c.traces };
  if (raccourcie.length > 1) traces[d.pionId] = raccourcie;
  else delete traces[d.pionId];
  let mouvements = c.mouvements;
  if (derniere.parJoueur && d.joueurId !== null) {
    const x = c.combattants.find((y) => y.type === "pj" && y.joueurId === d.joueurId);
    const m = x && c.mouvements[x.id];
    if (x && m) {
      const rendu = distanceMetres(raccourcie.at(-1)!, derniere);
      mouvements = { ...mouvements, [x.id]: { ...m, parcouru: Math.max(0, m.parcouru - rendu) } };
    }
  }
  ecrireCombat(partieId, { ...c, traces, mouvements });
  diffuserCombat(io, partieId);
  return null;
}

// ---------------------------------------------------------------------------
// Commandes

const hasard = (n: number) => randomInt(0, n);
const nouvelId = () => randomBytes(8).toString("hex");

const nettoyerNom = nettoyerTexte;

/** Nom d'un groupe de suppôts : « Gobelin ×3 ». */
function nomGroupe(nom: string, membres: Combattant[]): string {
  const n = membres.reduce((t, x) => t + pionsDuCombattant(x).length, 0);
  return `${nom} ×${n}`.slice(0, NOM_COMBATTANT_MAX);
}

function combattantPj(joueurId: number): Combattant {
  return { id: nouvelId(), type: "pj", joueurId, pionId: null, nom: "", nbCartes: 1, ps: null, surprise: false };
}

/** Combattant d'un pion de PNJ : un monstre de la bibliothèque tire autant de cartes que sa Férocité. */
function combattantPion(p: { id: string; nom: string; pnjId: string | null }): Combattant {
  const fiche = p.pnjId ? lirePnj(p.pnjId) : undefined;
  const nbCartes = fiche?.categorie === "monstre" ? Math.min(FEROCITE_MAX, CARTES_MAX_PAR_COMBATTANT, Math.max(1, fiche.ferocite)) : 1;
  return { id: nouvelId(), type: "pnj", joueurId: null, pionId: p.id, nom: p.nom, nbCartes, ps: null, surprise: false, pnjId: fiche?.id ?? null };
}

/**
 * Participants morts : ils restent dans le combat mais ne tirent plus de carte (et en retirent une
 * si leurs PS remontent). Un groupe de suppôts joue tant qu'un des siens est debout ; un personnage
 * joueur à 0 PS joue encore (jets contre la mort), jusqu'à son décès.
 */
function mortsDuCombat(partieId: number, c: Combat): Set<string> {
  const lire = base.prepare("SELECT etat, ps FROM pion WHERE partie_id = ? AND id = ?");
  const morts = c.combattants.filter((x) => {
    if (x.type === "pj") return x.joueurId !== null && lireFiche(partieId, x.joueurId)?.decede === true;
    const pions = pionsDuCombattant(x)
      .map((id) => lire.get(partieId, id) as { etat: string; ps: number | null } | undefined)
      .filter((p) => p !== undefined);
    return (pions.length > 0 && pions.every((p) => p.etat === "mort" || p.ps === 0)) || x.ps?.actuels === 0;
  });
  return new Set(morts.map((x) => x.id));
}

export function brancherCombat(io: Io, socket: SocketBrumeland, partieId: number): void {
  const moi = () => socket.data.participant;
  const estMj = () => moi().role === "mj";

  /**
   * Exécute une modification du combat : vérifie qu'il existe, applique, enregistre, diffuse.
   * `action` renvoie le nouveau combat (ou lance ErreurCombat avec un message pour l'écran).
   */
  function agir<D>(action: (c: Combat, d: D) => Combat | null, options: { mj?: boolean; creer?: boolean } = {}) {
    return proteger(
      socket,
      (d: D): Reponse => {
        const c = lireCombat(partieId);
        if (!c && !options.creer) throw new ErreurCombat("Aucun combat en cours.");
        const apres = action(c ?? combatVide(), d);
        ecrireCombat(partieId, apres);
        diffuserCombat(io, partieId);
        return { ok: true };
      },
      { mj: options.mj, attendues: [ErreurCombat] },
    );
  }

  /** Le combattant de ce personnage joueur (ou erreur), pour les actions d'un joueur. */
  function verifierSien(c: Combat, combattantId: string): Combattant {
    const x = c.combattants.find((y) => y.id === combattantId);
    if (!x) throw new ErreurCombat("Ce participant n'est plus dans le combat.");
    if (!estMj() && !(x.type === "pj" && x.joueurId !== null && proprietaireDe(x.joueurId) === moi().id)) {
      throw new ErreurCombat("Tu ne peux agir que pour ton personnage.");
    }
    return x;
  }

  /** Le tour en cours doit être le sien (ou le MJ). */
  function verifierSonTour(c: Combat): void {
    const courante = carteCourante(c);
    if (!courante) throw new ErreurCombat("Aucun tour en cours.");
    if (!estMj()) verifierSien(c, courante.combattantId);
  }

  // --- MJ : mise en place

  socket.on(
    "mj:combat:commencer",
    agir((c) => {
      if (lireCombat(partieId)) throw new ErreurCombat("Un combat est déjà en cours.");
      // Tous les personnages joueurs participent ; le MJ peut retirer un absent.
      return { ...c, id: randomBytes(6).toString("hex"), combattants: joueursNommes(partieId).map(combattantPj) };
    }, { mj: true, creer: true }),
  );

  socket.on(
    "mj:combat:finir",
    agir(() => null, { mj: true }),
  );

  socket.on(
    "mj:combat:ajouterJoueurs",
    agir((c) => {
      const presents = new Set(c.combattants.map((x) => x.joueurId));
      const nouveaux = joueursNommes(partieId).filter((id) => !presents.has(id)).map(combattantPj);
      if (nouveaux.length === 0) throw new ErreurCombat("Tous les personnages joueurs participent déjà.");
      return ajouterCombattants(c, nouveaux);
    }, { mj: true }),
  );

  socket.on(
    "mj:combat:ajouterPnj",
    agir((c, d: { nom: string; nbCartes: number; psMax: number | null }) => {
      const nom = nettoyerNom(d?.nom);
      if (nom === "") throw new ErreurCombat("Donne un nom au PNJ (ou au groupe).");
      if (nom.length > NOM_COMBATTANT_MAX) throw new ErreurCombat(`${NOM_COMBATTANT_MAX} caractères au plus.`);
      const nbCartes = Number(d.nbCartes ?? 1);
      if (!Number.isInteger(nbCartes) || nbCartes < 1 || nbCartes > CARTES_MAX_PAR_COMBATTANT) {
        throw new ErreurCombat(`De 1 à ${CARTES_MAX_PAR_COMBATTANT} cartes.`);
      }
      const psMax = d.psMax === null || d.psMax === undefined ? null : Number(d.psMax);
      if (psMax !== null && (!Number.isInteger(psMax) || psMax < 1 || psMax > 999)) {
        throw new ErreurCombat("PS : un nombre de 1 à 999.");
      }
      const x: Combattant = {
        id: nouvelId(),
        type: "pnj",
        joueurId: null,
        pionId: null,
        nom,
        nbCartes,
        ps: psMax === null ? null : { actuels: psMax, max: psMax },
        surprise: false,
      };
      return ajouterCombattants(c, [x]);
    }, { mj: true }),
  );

  // Les pions de PNJ (vivants) de la scène montrée rejoignent le combat. Un monstre de la
  // bibliothèque tire autant de cartes que sa Férocité. `grouper` : les suppôts d'une même fiche
  // partagent une carte (le MJ peut les séparer ou les grouper ensuite).
  socket.on(
    "mj:combat:ajouterPionsScene",
    agir((c, d: { grouper?: boolean }) => {
      const pions = base
        .prepare(
          `SELECT pion.id, pion.nom, pion.pnj_id AS pnjId FROM pion JOIN partie ON partie.scene_active_id = pion.scene_id
           WHERE partie.id = ? AND pion.type = 'pnj' AND pion.etat <> 'mort' AND pion.absent = 0 ORDER BY pion.rowid`,
        )
        .all(partieId) as { id: string; nom: string; pnjId: string | null }[];
      const deja = new Set(c.combattants.flatMap(pionsDuCombattant));
      const nouveaux: Combattant[] = pions
        .filter((p) => !deja.has(p.id))
        .map(combattantPion);
      if (nouveaux.length === 0) throw new ErreurCombat("Aucun nouveau pion de PNJ dans la scène montrée.");
      let apres = ajouterCombattants(c, nouveaux);
      // En plein round, les renforts se groupent entre eux, sans toucher à ceux qui ont une carte.
      const parmi = c.phase === "round" ? new Set(nouveaux.map((x) => x.id)) : undefined;
      if (d?.grouper === true) {
        const fiches = new Set(nouveaux.map((x) => x.pnjId).filter((id): id is string => !!id));
        for (const pnjId of fiches) {
          const fiche = lirePnj(pnjId);
          const membres = apres.combattants.filter((x) => x.type === "pnj" && x.pnjId === pnjId && (!parmi || parmi.has(x.id)));
          if (fiche?.categorie === "suppot" && membres.length >= 2) apres = grouperSuppots(apres, pnjId, nomGroupe(fiche.nom, membres), parmi);
        }
      }
      return apres;
    }, { mj: true }),
  );

  socket.on(
    "mj:combat:grouper",
    agir((c, d: { pnjId: string }) => {
      const fiche = lirePnj(d?.pnjId);
      const membres = c.combattants.filter((x) => x.type === "pnj" && x.pnjId === d?.pnjId);
      return grouperSuppots(c, String(d?.pnjId), nomGroupe(fiche?.nom ?? membres[0]?.nom ?? "Groupe", membres));
    }, { mj: true }),
  );

  socket.on(
    "mj:combat:separer",
    agir((c, d: { id: string }) => {
      const noms = new Map(
        (base.prepare("SELECT id, nom FROM pion WHERE partie_id = ? AND type = 'pnj'").all(partieId) as { id: string; nom: string }[]).map((p) => [
          p.id,
          p.nom,
        ]),
      );
      return separerGroupe(c, String(d?.id), (pionId) => noms.get(pionId) ?? "PNJ", nouvelId);
    }, { mj: true }),
  );

  socket.on(
    "mj:combat:retirer",
    agir((c, d: { id: string }) => {
      return retirerCombattant(c, String(d?.id));
    }, { mj: true }),
  );

  // Un seul pion de la scène montrée (bouton ⚔️ du pion) : il rejoint le combat, ou le quitte.
  const lirePion = (id: unknown) =>
    base
      .prepare(
        `SELECT pion.id, pion.nom, pion.type, pion.etat, pion.joueur_id AS joueurId, pion.pnj_id AS pnjId
         FROM pion JOIN partie ON partie.scene_active_id = pion.scene_id
         WHERE partie.id = ? AND pion.id = ? AND pion.absent = 0`,
      )
      .get(partieId, String(id)) as
      | { id: string; nom: string; type: string; etat: string; joueurId: number | null; pnjId: string | null }
      | undefined;

  socket.on(
    "mj:combat:ajouterPion",
    agir((c, d: { id: string }) => {
      const p = lirePion(d?.id);
      if (!p) throw new ErreurCombat("Ce pion n'est pas dans la scène montrée aux joueurs.");
      const pj = p.type === "pj" && p.joueurId !== null;
      if (c.combattants.some((x) => (pj ? x.joueurId === p.joueurId : pionsDuCombattant(x).includes(p.id)))) {
        throw new ErreurCombat("Il est déjà dans le combat.");
      }
      if (!pj && p.etat === "mort") throw new ErreurCombat("Ce PNJ est mort.");
      return ajouterCombattants(c, [pj ? combattantPj(p.joueurId!) : combattantPion(p)]);
    }, { mj: true }),
  );

  socket.on(
    "mj:combat:retirerPion",
    agir((c, d: { id: string }) => {
      const p = lirePion(d?.id);
      if (!p) throw new ErreurCombat("Ce pion n'est pas dans la scène montrée aux joueurs.");
      if (p.type === "pj") {
        const x = c.combattants.find((y) => y.type === "pj" && y.joueurId === p.joueurId);
        if (!x) throw new ErreurCombat("Ce pion n'est pas dans le combat.");
        return retirerCombattant(c, x.id);
      }
      return retirerPion(c, p.id, (restants) => {
        if (restants.length === 1) return lirePion(restants[0])?.nom ?? p.nom;
        const nom = (p.pnjId && lirePnj(p.pnjId)?.nom) || p.nom;
        return `${nom} ×${restants.length}`.slice(0, NOM_COMBATTANT_MAX);
      });
    }, { mj: true }),
  );

  socket.on(
    "mj:combat:modifier",
    agir((c, d: { id: string; nbCartes?: number; surprise?: boolean; ps?: { actuels: number; max: number } | null }) => {
      const x = c.combattants.find((y) => y.id === d?.id);
      if (!x) throw new ErreurCombat("Ce participant n'est plus dans le combat.");
      const maj: Combattant = { ...x };
      if (d.nbCartes !== undefined) {
        if (!Number.isInteger(d.nbCartes) || d.nbCartes < 1 || d.nbCartes > CARTES_MAX_PAR_COMBATTANT) {
          throw new ErreurCombat(`De 1 à ${CARTES_MAX_PAR_COMBATTANT} cartes.`);
        }
        maj.nbCartes = d.nbCartes;
      }
      if (d.surprise !== undefined) {
        if (c.phase !== "preparation") throw new ErreurCombat("La surprise se décide avant le premier tirage.");
        maj.surprise = d.surprise === true;
      }
      if (d.ps !== undefined) {
        if (x.type !== "pnj") throw new ErreurCombat("Les PS des personnages joueurs sont sur leur fiche.");
        if (d.ps === null) {
          maj.ps = null;
        } else {
          const { actuels, max } = d.ps;
          if (!Number.isInteger(max) || max < 1 || max > 999 || !Number.isInteger(actuels) || actuels < 0 || actuels > max) {
            throw new ErreurCombat("PS : entre 0 et le maximum.");
          }
          maj.ps = { actuels, max };
        }
      }
      // PS d'un PNJ à 0 : son pion passe « mort » (et redevient normal si les PS remontent).
      if (x.pionId && x.ps && maj.ps) {
        const pionId = x.pionId;
        const [avant, apres] = [x.ps.actuels, maj.ps.actuels];
        queueMicrotask(() => etatSelonPs(io, partieId, { pionId }, avant, apres));
      }
      return { ...c, combattants: c.combattants.map((y) => (y.id === x.id ? maj : y)) };
    }, { mj: true }),
  );

  // --- Tirage de l'initiative

  socket.on(
    "mj:combat:tirer",
    agir((c) => {
      if (c.phase === "preparation" && c.combattants.some((x) => x.surprise)) {
        // Premier round avec surprise : les attaquants choisissent d'abord leur carte.
        return { ...c, phase: "surprise", choixSurprise: {}, cartes: [] };
      }
      if (c.phase === "surprise") {
        const attente = surpriseEnAttente(c);
        if (attente.length > 0) throw new ErreurCombat("Des attaquants doivent encore choisir leur carte.");
      }
      // Round suivant : seulement quand toutes les cartes ont été jouées (ou retournées par le MJ).
      const restante = carteCourante(c);
      if (c.phase === "round" && restante) {
        const qui = c.combattants.find((x) => x.id === restante.combattantId);
        throw new ErreurCombat(
          `Tout le monde n'a pas encore joué (carte ${restante.valeur}${qui?.type === "pnj" ? ` : ${qui.nom}` : ""}).`,
        );
      }
      // Vétéran : ceux qui gardent leur carte la conservent, contre 1 PV (personnage joueur).
      // Un joueur sans PV restant tire normalement.
      const morts = mortsDuCombat(partieId, c);
      const retenus = (c.gardes ?? []).filter((id) => {
        if (morts.has(id)) return false;
        const x = c.combattants.find((y) => y.id === id);
        if (!x || x.type !== "pj" || x.joueurId === null) return false;
        const fiche = lireFiche(partieId, x.joueurId);
        return possede(fiche, "veteran") && (fiche?.pvActuels ?? 0) >= 1;
      });
      const choisies = c.phase === "surprise" ? c.choixSurprise : c.phase === "round" ? cartesGardees(c, retenus) : {};
      const tire = tirerInitiative(c, hasard, choisies, morts);
      // Tirage réussi : le PV de chaque Vétéran est retiré de sa fiche.
      for (const id of Object.keys(c.phase === "round" ? choisies : {})) {
        const x = c.combattants.find((y) => y.id === id);
        const fiche = x?.type === "pj" && x.joueurId !== null ? lireFiche(partieId, x.joueurId) : undefined;
        if (!fiche) continue;
        const apres = { ...fiche, pvActuels: Math.max(0, fiche.pvActuels - 1) };
        enregistrerFiche(partieId, apres);
        diffuserFiche(io, partieId, apres);
      }
      // La surprise ne vaut que pour le premier round.
      return { ...tire, combattants: tire.combattants.map((x) => ({ ...x, surprise: false })) };
    }, { mj: true }),
  );

  // Vétéran : garder sa carte au prochain tirage (le joueur pour son personnage, ou le MJ).
  socket.on(
    "combat:garderCarte",
    agir((c, d: { combattantId: string; garder: boolean }) => {
      const x = verifierSien(c, String(d?.combattantId));
      const garder = d?.garder === true;
      if (garder) {
        // Seul un personnage joueur dont la fiche a la capacité Vétéran cochée.
        const fiche = x.type === "pj" && x.joueurId !== null ? lireFiche(partieId, x.joueurId) : undefined;
        if (!possede(fiche, "veteran")) throw new ErreurCombat("Seul un personnage avec la capacité Vétéran (cochée sur sa fiche) garde sa carte.");
        if (fiche!.pvActuels < 1) throw new ErreurCombat("Il faut 1 PV pour garder sa carte (Vétéran).");
      }
      return garderCarte(c, x.id, garder);
    }),
  );

  socket.on(
    "combat:choisirCarte",
    agir((c, d: { combattantId: string; valeur: number }) => {
      verifierSien(c, String(d?.combattantId));
      const choisi = choisirCarteSurprise(c, d.combattantId, Number(d.valeur));
      // Quand tous les attaquants ont choisi, le serveur distribue les autres cartes.
      if (surpriseEnAttente(choisi).length > 0) return choisi;
      const tire = tirerInitiative(choisi, hasard, choisi.choixSurprise, mortsDuCombat(partieId, choisi));
      return { ...tire, combattants: tire.combattants.map((x) => ({ ...x, surprise: false })) };
    }),
  );

  // --- Tours

  socket.on(
    "combat:terminerTour",
    agir((c) => {
      verifierSonTour(c);
      return retournerCarte(c, carteCourante(c)!.valeur);
    }),
  );

  socket.on(
    "combat:attendre",
    agir((c, d: { valeur: number }) => {
      verifierSonTour(c);
      return attendre(c, Number(d?.valeur));
    }),
  );

  socket.on(
    "combat:reaction",
    agir((c, d: { combattantId: string }) => {
      const x = verifierSien(c, String(d?.combattantId));
      return reagir(c, x.id);
    }),
  );

  socket.on(
    "combat:course",
    agir((c, d: { combattantId: string; course: boolean }) => {
      const x = verifierSien(c, String(d?.combattantId));
      const m = c.mouvements[x.id];
      if (c.phase !== "round" || !m) throw new ErreurCombat("Aucun round en cours.");
      return { ...c, mouvements: { ...c.mouvements, [x.id]: { ...m, course: d.course === true } } };
    }),
  );

  // Animation du tirage : le MJ montre une carte (ou toutes) chez tout le monde ; le combat ne change pas.
  socket.on(
    "mj:tirage:retourner",
    proteger(
      socket,
      (d: { valeur: number | null }): Reponse => {
        const valeur = d?.valeur ?? null;
        if (valeur !== null && !Number.isInteger(valeur)) return { ok: false, erreur: "Carte inconnue." };
        io.to(sallePartie(partieId)).emit("tirage:retourner", { valeur });
        return { ok: true };
      },
      { mj: true },
    ),
  );

  socket.on(
    "mj:tirage:partir",
    proteger(
      socket,
      (d: { lecture?: boolean }): Reponse => {
        io.to(sallePartie(partieId)).emit("tirage:partir", { lecture: d?.lecture === true });
        return { ok: true };
      },
      { mj: true },
    ),
  );

  // MJ : retourner ou remettre face visible n'importe quelle carte (monstre qui réagit, correction).
  socket.on(
    "mj:combat:retourner",
    agir((c, d: { valeur: number; jouee: boolean }) => retournerCarte(c, Number(d?.valeur), d?.jouee !== false), {
      mj: true,
    }),
  );
}
