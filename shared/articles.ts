// Bibliothèque d'objets du MJ (Gestion › Objets) : potions, parchemins, outils, objets magiques…
// Commune à toutes les parties, envoyée au MJ seul. Le mot « article » distingue ces fiches des
// objets de la grille (shared/objets.ts) et des lignes d'inventaire (shared/fiche.ts) ; l'interface
// dit simplement « objet ». Les textes tirés du livre sont importés par le MJ, jamais dans le dépôt.

import { COMPETENCES, DESCRIPTION_OBJET_MAX, lireArmeSaisie, POIDS_MAX, TEXTE_COURT_MAX, type Arme, type ModeleArme } from "./fiche.ts";
import { iconeJeuDe } from "./icones.ts";
import { ErreurPnj, lireEtiquettes } from "./pnj.ts";

export type CategorieArticle = "potion" | "parchemin" | "magique" | "precieux" | "outil" | "vetement" | "instrument" | "divers";

export const CATEGORIES_ARTICLES: { id: CategorieArticle; nom: string; pluriel: string; icone: string }[] = [
  { id: "potion", nom: "Potion ou remède", pluriel: "Potions et remèdes", icone: "🧪" },
  { id: "parchemin", nom: "Parchemin ou livre", pluriel: "Parchemins et livres", icone: "📜" },
  { id: "magique", nom: "Objet magique", pluriel: "Objets magiques", icone: "🔮" },
  { id: "precieux", nom: "Bijou ou objet précieux", pluriel: "Bijoux et objets précieux", icone: "💎" },
  { id: "outil", nom: "Outil ou matériel", pluriel: "Outils et matériel", icone: "🧰" },
  { id: "vetement", nom: "Vêtement", pluriel: "Vêtements", icone: "🧥" },
  { id: "instrument", nom: "Instrument de musique", pluriel: "Instruments de musique", icone: "🎻" },
  { id: "divers", nom: "Divers", pluriel: "Divers", icone: "📦" },
];

export interface Article {
  id: string;
  nom: string;
  categorie: CategorieArticle;
  /** Description et effet, sur plusieurs lignes. */
  description: string;
  /** 0 : objet minuscule (hors encombrement) ; sinon 1 à 9, comme dans l'inventaire. */
  poids: number;
  /** Prix tel qu'écrit (« 5 PO »), ou vide. */
  prix: string;
  /** Image de la bibliothèque (identifiant), icône du jeu (« @jeu:potion »), ou null. */
  image: string | null;
  etiquettes: string[];
}

export type SaisieArticle = Omit<Article, "id">;

export const ARTICLES_MAX = 1000;
export const PRIX_MAX = 30;

export class ErreurArticle extends Error {}

export const articleVide = (): SaisieArticle => ({ nom: "", categorie: "divers", description: "", poids: 1, prix: "", image: null, etiquettes: [] });

/** Compare deux noms sans accents, casse ni espaces en trop (« Épée » = « epee »). */
export const cleNomObjet = (t: string): string =>
  t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();

function ligne(brut: unknown, max: number, quoi: string): string {
  if (brut === undefined || brut === null) return "";
  if (typeof brut !== "string") throw new ErreurArticle(`${quoi} : texte attendu.`);
  const t = brut.normalize("NFC").replace(/\s+/g, " ").trim();
  if (t.length > max) throw new ErreurArticle(`${quoi} : ${max} caractères au plus.`);
  return t;
}

function etiquettes(brut: unknown): string[] {
  try {
    return lireEtiquettes(brut);
  } catch (e) {
    throw e instanceof ErreurPnj ? new ErreurArticle(e.message) : e;
  }
}

/** Image demandée : identifiant de la bibliothèque (le serveur vérifie qu'il existe) ou icône du jeu. */
export function lireImageArticle(brut: unknown): string | null {
  if (brut === undefined || brut === null || brut === "") return null;
  if (typeof brut === "string" && (iconeJeuDe(brut) || /^[0-9a-f]{32}$/.test(brut))) return brut;
  throw new ErreurArticle("Image inconnue.");
}

