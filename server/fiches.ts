// Fiches de personnage enregistrées dans la base (une par personnage).

import { base } from "./base.ts";
import { personnagesVisibles } from "./personnages.ts";
import { ficheVide, minusculesDuTexte, objetsDuTexte, ONGLETS_FICHE, type Fiche, type GenreProtection, type Objet, type Protection } from "../shared/fiche.ts";

/**
 * Complète une fiche lue en base avec les valeurs par défaut :
 * une fiche enregistrée par une version plus ancienne reste lisible.
 */
type FicheBrute = Omit<Partial<Fiche>, "minuscules"> & { minuscules?: unknown; souvenir?: unknown; armure?: unknown; heaume?: unknown };

function completer(joueurId: number, brute: FicheBrute): Fiche {
  const vide = ficheVide(joueurId);
  // Anciens champs non recopiés : le souvenir rejoint les objets minuscules, l'armure et le heaume
  // la liste des protections (plus bas).
  const { souvenir: _souvenir, armure: _armure, heaume: _heaume, ...reste } = brute;
  return {
    ...vide,
    ...reste,
    joueurId,
    caracs: { ...vide.caracs, ...brute.caracs },
    heroiques: Array.isArray(brute.heroiques) ? brute.heroiques : [],
    jetsMort: { reussites: Number(brute.jetsMort?.reussites ?? 0), echecs: Number(brute.jetsMort?.echecs ?? 0) },
    decede: brute.decede === true,
    apparence: typeof brute.apparence === "string" ? brute.apparence : "",
    faiblesse: typeof brute.faiblesse === "string" ? brute.faiblesse : "",
    bourse: { ...vide.bourse, ...brute.bourse },
    psMaxFixe: typeof brute.psMaxFixe === "number" ? brute.psMaxFixe : null,
    deplacementFixe: typeof brute.deplacementFixe === "number" ? brute.deplacementFixe : null,
    pvMaxFixe: typeof brute.pvMaxFixe === "number" ? brute.pvMaxFixe : null,
    progression: Array.isArray(brute.progression) ? brute.progression : [],
    sacADos: brute.sacADos === true,
    rations: typeof brute.rations === "number" ? brute.rations : 0,
    minuscules: minuscules(brute),
    // Prise ajoutée le 6 décembre 2026 : une arme saisie avant est à une main.
    armes: Array.isArray(brute.armes) ? brute.armes.map((a) => ({ ...a, mains: a.mains === 2 ? 2 : 1 })) : [],
    protections: protections(brute),
    avatar: typeof brute.avatar === "string" ? brute.avatar : null,
    reposRound: typeof brute.reposRound === "number" ? brute.reposRound : null,
    reposPeriode: typeof brute.reposPeriode === "number" ? brute.reposPeriode : null,
    sorts: Array.isArray(brute.sorts) ? brute.sorts : [],
    ongletsCaches: Array.isArray(brute.ongletsCaches) ? brute.ongletsCaches.filter((o) => ONGLETS_FICHE.some((x) => x.id === o)) : [],
    ...inventaire(brute),
  };
}

/**
 * Objets minuscules : une liste depuis le 31 décembre 2026. Avant, un texte (une ligne = un objet) et,
 * jusqu'au 6 décembre, un champ « souvenir » à part (« Souvenir : … »). La reprise donne toujours le
 * même résultat jusqu'à l'enregistrement de la fiche.
 */
function minuscules(brute: { minuscules?: unknown; souvenir?: unknown }): Objet[] {
  if (Array.isArray(brute.minuscules)) return brute.minuscules as Objet[];
  const objets = typeof brute.minuscules === "string" ? brute.minuscules : "";
  const souvenir = typeof brute.souvenir === "string" ? brute.souvenir.replace(/\s+/g, " ").trim() : "";
  return minusculesDuTexte(souvenir ? `${objets}\nSouvenir : ${souvenir}` : objets);
}

/**
 * Armures et heaumes : une liste depuis le 6 décembre 2026. Une fiche plus ancienne avait un champ
 * « armure » et un champ « heaume » (nom vide = rien) : ils deviennent les deux premières lignes, avec
 * des identifiants fixes pour que la reprise donne toujours le même résultat jusqu'à l'enregistrement.
 */
function protections(brute: FicheBrute): Protection[] {
  if (Array.isArray(brute.protections)) return brute.protections;
  const anciennes: Protection[] = [];
  for (const genre of ["armure", "heaume"] as GenreProtection[]) {
    const p = brute[genre] as Partial<Protection> | undefined;
    if (!p || typeof p.nom !== "string" || p.nom.trim() === "") continue;
    anciennes.push({
      id: genre,
      genre,
      nom: p.nom,
      matiere: null,
      indice: Number(p.indice ?? 0),
      fleaux: Array.isArray(p.fleaux) ? p.fleaux : [],
      portee: p.portee !== false,
    });
  }
  return anciennes;
}

/**
 * Inventaire : liste d'objets depuis F2. Une fiche plus ancienne avait un texte libre : chaque ligne
 * devient un objet de poids 1, et le texte est vidé (la reprise est enregistrée à la prochaine
 * modification de la fiche ; d'ici là elle donne toujours le même résultat).
 */
function inventaire(brute: Pick<Partial<Fiche>, "inventaire" | "textes">): Pick<Fiche, "inventaire" | "textes"> {
  const textes = { ...ficheVide(0).textes, ...brute.textes };
  if (Array.isArray(brute.inventaire)) return { inventaire: brute.inventaire, textes };
  return { inventaire: objetsDuTexte(textes.inventaire), textes: { ...textes, inventaire: "" } };
}

export function lireFiche(partieId: number, joueurId: number): Fiche | undefined {
  const ligne = base
    .prepare("SELECT donnees FROM personnage WHERE partie_id = ? AND joueur_id = ?")
    .get(partieId, joueurId) as { donnees: string } | undefined;
  return ligne && completer(joueurId, JSON.parse(ligne.donnees) as Partial<Fiche>);
}

export function enregistrerFiche(partieId: number, fiche: Fiche): void {
  base
    .prepare(
      `INSERT INTO personnage (joueur_id, partie_id, donnees, maj_le) VALUES (?, ?, ?, ?)
       ON CONFLICT (joueur_id) DO UPDATE SET donnees = excluded.donnees, maj_le = excluded.maj_le`,
    )
    .run(fiche.joueurId, partieId, JSON.stringify(fiche), new Date().toISOString());
}

/** Crée une fiche vide pour ce joueur s'il n'en a pas encore. Renvoie sa fiche. */
export function ficheDuJoueur(partieId: number, joueurId: number): Fiche {
  const existante = lireFiche(partieId, joueurId);
  if (existante) return existante;
  const fiche = ficheVide(joueurId);
  enregistrerFiche(partieId, fiche);
  return fiche;
}

/**
 * Toutes les fiches de la partie (personnages cachés exceptés), dans l'ordre des invitations.
 * Chaque joueur qui a choisi son nom en a une (créée au besoin).
 */
export function toutesLesFiches(partieId: number): Fiche[] {
  return personnagesVisibles(partieId).map((p) => ficheDuJoueur(partieId, p.id));
}
