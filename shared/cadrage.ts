// Cadrage d'un avatar ou d'un portrait dans un cadre rond (médaillon, pion) : zoom et point
// central, rangés avec l'image. L'image elle-même n'est jamais retaillée (un GIF reste animé,
// et le cadrage se refait à volonté). Sans cadrage : le carré le plus grand, au centre.

export interface Cadrage {
  /** 1 = le carré le plus grand qui tient dans l'image ; 2 = deux fois plus près… */
  zoom: number;
  /** Centre du carré visible, en fraction de la largeur et de la hauteur de l'image (0 à 1). */
  x: number;
  y: number;
  /** Couleur (#rrggbb) derrière les parties transparentes de l'image ; absente : le fond de l'interface. */
  fond?: string;
}

export const ZOOM_MIN = 1;
export const ZOOM_MAX = 5;
export const CADRAGE_NEUTRE: Cadrage = { zoom: 1, x: 0.5, y: 0.5 };

export class ErreurCadrage extends Error {}

const borne = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

/** Vérifie un cadrage reçu (nombres finis) et le ramène dans ses bornes. */
export function lireCadrage(brut: unknown): Cadrage {
  const d = (brut ?? {}) as Record<string, unknown>;
  const nombre = (v: unknown) => {
    if (typeof v !== "number" || !Number.isFinite(v)) throw new ErreurCadrage("Cadrage illisible.");
    return v;
  };
  const fond = d.fond ?? undefined;
  if (fond !== undefined && (typeof fond !== "string" || !/^#[0-9a-fA-F]{6}$/.test(fond))) throw new ErreurCadrage("Couleur de fond non valable.");
  return {
    zoom: Math.round(borne(nombre(d.zoom), ZOOM_MIN, ZOOM_MAX) * 1000) / 1000,
    x: Math.round(borne(nombre(d.x), 0, 1) * 10000) / 10000,
    y: Math.round(borne(nombre(d.y), 0, 1) * 10000) / 10000,
    ...(fond === undefined ? {} : { fond: fond.toLowerCase() }),
  };
}

/**
 * Carré visible d'une image de `l` × `h` pixels : son côté et son coin haut gauche, en pixels de
 * l'image. Le carré reste toujours entièrement dans l'image (le centre est ramené si besoin).
 */
export function carreVisible(c: Cadrage, l: number, h: number): { cote: number; gauche: number; haut: number } {
  const cote = Math.min(l, h) / borne(c.zoom, ZOOM_MIN, ZOOM_MAX);
  const gauche = borne(c.x * l - cote / 2, 0, l - cote);
  const haut = borne(c.y * h - cote / 2, 0, h - cote);
  return { cote, gauche, haut };
}

/** Le cadrage, centre ramené pour que le carré reste dans l'image (la couleur du fond est gardée). */
export function cadrageBorne(c: Cadrage, l: number, h: number): Cadrage {
  const { cote, gauche, haut } = carreVisible(c, l, h);
  return { ...c, zoom: borne(c.zoom, ZOOM_MIN, ZOOM_MAX), x: (gauche + cote / 2) / l, y: (haut + cote / 2) / h };
}

/**
 * Image recadrée sans changer de forme (présentation) : la partie visible garde les proportions de
 * l'image ; elle en couvre `1 / zoom` en largeur et en hauteur. Rend cette fraction et le coin haut
 * gauche, en fractions de l'image ; la partie visible reste toujours dans l'image.
 */
export function fenetreVisible(c: Cadrage): { fraction: number; gauche: number; haut: number } {
  const fraction = 1 / borne(c.zoom, ZOOM_MIN, ZOOM_MAX);
  return {
    fraction,
    gauche: borne(c.x - fraction / 2, 0, 1 - fraction),
    haut: borne(c.y - fraction / 2, 0, 1 - fraction),
  };
}

/** Le centre ramené pour que la partie visible (même forme que l'image) reste dans l'image. */
export function fenetreBornee(c: Cadrage): Cadrage {
  const { fraction, gauche, haut } = fenetreVisible(c);
  return { zoom: borne(c.zoom, ZOOM_MIN, ZOOM_MAX), x: gauche + fraction / 2, y: haut + fraction / 2 };
}
