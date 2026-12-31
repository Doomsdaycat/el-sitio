// Journal des jets de dés, enregistré dans la base.

import { idCombat, jetDuCombat } from "../shared/combat.ts";
import { base } from "./base.ts";
import { nomSurFiche } from "./personnages.ts";
// (Import croisé avec combat.ts : la fonction ne sert qu'après le chargement.)
import { lireCombat } from "./combat.ts";
import type { EntreeJournal, IdEtat, Resultat } from "../shared/jets.ts";
import type { Role } from "../shared/messages.ts";
import type { Destinataire } from "../shared/presentations.ts";

/** Nombre de jets envoyés à l'arrivée sur la page. */
export const TAILLE_JOURNAL = 100;

interface LigneJet {
  id: number;
  auteurId: number;
  auteurNom: string;
  auteurRole: Role;
  creeLe: string;
  libelle: string | null;
  secret: number;
  revele: number;
  resultat: string;
  forceDe: number | null;
  etat: IdEtat | null;
  dejaForce: number;
  pourId: number | null;
  pourNom: string | null;
  opposeA: number | null;
  ouverte: number;
  combat: string | null;
}

const COLONNES = `id, auteur_id AS auteurId, auteur_nom AS auteurNom, auteur_role AS auteurRole,
  cree_le AS creeLe, libelle, secret, revele, resultat, force_de AS forceDe, etat,
  deja_force AS dejaForce, pour_id AS pourId, pour_nom AS pourNom,
  oppose_a AS opposeA, ouverte, combat`;

/** Entrée complète, telle que le MJ la voit. */
function versEntree(ligne: LigneJet): EntreeJournal {
  return {
    id: ligne.id,
    auteurId: ligne.auteurId,
    auteurNom: ligne.auteurNom,
    auteurRole: ligne.auteurRole,
    creeLe: ligne.creeLe,
    libelle: ligne.libelle,
    pourId: ligne.pourId,
    pourNom: ligne.pourNom,
    secret: ligne.secret === 1,
    revele: ligne.revele === 1,
    resultat: JSON.parse(ligne.resultat) as Resultat,
    forceDe: ligne.forceDe,
    etat: ligne.etat,
    dejaForce: ligne.dejaForce === 1,
    opposeA: ligne.opposeA,
    ouverte: ligne.ouverte === 1,
    combat: ligne.combat,
  };
}

/** Les joueurs ne savent pas qu'un PNJ est affaibli (réglage du MJ). */
function sansAffaibli(entree: EntreeJournal): EntreeJournal {
  const r = entree.resultat;
  if (r?.type === "table" && r.affaibli) return { ...entree, resultat: { ...r, affaibli: undefined } };
  if (r?.type === "competence" && r.arme?.affaibli) return { ...entree, resultat: { ...r, arme: { ...r.arme, affaibli: undefined } } };
  return entree;
}

/** Version vue par un joueur : un jet secret non révélé ne montre ni libellé ni résultat. */
export function vuePourJoueur(entree: EntreeJournal): EntreeJournal {
  if (!entree.secret || entree.revele) return sansAffaibli(entree);
  const r = entree.resultat;
  const indice =
    r?.type === "fortune"
      ? `Arme de fortune : ${r.titre}`
      : r?.type === "tresor" && r.coffre
        ? "Le coffre s'ouvre…"
        : r?.type === "table" && r.choisie
          ? "Le MJ choisit une action en secret…"
          : undefined;
  return { ...entree, libelle: null, resultat: null, ...(indice ? { indice } : {}) };
}

/** Joueurs à qui cette ligne est réservée (présentation montrée à quelques-uns), ou null : tout le monde. */
export function destinatairesDe(entree: EntreeJournal): Destinataire[] | null {
  return (entree.resultat?.type === "presentation" && entree.resultat.destinataires) || null;
}

export interface NouveauJet {
  partieId: number;
  auteurId: number;
  auteurNom: string;
  auteurRole: Role;
  libelle: string | null;
  secret: boolean;
  resultat: Resultat;
  forceDe?: number;
  etat?: IdEtat;
  pourId?: number | null;
  pourNom?: string | null;
  opposeA?: number | null;
  ouverte?: boolean;
}

/** Combat en cours auquel ce jet appartient ; une relance ou une réponse suit le jet d'origine. */
function combatDuJet(jet: NouveauJet): string | null {
  const c = lireCombat(jet.partieId);
  if (!c) return null;
  const id = idCombat(c);
  for (const origine of [jet.forceDe, jet.opposeA]) {
    if (origine && trouverJet(jet.partieId, origine)?.combat === id) return id;
  }
  const r = jet.resultat;
  const joueurId = jet.pourId ?? (jet.auteurRole === "joueur" ? jet.auteurId : null);
  const pionId = r.type === "competence" ? (r.pionId ?? null) : null;
  return jetDuCombat(c, { type: r.type === "competence" && r.voyage ? "voyage" : r.type, joueurId, pionId }) ? id : null;
}

