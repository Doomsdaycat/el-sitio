// Ciel de l'horloge du jour en pixels : couleur selon l'heure, soleil ou lune sur leur course,
// étoiles la nuit, deux lignes de collines arrondies, nuages, pluie ou neige selon la météo. Toile de 32 × 16 pixels agrandie sans lissage (aucune bibliothèque).

export const LARGEUR_CIEL = 32;
export const HAUTEUR_CIEL = 16;
const LARGEUR = LARGEUR_CIEL;
const HAUTEUR = HAUTEUR_CIEL;
/** Ligne de l'horizon (le sol commence en dessous). */
const HORIZON = 12;

type Rvb = [number, number, number];

/** Couleurs du ciel (haut, horizon) à quelques heures clés ; on passe de l'une à l'autre. */
const CIELS: [number, Rvb, Rvb][] = [
  [0, [10, 14, 42], [26, 34, 78]],
  [4.5, [14, 18, 52], [40, 40, 92]],
  [6, [52, 66, 120], [226, 138, 90]],
  [7.5, [96, 150, 208], [240, 200, 144]],
  [9, [70, 138, 214], [168, 212, 240]],
  [16, [76, 142, 214], [180, 216, 238]],
  [18, [86, 100, 168], [240, 160, 96]],
  [19.5, [44, 46, 102], [192, 96, 122]],
  [21, [16, 22, 62], [40, 38, 86]],
  [24, [10, 14, 42], [26, 34, 78]],
];

const SOL_JOUR: Rvb = [61, 90, 46];
const SOL_NUIT: Rvb = [20, 28, 24];
const SOL_NEIGE_JOUR: Rvb = [240, 245, 250];
const SOL_NEIGE_NUIT: Rvb = [142, 156, 190];
/** Ciel d'un temps de neige : gris ardoise, nettement plus sombre que le sol blanc. */
const CIEL_NEIGE_JOUR: Rvb = [98, 112, 134];
const CIEL_NEIGE_NUIT: Rvb = [22, 27, 46];
/** Sapins sur les collines de devant (colonne, demi-largeur de chaque rang, de la pointe au pied). */
const GRAND_SAPIN = [0, 0, 1, 1, 2];
const PETIT_SAPIN = [0, 0, 1, 1];
const SAPINS: [number, number[]][] = [[4, PETIT_SAPIN], [22, PETIT_SAPIN], [27, GRAND_SAPIN]];
const SAPIN_JOUR: Rvb = [44, 74, 66];
const SAPIN_NUIT: Rvb = [16, 28, 36];
const SOLEIL: Rvb = [255, 216, 90];
const SOLEIL_BAS: Rvb = [255, 150, 70];
const LUNE: Rvb = [232, 230, 208];
const ETOILES: [number, number][] = [
  [3, 2], [9, 5], [14, 1], [20, 4], [26, 2], [29, 7], [6, 8], [17, 7], [23, 9], [11, 10],
];
/**
 * Relief : hauteur de chaque colonne au-dessus de l'horizon. Deux lignes de collines aux pentes
 * douces (sinusoïdes arrondies au pixel) : au loin, plus hautes et plus pâles ; devant, plus basses.
 */
const COLLINES_LOIN = Array.from({ length: 32 }, (_, x) => Math.round(2.6 + 1.6 * Math.sin((x / 32) * Math.PI * 2 * 0.8 + 0.6)));
const COLLINES_PRES = Array.from({ length: 32 }, (_, x) => Math.max(0, Math.round(0.9 + 1.4 * Math.sin((x / 32) * Math.PI * 2 * 1.1 + 2.6))));

