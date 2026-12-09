// Sorts (règles de Dragonbane, chapitre 5, reformulées) : la liste vient du livre, donc jamais du
// dépôt ; le MJ l'importe (Gestion › Sorts) et chaque fiche en garde une copie pour ses sorts.
// Ce fichier n'importe rien de fiche.ts à l'exécution (fiche.ts l'importe, pas l'inverse).

/** Écoles : la magie universelle se lance avec n'importe quelle école. */
export const ECOLES_MAGIE = [
  { id: "universel", nom: "Magie universelle" },
  { id: "animisme", nom: "Animisme" },
  { id: "elementalisme", nom: "Élémentalisme" },
  { id: "mentalisme", nom: "Mentalisme" },
] as const;
export type IdEcoleMagie = (typeof ECOLES_MAGIE)[number]["id"];

export interface ModeleSort {
  nom: string;
  ecole: IdEcoleMagie;
  /** 0 : tour de magie (réussit d'office, 1 PV, toujours préparé) ; 1 à 5 : rang du sort. */
  rang: number;
  /** Parole, geste, focus, ingrédient… en texte court. */
  prerequis: string;
  /** Action, réaction, rituel (période ou intervalle)… */
  temps: string;
  portee: string;
  duree: string;
  /** Le sort se lance à un niveau de puissance (1 à 3, 2 PV par niveau) ; sinon 2 PV. */
  puissance: boolean;
  /** Dégâts ou soins lancés après une réussite, ou rien. */
  effet: "degats" | "soins" | null;
  /** Dés au niveau 1 (« 2D6 »). */
  formule: string | null;
  /** Dés ajoutés par niveau au-delà du premier (« 1D6 »). */
  parNiveau: string | null;
  /** Description (texte du livre : rangé dans la base, jamais dans le dépôt). */
  texte: string;
}

/** Un sort de la fiche : copie du modèle, préparé ou non (les tours le sont toujours). */
export interface SortFiche extends ModeleSort {
  id: string;
  prepare: boolean;
}

export const SORTS_MAX = 40;
export const MODELES_SORTS_MAX = 300;
export const NIVEAU_PUISSANCE_MAX = 3;
export const RANG_MAX = 5;
const TEXTE_SORT_MAX = 3000;
const COURT_MAX = 80;
const FORMAT_FORMULE = /^\d{1,2}D\d{1,3}([+-]\d{1,2})?$/;
const FORMAT_PAR_NIVEAU = /^\d{0,2}D\d{1,3}$/;

export class ErreurSort extends Error {}

export const estTour = (s: Pick<ModeleSort, "rang">): boolean => s.rang === 0;

/** Coût en PV : tour 1 ; sort à niveau de puissance 2 par niveau ; autre sort 2. */
export function coutSort(s: Pick<ModeleSort, "rang" | "puissance">, niveau: number): number {
  if (estTour(s)) return 1;
  return s.puissance ? 2 * niveau : 2;
}

/** Niveau de puissance demandé, ramené entre 1 et 3 (1 pour un sort qui n'en a pas). */
export function niveauPuissance(s: Pick<ModeleSort, "puissance" | "rang">, niveau: unknown): number {
  if (!s.puissance || estTour(s)) return 1;
  const n = Number(niveau);
  if (!Number.isInteger(n) || n < 1 || n > NIVEAU_PUISSANCE_MAX) throw new ErreurSort("Niveau de puissance : de 1 à 3.");
  return n;
}

/**
 * Dés de l'effet au niveau donné : la formule du niveau 1, plus `parNiveau` par niveau au-delà
 * (« 2D6 » + 2 × « 1D6 » = « 4D6 » ; des dés différents s'ajoutent à la suite : « 2D6+2D4 »).
 */
export function formuleSort(s: Pick<ModeleSort, "formule" | "parNiveau">, niveau: number): string | null {
  if (!s.formule) return null;
  const plus = niveau > 1 && s.parNiveau ? niveau - 1 : 0;
  if (plus === 0) return s.formule;
  const m = /^(\d*)D(\d+)$/.exec(s.parNiveau!);
  if (!m) return s.formule;
  const nb = Number(m[1] || 1) * plus;
  const faces = m[2];
  const base = /^(\d+)D(\d+)(.*)$/.exec(s.formule);
  if (base && base[2] === faces) return `${Number(base[1]) + nb}D${faces}${base[3]}`;
  return `${s.formule}+${nb}D${faces}`;
}

