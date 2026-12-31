// Scènes : création par le MJ, scène montrée à tous, pions (scènes immersives), grille,
// règle et pointeur. Les pions et la grille sont enregistrés ; la règle et le pointeur non.

import { DECORS_VIDES, lireDecors, type Decors } from "../shared/decors.ts";
import { lireObjets, type ObjetGrille } from "../shared/objets.ts";
import { randomBytes } from "node:crypto";
import {
  CASE_MAX,
  COULEUR_PNJ,
  COULEURS_PIONS,
  COULEURS_PJ,
  GRILLE_PAR_DEFAUT,
  NOM_PION_MAX,
  normaliserDecalage,
  TAILLE_CASE_MAX,
  TAILLE_CASE_MIN,
  type Case,
  ETATS_PION,
  lireMarqueurs,
  lireStatuts,
  type EtatPion,
  type Grille,
  type Pion,
  TAILLES_PION,
  type TaillePion,
  type Situation,
  type StatutLibre,
} from "../shared/carte.ts";
import { aDesPv, casesDuPnj, nomDuPionPnj, PLACER_MAX } from "../shared/pnj.ts";
import { diffuserPnjPartie, lirePnj, noterPnjDansPartie } from "./pnj.ts";
import type { Reponse } from "../shared/messages.ts";
import { casesDuRectangle,
  BROUILLARD_VIDE,
  CASES_PAR_ENVOI_MAX,
  CASES_REVELEES_MAX,
  ajouterTraits,
  modifierBrouillard,
  TRAITS_MAX,
  TRAITS_PAR_ENVOI_MAX,
  type TraitBrouillard,
  type Brouillard,
} from "../shared/brouillard.ts";
import { lireAffaiblissement, type Affaiblissement } from "../shared/affaibli.ts";
import { invisiblePourJoueurs, SCENE_NOM_MAX, vuePourJoueurs, type Scene, type TypeScene } from "../shared/scenes.ts";
import { base } from "./base.ts";
import {
  ajouterTrait,
  deplacerTrait,
  dernierTraitDe,
  dupliquerTraits,
  ErreurDessin,
  lireCouleur,
  lireIds,
  lireTrait,
  peutModifierTrait,
  type TraitDessin,
} from "../shared/dessin.ts";
import { estSonTour } from "../shared/combat.ts";
import { annulerDansCombat, diffuserCombat, lireCombat, noterDeplacement, renommerDansCombat } from "./combat.ts";
import { diffuserImages, GENRE_PORTRAIT } from "./images.ts";
import { personnagesVisibles, proprietaireDe } from "./personnages.ts";
import { salleJoueurs, salleMj, salleParticipant, sallePartie } from "./salles.ts";
import { nettoyerTexte, proteger as protegerAction, type Io, type SocketBrumeland } from "./socket.ts";


// ---------------------------------------------------------------------------
// Mémoire des déplacements, pour pouvoir les annuler (le temps de la séance)

interface DeplacementMemorise {
  pionId: string;
  de: Case;
  a: Case;
  /** Round de combat pendant lequel il a eu lieu (null : hors combat). */
  round: number | null;
}

const MEMOIRE_MAX = 20;
/** Par participant : ses derniers déplacements, du plus ancien au plus récent. */
const memoireDeplacements = new Map<number, DeplacementMemorise[]>();

function memoriser(participantId: number, d: DeplacementMemorise): void {
  const liste = [...(memoireDeplacements.get(participantId) ?? []), d].slice(-MEMOIRE_MAX);
  memoireDeplacements.set(participantId, liste);
}

// ---------------------------------------------------------------------------
// Lecture

interface LigneScene {
  id: string;
  nom: string;
  type: TypeScene;
  imageId: string;
  imageNom: string;
  grille: string | null;
  brouillard: string | null;
  dessins: string | null;
  objets: string | null;
  decors: string | null;
}

const SELECT_SCENE = `SELECT scene.id, scene.nom, scene.type, image.id AS imageId, image.nom AS imageNom,
  image.grille, scene.brouillard, scene.dessins, scene.objets, scene.decors FROM scene JOIN image ON image.id = scene.image_id`;

function lireDecorsJson(brut: string | null): Decors {
  if (!brut) return DECORS_VIDES;
  try {
    return lireDecors(JSON.parse(brut));
  } catch {
    return DECORS_VIDES;
  }
}

function lireObjetsJson(brut: string | null): ObjetGrille[] {
  if (!brut) return [];
  try {
    return lireObjets(JSON.parse(brut));
  } catch {
    return [];
  }
}

function lireBrouillard(brut: string | null): Brouillard {
  if (!brut) return { ...BROUILLARD_VIDE };
  try {
    return { ...BROUILLARD_VIDE, ...(JSON.parse(brut) as Partial<Brouillard>) };
  } catch {
    return { ...BROUILLARD_VIDE };
  }
}

function lireDessins(brut: string | null): TraitDessin[] {
  if (!brut) return [];
  try {
    const traits = JSON.parse(brut) as unknown;
    return Array.isArray(traits) ? (traits as TraitDessin[]) : [];
  } catch {
    return [];
  }
}

function lireGrille(brute: string | null): Grille {
  if (!brute) return { ...GRILLE_PAR_DEFAUT };
  try {
    return { ...GRILLE_PAR_DEFAUT, ...(JSON.parse(brute) as Partial<Grille>) };
  } catch {
    return { ...GRILLE_PAR_DEFAUT };
  }
}

/** Pions à montrer : ceux d'un personnage joueur caché gardent leur place dans la base, sans être envoyés. */
const VISIBLE = "(joueur_id IS NULL OR joueur_id IN (SELECT id FROM participant WHERE personnage_cache = 0))";

function pionsDe(sceneId: string): Pion[] {
  const lignes = base
    .prepare(
      `SELECT id, type, joueur_id AS joueurId, nom, couleur, taille, col, lig, etat, cache, image, marqueurs, statuts, affaibli,
              pnj_id AS pnjId, ps, ps_max AS psMax FROM pion
       WHERE scene_id = ? AND absent = 0 AND ${VISIBLE} ORDER BY type, rowid`,
    )
    .all(sceneId) as unknown as (Omit<Pion, "taille" | "cache" | "marqueurs" | "statuts" | "ps"> & {
    taille: number;
    cache: number;
    marqueurs: string | null;
    statuts: string | null;
    ps: number | null;
    psMax: number | null;
  })[];
  return lignes.map(({ ps, psMax, ...l }) => ({
    ...l,
    taille: l.taille as TaillePion,
    cache: l.cache === 1,
    marqueurs: lireMarqueurs(l.marqueurs ? JSON.parse(l.marqueurs) : []),
    statuts: lireStatuts(l.statuts ? JSON.parse(l.statuts) : []),
    ps: ps !== null && psMax !== null ? { actuels: ps, max: psMax } : null,
  }));
}

