// Fiches de personnage enregistrées dans la base (une par joueur).

import { base } from "./base.ts";
import { ficheVide, objetsDuTexte, protectionVide, type Fiche } from "../shared/fiche.ts";

/**
 * Complète une fiche lue en base avec les valeurs par défaut :
 * une fiche enregistrée par une version plus ancienne reste lisible.
 */
function completer(joueurId: number, brute: Partial<Fiche> & { souvenir?: unknown }): Fiche {
  const vide = ficheVide(joueurId);
  // L'ancien champ « souvenir » n'est pas recopié : il rejoint les objets minuscules (plus bas).
  const { souvenir: _souvenir, ...reste } = brute;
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
    pvMaxFixe: typeof brute.pvMaxFixe === "number" ? brute.pvMaxFixe : null,
    progression: Array.isArray(brute.progression) ? brute.progression : [],
    sacADos: brute.sacADos === true,
    minuscules: minuscules(brute),
    armes: Array.isArray(brute.armes) ? brute.armes : [],
    armure: { ...protectionVide(), ...brute.armure },
    heaume: { ...protectionVide(), ...brute.heaume },
    avatar: typeof brute.avatar === "string" ? brute.avatar : null,
    ...inventaire(brute),
  };
}

/**
 * Objets minuscules. Le souvenir avait son propre champ jusqu'au 6 décembre 2026 : il est ajouté
 * aux objets minuscules (« Souvenir : … »), enregistré à la prochaine modification de la fiche.
 */
function minuscules(brute: { minuscules?: unknown; souvenir?: unknown }): string {
  const objets = typeof brute.minuscules === "string" ? brute.minuscules : "";
  const souvenir = typeof brute.souvenir === "string" ? brute.souvenir.trim() : "";
  if (!souvenir) return objets;
  return `${objets}${objets ? "\n" : ""}Souvenir : ${souvenir}`;
}

/**
 * Inventaire : liste d'objets depuis F2. Une fiche plus ancienne avait un texte libre : chaque ligne
 * devient un objet de poids 1, et le texte est vidé (la reprise est enregistrée à la prochaine
 * modification de la fiche ; d'ici là elle donne toujours le même résultat).
 */
function inventaire(brute: Partial<Fiche>): Pick<Fiche, "inventaire" | "textes"> {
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
 * Toutes les fiches de la partie, dans l'ordre des invitations.
 * Chaque joueur qui a choisi son nom en a une (créée au besoin).
 */
export function toutesLesFiches(partieId: number): Fiche[] {
  const joueurs = base
    .prepare(
      "SELECT id FROM participant WHERE partie_id = ? AND role = 'joueur' AND nom IS NOT NULL ORDER BY id",
    )
    .all(partieId) as { id: number }[];
  return joueurs.map((j) => ficheDuJoueur(partieId, j.id));
}
