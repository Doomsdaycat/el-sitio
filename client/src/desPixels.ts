// Dés en pixels pour l'animation des lancers : de vrais volumes (D4, D6, D8, D10, D12, D20) tournés
// en 3D, dessinés dans une petite toile agrandie sans lissage (pixels nets), teinte ivoire, numéro
// au centre en chiffres pixel. Aussi les petits effets de chaque côté du verdict : étincelles
// (Dragon) et flammes (Démon). Rien ici ne tire de dé : le serveur l'a déjà fait.

type Vec = [number, number, number];
type Mat = [Vec, Vec, Vec];
export type Couleur = [number, number, number];
/** Cinq tons, du plus sombre (contour) au plus clair (reflet). */
export type Palette = [Couleur, Couleur, Couleur, Couleur, Couleur];

export const IVOIRE: Palette = [[62, 44, 30], [128, 100, 72], [186, 160, 120], [222, 202, 162], [246, 234, 208]];
export const OR: Palette = [[86, 56, 10], [168, 118, 28], [218, 168, 58], [243, 213, 143], [255, 242, 196]];
export const SANG: Palette = [[42, 10, 10], [112, 30, 28], [170, 60, 48], [208, 100, 78], [234, 150, 120]];
export const TERNE: Palette = [[40, 42, 40], [78, 82, 78], [108, 112, 106], [134, 138, 130], [156, 160, 152]];
export const CHIFFRE_REUSSITE: Couleur = [52, 80, 30];
export const CHIFFRE_ECHEC: Couleur = [150, 40, 34];
export const CHIFFRE_DEMON: Couleur = [20, 4, 4];

/** Taille de la toile d'un dé, en pixels « logiques » (agrandie à l'affichage). */
export const TAILLE_DE = 64;

// Chiffres de 3 × 5 pixels.
const CHIFFRES: Record<string, string[]> = {
  "0": ["111", "101", "101", "101", "111"],
  "1": ["010", "110", "010", "010", "111"],
  "2": ["111", "001", "111", "100", "111"],
  "3": ["111", "001", "111", "001", "111"],
  "4": ["101", "101", "111", "001", "001"],
  "5": ["111", "100", "111", "001", "111"],
  "6": ["111", "100", "111", "101", "111"],
  "7": ["111", "001", "010", "010", "010"],
  "8": ["111", "101", "111", "101", "111"],
  "9": ["111", "101", "111", "001", "111"],
  "+": ["000", "010", "111", "010", "000"],
  "-": ["000", "000", "111", "000", "000"],
  "?": ["111", "001", "011", "000", "010"],
};

const sous = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scal = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vect = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unite = (a: Vec): Vec => {
  const l = Math.hypot(...a);
  return [a[0] / l, a[1] / l, a[2] / l];
};
const appliquer = (m: Mat, v: Vec): Vec => [scal(m[0], v), scal(m[1], v), scal(m[2], v)];
const composer = (a: Mat, b: Mat): Mat =>
  a.map((r) => [0, 1, 2].map((j) => r[0] * b[0][j] + r[1] * b[1][j] + r[2] * b[2][j])) as Mat;

/** Rotation d'angle `t` autour de l'axe `u` (unitaire). */
export function rotation(u: Vec, t: number): Mat {
  const [x, y, z] = u;
  const c = Math.cos(t);
  const s = Math.sin(t);
  const k = 1 - c;
  return [
    [c + x * x * k, x * y * k - z * s, x * z * k + y * s],
    [y * x * k + z * s, c + y * y * k, y * z * k - x * s],
    [z * x * k - y * s, z * y * k + x * s, c + z * z * k],
  ];
}

function aligner(a: Vec, b: Vec): Mat {
  const v = vect(a, b);
  const c = scal(a, b);
  if (Math.hypot(...v) < 1e-6) return rotation([1, 0, 0], c > 0 ? 0 : Math.PI);
  return rotation(unite(v), Math.acos(Math.max(-1, Math.min(1, c))));
}

interface Face {
  sommets: number[];
  normale: Vec;
}
interface Solide {
  sommets: Vec[];
  faces: Face[];
}

