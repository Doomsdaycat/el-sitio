// Objets posés sur la grille d'une scène immersive : armes de fortune (cartes du jeu) et coffres.
// Le MJ les pose, les déplace, les cache, les rend « mystère » (un « ? » pour les joueurs), puis
// les utilise ou les ouvre à la main : la carte (ou le trésor tiré) entre au journal en secret,
// le MJ la révèle s'il le veut. Les joueurs ne lisent au survol que le nom de l'objet.
// Objet libre : nom, description et emoji choisis par le MJ, sans action ; tout le monde lit sa
// description au survol.

import { premierCaractere } from "./emoji.ts";
import { iconeJeuDe } from "./icones.ts";
import { visibleDansBrouillard, type Brouillard } from "./brouillard.ts";

export type GenreObjet = "fortune" | "coffre" | "libre";

export interface ObjetGrille {
  id: string;
  genre: GenreObjet;
  /** Case de l'objet. */
  col: number;
  lig: number;
  /** Arme de fortune : titre et texte de la carte, copiés quand on la pose ; coffre : « Coffre » ;
   *  objet libre : nom et description écrits par le MJ. */
  titre: string;
  texte: string;
  /** Icône sur la grille (celle de la carte, sinon celle du genre). */
  icone: string;
  /** Caché aux joueurs (le MJ le voit en transparence). */
  cache: boolean;
  /** Mystère : les joueurs voient un « ? » sans nom. */
  mystere: boolean;
  /** Coffre : carte de trésor choisie (identifiant), objet de la bibliothèque (« article:<id> »,
   *  « arme:<id> », voir shared/articles.ts), ou null pour le hasard. */
  tresor: string | null;
  /** Coffre : contenu écrit par le MJ ; s'il n'est pas vide, il passe avant la carte. */
  contenu: string;
}

export const OBJETS_MAX = 40;
export const CONTENU_COFFRE_MAX = 120;
export const TITRE_COFFRE = "Coffre";
/** Icône : un emoji, ou « @nom » pour une icône dessinée par l'interface (client/src/iconesObjets.tsx). */
export const ICONES_OBJETS: Record<GenreObjet, string> = { fortune: "🪵", coffre: "@coffre", libre: "📍" };
export const TITRE_LIBRE_MAX = 40;
export const TEXTE_LIBRE_MAX = 500;
export const TITRE_LIBRE = "Objet";

/** Icône du jeu (« @jeu:potion ») ou emoji d'un objet libre : le premier caractère tapé (un emoji composé compte pour un), sinon 📍. */
export function lireIconeLibre(brut: unknown): string {
  const texte = typeof brut === "string" ? brut.trim() : "";
  if (iconeJeuDe(texte)) return texte;
  const premier = premierCaractere(texte);
  return premier && premier !== "@" ? premier : ICONES_OBJETS.libre;
}

/** Nom et description d'un objet libre, nettoyés (nom sur une ligne, description sur plusieurs). */
export function lireTexteLibre(d: { titre?: unknown; texte?: unknown }): { titre: string; texte: string } {
  const titre = typeof d.titre === "string" ? d.titre.replace(/\s+/g, " ").trim().slice(0, TITRE_LIBRE_MAX) : "";
  const texte = typeof d.texte === "string" ? d.texte.replace(/\r/g, "").trim().slice(0, TEXTE_LIBRE_MAX) : "";
  return { titre: titre || TITRE_LIBRE, texte };
}
export const ICONE_MYSTERE = "@mystere";

/** L'icône devant un texte (journal, menus) : l'emoji suivi d'une espace, rien pour une icône dessinée. */
export const texteIcone = (icone: string): string => (icone.startsWith("@") ? "" : `${icone} `);
export const TITRE_MYSTERE = "???";

/** Lit la liste rangée dans la scène (JSON) ; ce qui est abîmé est ignoré. */
export function lireObjets(brut: unknown): ObjetGrille[] {
  if (!Array.isArray(brut)) return [];
  return brut
    .filter((o): o is ObjetGrille => !!o && typeof o === "object" && typeof (o as ObjetGrille).id === "string")
    .filter((o) => (o.genre === "fortune" || o.genre === "coffre" || o.genre === "libre") && Number.isInteger(o.col) && Number.isInteger(o.lig))
    .map((o) => ({
      id: o.id,
      genre: o.genre,
      col: o.col,
      lig: o.lig,
      titre: typeof o.titre === "string" ? o.titre : TITRE_COFFRE,
      texte: typeof o.texte === "string" ? o.texte : "",
      // Les coffres posés avec l'ancienne icône (🧰) prennent le coffre dessiné.
      icone:
        o.genre === "libre"
          ? lireIconeLibre(o.icone)
          : typeof o.icone === "string" && o.icone && o.icone !== "🧰"
            ? o.icone
            : ICONES_OBJETS[o.genre],
      cache: o.cache === true,
      mystere: o.mystere === true,
      tresor: typeof o.tresor === "string" && o.tresor ? o.tresor : null,
      contenu: typeof o.contenu === "string" ? o.contenu.slice(0, CONTENU_COFFRE_MAX) : "",
    }))
    .slice(0, OBJETS_MAX);
}

/** Un objet que les joueurs ne voient pas : caché, ou dans le brouillard. */
export const objetInvisible = (o: ObjetGrille, brouillard: Pick<Brouillard, "actif" | "reveles">): boolean =>
  o.cache || !visibleDansBrouillard({ col: o.col, lig: o.lig, taille: 1 }, brouillard);

/**
 * Ce qu'un joueur reçoit d'un objet visible : le nom seul (les règles et le contenu d'un coffre
 * restent au MJ), plus la description d'un objet libre ; un objet mystère n'a ni nom ni icône,
 * et passe pour une arme de fortune.
 */
export function objetPourJoueurs(o: ObjetGrille): ObjetGrille {
  return o.mystere
    ? { ...o, genre: "fortune", titre: TITRE_MYSTERE, texte: "", icone: ICONE_MYSTERE, tresor: null, contenu: "" }
    : { ...o, texte: o.genre === "libre" ? o.texte : "", tresor: null, contenu: "" };
}

/** Dégâts écrits sur une carte d'arme de fortune (« inflige 2D6 points de dégâts »), ou null. */
export function degatsDeCarte(texte: string): string | null {
  const m = /(\d+D\d+)\s+points? de dégâts/i.exec(texte);
  return m ? m[1].toUpperCase() : null;
}

/** Arme de fortune utilisée par le MJ, telle qu'elle entre au journal. */
export interface ResultatFortune {
  type: "fortune";
  titre: string;
  texte: string;
  /** Dégâts lus sur la carte (bouton « Dégâts » au journal), ou null. */
  degats: string | null;
}