function versScene(l: LigneScene): Scene {
  return {
    id: l.id,
    nom: l.nom,
    type: l.type,
    image: { id: l.imageId, nom: l.imageNom },
    grille: lireGrille(l.grille),
    pions: l.type === "immersive" ? pionsDe(l.id) : [],
    brouillard: lireBrouillard(l.brouillard),
    dessins: lireDessins(l.dessins),
    objets: l.type === "immersive" ? lireObjetsJson(l.objets) : [],
    decors: l.type === "immersive" ? lireDecorsJson(l.decors) : DECORS_VIDES,
    pjAbsents:
      l.type === "immersive"
        ? (
            base.prepare(`SELECT joueur_id AS id FROM pion WHERE scene_id = ? AND absent = 1 AND joueur_id IS NOT NULL AND ${VISIBLE}`).all(l.id) as {
              id: number;
            }[]
          ).map((x) => x.id)
        : [],
  };
}

/**
 * Identifiants des pions que les joueurs ne voient pas (cachés, ou PNJ dans le brouillard de la
 * scène montrée) : leur nom et leur trace sont aussi masqués dans le combat.
 */
export function pionsInvisiblesPourJoueurs(partieId: number): Set<string> {
  const invisibles = new Set(
    (base.prepare("SELECT id FROM pion WHERE partie_id = ? AND cache = 1").all(partieId) as { id: string }[]).map((p) => p.id),
  );
  const active = sceneActive(partieId);
  if (active) for (const p of active.pions) if (invisiblePourJoueurs(p, active)) invisibles.add(p.id);
  return invisibles;
}

export function lireScene(partieId: number, id: string): Scene | undefined {
  const l = base.prepare(`${SELECT_SCENE} WHERE scene.partie_id = ? AND scene.id = ?`).get(partieId, id) as
    | LigneScene
    | undefined;
  return l && versScene(l);
}

export function toutesLesScenes(partieId: number): Scene[] {
  const lignes = base
    .prepare(`${SELECT_SCENE} WHERE scene.partie_id = ? ORDER BY scene.ordre, scene.cree_le DESC`)
    .all(partieId) as unknown as LigneScene[];
  return lignes.map(versScene);
}

export function sceneActive(partieId: number): Scene | null {
  const ligne = base.prepare("SELECT scene_active_id AS id FROM partie WHERE id = ?").get(partieId) as {
    id: string | null;
  };
  return (ligne.id && lireScene(partieId, ligne.id)) || null;
}

/**
 * Noms des scènes qui utilisent une image (pour empêcher de supprimer une image utilisée).
 * La bibliothèque est commune : les scènes de cette partie d'abord, puis celles des autres
 * parties, avec le nom de leur partie.
 */
export function scenesUtilisant(partieId: number, imageId: string): string[] {
  const lignes = base
    .prepare(
      `SELECT scene.nom, scene.partie_id AS partieId, partie.nom AS partie FROM scene
       JOIN partie ON partie.id = scene.partie_id
       WHERE scene.image_id = ? ORDER BY scene.partie_id <> ?, scene.partie_id, scene.cree_le`,
    )
    .all(imageId, partieId) as { nom: string; partieId: number; partie: string }[];
  return lignes.map((l) => (l.partieId === partieId ? l.nom : `${l.nom} (partie « ${l.partie} »)`));
}

// ---------------------------------------------------------------------------
// Pions des personnages joueurs

/** Case libre la plus proche d'un pion (trois cases au plus), sinon la première de la ligne du haut. */
function placeLibre(occupees: Set<string>, pres: Pion | undefined): Case {
  if (pres) {
    for (let r = 1; r <= 3; r++) {
      const autour = casesDuRectangle({ col: pres.col - r, lig: pres.lig - r }, { col: pres.col + r, lig: pres.lig + r });
      const libre = autour.find((c) => c.col >= 0 && c.lig >= 0 && !occupees.has(`${c.col},${c.lig}`));
      if (libre) return libre;
    }
  }
  let col = 0;
  while (occupees.has(`${col},0`)) col++;
  return { col, lig: 0 };
}

/**
 * Dans chaque scène immersive, chaque personnage joueur visible a son pion. Un nouveau pion se pose à
 * côté d'un autre personnage du même joueur, sinon sur la première ligne, dans une case libre.
 */
export function assurerPionsPj(partieId: number): void {
  const joueurs = personnagesVisibles(partieId);
  const scenes = base
    .prepare("SELECT id FROM scene WHERE partie_id = ? AND type = 'immersive'")
    .all(partieId) as { id: string }[];
  for (const scene of scenes) {
    const pions = pionsDe(scene.id);
    const occupees = new Set(pions.map((p) => `${p.col},${p.lig}`));
    // Un joueur retiré de la scène par le MJ (pion absent) n'y est pas remis.
    const dejaLa = new Set(
      (base.prepare("SELECT joueur_id AS id FROM pion WHERE scene_id = ? AND joueur_id IS NOT NULL").all(scene.id) as { id: number }[]).map(
        (x) => x.id,
      ),
    );
    joueurs.forEach((j, rang) => {
      if (dejaLa.has(j.id)) return;
      const { col, lig } = placeLibre(
        occupees,
        pions.find((p) => p.joueurId !== null && joueurs.some((x) => x.id === p.joueurId && x.joueurId === j.joueurId)),
      );
      occupees.add(`${col},${lig}`);
      base
        .prepare(
          // Le nouveau pion reprend les marqueurs du personnage (ils le suivent de scène en scène).
          `INSERT INTO pion (id, partie_id, scene_id, type, joueur_id, nom, couleur, taille, col, lig, marqueurs)
           VALUES (?, ?, ?, 'pj', ?, '', ?, 1, ?, ?,
                   (SELECT marqueurs FROM pion WHERE partie_id = ? AND joueur_id = ? AND marqueurs IS NOT NULL LIMIT 1))`,
        )
        .run(randomBytes(8).toString("hex"), partieId, scene.id, j.id, COULEURS_PJ[rang % COULEURS_PJ.length], col, lig, partieId, j.id);
    });
  }
}

// ---------------------------------------------------------------------------
// Diffusions

/**
 * Le MJ reçoit toutes les scènes (et sa bibliothèque, qui indique les scènes de chaque image) ;
 * tout le monde reçoit la scène montrée.
 */