/** Ramène le solide dans la sphère unité et range les sommets de chaque face autour de son centre. */
function solide(brut: Vec[], faces: number[][]): Solide {
  const r = Math.max(...brut.map((v) => Math.hypot(...v)));
  const sommets = brut.map((v) => [v[0] / r, v[1] / r, v[2] / r] as Vec);
  return {
    sommets,
    faces: faces.map((f) => {
      const somme = f.reduce<Vec>((s, i) => [s[0] + sommets[i][0], s[1] + sommets[i][1], s[2] + sommets[i][2]], [0, 0, 0]);
      const centre: Vec = [somme[0] / f.length, somme[1] / f.length, somme[2] / f.length];
      const normale = unite(somme);
      const u = unite(sous(sommets[f[0]], centre));
      const w = vect(normale, u);
      const angle = (i: number) => Math.atan2(scal(sous(sommets[i], centre), w), scal(sous(sommets[i], centre), u));
      return { sommets: [...f].sort((a, b) => angle(a) - angle(b)), normale };
    }),
  };
}

/** Triangles dont les trois côtés mesurent `d` (faces des solides réguliers). */
function triangles(v: Vec[], d: number): number[][] {
  const f: number[][] = [];
  const cote = (a: number, b: number) => Math.abs(Math.hypot(...sous(v[a], v[b])) - d) < 1e-3;
  for (let i = 0; i < v.length; i++)
    for (let j = i + 1; j < v.length; j++) for (let k = j + 1; k < v.length; k++) if (cote(i, j) && cote(j, k) && cote(i, k)) f.push([i, j, k]);
  return f;
}

const PHI = (1 + Math.sqrt(5)) / 2;
const ICO: Vec[] = [
  [0, 1, PHI], [0, 1, -PHI], [0, -1, PHI], [0, -1, -PHI], [1, PHI, 0], [1, -PHI, 0],
  [-1, PHI, 0], [-1, -PHI, 0], [PHI, 0, 1], [PHI, 0, -1], [-PHI, 0, 1], [-PHI, 0, -1],
];
const ICO_FACES = triangles(ICO, 2);
const DODE: Vec[] = ICO_FACES.map((f) => unite(f.reduce<Vec>((s, i) => [s[0] + ICO[i][0], s[1] + ICO[i][1], s[2] + ICO[i][2]], [0, 0, 0])));
const DODE_FACES = ICO.map((_, v) => ICO_FACES.flatMap((f, k) => (f.includes(v) ? [k] : [])));
const D10: Vec[] = [[0, 0, 1]];
for (let k = 0; k < 5; k++) D10.push([Math.cos((k * 2 * Math.PI) / 5), Math.sin((k * 2 * Math.PI) / 5), 0.12]);
for (let k = 0; k < 5; k++) D10.push([Math.cos(((k + 0.5) * 2 * Math.PI) / 5), Math.sin(((k + 0.5) * 2 * Math.PI) / 5), -0.12]);
D10.push([0, 0, -1]);
const D10_FACES: number[][] = [];
for (let k = 0; k < 5; k++) {
  D10_FACES.push([0, 1 + k, 6 + k, 1 + ((k + 1) % 5)]);
  D10_FACES.push([11, 6 + k, 1 + ((k + 1) % 5), 6 + ((k + 1) % 5)]);
}
const OCTA: Vec[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

export type Forme = 4 | 6 | 8 | 10 | 12 | 20;

const SOLIDES: Record<Forme, Solide> = {
  4: solide([[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]], [[0, 1, 2], [0, 1, 3], [0, 2, 3], [1, 2, 3]]),
  6: solide(
    [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]],
    [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [0, 3, 7, 4]],
  ),
  8: solide(OCTA, triangles(OCTA, Math.SQRT2)),
  10: solide(D10, D10_FACES),
  12: solide(DODE, DODE_FACES),
  20: solide(ICO, ICO_FACES),
};