/** Petit nuage en pixels (# = nuage, + = dessous ombré). */
const NUAGE = ["   ##     ", " ##### ## ", "##########", " ++++++++ "];
const NUAGES: [number, number][] = [[-2, 1], [11, 4], [22, 0]];
/** Par temps de neige : une seule rangée tout en haut, le ciel reste visible dessous. */
const NUAGES_NEIGE: [number, number][] = [[-3, -1], [6, 0], [15, -1], [24, 0]];
const NUAGE_JOUR: Rvb = [226, 229, 233];
const NUAGE_NUIT: Rvb = [66, 70, 88];
const NUAGE_PLUIE_JOUR: Rvb = [150, 156, 166];
const NUAGE_PLUIE_NUIT: Rvb = [46, 50, 62];
const PLUIE_JOUR: Rvb = [196, 214, 232];
const PLUIE_NUIT: Rvb = [110, 124, 150];
/** Gouttes de pluie : départ de chaque trait (deux pixels en biais), répété vers le bas. */
const GOUTTES: [number, number][] = [
  [1, 5], [5, 7], [9, 4], [13, 6], [17, 5], [21, 8], [25, 4], [29, 6], [3, 9], [11, 10], [19, 11], [27, 10],
];
const NUAGE_NEIGE_JOUR: Rvb = [150, 160, 176];
const NUAGE_NEIGE_NUIT: Rvb = [50, 56, 78];
const NEIGE_JOUR: Rvb = [250, 252, 255];
const NEIGE_NUIT: Rvb = [168, 180, 210];
/** Flocons : un pixel chacun, dans le ciel seulement (invisibles sur la neige du sol). */
const FLOCONS: [number, number][] = [
  [1, 5], [6, 6], [10, 5], [13, 7], [17, 5], [19, 8], [23, 6], [28, 5], [31, 7], [2, 8], [11, 9], [15, 10], [24, 8],
];
const GRIS: Rvb = [128, 132, 138];

const melange = (a: Rvb, b: Rvb, t: number): Rvb => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t)) as Rvb;
const css = (c: Rvb) => `rgb(${c[0]} ${c[1]} ${c[2]})`;

function couleursCiel(h: number): [Rvb, Rvb] {
  for (let i = 0; i < CIELS.length - 1; i++) {
    const [h0, haut0, bas0] = CIELS[i];
    const [h1, haut1, bas1] = CIELS[i + 1];
    if (h >= h0 && h <= h1) {
      const t = (h - h0) / (h1 - h0);
      return [melange(haut0, haut1, t), melange(bas0, bas1, t)];
    }
  }
  return [CIELS[0][1], CIELS[0][2]];
}

/** 0 en plein jour, 1 en pleine nuit. */
function obscurite(h: number): number {
  if (h >= 8 && h <= 17) return 0;
  if (h >= 20.5 || h <= 5) return 1;
  if (h < 8) return (8 - h) / 3;
  return (h - 17) / 3.5;
}

/** Astre (soleil de 6 h à 18 h, lune de 18 h à 6 h) : position sur sa course en arc. */
function astre(h: number): { x: number; y: number; soleil: boolean } {
  const soleil = h >= 6 && h < 18;
  const t = soleil ? (h - 6) / 12 : ((h - 18 + 24) % 24) / 12;
  const x = Math.round(2 + t * (LARGEUR - 6));
  const y = Math.round(HORIZON - 2 - Math.sin(Math.PI * t) * (HORIZON - 4));
  return { x, y, soleil };
}

export type MeteoCiel = "degage" | "nuageux" | "pluvieux" | "neigeux";