export function diffuserScenes(io: Io, partieId: number): void {
  io.to(salleMj(partieId)).emit("scenes", toutesLesScenes(partieId));
  diffuserImages(io);
  // Les pions cachés ne quittent jamais le serveur pour les joueurs.
  const active = sceneActive(partieId);
  io.to(salleMj(partieId)).emit("scene", active);
  io.to(salleJoueurs(partieId)).emit("scene", vuePourJoueurs(active));
  io.to([salleMj(partieId), salleJoueurs(partieId)]).emit("situations", situations(partieId, active));
}

/** Marqueurs, à terre et statuts des personnages joueurs, pour leurs fiches (seulement ceux qui en ont). */
function situations(partieId: number, active: Scene | null): Record<number, Situation> {
  const liste: Record<number, Situation> = {};
  const de = (joueurId: number) => (liste[joueurId] ??= { marqueurs: [], aTerre: false, statuts: [] });
  const lignes = base
    .prepare(`SELECT joueur_id AS joueurId, marqueurs FROM pion WHERE partie_id = ? AND joueur_id IS NOT NULL AND marqueurs IS NOT NULL AND ${VISIBLE}`)
    .all(partieId) as { joueurId: number; marqueurs: string }[];
  for (const l of lignes) {
    const marqueurs = lireMarqueurs(JSON.parse(l.marqueurs));
    if (marqueurs.length > 0) de(l.joueurId).marqueurs = marqueurs;
  }
  for (const p of active?.pions ?? []) {
    if (p.joueurId === null || p.cache) continue;
    if (p.etat === "a-terre") de(p.joueurId).aTerre = true;
    if (p.statuts.length > 0) de(p.joueurId).statuts = p.statuts;
  }
  return liste;
}

export function envoyerScenes(socket: SocketBrumeland, partieId: number): void {
  const active = sceneActive(partieId);
  if (socket.data.participant.role === "mj") {
    socket.emit("scene", active);
    socket.emit("scenes", toutesLesScenes(partieId));
  } else {
    socket.emit("scene", vuePourJoueurs(active));
  }
  socket.emit("situations", situations(partieId, active));
}

/**
 * Les PS d'un combattant changent : à 0, son pion devient « à terre » (personnage joueur, dans
 * toutes les scènes) ou « mort » (PNJ, même à terre). Si ses PS remontent, le pion redevient normal.
 */
export function etatSelonPs(
  io: Io,
  partieId: number,
  cible: { joueurId: number } | { pionId: string },
  avant: number,
  apres: number,
): void {
  const tombe = avant > 0 && apres === 0;
  const releve = avant === 0 && apres > 0;
  if (!tombe && !releve) return;
  const etat = "joueurId" in cible ? "a-terre" : "mort";
  // Un PNJ à terre qui tombe à 0 PS meurt aussi ; s'il remonte, il revient debout.
  const [nouvel, anciens] = tombe ? [etat, etat === "mort" ? ["normal", "a-terre"] : ["normal"]] : ["normal", [etat]];
  const dans = anciens.map(() => "?").join(", ");
  const r =
    "joueurId" in cible
      ? base
          .prepare(`UPDATE pion SET etat = ? WHERE partie_id = ? AND joueur_id = ? AND etat IN (${dans})`)
          .run(nouvel, partieId, cible.joueurId, ...anciens)
      : base.prepare(`UPDATE pion SET etat = ? WHERE partie_id = ? AND id = ? AND etat IN (${dans})`).run(nouvel, partieId, cible.pionId, ...anciens);
  if (r.changes > 0) diffuserScenes(io, partieId);
}

/**
 * Effet d'une attaque spéciale posé par le MJ : à terre (un pion mort le reste) et marqueur
 * « Agrippé ». Un personnage joueur : tous ses pions (comme ses marqueurs). Ne diffuse pas.
 */
export function appliquerEffetManoeuvre(
  partieId: number,
  cible: { joueurId: number } | { pionId: string },
  effet: { aTerre: boolean; agrippe: boolean },
): void {
  const [ou, valeur] = "joueurId" in cible ? ["joueur_id = ?", cible.joueurId] : ["id = ?", cible.pionId];
  if (effet.aTerre) {
    base.prepare(`UPDATE pion SET etat = 'a-terre' WHERE partie_id = ? AND ${ou} AND etat = 'normal'`).run(partieId, valeur);
  }
  if (effet.agrippe) {
    const pions = base.prepare(`SELECT id, marqueurs FROM pion WHERE partie_id = ? AND ${ou}`).all(partieId, valeur) as {
      id: string;
      marqueurs: string | null;
    }[];
    for (const p of pions) {
      const marqueurs = lireMarqueurs(p.marqueurs ? JSON.parse(p.marqueurs) : []);
      if (!marqueurs.includes("agrippe")) {
        base.prepare("UPDATE pion SET marqueurs = ? WHERE id = ?").run(JSON.stringify(lireMarqueurs([...marqueurs, "agrippe"])), p.id);
      }
    }
  }
}

/** Pose ou retire un marqueur sur tous les pions d'un personnage joueur. Ne diffuse pas. */
export function marqueurPersonnage(partieId: number, joueurId: number, marqueur: string, actif: boolean): void {
  const pions = base.prepare("SELECT id, marqueurs FROM pion WHERE partie_id = ? AND joueur_id = ?").all(partieId, joueurId) as {
    id: string;
    marqueurs: string | null;
  }[];
  for (const p of pions) {
    const avant = lireMarqueurs(p.marqueurs ? JSON.parse(p.marqueurs) : []);
    const apres = actif ? lireMarqueurs([...avant, marqueur]) : avant.filter((m) => m !== marqueur);
    if (apres.length !== avant.length) base.prepare("UPDATE pion SET marqueurs = ? WHERE id = ?").run(JSON.stringify(apres), p.id);
  }
}

/** Appelé quand un joueur choisit son nom : son pion apparaît dans les scènes immersives. */
export function apresNouveauJoueur(io: Io, partieId: number): void {
  assurerPionsPj(partieId);
  diffuserScenes(io, partieId);
}

// ---------------------------------------------------------------------------
// Vérifications

const estEntier = (n: unknown, min: number, max: number): n is number =>
  Number.isInteger(n) && (n as number) >= min && (n as number) <= max;

export function lireCase(d: unknown): Case | null {
  const c = d as Case | null;
  return c && estEntier(c.col, 0, CASE_MAX) && estEntier(c.lig, 0, CASE_MAX) ? { col: c.col, lig: c.lig } : null;
}

const fini = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

const nettoyerNom = nettoyerTexte;

