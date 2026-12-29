// PNJ et monstres : bibliothèque du MJ, commune à toutes les parties. Les fiches ne sont
// envoyées qu'au MJ. Partagé entre le serveur (qui vérifie et enregistre) et l'interface.
//
// Règles du livre (reformulées) :
// - Suppôts : PNJ de moindre importance, morts à 0 PS, agissent souvent sur la même carte d'initiative.
// - Champions : leur propre carte, des PV et des capacités héroïques.
// - Monstres : Férocité = nombre de cartes d'initiative par round ; une attaque monstrueuse par
//   tour, tirée au D6 dans leur table, toujours réussie (esquivable, rarement parable) ; jamais la
//   même attaque deux fois de suite (on prend la suivante, le 6 devient le 1). Esquive : 15.
// - Taille : Grande bloque 4 m × 4 m (2 × 2 cases), Énorme 8 m × 8 m (4 × 4 cases).
// - Une compétence qu'un PNJ n'a pas notée vaut 5.

import { ErreurCadrage, lireCadrage, type Cadrage } from "./cadrage.ts";
import { lireTable, ErreurTable, type LigneTable } from "./tables.ts";

export type CategoriePnj = "suppot" | "champion" | "protagoniste" | "monstre";

export const CATEGORIES_PNJ: { id: CategoriePnj; nom: string; pluriel: string; aide: string }[] = [
  {
    id: "suppot",
    nom: "Suppôt",
    pluriel: "Suppôts",
    aide: "PNJ de moindre importance : meurt à 0 PS ; un groupe peut partager une carte d'initiative.",
  },
  { id: "champion", nom: "Champion", pluriel: "Champions", aide: "PNJ important : sa propre carte d'initiative, des PV et des capacités héroïques." },
  {
    id: "protagoniste",
    nom: "Protagoniste",
    pluriel: "Protagonistes",
    aide: "PNJ neutre ou allié des personnages : comme un champion (sa propre carte d'initiative, des PV, des capacités).",
  },
  { id: "monstre", nom: "Monstre", pluriel: "Monstres", aide: "Férocité (cartes par round) et attaques tirées au D6, toujours réussies." },
];

export type TaillePnj = "petite" | "normale" | "grande" | "enorme" | "essaim";

/** Tailles du livre et côté du pion en cases (une case = 2 m). */
export const TAILLES_PNJ: { id: TaillePnj; nom: string; cases: 1 | 2 | 4 }[] = [
  { id: "petite", nom: "Petite", cases: 1 },
  { id: "normale", nom: "Normale", cases: 1 },
  { id: "grande", nom: "Grande", cases: 2 },
  { id: "enorme", nom: "Énorme", cases: 4 },
  { id: "essaim", nom: "Essaim", cases: 1 },
];

export type BonusDegatsPnj = "" | "D4" | "D6";

export interface CompetencePnj {
  nom: string;
  niveau: number;
}

export interface ArmePnj {
  nom: string;
  /** Niveau de compétence avec cette arme. */
  niveau: number;
  /** Dés de l'arme, par exemple « 2D8 ». */
  degats: string;
  portee: string;
  traits: string;
}

export interface FichePnj {
  id: string;
  nom: string;
  categorie: CategoriePnj;
  /** Portrait (image de genre « portrait »), repris par ses pions. */
  image: string | null;
  /**
   * Illustration attendue : nom de son fichier, sans extension (« goblin »). La fiche sans portrait
   * prend l'image de ce nom dès qu'elle est déposée ; un portrait déjà choisi n'est jamais remplacé.
   */
  illustration?: string;
  /** Cadrage à donner à cette illustration si elle n'en a pas encore (visage des images en pied). */
  cadrageIllustration?: Cadrage;
  /** PS maximum : chaque pion placé en a autant. */
  ps: number;
  /** PV (champions). */
  pv: number | null;
  armure: number;
  /** Déplacement (par tour pour un monstre). */
  deplacement: number;
  /** Bonus aux dégâts (suppôts et champions). */
  bonusDegats: BonusDegatsPnj;
  competences: CompetencePnj[];
  armes: ArmePnj[];
  /** Capacités héroïques ou innées, en texte libre. */
  capacites: string;
  /** Monstres : cartes d'initiative par round. */
  ferocite: number;
  taille: TaillePnj;
  /** Monstres : table d'attaques monstrueuses (D6). */
  attaques: LigneTable[];
  notes: string;
  /** Étiquettes libres pour ranger la bibliothèque (« modèle », « campagne Brume », « en jeu »…). */
  etiquettes: string[];
}