const texte = (v: unknown, max: number, nom: string, vide = true): string => {
  const t = typeof v === "string" ? v.normalize("NFC").trim() : v === undefined || v === null ? "" : null;
  if (t === null) throw new ErreurSort(`${nom} : texte attendu.`);
  if (!vide && t === "") throw new ErreurSort(`${nom} manquant.`);
  if (t.length > max) throw new ErreurSort(`${nom} : ${max} caractères au plus.`);
  return t;
};

const simple = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/** Vérifie un sort (fichier importé ou ajout sur la fiche). L'école se donne par id ou par nom. */
export function lireModeleSort(d: unknown): ModeleSort {
  const s = (d ?? {}) as Record<string, unknown>;
  const nom = texte(s.nom, COURT_MAX, "Nom du sort", false);
  const erreur = (m: string) => new ErreurSort(`${nom} : ${m}`);
  const cleEcole = simple(String(s.ecole ?? ""));
  const ecole = ECOLES_MAGIE.find((e) => e.id === cleEcole || simple(e.nom) === cleEcole || (cleEcole === "universelle" && e.id === "universel"));
  if (!ecole) throw erreur("école inconnue (universel, animisme, elementalisme ou mentalisme).");
  const rang = Number(s.rang ?? 0);
  if (!Number.isInteger(rang) || rang < 0 || rang > RANG_MAX) throw erreur(`rang de 0 (tour de magie) à ${RANG_MAX}.`);
  const effet = s.effet === "degats" || s.effet === "soins" ? s.effet : s.effet === null || s.effet === undefined || s.effet === "" ? null : undefined;
  if (effet === undefined) throw erreur("effet « degats », « soins » ou rien.");
  const formule = s.formule ? String(s.formule).toUpperCase().replace(/\s+/g, "") : null;
  if (formule && !FORMAT_FORMULE.test(formule)) throw erreur("formule au format 2D6 ou 1D8+1.");
  if (effet && !formule) throw erreur("formule des dégâts ou des soins manquante.");
  const parNiveau = s.parNiveau ? String(s.parNiveau).toUpperCase().replace(/\s+/g, "") : null;
  if (parNiveau && !FORMAT_PAR_NIVEAU.test(parNiveau)) throw erreur("dés par niveau au format 1D6.");
  return {
    nom,
    ecole: ecole.id,
    rang,
    prerequis: texte(s.prerequis, COURT_MAX, "Prérequis"),
    temps: texte(s.temps, COURT_MAX, "Temps d'incantation"),
    portee: texte(s.portee, COURT_MAX, "Portée"),
    duree: texte(s.duree, COURT_MAX, "Durée"),
    puissance: rang > 0 && s.puissance === true,
    effet: effet ?? null,
    formule: effet ? formule : null,
    parNiveau: effet ? parNiveau : null,
    texte: texte(s.texte, TEXTE_SORT_MAX, "Description"),
  };
}

/** Liste importée par le MJ : tout est vérifié, deux sorts ne portent pas le même nom. */
export function lireModelesSorts(donnees: unknown): ModeleSort[] {
  const liste = Array.isArray(donnees) ? donnees : (donnees as { sorts?: unknown })?.sorts;
  if (!Array.isArray(liste)) throw new ErreurSort("Liste de sorts attendue (un tableau JSON).");
  if (liste.length > MODELES_SORTS_MAX) throw new ErreurSort(`${MODELES_SORTS_MAX} sorts au plus.`);
  const vus = new Set<string>();
  return liste.map((x) => {
    const s = lireModeleSort(x);
    if (vus.has(simple(s.nom))) throw new ErreurSort(`${s.nom} : deux sorts portent ce nom.`);
    vus.add(simple(s.nom));
    return s;
  });
}

/** Nom court d'une école, pour l'affichage. */
export const nomEcole = (id: IdEcoleMagie): string => ECOLES_MAGIE.find((e) => e.id === id)?.nom ?? id;

/**
 * École de la fiche qui sert à lancer ce sort : celle qui porte le nom de son école (les cinq
 * premières lettres suffisent : « Animiste » pour l'animisme) ; pour la magie universelle, la
 * meilleure école de la fiche.
 */
export function ecolePourSort<E extends { id: string; nom: string; niveau: number }>(ecoles: E[], ecole: IdEcoleMagie): E | null {
  if (ecole === "universel") return [...ecoles].sort((a, b) => b.niveau - a.niveau)[0] ?? null;
  const debut = simple(nomEcole(ecole)).slice(0, 5);
  return ecoles.find((e) => simple(e.nom).startsWith(debut)) ?? null;
}