const typeValide = (t: unknown): t is TypeScene => t === "illustration" || t === "immersive";

function imageExiste(partieId: number, id: unknown): id is string {
  return typeof id === "string" && !!base.prepare("SELECT 1 FROM image WHERE id = ?").get(id);
}

// ---------------------------------------------------------------------------
// Commandes

export function brancherScenes(io: Io, socket: SocketBrumeland, partieId: number): void {
  const moi = () => socket.data.participant;
  const estMj = () => moi().role === "mj";

  /** Dit à cette personne (tous ses onglets) combien de déplacements elle peut annuler. */
  const signalerAnnulables = () =>
    io.to(salleParticipant(moi().id)).emit("carte:annulables", (memoireDeplacements.get(moi().id) ?? []).length);
  socket.emit("carte:annulables", (memoireDeplacements.get(moi().id) ?? []).length);

  const proteger = <D>(action: (d: D) => Reponse, reserveMj = false) => protegerAction(socket, action, { mj: reserveMj });
  /** Dessin : les refus des règles (trait trop long…) sont renvoyés tels quels. */
  const protegerDessin = <D>(action: (d: D) => Reponse) => protegerAction(socket, action, { attendues: [ErreurDessin] });

  socket.on(
    "mj:creerScene",
    proteger((d: { nom: string; type: TypeScene; imageId: string }) => {
      const nom = nettoyerNom(d?.nom);
      if (nom === "") return { ok: false, erreur: "Donne un nom à la scène." };
      if (nom.length > SCENE_NOM_MAX) return { ok: false, erreur: `${SCENE_NOM_MAX} caractères au plus.` };
      if (!typeValide(d.type)) return { ok: false, erreur: "Type de scène inconnu." };
      if (!imageExiste(partieId, d.imageId)) return { ok: false, erreur: "Choisis une image de la bibliothèque." };
      const id = randomBytes(16).toString("hex");
      base
        .prepare(
          `INSERT INTO scene (id, partie_id, nom, type, image_id, cree_le, ordre)
           VALUES (?, ?, ?, ?, ?, ?, (SELECT coalesce(min(ordre), 0) - 1 FROM scene WHERE partie_id = ?))`,
        )
        .run(id, partieId, nom, d.type, d.imageId, new Date().toISOString(), partieId); // en haut de la liste
      assurerPionsPj(partieId);
      diffuserScenes(io, partieId);
      return { ok: true, id };
    }, true),
  );

  socket.on(
    "mj:modifierScene",
    proteger((d: { id: string; nom?: string; type?: TypeScene; imageId?: string }) => {
      const scene = typeof d?.id === "string" ? lireScene(partieId, d.id) : undefined;
      if (!scene) return { ok: false, erreur: "Cette scène n'existe plus." };
      if (d.nom !== undefined) {
        const nom = nettoyerNom(d.nom);
        if (nom === "") return { ok: false, erreur: "Donne un nom à la scène." };
        if (nom.length > SCENE_NOM_MAX) return { ok: false, erreur: `${SCENE_NOM_MAX} caractères au plus.` };
        base.prepare("UPDATE scene SET nom = ? WHERE id = ?").run(nom, scene.id);
      }
      if (d.type !== undefined) {
        if (!typeValide(d.type)) return { ok: false, erreur: "Type de scène inconnu." };
        base.prepare("UPDATE scene SET type = ? WHERE id = ?").run(d.type, scene.id);
      }
      if (d.imageId !== undefined) {
        if (!imageExiste(partieId, d.imageId)) return { ok: false, erreur: "Choisis une image de la bibliothèque." };
        base.prepare("UPDATE scene SET image_id = ? WHERE id = ?").run(d.imageId, scene.id);
      }
      assurerPionsPj(partieId);
      diffuserScenes(io, partieId);
      return { ok: true };
    }, true),
  );

  // Nouvel ordre de la liste « Mes scènes » : tous les identifiants, du haut vers le bas.
  socket.on(
    "mj:ordonnerScenes",
    proteger((d: { ids: string[] }) => {
      const existantes = (
        base.prepare("SELECT id FROM scene WHERE partie_id = ?").all(partieId) as { id: string }[]
      ).map((s) => s.id);
      const ids = Array.isArray(d?.ids) ? d.ids : [];
      const memeListe =
        ids.length === existantes.length &&
        new Set(ids).size === ids.length &&
        ids.every((id) => existantes.includes(id));
      if (!memeListe) return { ok: false, erreur: "La liste des scènes a changé entre-temps : réessaie." };
      base.exec("BEGIN");
      try {
        const maj = base.prepare("UPDATE scene SET ordre = ? WHERE id = ?");
        ids.forEach((id, rang) => maj.run(rang, id));
        base.exec("COMMIT");
      } catch (erreur) {
        base.exec("ROLLBACK");
        throw erreur;
      }
      diffuserScenes(io, partieId);
      return { ok: true };
    }, true),
  );

  socket.on(
    "mj:supprimerScene",
    proteger((d: { id: string }) => {
      const scene = typeof d?.id === "string" ? lireScene(partieId, d.id) : undefined;
      if (!scene) return { ok: false, erreur: "Cette scène n'existe plus." };
      base.prepare("UPDATE partie SET scene_active_id = NULL WHERE id = ? AND scene_active_id = ?").run(partieId, scene.id);
      base.prepare("DELETE FROM scene WHERE id = ?").run(scene.id); // ses pions partent avec elle
      diffuserScenes(io, partieId);
      return { ok: true };
    }, true),
  );

  socket.on(
    "mj:montrerScene",
    proteger((d: { id: string | null }) => {
      if (d?.id !== null && !(typeof d?.id === "string" && lireScene(partieId, d.id))) {
        return { ok: false, erreur: "Cette scène n'existe plus." };
      }
      base.prepare("UPDATE partie SET scene_active_id = ? WHERE id = ?").run(d.id, partieId);
      diffuserScenes(io, partieId);
      return { ok: true };
    }, true),
  );

  // La grille appartient à l'image : toutes les scènes qui l'utilisent en profitent.
  socket.on(
    "mj:grille",
    proteger((d: { imageId: string; grille: Grille }) => {
      if (!imageExiste(partieId, d?.imageId)) return { ok: false, erreur: "Cette image n'existe plus." };
      const g = d.grille;
      if (!fini(g?.taille) || g.taille < TAILLE_CASE_MIN || g.taille > TAILLE_CASE_MAX) {
        return { ok: false, erreur: `Taille d'une case : de ${TAILLE_CASE_MIN} à ${TAILLE_CASE_MAX} pixels.` };
      }
      if (!fini(g.decalageX) || !fini(g.decalageY)) return { ok: false, erreur: "Décalage invalide." };
      const taille = Math.round(g.taille * 10) / 10;
      const grille: Grille = {
        taille,
        decalageX: Math.round(normaliserDecalage(g.decalageX, taille) * 10) / 10,
        decalageY: Math.round(normaliserDecalage(g.decalageY, taille) * 10) / 10,
        visible: g.visible !== false,
      };
      base.prepare("UPDATE image SET grille = ? WHERE id = ?").run(JSON.stringify(grille), d.imageId);
      diffuserScenes(io, partieId);
      return { ok: true };
    }, true),
  );

  socket.on(
    "mj:ajouterPion",
    proteger((d: { sceneId: string; nom: string; couleur: string; taille: number; col: number; lig: number; cache?: boolean }) => {
      const scene = typeof d?.sceneId === "string" ? lireScene(partieId, d.sceneId) : undefined;
      if (!scene) return { ok: false, erreur: "Cette scène n'existe plus." };
      if (scene.type !== "immersive") return { ok: false, erreur: "Les pions vont dans une scène immersive." };
      const nom = nettoyerNom(d.nom);
      if (nom === "") return { ok: false, erreur: "Donne un nom au pion." };
      if (nom.length > NOM_PION_MAX) return { ok: false, erreur: `${NOM_PION_MAX} caractères au plus.` };
      const couleur = COULEURS_PIONS.some((c) => c.id === d.couleur) ? d.couleur : COULEUR_PNJ;
      if (!TAILLES_PION.includes(d.taille as TaillePion)) return { ok: false, erreur: "Taille : de 1 à 4 cases de côté." };
      const position = lireCase(d) ?? { col: 0, lig: 0 };
      base
        .prepare(
          `INSERT INTO pion (id, partie_id, scene_id, type, joueur_id, nom, couleur, taille, col, lig, cache)
           VALUES (?, ?, ?, 'pnj', NULL, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          randomBytes(8).toString("hex"),
          partieId,
          scene.id,
          nom,
          couleur,
          d.taille,
          position.col,
          position.lig,
          d.cache === true ? 1 : 0,
        );
      diffuserScenes(io, partieId);
      return { ok: true };
    }, true),
  );

  // Pions d'un PNJ de la bibliothèque : nom (numéroté s'ils sont plusieurs), portrait, taille et
  // PS de sa fiche. Posés côte à côte à partir du centre de la vue du MJ.
  socket.on(
    "mj:pnj:placer",
    proteger((d: { sceneId: string; pnjId: string; nombre: number; cache?: boolean; col: number; lig: number }) => {
      const scene = typeof d?.sceneId === "string" ? lireScene(partieId, d.sceneId) : undefined;
      if (!scene) return { ok: false, erreur: "Cette scène n'existe plus." };
      if (scene.type !== "immersive") return { ok: false, erreur: "Les pions vont dans une scène immersive." };
      const fiche = lirePnj(d.pnjId);
      if (!fiche) return { ok: false, erreur: "Ce PNJ n'est plus dans la bibliothèque." };
      const nombre = Number(d.nombre ?? 1);
      if (!Number.isInteger(nombre) || nombre < 1 || nombre > PLACER_MAX) return { ok: false, erreur: `De 1 à ${PLACER_MAX} pions à la fois.` };
      const centre = lireCase(d) ?? { col: 0, lig: 0 };
      const taille = casesDuPnj(fiche);
      // Numéros : à la suite de ceux déjà posés dans la scène pour ce PNJ (un seul champion : pas de numéro).
      const deja = scene.pions.filter((p) => p.pnjId === fiche.id);
      const numeros = deja.map((p) => Number(/ (\d+)$/.exec(p.nom)?.[1] ?? 1));
      const premier = deja.length === 0 ? 1 : Math.max(...numeros) + 1;
      const numeroter = nombre > 1 || deja.length > 0 || !aDesPv(fiche.categorie);
      const parLigne = Math.max(1, Math.ceil(Math.sqrt(nombre)));
      const inserer = base.prepare(
        `INSERT INTO pion (id, partie_id, scene_id, type, joueur_id, nom, couleur, taille, col, lig, cache, image, pnj_id, ps, ps_max)
         VALUES (?, ?, ?, 'pnj', NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (let k = 0; k < nombre; k++) {
        const col = Math.min(CASE_MAX, centre.col + (k % parLigne) * taille);
        const lig = Math.min(CASE_MAX, centre.lig + Math.floor(k / parLigne) * taille);
        const nom = nomDuPionPnj(fiche.nom, numeroter ? premier + k : null);
        inserer.run(
          randomBytes(8).toString("hex"),
          partieId,
          scene.id,
          nom,
          COULEUR_PNJ,
          taille,
          col,
          lig,
          d.cache === true ? 1 : 0,
          fiche.image,
          fiche.id,
          fiche.ps,
          fiche.ps,
        );
      }
      if (noterPnjDansPartie(partieId, fiche.id)) diffuserPnjPartie(io, partieId);
      diffuserScenes(io, partieId);
      diffuserImages(io);
      return { ok: true };
    }, true),
  );

  // PS d'un pion de PNJ (bibliothèque) : à 0 il est mort, et redevient normal s'ils remontent.
  socket.on(
    "mj:pion:ps",
    proteger((d: { id: string; actuels: number }) => {
      const pion = base.prepare("SELECT ps, ps_max AS max FROM pion WHERE partie_id = ? AND id = ? AND type = 'pnj'").get(partieId, String(d?.id)) as
        | { ps: number | null; max: number | null }
        | undefined;
      if (!pion || pion.ps === null || pion.max === null) return { ok: false, erreur: "Ce pion n'a pas de PS suivis." };
      const actuels = Number(d.actuels);
      if (!Number.isInteger(actuels) || actuels < 0 || actuels > pion.max) return { ok: false, erreur: `PS : de 0 à ${pion.max}.` };
      base.prepare("UPDATE pion SET ps = ? WHERE id = ?").run(actuels, String(d.id));
      diffuserScenes(io, partieId);
      etatSelonPs(io, partieId, { pionId: String(d.id) }, pion.ps, actuels);
      return { ok: true };
    }, true),
  );

  // État d'un pion (mort / à terre) et pion caché : réservé au MJ.
  socket.on(
    "mj:modifierPion",
    proteger((d: { id: string; nom?: string; etat?: EtatPion; cache?: boolean; image?: string | null; marqueurs?: string[]; statuts?: StatutLibre[]; affaibli?: Affaiblissement | null }) => {
      const pion = base
        .prepare("SELECT type, cache, scene_id AS sceneId, joueur_id AS joueurId FROM pion WHERE partie_id = ? AND id = ?")
        .get(partieId, String(d?.id)) as { type: "pj" | "pnj"; cache: number; sceneId: string; joueurId: number | null } | undefined;
      if (!pion) return { ok: false, erreur: "Ce pion n'existe plus." };
      let renommeEnCombat = false;
      if (d.nom !== undefined) {
        if (pion.type !== "pnj") return { ok: false, erreur: "Un personnage joueur prend le nom de sa fiche." };
        const nom = nettoyerNom(d.nom);
        if (nom === "") return { ok: false, erreur: "Donne un nom au pion." };
        if (nom.length > NOM_PION_MAX) return { ok: false, erreur: `${NOM_PION_MAX} caractères au plus.` };
        base.prepare("UPDATE pion SET nom = ? WHERE id = ?").run(nom, String(d.id));
        renommeEnCombat = renommerDansCombat(partieId, String(d.id), nom);
      }
      if (d.etat !== undefined) {
        if (!ETATS_PION[pion.type].includes(d.etat)) {
          return {
            ok: false,
            erreur: pion.type === "pj" ? "Un personnage joueur peut être « à terre », pas « mort »." : "Un PNJ peut être « mort », pas « à terre ».",
          };
        }
        base.prepare("UPDATE pion SET etat = ? WHERE id = ?").run(d.etat, String(d.id));
      }
      if (d.cache !== undefined) {
        if (pion.type !== "pnj") return { ok: false, erreur: "Seuls les pions de PNJ et de monstres peuvent être cachés." };
        base.prepare("UPDATE pion SET cache = ? WHERE id = ?").run(d.cache === true ? 1 : 0, String(d.id));
      }
      if (d.image !== undefined) {
        if (pion.type !== "pnj") return { ok: false, erreur: "Un personnage joueur prend l'image (avatar) de sa fiche." };
        if (d.image !== null && !base.prepare("SELECT 1 FROM image WHERE id = ? AND avatar = ?").get(String(d.image), GENRE_PORTRAIT)) {
          return { ok: false, erreur: "Ce portrait n'existe plus." };
        }
        base.prepare("UPDATE pion SET image = ? WHERE id = ?").run(d.image === null ? null : String(d.image), String(d.id));
        diffuserImages(io); // nombre de pions par portrait
      }
      if (d.marqueurs !== undefined) {
        const marqueurs = JSON.stringify(lireMarqueurs(d.marqueurs));
        // Un personnage joueur garde ses marqueurs dans toutes les scènes (tous ses pions).
        if (pion.type === "pj" && pion.joueurId !== null) {
          base.prepare("UPDATE pion SET marqueurs = ? WHERE partie_id = ? AND joueur_id = ?").run(marqueurs, partieId, pion.joueurId);
        } else {
          base.prepare("UPDATE pion SET marqueurs = ? WHERE id = ?").run(marqueurs, String(d.id));
        }
      }
      if (d.affaibli !== undefined) {
        if (pion.type !== "pnj") return { ok: false, erreur: "Seuls les dégâts d'un PNJ se règlent ainsi." };
        base.prepare("UPDATE pion SET affaibli = ? WHERE id = ?").run(lireAffaiblissement(d.affaibli), String(d.id));
      }
      if (d.statuts !== undefined) {
        // Un statut libre reste dans sa scène, même sur le pion d'un personnage joueur.
        base.prepare("UPDATE pion SET statuts = ? WHERE id = ?").run(JSON.stringify(lireStatuts(d.statuts)), String(d.id));
      }
      diffuserScenes(io, partieId);
      if (d.cache !== undefined || renommeEnCombat) diffuserCombat(io, partieId); // nom « ??? » ou révélé dans l'ordre du combat
      // Pion caché qui devient visible : tout le monde joue l'animation de révélation.
      if (pion.cache === 1 && d.cache === false) {
        io.to(sallePartie(partieId)).emit("carte:revelation", { sceneId: pion.sceneId, pionId: String(d.id) });
      }
      return { ok: true };
    }, true),
  );

  // Retirer un joueur d'une scène, ou l'y remettre (son pion revient où il était).
  socket.on(
    "mj:presenceJoueur",
    proteger((d: { sceneId: string; joueurId: number; present: boolean }) => {
      const r = base
        .prepare("UPDATE pion SET absent = ? WHERE partie_id = ? AND scene_id = ? AND joueur_id = ? AND type = 'pj'")
        .run(d?.present === true ? 0 : 1, partieId, String(d?.sceneId), Number(d?.joueurId));
      if (r.changes === 0) return { ok: false, erreur: "Ce joueur n'a pas de pion dans cette scène." };
      diffuserScenes(io, partieId);
      return { ok: true };
    }, true),
  );

  socket.on(
    "mj:retirerPion",
    proteger((d: { id: string }) => {
      const r = base
        .prepare("DELETE FROM pion WHERE partie_id = ? AND id = ? AND type = 'pnj'")
        .run(partieId, String(d?.id));
      if (r.changes === 0) {
        return { ok: false, erreur: "Ce pion n'existe plus (les pions de personnages joueurs restent)." };
      }
      diffuserScenes(io, partieId);
      return { ok: true };
    }, true),
  );

  socket.on(
    "carte:deplacerPion",
    proteger((d: { id: string; col: number; lig: number }) => {
      const pion = base
        .prepare("SELECT scene_id AS sceneId, joueur_id AS joueurId, col, lig FROM pion WHERE partie_id = ? AND id = ? AND absent = 0 AND " + VISIBLE)
        .get(partieId, String(d?.id)) as { sceneId: string; joueurId: number | null; col: number; lig: number } | undefined;
      if (!pion) return { ok: false, erreur: "Ce pion n'existe plus." };
      if (!estMj()) {
        // Un joueur ne déplace que son propre pion, et seulement dans la scène montrée.
        if (pion.joueurId === null || proprietaireDe(pion.joueurId) !== moi().id) {
          return { ok: false, erreur: "Tu ne peux déplacer que le pion de ton personnage." };
        }
        if (sceneActive(partieId)?.id !== pion.sceneId) {
          return { ok: false, erreur: "Cette scène n'est plus montrée." };
        }
      }
      const position = lireCase(d);
      if (!position) return { ok: false, erreur: "Case invalide." };
      base.prepare("UPDATE pion SET col = ?, lig = ? WHERE id = ?").run(position.col, position.lig, String(d.id));
      diffuserScenes(io, partieId);
      // En combat (scène montrée) : le chemin du pion est tracé. Les mètres comptent pour le
      // round du joueur s'il a bougé son propre pion, ou si le MJ le bouge pendant son tour (il
      // joue à sa place) ; pas les corrections du MJ pendant le tour d'un autre (repoussement…).
      let round: number | null = null;
      if (sceneActive(partieId)?.id === pion.sceneId) {
        const parLeJoueur = !estMj();
        const mjPourLeJoueur = estMj() && pion.joueurId !== null && estSonTour(lireCombat(partieId), pion.joueurId);
        round = noterDeplacement(io, partieId, {
          pionId: String(d.id),
          de: { col: pion.col, lig: pion.lig },
          a: position,
          joueurQuiBouge: parLeJoueur || mjPourLeJoueur ? pion.joueurId : null,
        });
      }
      if (pion.col !== position.col || pion.lig !== position.lig) {
        memoriser(moi().id, { pionId: String(d.id), de: { col: pion.col, lig: pion.lig }, a: position, round });
        signalerAnnulables();
      }
      return { ok: true };
    }),
  );

  // --- Brouillard de guerre (MJ)

  function ecrireBrouillard(sceneId: string, b: Brouillard): void {
    base.prepare("UPDATE scene SET brouillard = ? WHERE id = ?").run(JSON.stringify(b), sceneId);
    diffuserScenes(io, partieId);
    diffuserCombat(io, partieId); // un PNJ qui sort du brouillard retrouve son nom dans le combat
  }

  socket.on(
    "mj:brouillard:activer",
    proteger((d: { sceneId: string; actif: boolean }) => {
      const scene = typeof d?.sceneId === "string" ? lireScene(partieId, d.sceneId) : undefined;
      if (!scene) return { ok: false, erreur: "Cette scène n'existe plus." };
      ecrireBrouillard(scene.id, { ...scene.brouillard, actif: d.actif === true });
      return { ok: true };
    }, true),
  );

  socket.on(
    "mj:brouillard:modifier",
    proteger((d: { sceneId: string; cases: Case[]; reveler: boolean }) => {
      const scene = typeof d?.sceneId === "string" ? lireScene(partieId, d.sceneId) : undefined;
      if (!scene) return { ok: false, erreur: "Cette scène n'existe plus." };
      if (!Array.isArray(d.cases) || d.cases.length > CASES_PAR_ENVOI_MAX) {
        return { ok: false, erreur: "Trop de cases d'un coup." };
      }
      const cases = d.cases.map(lireCase).filter((c): c is Case => c !== null);
      const reveles = modifierBrouillard(scene.brouillard.reveles, cases, d.reveler === true);
      if (reveles.length > CASES_REVELEES_MAX) return { ok: false, erreur: "Trop de cases révélées." };
      ecrireBrouillard(scene.id, { ...scene.brouillard, reveles });
      return { ok: true };
    }, true),
  );

  // Tout recouvrir : plus aucune case révélée, plus aucun coup de pinceau.
  socket.on(
    "mj:brouillard:toutCacher",
    proteger((d: { sceneId: string }) => {
      const scene = typeof d?.sceneId === "string" ? lireScene(partieId, d.sceneId) : undefined;
      if (!scene) return { ok: false, erreur: "Cette scène n'existe plus." };
      ecrireBrouillard(scene.id, { ...scene.brouillard, reveles: [], traits: [] });
      return { ok: true };
    }, true),
  );

  // Illustration : coups de pinceau rond (révéler ou recouvrir), en pixels de l'image.
  socket.on(
    "mj:brouillard:peindre",
    proteger((d: { sceneId: string; traits: TraitBrouillard[] }) => {
      const scene = typeof d?.sceneId === "string" ? lireScene(partieId, d.sceneId) : undefined;
      if (!scene) return { ok: false, erreur: "Cette scène n'existe plus." };
      if (!Array.isArray(d.traits) || d.traits.length > TRAITS_PAR_ENVOI_MAX) {
        return { ok: false, erreur: "Trop de coups de pinceau d'un coup." };
      }
      const valides: TraitBrouillard[] = [];
      for (const t of d.traits as unknown[]) {
        const x = t as Record<string, unknown>;
        if (x?.tout === true) valides.push({ tout: true, reveler: x.reveler === true });
        else if (fini(x?.x) && fini(x?.y) && fini(x?.r) && (x.r as number) > 0 && (x.r as number) < 100_000) {
          const arrondi = (n: number) => Math.round(n * 10) / 10;
          valides.push({ x: arrondi(x.x as number), y: arrondi(x.y as number), r: arrondi(x.r as number), reveler: x.reveler === true });
        }
      }
      const traits = ajouterTraits(scene.brouillard.traits, valides);
      if (traits.length > TRAITS_MAX) {
        return { ok: false, erreur: "Brouillard trop détaillé : utilise « Tout révéler » ou « Tout recouvrir » pour repartir." };
      }
      ecrireBrouillard(scene.id, { ...scene.brouillard, traits });
      return { ok: true };
    }, true),
  );

  // --- Dessin à main levée : chacun sur la scène montrée (le MJ partout), chacun ses traits.

  /** Scène sur laquelle on peut dessiner, ou message d'erreur. */
  function sceneDessin(sceneId: unknown): Scene | string {
    if (!peutAgirSur(sceneId)) return "Cette scène n'est plus montrée.";
    if (moi().role === "joueur" && moi().nom === null) return "Choisis d'abord ton nom.";
    return lireScene(partieId, sceneId as string) ?? "Cette scène n'existe plus.";
  }

  function ecrireDessins(sceneId: string, traits: TraitDessin[]): void {
    base.prepare("UPDATE scene SET dessins = ? WHERE id = ?").run(JSON.stringify(traits), sceneId);
    diffuserScenes(io, partieId);
  }

  /** Traits existants qu'on a le droit de modifier (sélection), ou message d'erreur. */
  function traitsAModifier(scene: Scene, brut: unknown): string[] | string {
    const ids = lireIds(brut);
    for (const id of ids) {
      const t = scene.dessins.find((x) => x.id === id);
      if (!t) return "Ce dessin n'existe plus.";
      if (!peutModifierTrait(t, moi())) return "Tu ne peux modifier que tes propres dessins.";
    }
    return ids;
  }

  socket.on(
    "dessin:ajouter",
    protegerDessin((d: { sceneId: string; trait: unknown }) => {
      const scene = sceneDessin(d?.sceneId);
      if (typeof scene === "string") return { ok: false, erreur: scene };
      const trait: TraitDessin = { ...lireTrait(d.trait), id: randomBytes(8).toString("hex"), auteurId: moi().id };
      ecrireDessins(scene.id, ajouterTrait(scene.dessins, trait));
      return { ok: true };
    }),
  );

  socket.on(
    "dessin:deplacer",
    protegerDessin((d: { sceneId: string; ids: string[]; dx: number; dy: number }) => {
      const scene = sceneDessin(d?.sceneId);
      if (typeof scene === "string") return { ok: false, erreur: scene };
      const ids = traitsAModifier(scene, d.ids);
      if (typeof ids === "string") return { ok: false, erreur: ids };
      ecrireDessins(scene.id, scene.dessins.map((x) => (ids.includes(x.id) ? deplacerTrait(x, d.dx, d.dy) : x)));
      return { ok: true };
    }),
  );

  // Dupliquer : copies décalées, qui appartiennent à celui qui duplique ; renvoie leurs identifiants.
  socket.on(
    "dessin:dupliquer",
    protegerDessin((d: { sceneId: string; ids: string[]; dx: number; dy: number }) => {
      const scene = sceneDessin(d?.sceneId);
      if (typeof scene === "string") return { ok: false, erreur: scene };
      const ids = traitsAModifier(scene, d.ids);
      if (typeof ids === "string") return { ok: false, erreur: ids };
      const r = dupliquerTraits(scene.dessins, ids, d.dx, d.dy, moi().id, () => randomBytes(8).toString("hex"));
      ecrireDessins(scene.id, r.traits);
      return { ok: true, ids: r.copies.map((t) => t.id) };
    }),
  );

  socket.on(
    "dessin:couleur",
    protegerDessin((d: { sceneId: string; ids: string[]; couleur: string }) => {
      const scene = sceneDessin(d?.sceneId);
      if (typeof scene === "string") return { ok: false, erreur: scene };
      const ids = traitsAModifier(scene, d.ids);
      if (typeof ids === "string") return { ok: false, erreur: ids };
      const couleur = lireCouleur(d.couleur);
      ecrireDessins(scene.id, scene.dessins.map((x) => (ids.includes(x.id) ? { ...x, couleur } : x)));
      return { ok: true };
    }),
  );

  socket.on(
    "dessin:effacer",
    protegerDessin((d: { sceneId: string; ids: string[] }) => {
      const scene = sceneDessin(d?.sceneId);
      if (typeof scene === "string") return { ok: false, erreur: scene };
      const ids = traitsAModifier(scene, d.ids);
      if (typeof ids === "string") return { ok: false, erreur: ids };
      ecrireDessins(scene.id, scene.dessins.filter((x) => !ids.includes(x.id)));
      return { ok: true };
    }),
  );

  // Annuler : efface mon dernier trait sur cette scène.
  socket.on(
    "dessin:annuler",
    protegerDessin((d: { sceneId: string }) => {
      const scene = sceneDessin(d?.sceneId);
      if (typeof scene === "string") return { ok: false, erreur: scene };
      const t = dernierTraitDe(scene.dessins, moi().id);
      if (!t) return { ok: false, erreur: "Aucun dessin à annuler." };
      ecrireDessins(scene.id, scene.dessins.filter((x) => x.id !== t.id));
      return { ok: true };
    }),
  );

  socket.on(
    "mj:dessin:toutEffacer",
    proteger((d: { sceneId: string }) => {
      const scene = typeof d?.sceneId === "string" ? lireScene(partieId, d.sceneId) : undefined;
      if (!scene) return { ok: false, erreur: "Cette scène n'existe plus." };
      ecrireDessins(scene.id, []);
      return { ok: true };
    }, true),
  );

  // Annuler son dernier déplacement (puis le précédent…) : le pion revient à sa case précédente ;
  // en combat, la trace raccourcit et les mètres sont rendus.
  socket.on(
    "carte:annulerDeplacement",
    proteger(() => {
      const liste = memoireDeplacements.get(moi().id) ?? [];
      const dernier = liste.at(-1);
      if (!dernier) return { ok: false, erreur: "Aucun déplacement à annuler." };
      // Quoi qu'il arrive, ce déplacement sort de la mémoire (pour ne pas bloquer les suivants).
      memoireDeplacements.set(moi().id, liste.slice(0, -1));
      signalerAnnulables();
      const pion = base
        .prepare("SELECT scene_id AS sceneId, joueur_id AS joueurId, col, lig FROM pion WHERE partie_id = ? AND id = ?")
        .get(partieId, dernier.pionId) as { sceneId: string; joueurId: number | null; col: number; lig: number } | undefined;
      if (!pion) return { ok: false, erreur: "Ce pion n'existe plus." };
      if (pion.col !== dernier.a.col || pion.lig !== dernier.a.lig) {
        return { ok: false, erreur: "Ce pion a été déplacé depuis : annulation impossible." };
      }
      if (!estMj() && sceneActive(partieId)?.id !== pion.sceneId) {
        return { ok: false, erreur: "Cette scène n'est plus montrée." };
      }
      if (dernier.round !== null) {
        const refus = annulerDansCombat(io, partieId, {
          pionId: dernier.pionId,
          a: dernier.a,
          round: dernier.round,
          joueurId: pion.joueurId,
        });
        if (refus) return { ok: false, erreur: refus };
      }
      base.prepare("UPDATE pion SET col = ?, lig = ? WHERE id = ?").run(dernier.de.col, dernier.de.lig, dernier.pionId);
      diffuserScenes(io, partieId);
      return { ok: true };
    }),
  );

  // Règle et pointeur : transmis aux autres avec la scène concernée (chacun n'affiche que ceux
  // de la scène qu'il regarde). Un joueur ne les utilise que dans la scène montrée.
  const peutAgirSur = (sceneId: unknown) =>
    typeof sceneId === "string" && (estMj() || sceneActive(partieId)?.id === sceneId);

  socket.on("carte:regle", (d) => {
    if (!peutAgirSur(d?.sceneId)) return;
    const de = lireCase(d.mesure?.de);
    const a = lireCase(d.mesure?.a);
    socket.to(sallePartie(partieId)).emit("carte:regle", {
      sceneId: d.sceneId,
      auteurId: moi().id,
      auteur: moi().nom ?? "Meneur de jeu",
      mesure: de && a ? { de, a } : null,
    });
  });

  socket.on("carte:pointeur", (d) => {
    if (!peutAgirSur(d?.sceneId) || !fini(d.x) || !fini(d.y)) return;
    socket.to(sallePartie(partieId)).emit("carte:pointeur", {
      sceneId: d.sceneId,
      auteurId: moi().id,
      auteur: moi().nom ?? "Meneur de jeu",
      x: d.x,
      y: d.y,
    });
  });
}