/** Ce que l'interface envoie pour enregistrer une fiche : les attaques en texte, comme une table. */
export type SaisiePnj = Omit<FichePnj, "id" | "attaques"> & { attaques: string };

export const NOM_PNJ_MAX = 40;
export const COMPETENCES_PNJ_MAX = 20;
export const ARMES_PNJ_MAX = 6;
export const TEXTE_PNJ_MAX = 4000;
export const PNJ_MAX = 500;
export const ETIQUETTES_MAX = 8;
export const ETIQUETTE_MAX = 24;
/** Niveau d'une compétence que le PNJ n'a pas notée. */
export const NIVEAU_PAR_DEFAUT = 5;
/** Esquive et parade des monstres. */
export const ESQUIVE_MONSTRE = 15;
/** Nombre de pions placés d'un coup. */
export const PLACER_MAX = 12;
export const FEROCITE_MAX = 5;
export const ILLUSTRATION_MAX = 60;

export class ErreurPnj extends Error {}

/** Catégories qui ont des PV et leur propre carte d'initiative (champion, protagoniste). */
export const aDesPv = (categorie: CategoriePnj): boolean => categorie === "champion" || categorie === "protagoniste";

export const FORMAT_DEGATS_PNJ = /^\d{1,2}D\d{1,3}([+-]\d{1,2})?$/;

export function fichePnjVide(categorie: CategoriePnj = "suppot", nom = ""): SaisiePnj {
  return {
    nom,
    categorie,
    image: null,
    ps: 10,
    pv: aDesPv(categorie) ? 10 : null,
    armure: 0,
    deplacement: 10,
    bonusDegats: "",
    competences: [],
    armes: [],
    capacites: "",
    ferocite: 1,
    taille: "normale",
    attaques: "",
    notes: "",
    etiquettes: [],
  };
}

const texte = (brut: unknown, max: number): string =>
  typeof brut === "string" ? brut.normalize("NFC").replace(/\r\n/g, "\n").trim().slice(0, max) : "";

const ligne = (brut: unknown, max: number): string => texte(brut, max).replace(/\s+/g, " ");

function entier(brut: unknown, nom: string, min: number, max: number): number {
  const n = typeof brut === "string" && brut.trim() !== "" ? Number(brut) : brut;
  if (typeof n !== "number" || !Number.isInteger(n) || n < min || n > max) {
    throw new ErreurPnj(`${nom} : un nombre entier de ${min} à ${max}.`);
  }
  return n;
}

/** Dégâts écrits « 2D8 », « d10 » ou « 1d6+1 » : renvoie « 2D8 », « 1D10 », « 1D6+1 ». */
export function lireDegats(brut: unknown): string {
  const d = ligne(brut, 12).toUpperCase().replace(/\s/g, "").replace(/^D/, "1D");
  if (!FORMAT_DEGATS_PNJ.test(d)) throw new ErreurPnj(`Dégâts « ${String(brut).slice(0, 12)} » : une formule comme 2D8 ou 1D6+1.`);
  return d;
}

