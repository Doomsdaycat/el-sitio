// Décors d'un champ de bataille (scène immersive) : arbres, murs, rivière, plateformes… posés case
// par case par le MJ, un seul par case. L'outil les dessine et rappelle leur effet au survol ; il
// n'interdit rien et ne calcule rien (V1). Règles reformulées d'après le résumé (terrain difficile,
// cibles dissimulées, chute) ; la hauteur d'une plateforme est une règle maison.

import { CASE_MAX, type Case } from "./carte.ts";
import { cleCase, type Brouillard } from "./brouillard.ts";

export const DECORS = [
  { id: "arbre", nom: "Arbre", effet: "Bloque le passage. Tir à travers : fléau." },
  { id: "buisson", nom: "Buisson", effet: "Terrain difficile : jet d'ACROBATIE pour avancer. Tir à travers : fléau." },
  { id: "muret-terre", nom: "Muret de terre", effet: "À franchir avec un jet d'ACROBATIE. Tir à travers : fléau." },
  { id: "muret-pierre", nom: "Muret de pierre", effet: "À franchir avec un jet d'ACROBATIE. Tir à travers : fléau." },
  { id: "mur", nom: "Mur", effet: "Bloque le passage et le tir." },
  { id: "difficile", nom: "Terrain difficile", effet: "Jet d'ACROBATIE pour avancer ; raté : à terre, fin du déplacement." },
  { id: "riviere", nom: "Rivière", effet: "Jet de NATATION pour traverser ; raté : fin du déplacement. Dans l'eau, déplacement divisé par 2." },
  { id: "chemin-terre", nom: "Chemin de terre", effet: "Terrain dégagé : on avance normalement, sans jet." },
  { id: "chemin-paves", nom: "Chemin pavé", effet: "Terrain dégagé : on avance normalement, sans jet." },
  { id: "plateforme-bois", nom: "Plateforme en bois", effet: "2 m de haut : jet d'ACROBATIE pour y grimper, chute 1D6. Tir par-dessus buissons et murets sans fléau." },
  { id: "plateforme-terre", nom: "Plateforme en terre", effet: "2 m de haut : jet d'ACROBATIE pour y grimper, chute 1D6. Tir par-dessus buissons et murets sans fléau." },
  { id: "echelle", nom: "Échelle", effet: "Monter ou descendre d'une plateforme sans jet." },
] as const;

export type IdDecor = (typeof DECORS)[number]["id"];

/** Règles en plus, lues au survol de la case (pas dans la palette) : la nage, reformulée d'après le résumé. */
export const REGLES_DECOR: Partial<Record<IdDecor, readonly string[]>> = {
  riviere: [
    "Attaque à distance impossible, corps à corps avec un fléau.",
    "Cotte de mailles ou plates : fléau en NATATION, et un jet à chaque round pour rester à la surface.",
    "Sous l'eau : jet de CON à chaque round ; raté : noyade, 1D6 dégâts par round.",
    "Colvert : faveur en NATATION, déplacement entier.",
  ],
};

/** Décors d'une scène : un par case (« colonne,ligne »), et les cases cachées aux joueurs. */
export interface Decors {
  cases: Record<string, IdDecor>;
  caches: string[];
}

export const DECORS_VIDES: Decors = { cases: {}, caches: [] };
/** Cases décorées au plus par scène : la scène est renvoyée à chaque pion déplacé. */
export const DECORS_MAX = 1000;

const estDecor = (id: unknown): id is IdDecor => DECORS.some((d) => d.id === id);
export const infosDecor = (id: IdDecor): (typeof DECORS)[number] => DECORS.find((d) => d.id === id)!;

/** Décor demandé par le MJ, null pour la gomme, undefined si inconnu. */
export const lireIdDecor = (brut: unknown): IdDecor | null | undefined => (brut === null ? null : estDecor(brut) ? brut : undefined);

/** Case d'un décor : la grille peut déborder d'une case en haut et à gauche de l'image. */
export function lireCaseDecor(brut: unknown): Case | null {
  const c = brut as Case | null;
  const ok = (n: unknown) => Number.isInteger(n) && (n as number) >= -1 && (n as number) <= CASE_MAX;
  return c && ok(c.col) && ok(c.lig) ? { col: c.col, lig: c.lig } : null;
}

/** Lit ce qui est rangé dans la scène (JSON) ; ce qui est abîmé est ignoré. */
export function lireDecors(brut: unknown): Decors {
  const b = (brut ?? {}) as { cases?: unknown; caches?: unknown };
  const cases = Object.fromEntries(
    Object.entries((b.cases ?? {}) as Record<string, unknown>)
      .filter((e): e is [string, IdDecor] => /^-?\d+,-?\d+$/.test(e[0]) && estDecor(e[1]))
      .slice(0, DECORS_MAX),
  );
  return { cases, caches: Array.isArray(b.caches) ? b.caches.filter((c): c is string => typeof c === "string" && c in cases) : [] };
}

/** Pose un décor (ou gomme, `decor` null) sur des cases ; ce qui s'y trouvait est remplacé. */
export function peindreDecors(d: Decors, cases: Case[], decor: IdDecor | null, cache = false): Decors {
  const suite = { ...d.cases };
  const caches = new Set(d.caches);
  for (const c of cases) {
    const cle = cleCase(c);
    caches.delete(cle);
    if (decor === null) delete suite[cle];
    else {
      suite[cle] = decor;
      if (cache) caches.add(cle);
    }
  }
  return { cases: suite, caches: [...caches] };
}

/** Ce que reçoivent les joueurs : ni les décors cachés, ni ceux qui sont dans le brouillard. */
export function decorsPourJoueurs(d: Decors, brouillard: Pick<Brouillard, "actif" | "reveles">): Decors {
  const caches = new Set(d.caches);
  const reveles = brouillard.actif ? new Set(brouillard.reveles) : null;
  return {
    cases: Object.fromEntries(Object.entries(d.cases).filter(([cle]) => !caches.has(cle) && (reveles?.has(cle) ?? true))),
    caches: [],
  };
}

/**
 * Cases traversées d'une case à une autre, chacune touchant la précédente par un côté : un geste
 * rapide ou en biais ne laisse pas de trou dans un mur ou une rivière.
 */
export function casesDeLigne(a: Case, b: Case): Case[] {
  const dc = Math.abs(b.col - a.col);
  const dl = Math.abs(b.lig - a.lig);
  const cases: Case[] = [{ ...a }];
  for (let i = 0, j = 0; i < dc || j < dl; ) {
    if (j >= dl || (i < dc && (i + 0.5) * dl <= (j + 0.5) * dc)) i++;
    else j++;
    cases.push({ col: a.col + i * Math.sign(b.col - a.col), lig: a.lig + j * Math.sign(b.lig - a.lig) });
  }
  return cases;
}