export function dessinerCiel(ctx: CanvasRenderingContext2D, h: number, meteo: MeteoCiel = "degage"): void {
  let [haut, bas] = couleursCiel(h);
  // Temps couvert : ciel terni vers le gris.
  if (meteo === "neigeux") {
    const couvert = melange(CIEL_NEIGE_JOUR, CIEL_NEIGE_NUIT, obscurite(h));
    haut = melange(haut, couvert, 0.85);
    bas = melange(bas, couvert, 0.6);
  } else if (meteo !== "degage") {
    const terne = meteo === "nuageux" ? 0.45 : 0.7;
    haut = melange(haut, melange(GRIS, haut, 0.4), terne);
    bas = melange(bas, melange(GRIS, bas, 0.4), terne);
  }
  // Ciel en bandes (aspect pixel) : 4 nuances du haut vers l'horizon.
  const bandes = 4;
  const ciel = (y: number) => melange(haut, bas, Math.min(bandes - 1, Math.floor((y / HORIZON) * bandes)) / (bandes - 1));
  for (let y = 0; y < HORIZON; y++) {
    ctx.fillStyle = css(ciel(y));
    ctx.fillRect(0, y, LARGEUR, 1);
  }
  const nuit = obscurite(h);
  if (nuit > 0.3 && meteo === "degage") {
    ctx.fillStyle = `rgb(240 236 210 / ${Math.round(Math.min(1, (nuit - 0.3) / 0.5) * 100)}%)`;
    for (const [x, y] of ETOILES) ctx.fillRect(x, y, 1, 1);
  }
  // Sous la pluie ou la neige, ni soleil ni lune : le ciel est couvert.
  const a = meteo === "pluvieux" || meteo === "neigeux" ? null : astre(h);
  if (!a) {
    // ciel couvert
  } else if (a.soleil) {
    const bas = a.y >= HORIZON - 4;
    ctx.fillStyle = css(bas ? SOLEIL_BAS : SOLEIL);
    ctx.fillRect(a.x + 1, a.y, 2, 4);
    ctx.fillRect(a.x, a.y + 1, 4, 2);
  } else {
    // Croissant : un disque de 4 pixels entamé d'un côté par la couleur du ciel.
    ctx.fillStyle = css(LUNE);
    ctx.fillRect(a.x + 1, a.y, 2, 4);
    ctx.fillRect(a.x, a.y + 1, 4, 2);
    for (const [x, y, l, h] of [[a.x + 2, a.y + 1, 2, 1], [a.x + 2, a.y + 2, 2, 1], [a.x + 3, a.y, 1, 1]]) {
      ctx.fillStyle = css(ciel(y));
      ctx.fillRect(x, y, l, h);
    }
  }
  // Nuages par-dessus l'astre, qu'ils cachent en partie.
  if (meteo !== "degage") {
    const clair =
      meteo === "nuageux"
        ? melange(NUAGE_JOUR, NUAGE_NUIT, nuit)
        : meteo === "neigeux"
          ? melange(NUAGE_NEIGE_JOUR, NUAGE_NEIGE_NUIT, nuit)
          : melange(NUAGE_PLUIE_JOUR, NUAGE_PLUIE_NUIT, nuit);
    const ombre = melange(clair, GRIS, 0.35);
    for (const [nx, ny] of meteo === "nuageux" ? NUAGES : meteo === "neigeux" ? NUAGES_NEIGE : [...NUAGES, [5, -1], [16, -1], [27, 2]]) {
      NUAGE.forEach((ligne, dy) => {
        [...ligne].forEach((c, dx) => {
          if (c === " ") return;
          ctx.fillStyle = css(c === "#" ? clair : ombre);
          ctx.fillRect(nx + dx, ny + dy, 1, 1);
        });
      });
    }
  }
  // Collines au loin (pâlies vers la couleur de l'horizon), puis sol et collines devant,
  // plus sombres la nuit (devant l'astre qui se couche).
  // Par temps de neige, elles sont blanches.
  const sol = meteo === "neigeux" ? melange(SOL_NEIGE_JOUR, SOL_NEIGE_NUIT, nuit) : melange(SOL_JOUR, SOL_NUIT, nuit);
  ctx.fillStyle = css(melange(sol, bas, meteo === "neigeux" ? 0.45 : 0.35));
  COLLINES_LOIN.forEach((hauteur, x) => ctx.fillRect(x, HORIZON - hauteur, 1, hauteur));
  ctx.fillStyle = css(sol);
  ctx.fillRect(0, HORIZON, LARGEUR, HAUTEUR - HORIZON);
  COLLINES_PRES.forEach((hauteur, x) => {
    if (hauteur > 0) ctx.fillRect(x, HORIZON - hauteur, 1, hauteur);
  });
  if (meteo === "neigeux") {
    ctx.fillStyle = css(melange(SAPIN_JOUR, SAPIN_NUIT, nuit));
    for (const [x, rangs] of SAPINS) {
      const haut = HORIZON - COLLINES_PRES[x] + 1 - rangs.length;
      rangs.forEach((l, y) => ctx.fillRect(x - l, haut + y, 2 * l + 1, 1));
    }
  }
  // Pluie : petits traits en biais sous les nuages, jusqu'au sol.
  if (meteo === "pluvieux") {
    const goutte = melange(PLUIE_JOUR, PLUIE_NUIT, nuit);
    ctx.fillStyle = `rgb(${goutte[0]} ${goutte[1]} ${goutte[2]} / 75%)`;
    for (const [gx, gy] of GOUTTES) {
      for (let y = gy; y < HAUTEUR; y += 7) {
        ctx.fillRect(gx - Math.floor((y - gy) / 3), y, 1, 1);
        ctx.fillRect(gx - Math.floor((y - gy) / 3) - 1, y + 1, 1, 1);
      }
    }
  }
  if (meteo === "neigeux") {
    ctx.fillStyle = css(melange(NEIGE_JOUR, NEIGE_NUIT, nuit));
    for (const [x, y] of FLOCONS) ctx.fillRect(x, y, 1, 1);
  }
}