/** Forme dessinée pour un dé de `faces` faces (D3 : un D6, D100 : un D20). */
export function formeDuDe(faces: number): Forme {
  if (faces <= 4) return 4;
  if (faces <= 6) return 6;
  if (faces <= 8) return 8;
  if (faces <= 10) return 10;
  if (faces <= 12) return 12;
  return 20;
}

const VUE = unite([0.38, 0.52, 1]);
const LUMIERE = unite([-0.55, 0.75, 0.55]);

/** Position d'arrivée de chaque dé (le D6 posé sur un coin, en vue isométrique). */
const REPOS = {} as Record<Forme, Mat>;
for (const f of [8, 12, 20] as Forme[]) REPOS[f] = composer(rotation(VUE, 0.35), aligner(SOLIDES[f].faces[0].normale, VUE));
{
  const a = aligner(unite([1, 1, 1]), [0, 0, 1]);
  const haut = appliquer(a, [0, 1, 0]);
  const b = composer(rotation([0, 0, 1], Math.PI / 2 - Math.atan2(haut[1], haut[0])), a);
  REPOS[6] = composer(rotation([1, 0, 0], 0.22), composer(rotation([0, 1, 0], 0.12), b));
}
REPOS[4] = composer(rotation([1, 0, 0], -0.5), aligner(unite([1, 1, 1]), [0, 1, 0]));
REPOS[10] = composer(rotation([1, 0, 0], -1.1), rotation([0, 0, 1], 0.3));

/** Une rotation de lancer : axe au hasard, plusieurs tours, qui ralentit jusqu'à la position d'arrivée. */
export interface Roulis {
  axe: Vec;
  tours: number;
}
export function nouveauRoulis(): Roulis {
  return { axe: unite([Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5]), tours: (5 + Math.random() * 3) * Math.PI };
}
/** Orientation du dé à l'instant `e` du ralenti (0 : début, 1 : posé). */
export function orientation(forme: Forme, roulis: Roulis, e: number): Mat {
  return composer(REPOS[forme], rotation(roulis.axe, roulis.tours * (1 - e)));
}
export const orientationRepos = (forme: Forme): Mat => REPOS[forme];

function dansPolygone(p: [number, number][], x: number, y: number): boolean {
  let dedans = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i];
    const [xj, yj] = p[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dedans = !dedans;
  }
  return dedans;
}

type Pixel = (x: number, y: number, c: Couleur) => void;

function trait(px: Pixel, x0: number, y0: number, x1: number, y1: number, c: Couleur) {
  x0 = Math.round(x0);
  y0 = Math.round(y0);
  x1 = Math.round(x1);
  y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let e = dx + dy;
  for (let n = 0; n < 400; n++) {
    px(x0, y0, c);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * e;
    if (e2 >= dy) {
      e += dy;
      x0 += sx;
    }
    if (e2 <= dx) {
      e += dx;
      y0 += sy;
    }
  }
}

/** Écrit un texte en chiffres pixel (3 × 5, agrandis `echelle` fois), centré en (cx, cy). */
function texte(px: Pixel, s: string, cx: number, cy: number, echelle: number, encre: Couleur, contour: Couleur | null) {
  const l = (s.length * 4 - 1) * echelle;
  const x0 = Math.round(cx - l / 2);
  const y0 = Math.round(cy - (5 * echelle) / 2);
  const poser = (ox: number, oy: number, c: Couleur) =>
    [...s].forEach((ch, k) =>
      (CHIFFRES[ch] ?? CHIFFRES["?"]).forEach((ligne, j) =>
        [...ligne].forEach((b, i) => {
          if (b !== "1") return;
          for (let a = 0; a < echelle; a++) for (let bb = 0; bb < echelle; bb++) px(x0 + (k * 4 + i) * echelle + a + ox, y0 + j * echelle + bb + oy, c);
        }),
      ),
    );
  if (contour) for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [1, -1], [-1, 1]]) poser(a, b, contour);
  poser(0, 0, encre);
}