export function enregistrerJet(jet: NouveauJet): EntreeJournal {
  // Le nom du personnage est écrit avec le jet : il reste au journal même si ce personnage est
  // caché ou supprimé ensuite.
  const auteurNom = (jet.auteurRole === "joueur" && nomSurFiche(jet.auteurId)) || jet.auteurNom;
  const pourNom = jet.pourId ? (nomSurFiche(jet.pourId) ?? jet.pourNom ?? null) : (jet.pourNom ?? null);
  const ligne = base
    .prepare(
      `INSERT INTO jet (partie_id, auteur_id, auteur_nom, auteur_role, cree_le, libelle, secret,
         resultat, force_de, etat, pour_id, pour_nom, oppose_a, ouverte, combat)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING ${COLONNES}`,
    )
    .get(
      jet.partieId,
      jet.auteurId,
      auteurNom,
      jet.auteurRole,
      new Date().toISOString(),
      jet.libelle,
      jet.secret ? 1 : 0,
      JSON.stringify(jet.resultat),
      jet.forceDe ?? null,
      jet.etat ?? null,
      jet.pourId ?? null,
      pourNom,
      jet.opposeA ?? null,
      jet.ouverte ? 1 : 0,
      combatDuJet(jet),
    ) as unknown as LigneJet;
  return versEntree(ligne);
}

export function trouverJet(partieId: number, id: number): EntreeJournal | undefined {
  const ligne = base
    .prepare(`SELECT ${COLONNES} FROM jet WHERE partie_id = ? AND id = ?`)
    .get(partieId, id) as unknown as LigneJet | undefined;
  return ligne && versEntree(ligne);
}

/** Le jet qui s'oppose au jet d'origine `id`, s'il existe. */
export function opposantDe(partieId: number, id: number): EntreeJournal | undefined {
  const ligne = base
    .prepare(`SELECT ${COLONNES} FROM jet WHERE partie_id = ? AND oppose_a = ?`)
    .get(partieId, id) as unknown as LigneJet | undefined;
  return ligne && versEntree(ligne);
}

/** Le dernier essai d'un jet : sa nouvelle tentative (chance forcée) s'il y en a une, sinon lui-même. */
export function dernierEssaiDe(partieId: number, id: number): EntreeJournal | undefined {
  const ligne = base
    .prepare(`SELECT ${COLONNES} FROM jet WHERE partie_id = ? AND force_de = ? ORDER BY id DESC LIMIT 1`)
    .get(partieId, id) as unknown as LigneJet | undefined;
  return ligne ? versEntree(ligne) : trouverJet(partieId, id);
}

/** Les derniers jets, du plus ancien au plus récent. */
export function derniersJets(partieId: number, limite = TAILLE_JOURNAL): EntreeJournal[] {
  const lignes = base
    .prepare(`SELECT ${COLONNES} FROM jet WHERE partie_id = ? ORDER BY id DESC LIMIT ?`)
    .all(partieId, limite) as unknown as LigneJet[];
  return lignes.reverse().map(versEntree);
}

/**
 * Marque un jet comme « chance déjà forcée ». Renvoie false si c'était déjà fait :
 * cela empêche deux clics rapides de produire deux nouvelles tentatives.
 */
export function marquerForce(partieId: number, id: number): boolean {
  const r = base
    .prepare("UPDATE jet SET deja_force = 1 WHERE partie_id = ? AND id = ? AND deja_force = 0")
    .run(partieId, id);
  return r.changes > 0;
}

/** Remplace le résultat d'un jet (par exemple : dégâts lancés). */
export function majResultat(partieId: number, id: number, resultat: Resultat): void {
  base.prepare("UPDATE jet SET resultat = ? WHERE partie_id = ? AND id = ?").run(JSON.stringify(resultat), partieId, id);
}

export function revelerJet(partieId: number, id: number): boolean {
  const r = base
    .prepare("UPDATE jet SET revele = 1 WHERE partie_id = ? AND id = ? AND secret = 1 AND revele = 0")
    .run(partieId, id);
  return r.changes > 0;
}

/**
 * Supprime une ligne du journal et ce qui en dépend (relances après une chance forcée, réponses
 * d'une opposition, et ainsi de suite). Renvoie les identifiants supprimés (vide : rien trouvé).
 */
export function supprimerJet(partieId: number, id: number): number[] {
  if (!trouverJet(partieId, id)) return [];
  const ids = [id];
  for (let i = 0; i < ids.length; i++) {
    const enfants = base
      .prepare("SELECT id FROM jet WHERE partie_id = ? AND (force_de = ? OR oppose_a = ?)")
      .all(partieId, ids[i], ids[i]) as { id: number }[];
    for (const e of enfants) if (!ids.includes(e.id)) ids.push(e.id);
  }
  const effacer = base.prepare("DELETE FROM jet WHERE partie_id = ? AND id = ?");
  for (const x of [...ids].reverse()) effacer.run(partieId, x);
  return ids;
}

export function viderJournal(partieId: number): void {
  base.prepare("DELETE FROM jet WHERE partie_id = ?").run(partieId);
}