/** Vérifie un objet saisi ou importé. */
export function lireArticle(brut: unknown): SaisieArticle {
  const b = (brut ?? {}) as Record<string, unknown>;
  const nom = ligne(b.nom, TEXTE_COURT_MAX, "Nom");
  if (nom === "") throw new ErreurArticle("Donne un nom à l'objet.");
  const poids = Number(b.poids ?? 1);
  if (!Number.isInteger(poids) || poids < 0 || poids > POIDS_MAX) throw new ErreurArticle(`Poids : de 0 (minuscule) à ${POIDS_MAX}.`);
  const description = typeof b.description === "string" ? b.description.normalize("NFC").replace(/\r\n?/g, "\n").trim() : "";
  if (description.length > DESCRIPTION_OBJET_MAX) throw new ErreurArticle(`Description : ${DESCRIPTION_OBJET_MAX} caractères au plus.`);
  return {
    nom,
    categorie: CATEGORIES_ARTICLES.find((c) => c.id === b.categorie)?.id ?? "divers",
    description,
    poids,
    prix: ligne(b.prix, PRIX_MAX, "Prix"),
    image: lireImageArticle(b.image),
    etiquettes: etiquettes(b.etiquettes),
  };
}

/** Lit un fichier d'objets (JSON : liste, ou { objets: liste }) ; l'erreur nomme l'objet. */
export function lireArticles(donnees: unknown): SaisieArticle[] {
  const liste = Array.isArray(donnees) ? donnees : (donnees as { objets?: unknown } | null)?.objets;
  if (!Array.isArray(liste) || liste.length === 0) throw new ErreurArticle("Aucun objet dans ce fichier.");
  if (liste.length > ARTICLES_MAX) throw new ErreurArticle(`${ARTICLES_MAX} objets au plus.`);
  const vus = new Set<string>();
  return liste.map((brut, i) => {
    const nom = (brut as { nom?: unknown } | null)?.nom;
    const quoi = typeof nom === "string" && nom.trim() ? `« ${nom.trim().slice(0, 40)} »` : `n° ${i + 1}`;
    try {
      const article = lireArticle(brut);
      if (vus.has(cleNomObjet(article.nom))) throw new ErreurArticle("présent deux fois.");
      vus.add(cleNomObjet(article.nom));
      return article;
    } catch (e) {
      if (e instanceof ErreurArticle) throw new ErreurArticle(`Objet ${quoi} : ${e.message}`);
      throw e;
    }
  });
}

/** Vérifie une arme de la liste saisie par le MJ (Gestion › Objets › Armes). */
export function lireModeleArme(brut: unknown): Omit<ModeleArme, "id"> {
  const b = (brut ?? {}) as Partial<ModeleArme>;
  return {
    ...lireArmeSaisie(b),
    groupe: ligne(b.groupe, TEXTE_COURT_MAX, "Groupe") || "Armes",
    prix: ligne(b.prix, PRIX_MAX, "Prix"),
    image: lireImageArticle(b.image),
    etiquettes: etiquettes(b.etiquettes),
    secrete: b.secrete === true,
  };
}

/** Chiffres d'une arme sur une ligne : compétence, prise, dégâts, portée, solidité, FOR requise. */
export function resumeArme(a: Pick<Arme, "competence" | "mains" | "degats" | "portee" | "solidite" | "forRequise">): string {
  const portee = a.portee === "" ? null : /^\d+$/.test(a.portee) ? `portée ${a.portee} m` : `portée ${a.portee}`;
  return [
    COMPETENCES.find((c) => c.id === a.competence)?.nom,
    a.mains === 2 ? "à deux mains" : "à une main",
    `dégâts ${a.degats}`,
    portee,
    a.solidite === null ? null : `solidité ${a.solidite}`,
    a.forRequise === null ? null : `FOR ${a.forRequise}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Poids d'un objet en clair. */
export const textePoids = (poids: number): string => (poids === 0 ? "minuscule" : `poids ${poids}`);

/** Effet d'un objet ou d'une arme, tel que les joueurs le lisent quand le MJ choisit de le montrer. */
export const effetArme = (a: ModeleArme): string => [resumeArme(a), a.traits && `Traits : ${a.traits}`, a.description].filter(Boolean).join("\n\n");

/** Objet ou arme de la bibliothèque du MJ. */
export type GenreArticle = "article" | "arme";
export interface RefArticle {
  genre: GenreArticle;
  id: string;
}

/** Contenu d'un coffre pris dans la bibliothèque : « article:<id> » ou « arme:<id> » (sinon : une carte de trésor). */
export const cleCoffre = (r: RefArticle): string => `${r.genre}:${r.id}`;
export function refDeCoffre(cle: string | null): RefArticle | null {
  const m = /^(article|arme):(.+)$/.exec(cle ?? "");
  return m ? { genre: m[1] as GenreArticle, id: m[2] } : null;
}