function toile(cv: HTMLCanvasElement) {
  const g = cv.getContext("2d")!;
  const l = cv.width;
  const h = cv.height;
  const img = g.createImageData(l, h);
  const px: Pixel = (x, y, c) => {
    if (x < 0 || y < 0 || x >= l || y >= h) return;
    const k = (y * l + x) * 4;
    img.data[k] = c[0];
    img.data[k + 1] = c[1];
    img.data[k + 2] = c[2];
    img.data[k + 3] = 255;
  };
  return { l, h, px, finir: () => g.putImageData(img, 0, 0) };
}

/**
 * Dessine un dé dans la toile (carrée, TAILLE_DE pixels) : ombre au sol, faces éclairées, arêtes,
 * contour sombre, et la valeur au centre du dé (null : pas de chiffre).
 */
export function dessinerDe(
  cv: HTMLCanvasElement,
  forme: Forme,
  m: Mat,
  pal: Palette,
  valeur: string | null,
  o: { saut?: number; chiffre?: Couleur; barre?: boolean } = {},
): void {
  const { l: n, px, finir } = toile(cv);
  const masque = new Uint8Array(n * n);
  const s = n * 0.3;
  const cx = n / 2;
  const cy = n / 2 - (o.saut ?? 0) * n * 0.12 - n * 0.04;
  const sol = n / 2 + s * 1.05 + n * 0.02;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const a = (x + 0.5 - n / 2) / (s * 0.95);
      const b = (y + 0.5 - sol) / (s * 0.22);
      if (a * a + b * b < 1) px(x, y, [14, 17, 15]);
    }
  const so = SOLIDES[forme];
  const p = so.sommets.map((v) => {
    const q = appliquer(m, v);
    return [cx + q[0] * s, cy - q[1] * s] as [number, number];
  });
  const visibles = so.faces.map((f) => ({ f, n: appliquer(m, f.normale) })).filter((x) => x.n[2] > 0.02);
  for (const { f, n: normale } of visibles) {
    const poly = f.sommets.map((i) => p[i]);
    const l = Math.max(0, scal(normale, LUMIERE));
    const ton = l > 0.82 ? 4 : l > 0.55 ? 3 : l > 0.28 ? 2 : 1;
    const seuil = ton === 3 ? 0.75 : ton === 2 ? 0.48 : 0.21;
    const xs = poly.map((q) => q[0]);
    const ys = poly.map((q) => q[1]);
    for (let y = Math.max(0, Math.floor(Math.min(...ys))); y <= Math.min(n - 1, Math.floor(Math.max(...ys))); y++)
      for (let x = Math.max(0, Math.floor(Math.min(...xs))); x <= Math.min(n - 1, Math.floor(Math.max(...xs))); x++)
        if (dansPolygone(poly, x + 0.5, y + 0.5)) {
          // Tramage d'un pixel sur deux vers le ton suivant : dégradé façon pixel art.
          px(x, y, pal[ton < 4 && l > seuil && (x + y) % 2 === 1 ? ton + 1 : ton]);
          masque[y * n + x] = 1;
        }
  }
  for (const { f } of visibles)
    for (let i = 0; i < f.sommets.length; i++) {
      const a = p[f.sommets[i]];
      const b = p[f.sommets[(i + 1) % f.sommets.length]];
      trait((x, y, c) => x >= 0 && y >= 0 && x < n && y < n && masque[y * n + x] && px(x, y, c), a[0], a[1], b[0], b[1], pal[1]);
    }
  let x0 = n;
  let x1 = 0;
  let y0 = n;
  let y1 = 0;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      if (!masque[y * n + x]) continue;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
      const bord = x === 0 || y === 0 || x === n - 1 || y === n - 1 || !masque[y * n + x - 1] || !masque[y * n + x + 1] || !masque[(y - 1) * n + x] || !masque[(y + 1) * n + x];
      if (bord) px(x, y, pal[0]);
    }
  if (valeur !== null && x1 >= x0) texte(px, valeur, (x0 + x1 + 1) / 2, (y0 + y1 + 1) / 2, 2, o.chiffre ?? pal[0], pal[4]);
  if (o.barre) {
    const rouge: Couleur = [217, 100, 90];
    for (let i = -1; i <= 1; i++) {
      trait(px, n * 0.22, n * 0.22 + i, n * 0.78, n * 0.78 + i, rouge);
      trait(px, n * 0.78, n * 0.22 + i, n * 0.22, n * 0.78 + i, rouge);
    }
  }
  finir();
}