/** Les attaques d'un monstre : texte de table (« 1 Titre : effet ») ou lignes déjà lues. */
function lireAttaques(brut: unknown): LigneTable[] {
  if (Array.isArray(brut)) {
    brut = (brut as Partial<LigneTable>[])
      .map((l) => `${l.min}${l.max !== l.min ? `-${l.max}` : ""} ${l.titre ? `${l.titre} : ` : ""}${l.texte ?? ""}`)
      .join("\n");
  }
  if (brut === undefined || brut === null) return [];
  if (typeof brut !== "string") throw new ErreurPnj("Attaques illisibles.");
  try {
    return lireTable(brut, 6);
  } catch (e) {
    if (e instanceof ErreurTable) throw new ErreurPnj(`Attaques : ${e.message}`);
    throw e;
  }
}

/** Nom d'illustration ou de fichier ramené à l'essentiel : sans extension, casse, accents ni signes. */
export function cleIllustration(nom: string): string {
  return nom
    .replace(/\.(webp|png|jpe?g|gif)$/i, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function lireIllustration(d: Record<string, unknown>): Pick<FichePnj, "illustration" | "cadrageIllustration"> {
  const illustration = ligne(d.illustration, ILLUSTRATION_MAX);
  if (cleIllustration(illustration) === "") return {};
  if (d.cadrageIllustration === undefined || d.cadrageIllustration === null) return { illustration };
  try {
    return { illustration, cadrageIllustration: lireCadrage(d.cadrageIllustration) };
  } catch (e) {
    if (e instanceof ErreurCadrage) throw new ErreurPnj(`Illustration « ${illustration} » : cadrage illisible.`);
    throw e;
  }
}

/** Table des illustrations (JSON) : à quel PNJ (par son nom) va quelle image (par son fichier). */
export interface LienIllustration {
  nom: string;
  illustration: string;
  cadrageIllustration?: Cadrage;
}

export function lireLiensIllustrations(contenu: unknown): LienIllustration[] {
  if (typeof contenu !== "string" || contenu.length > 1_000_000) throw new ErreurPnj("Fichier illisible ou trop gros.");
  let donnees: unknown;
  try {
    donnees = JSON.parse(contenu);
  } catch {
    throw new ErreurPnj("Ce fichier n'est pas une table d'illustrations (JSON attendu).");
  }
  const liste = Array.isArray(donnees) ? donnees : (donnees as { illustrations?: unknown } | null)?.illustrations;
  if (!Array.isArray(liste) || liste.length === 0) throw new ErreurPnj("Aucune illustration dans ce fichier.");
  return liste.map((brut, i) => {
    const d = (brut ?? {}) as Record<string, unknown>;
    const nom = ligne(d.nom, NOM_PNJ_MAX);
    const lien = lireIllustration({ illustration: d.illustration, cadrageIllustration: d.cadrage });
    if (nom === "" || !lien.illustration) throw new ErreurPnj(`Ligne ${i + 1} : il faut le nom du PNJ et celui de l'image.`);
    return { nom, ...lien, illustration: lien.illustration };
  });
}

/**
 * Vérifie et nettoie une fiche venue de l'interface ou d'un fichier importé. Les champs qui ne
 * servent pas à sa catégorie sont vidés (PV hors champion, attaques hors monstre…).
 */
export function lireFichePnj(brut: unknown): Omit<FichePnj, "id"> {
  if (typeof brut !== "object" || brut === null) throw new ErreurPnj("Fiche illisible.");
  const d = brut as Record<string, unknown>;
  const nom = ligne(d.nom, NOM_PNJ_MAX + 20);
  if (nom === "") throw new ErreurPnj("Donne un nom au PNJ.");
  if (nom.length > NOM_PNJ_MAX) throw new ErreurPnj(`Nom « ${nom.slice(0, 20)}… » : ${NOM_PNJ_MAX} caractères au plus.`);
  const categorie = CATEGORIES_PNJ.find((c) => c.id === d.categorie)?.id;
  if (!categorie) throw new ErreurPnj(`${nom} : catégorie suppôt, champion, protagoniste ou monstre.`);
  const avecNom = <T>(f: () => T): T => {
    try {
      return f();
    } catch (e) {
      if (e instanceof ErreurPnj && !e.message.startsWith(nom)) throw new ErreurPnj(`${nom} : ${e.message}`);
      throw e;
    }
  };
  return avecNom(() => {
    const monstre = categorie === "monstre";
    const competences = Array.isArray(d.competences) ? d.competences : [];
    if (competences.length > COMPETENCES_PNJ_MAX) throw new ErreurPnj(`${COMPETENCES_PNJ_MAX} compétences au plus.`);
    const armes = Array.isArray(d.armes) ? d.armes : [];
    if (armes.length > ARMES_PNJ_MAX) throw new ErreurPnj(`${ARMES_PNJ_MAX} armes au plus.`);
    const bonus = d.bonusDegats === "D4" || d.bonusDegats === "D6" ? d.bonusDegats : "";
    return {
      nom,
      categorie,
      image: typeof d.image === "string" && /^[0-9a-f]{32}$/.test(d.image) ? d.image : null,
      ...lireIllustration(d),
      ps: entier(d.ps, "PS", 1, 999),
      pv: aDesPv(categorie) && d.pv !== null && d.pv !== undefined && d.pv !== "" ? entier(d.pv, "PV", 0, 999) : null,
      armure: d.armure === undefined || d.armure === null || d.armure === "" ? 0 : entier(d.armure, "Armure", 0, 20),
      deplacement: entier(d.deplacement ?? 10, "Déplacement", 0, 99),
      bonusDegats: monstre ? "" : bonus,
      competences: competences
        .map((c: { nom?: unknown; niveau?: unknown }) => ({ nom: ligne(c?.nom, 30), niveau: entier(c?.niveau, `Compétence ${ligne(c?.nom, 30)}`, 1, 20) }))
        .filter((c) => c.nom !== ""),
      armes: monstre
        ? []
        : armes
            .map((a: Record<string, unknown>) => {
              const nomArme = ligne(a?.nom, 30);
              if (nomArme === "") return null;
              return {
                nom: nomArme,
                niveau: entier(a.niveau, `Arme ${nomArme}, niveau`, 1, 20),
                degats: lireDegats(a.degats),
                portee: ligne(a.portee, 12),
                traits: ligne(a.traits, 120),
              };
            })
            .filter((a): a is ArmePnj => a !== null),
      capacites: texte(d.capacites, TEXTE_PNJ_MAX),
      ferocite: monstre ? entier(d.ferocite ?? 1, "Férocité", 1, FEROCITE_MAX) : 1,
      taille: TAILLES_PNJ.find((t) => t.id === d.taille)?.id ?? "normale",
      attaques: monstre ? lireAttaques(d.attaques) : [],
      notes: texte(d.notes, TEXTE_PNJ_MAX),
      etiquettes: lireEtiquettes(d.etiquettes),
    };
  });
}

/**
 * Étiquettes d'une fiche : une liste (ou un texte séparé par des virgules), sans doublon (la
 * casse ne compte pas : la première écriture est gardée).
 */
export function lireEtiquettes(brut: unknown): string[] {
  const liste = Array.isArray(brut) ? brut : typeof brut === "string" ? brut.split(",") : [];
  const vues = new Set<string>();
  const etiquettes: string[] = [];
  for (const e of liste) {
    const t = ligne(e, 200);
    if (t === "") continue;
    if (t.length > ETIQUETTE_MAX) throw new ErreurPnj(`Étiquette « ${t.slice(0, 20)}… » : ${ETIQUETTE_MAX} caractères au plus.`);
    if (vues.has(t.toLowerCase())) continue;
    vues.add(t.toLowerCase());
    etiquettes.push(t);
  }
  if (etiquettes.length > ETIQUETTES_MAX) throw new ErreurPnj(`${ETIQUETTES_MAX} étiquettes au plus.`);
  return etiquettes;
}

/** Étiquette donnée à la fiche propre d'un pion (« ce pion seulement »). */
export const ETIQUETTE_EN_JEU = "en jeu";
/** Étiquette donnée d'office aux fiches importées d'un bestiaire (retirée de leurs copies « en jeu »). */
export const ETIQUETTE_MODELE = "modèle";

/** Pour comparer deux étiquettes : ni casse ni accents (« Modele » = « modèle »). */
const cleEtiquette = (e: string) => e.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function aEtiquette(etiquettes: string[], e: string): boolean {
  return etiquettes.some((x) => cleEtiquette(x) === cleEtiquette(e));
}

/** Ajoute une étiquette si elle manque (à la place de la dernière si la liste est pleine). */
export function ajouterEtiquette(etiquettes: string[], e: string): string[] {
  return aEtiquette(etiquettes, e) ? etiquettes : [...etiquettes.slice(0, ETIQUETTES_MAX - 1), e];
}

export function retirerEtiquette(etiquettes: string[], e: string): string[] {
  return etiquettes.filter((x) => cleEtiquette(x) !== cleEtiquette(e));
}

/**
 * Fiche propre d'un pion, copiée de son modèle : nom du pion (« (en jeu) » ajouté s'il porte le
 * nom du modèle), mêmes étiquettes sans « modèle », plus « en jeu ».
 */
export function ficheDuPion(modele: Omit<FichePnj, "id">, nomPion: string): Omit<FichePnj, "id"> {
  const nom = nomPion.trim().toLowerCase() === modele.nom.trim().toLowerCase() ? `${nomPion.trim()} (${ETIQUETTE_EN_JEU})` : nomPion.trim();
  const etiquettes = ajouterEtiquette(retirerEtiquette(modele.etiquettes, ETIQUETTE_MODELE), ETIQUETTE_EN_JEU);
  return { ...modele, nom: nom.slice(0, NOM_PNJ_MAX) || modele.nom, etiquettes };
}

/** Toutes les étiquettes de la bibliothèque, une fois chacune, dans l'ordre alphabétique. */
export function toutesEtiquettes(fiches: Pick<FichePnj, "etiquettes">[]): string[] {
  const parCle = new Map<string, string>();
  for (const f of fiches) for (const e of f.etiquettes) if (!parCle.has(e.toLowerCase())) parCle.set(e.toLowerCase(), e);
  return [...parCle.values()].sort((a, b) => a.localeCompare(b, "fr"));
}

/** Côté du pion en cases. */
export function casesDuPnj(f: Pick<FichePnj, "taille">): 1 | 2 | 4 {
  return TAILLES_PNJ.find((t) => t.id === f.taille)?.cases ?? 1;
}

/** Bonus aux dégâts sous forme de dés (« 1D4 »), ou null. */
export function bonusEnDes(f: Pick<FichePnj, "bonusDegats">): string | null {
  return f.bonusDegats ? `1${f.bonusDegats}` : null;
}

/**
 * Attaque monstrueuse : la ligne de la table pour ce dé. Si c'est la même attaque que la
 * précédente, on prend la suivante dans la table (après la dernière, on revient à la première).
 */
export function attaqueMonstre(
  attaques: LigneTable[],
  de: number,
  precedente: number | null,
): { ligne: LigneTable; repetee: boolean } {
  const i = attaques.findIndex((l) => l.min <= de && de <= l.max);
  if (i < 0) throw new ErreurPnj("Table d'attaques incomplète.");
  const prec = precedente === null ? -1 : attaques.findIndex((l) => l.min <= precedente && precedente <= l.max);
  if (i !== prec || attaques.length < 2) return { ligne: attaques[i], repetee: false };
  return { ligne: attaques[(i + 1) % attaques.length], repetee: true };
}

/** Le nom à donner au n-ième pion d'un PNJ (« Gobelin 3 »), sans numéro s'il est seul et champion. */
export function nomDuPionPnj(nom: string, numero: number | null): string {
  return numero === null ? nom : `${nom} ${numero}`.slice(0, 30);
}