/** Plaque ivoire d'une valeur fixe (« +8 », « −2 ») à côté des dés. */
export function dessinerPlaque(cv: HTMLCanvasElement, valeur: string): void {
  const { l, h, px, finir } = toile(cv);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < l; x++) {
      const coin = (x < 2 || x >= l - 2) && (y < 2 || y >= h - 2) && !((x === 1 || x === l - 2) && (y === 1 || y === h - 2));
      if (coin) continue;
      const bord = x === 0 || y === 0 || x === l - 1 || y === h - 1 || ((x === 1 || x === l - 2) && (y === 1 || y === h - 2));
      px(x, y, bord ? IVOIRE[0] : y < h / 2 ? IVOIRE[4] : IVOIRE[3]);
    }
  texte(px, valeur, l / 2, h / 2, 2, IVOIRE[0], null);
  finir();
}

// ===== Effets de chaque côté du verdict (toiles de 16 × 16) =====

const ETINCELLE: Couleur[] = [[176, 124, 32], [218, 168, 58], [243, 213, 143], [255, 242, 196]];
const FEU: Couleur[] = [[96, 22, 20], [150, 46, 38], [196, 74, 62], [217, 100, 90], [240, 156, 130]];
const ETOILES: [number, number, number, number][] = [[7, 8, 4, 0], [12, 3, 2, 0.35], [3, 13, 2, 0.7]];

/** Trois étoiles qui s'allument et s'éteignent chacune à son rythme (`t` en ms). */
export function dessinerEtincelles(cv: HTMLCanvasElement, t: number, decalage: number): void {
  const { px, finir } = toile(cv);
  for (const [x, y, bras, phase] of ETOILES) {
    const v = Math.sin((t / 1000 + phase + decalage) * Math.PI * 2);
    if (v <= 0) continue;
    const longueur = Math.max(1, Math.round(v * bras));
    px(x, y, ETINCELLE[3]);
    for (let i = 1; i <= longueur; i++) {
      const c = i === longueur ? ETINCELLE[1] : ETINCELLE[2];
      px(x + i, y, c);
      px(x - i, y, c);
      px(x, y + i, c);
      px(x, y - i, c);
    }
  }
  finir();
}

/** Flamme en goutte : boule ronde en bas, pointe qui ondule, braise qui s'échappe. */
export function dessinerFlamme(cv: HTMLCanvasElement, t: number, decalage: number): void {
  const { px, finir } = toile(cv);
  const s = t * 0.012 + decalage * 7;
  const r = 3.6;
  const hb = r + 0.5;
  const pointe = 14.5 + Math.sin(s * 1.7) * 1.2;
  for (let y = 0; y < 16; y++) {
    const yb = 15 - y + 0.5;
    let demi: number;
    if (yb <= hb) demi = Math.sqrt(Math.max(0, r * r - (hb - yb) * (hb - yb)));
    else {
      const k = (yb - hb) / (pointe - hb);
      demi = k >= 1 ? 0 : r * Math.pow(1 - k, 1.3);
    }
    if (demi <= 0) continue;
    const montee = Math.max(0, (yb - hb) / (pointe - hb));
    const cx = 8 + Math.sin(s + yb * 0.5) * montee * 2.2;
    for (let x = 0; x < 16; x++) {
      const d = Math.abs(x + 0.5 - cx);
      if (d > demi) continue;
      const q = d / demi;
      px(x, y, q > 0.8 ? FEU[1] : q < 0.45 && yb < hb + 3 ? FEU[4] : q < 0.6 ? FEU[3] : FEU[2]);
    }
  }
  const ph = (t / 900 + decalage) % 1;
  if (ph < 0.8) px(Math.round(8 + Math.sin(t / 200 + decalage * 5) * 3), Math.round(1 + (1 - ph) * 2 - ph * 2), FEU[3]);
  finir();
}
