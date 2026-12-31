// Dessin des décors du champ de bataille dans un canvas, sans image : chaque décor est tracé dans sa
// case et se raccorde aux cases voisines du même genre (mur, muret, rivière, chemin, plateforme). Le détail
// (pierres, feuillage, planches) dépend de la case, pas du hasard : il ne bouge pas d'un affichage
// à l'autre. Sert à la carte (CarteDecors.tsx) et aux vignettes de la palette (ChoixDecor.tsx).

import type { IdDecor } from "../../shared/decors.ts";
import { DECOR } from "./couleurs.ts";

interface CaseDecor {
  col: number;
  lig: number;
  decor: IdDecor;
}
interface Voisins {
  n: boolean;
  s: boolean;
  o: boolean;
  e: boolean;
}

type Ctx = CanvasRenderingContext2D;

/** Nombre de 0 à 1, toujours le même pour une case et un rang. */
function alea(col: number, lig: number, i: number): number {
  let h = Math.imul(col + 101, 374761393) ^ Math.imul(lig + 211, 668265263) ^ Math.imul(i + 1, 1540483477);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

/** Du dessous vers le dessus : le sol, les plateformes, les échelles, les murs, la végétation. */
const PASSES: IdDecor[][] = [
  ["chemin-terre", "chemin-paves"],
  ["difficile"],
  ["riviere"],
  ["plateforme-terre", "plateforme-bois"],
  ["echelle"],
  ["muret-terre", "muret-pierre", "mur"],
  ["buisson"],
  ["arbre"],
];
const MURS: IdDecor[] = ["muret-terre", "muret-pierre", "mur"];
const CHEMINS: IdDecor[] = ["chemin-terre", "chemin-paves"];
const PLATEFORMES: IdDecor[] = ["plateforme-terre", "plateforme-bois"];

function disque(ctx: Ctx, x: number, y: number, r: number, couleur: string): void {
  ctx.fillStyle = couleur;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/** Rectangle d'une case reculé d'une marge sur ses bords libres, arrondi à ses coins libres. */
function formeRaccordee(v: Voisins, marge: number, arrondi: number): Path2D {
  const x1 = v.o ? 0 : marge;
  const y1 = v.n ? 0 : marge;
  const x2 = v.e ? 1 : 1 - marge;
  const y2 = v.s ? 1 : 1 - marge;
  const p = new Path2D();
  const r = (a: boolean, b: boolean) => (a || b ? 0 : arrondi);
  p.roundRect(x1, y1, x2 - x1, y2 - y1, [r(v.n, v.o), r(v.n, v.e), r(v.s, v.e), r(v.s, v.o)]);
  return p;
}

/** Bande au milieu de la case, prolongée vers les voisins ; seule ou au bout, elle traverse la case. */
function formeBande(v: Voisins, largeur: number): Path2D {
  const nombre = Number(v.n) + Number(v.s) + Number(v.o) + Number(v.e);
  const horizontal = nombre === 0 || (nombre === 1 && (v.o || v.e));
  const vertical = nombre === 1 && (v.n || v.s);
  const a = (1 - largeur) / 2;
  const b = a + largeur;
  const p = new Path2D();
  p.rect(a, a, largeur, largeur);
  if (v.o || horizontal) p.rect(0, a, a + 0.01, largeur);
  if (v.e || horizontal) p.rect(b - 0.01, a, a + 0.01, largeur);
  if (v.n || vertical) p.rect(a, 0, largeur, a + 0.01);
  if (v.s || vertical) p.rect(a, b - 0.01, largeur, a + 0.01);
  return p;
}

const largeurMur = (d: IdDecor) => (d === "mur" ? 0.62 : 0.4);

/** Rangées de pierres décalées, sur toute la case (la forme du mur les découpe). */
function pierres(ctx: Ctx, c: CaseDecor, colonnes: number, rangees: number, teintes: readonly string[], arrondi = 0.03): void {
  const l = 1 / colonnes;
  const h = 1 / rangees;
  for (let j = 0; j < rangees; j++) {
    const decale = j % 2 ? l / 2 : 0;
    for (let i = -1; i <= colonnes; i++) {
      const k = j * 17 + i * 5 + 40;
      ctx.fillStyle = teintes[Math.floor(alea(c.col, c.lig, k) * teintes.length) % teintes.length];
      ctx.beginPath();
      ctx.roundRect(i * l + decale + 0.012, j * h + 0.012, l - 0.024, h - 0.024, arrondi);
      ctx.fill();
    }
  }
}

function dessinerMur(ctx: Ctx, c: CaseDecor, v: Voisins): void {
  const forme = formeBande(v, largeurMur(c.decor));
  const mur = c.decor === "mur";
  ctx.fillStyle = mur ? DECOR.joint : c.decor === "muret-pierre" ? DECOR.jointMuret : DECOR.terreSombre;
  ctx.fill(forme);
  ctx.save();
  ctx.clip(forme);
  if (mur) pierres(ctx, c, 3, 5, DECOR.pierresMur);
  else if (c.decor === "muret-pierre") pierres(ctx, c, 4, 6, DECOR.pierresMuret);
  else {
    ctx.fillStyle = DECOR.terre;
    ctx.fill(formeBande(v, largeurMur(c.decor) - 0.12));
    for (let i = 0; i < 16; i++) {
      disque(ctx, alea(c.col, c.lig, i), alea(c.col, c.lig, i + 30), 0.018 + 0.022 * alea(c.col, c.lig, i + 60), i % 3 ? DECOR.terreClaire : DECOR.herbe);
    }
  }
  ctx.restore();
}

function dessinerPlateforme(ctx: Ctx, c: CaseDecor, v: Voisins): void {
  const bois = c.decor === "plateforme-bois";
  const forme = formeRaccordee(v, 0.03, bois ? 0.03 : 0.14);
  ctx.save();
  ctx.clip(forme);
  if (bois) {
    for (let j = 0; j < 4; j++) {
      ctx.fillStyle = DECOR.planches[Math.floor(alea(0, c.lig * 4 + j, 3) * DECOR.planches.length) % DECOR.planches.length];
      ctx.fillRect(0, j / 4, 1, 0.25);
      ctx.fillStyle = DECOR.boisSombre;
      ctx.fillRect(0, j / 4, 1, 0.018);
      // Bout de planche, décalé d'une rangée à l'autre.
      const x = 0.15 + 0.7 * alea(c.col, c.lig, j);
      if (alea(c.col, c.lig, j + 9) > 0.45) {
        ctx.fillRect(x, j / 4, 0.014, 0.25);
        disque(ctx, x - 0.05, j / 4 + 0.125, 0.014, DECOR.boisSombre);
        disque(ctx, x + 0.06, j / 4 + 0.125, 0.014, DECOR.boisSombre);
      }
    }
  } else {
    ctx.fillStyle = DECOR.terreClaire;
    ctx.fillRect(0, 0, 1, 1);
    for (let i = 0; i < 10; i++) {
      disque(ctx, alea(c.col, c.lig, i), alea(c.col, c.lig, i + 30), 0.02 + 0.03 * alea(c.col, c.lig, i + 60), i % 2 ? DECOR.terre : DECOR.herbe);
    }
  }
  // Bords libres : le flanc de la plateforme, plus haut en bas (elle paraît surélevée).
  const flanc = bois ? DECOR.boisSombre : DECOR.terreSombre;
  ctx.fillStyle = flanc;
  const bord = bois ? 0.05 : 0.07;
  if (!v.n) ctx.fillRect(0, 0, 1, bord);
  if (!v.o) ctx.fillRect(0, 0, bord, 1);
  if (!v.e) ctx.fillRect(1 - bord, 0, bord, 1);
  if (!v.s) {
    ctx.fillRect(0, 0.83, 1, 0.17);
    ctx.fillStyle = bois ? DECOR.boisFlanc : DECOR.terre;
    for (let i = 0; i < 4; i++) ctx.fillRect(i / 4 + 0.06, 0.86, bois ? 0.12 : 0.04, 0.11);
  }
  ctx.restore();
}

function dessinerRiviere(ctx: Ctx, c: CaseDecor, v: Voisins): void {
  ctx.fillStyle = DECOR.rive;
  ctx.fill(formeRaccordee(v, 0.02, 0.3));
  ctx.fillStyle = DECOR.eau;
  ctx.fill(formeRaccordee(v, 0.09, 0.26));
  ctx.strokeStyle = DECOR.eauClaire;
  ctx.lineWidth = 0.028;
  ctx.lineCap = "round";
  for (let i = 0; i < 3; i++) {
    const x = 0.16 + 0.42 * alea(c.col, c.lig, i);
    const y = 0.25 + i * 0.25 + 0.08 * alea(c.col, c.lig, i + 7);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 0.07, y - 0.06, x + 0.14, y);
    ctx.quadraticCurveTo(x + 0.21, y + 0.06, x + 0.28, y);
    ctx.stroke();
  }
}

/** Chemin : un peu plus étroit que la case, à plat (ni ombre ni flanc) ; la terre et les pavés se raccordent. */
function dessinerChemin(ctx: Ctx, c: CaseDecor, v: Voisins): void {
  const paves = c.decor === "chemin-paves";
  const forme = formeRaccordee(v, 0.08, 0.24);
  ctx.fillStyle = paves ? DECOR.jointPave : DECOR.terre;
  ctx.fill(forme);
  ctx.save();
  ctx.clip(forme);
  if (paves) pierres(ctx, c, 4, 4, DECOR.paves, 0.08);
  else {
    ctx.fillStyle = DECOR.terreClaire;
    ctx.fill(formeRaccordee(v, 0.16, 0.2));
    // Terre tassée par endroits, puis quelques gravillons.
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = DECOR.terre;
      ctx.beginPath();
      ctx.ellipse(alea(c.col, c.lig, i), alea(c.col, c.lig, i + 30), 0.06 + 0.08 * alea(c.col, c.lig, i + 60), 0.02 + 0.02 * alea(c.col, c.lig, i + 80), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 7; i++) disque(ctx, alea(c.col, c.lig, i + 100), alea(c.col, c.lig, i + 130), 0.014 + 0.012 * alea(c.col, c.lig, i + 160), DECOR.pierresMuret[i % DECOR.pierresMuret.length]);
  }
  ctx.restore();
}

function dessinerDifficile(ctx: Ctx, c: CaseDecor, v: Voisins): void {
  ctx.fillStyle = DECOR.eboulisVoile;
  ctx.fill(formeRaccordee(v, 0.03, 0.2));
  for (let i = 0; i < 8; i++) {
    const x = 0.14 + 0.72 * alea(c.col, c.lig, i);
    const y = 0.14 + 0.72 * alea(c.col, c.lig, i + 20);
    const r = 0.035 + 0.06 * alea(c.col, c.lig, i + 40);
    // Petit caillou anguleux, avec son ombre.
    const caillou = (dx: number, dy: number, couleur: string) => {
      ctx.fillStyle = couleur;
      ctx.beginPath();
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 + i;
        const d = r * (0.75 + 0.45 * alea(c.col + k, c.lig, i + 60));
        ctx.lineTo(x + dx + Math.cos(a) * d, y + dy + Math.sin(a) * d);
      }
      ctx.closePath();
      ctx.fill();
    };
    caillou(0.018, 0.022, DECOR.ombre);
    caillou(0, 0, DECOR.pierresMuret[i % DECOR.pierresMuret.length]);
  }
}

function dessinerEchelle(ctx: Ctx, plateforme: Voisins): void {
  // Couchée vers la plateforme voisine, et posée un peu dessus.
  const couchee = !plateforme.n && !plateforme.s && (plateforme.o || plateforme.e);
  ctx.save();
  ctx.translate(0.5, 0.5);
  if (couchee) ctx.rotate(plateforme.e ? Math.PI / 2 : -Math.PI / 2);
  else if (plateforme.s && !plateforme.n) ctx.rotate(Math.PI);
  ctx.lineCap = "round";
  for (const [dx, couleur] of [
    [0.03, DECOR.ombre],
    [0, DECOR.echelle],
  ] as const) {
    ctx.strokeStyle = couleur;
    ctx.lineWidth = 0.075;
    ctx.beginPath();
    for (const x of [-0.19, 0.19]) {
      ctx.moveTo(x + dx, 0.42 + dx);
      ctx.lineTo(x + dx, -0.6 + dx);
    }
    ctx.stroke();
    ctx.lineWidth = 0.055;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      ctx.moveTo(-0.19 + dx, 0.3 - i * 0.19 + dx);
      ctx.lineTo(0.19 + dx, 0.3 - i * 0.19 + dx);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** Feuillage vu du dessus : des touffes sombres, puis de plus claires vers la lumière (en haut à gauche). */
function dessinerFeuillage(ctx: Ctx, c: CaseDecor, rayon: number, touffes: number, teintes: readonly string[]): void {
  const tourne = alea(c.col, c.lig, 1) * Math.PI;
  const couronne = (d: number, r: number, dx: number, couleur: string) => {
    for (let i = 0; i < touffes; i++) {
      const a = tourne + (i / touffes) * Math.PI * 2;
      const k = 0.85 + 0.3 * alea(c.col, c.lig, i + 10);
      disque(ctx, 0.5 + dx + Math.cos(a) * d * k, 0.5 + dx + Math.sin(a) * d * k, r * k, couleur);
    }
    disque(ctx, 0.5 + dx, 0.5 + dx, d, couleur);
  };
  couronne(rayon * 0.62, rayon * 0.42, 0.045, DECOR.ombre);
  couronne(rayon * 0.62, rayon * 0.42, 0, teintes[0]);
  couronne(rayon * 0.5, rayon * 0.34, -0.03, teintes[1]);
  couronne(rayon * 0.24, rayon * 0.2, -0.09, teintes[2]);
}

function dessinerUn(ctx: Ctx, c: CaseDecor, voisins: (ids: IdDecor[]) => Voisins): void {
  switch (c.decor) {
    case "difficile":
      return dessinerDifficile(ctx, c, voisins(["difficile"]));
    case "riviere":
      return dessinerRiviere(ctx, c, voisins(["riviere"]));
    case "chemin-terre":
    case "chemin-paves":
      return dessinerChemin(ctx, c, voisins(CHEMINS));
    case "plateforme-bois":
    case "plateforme-terre":
      return dessinerPlateforme(ctx, c, voisins([c.decor]));
    case "echelle":
      return dessinerEchelle(ctx, voisins(PLATEFORMES));
    case "muret-terre":
    case "muret-pierre":
    case "mur":
      return dessinerMur(ctx, c, voisins(MURS));
    case "buisson":
      return dessinerFeuillage(ctx, c, 0.38, 6, DECOR.buisson);
    case "arbre":
      return dessinerFeuillage(ctx, c, 0.54, 9, DECOR.arbre);
  }
}

/**
 * Dessine des décors. `coin` donne le coin haut-gauche d'une case dans le canvas, `t` sa taille ;
 * `tous` sert à trouver les voisins (décors cachés compris).
 */
export function dessinerDecors(ctx: Ctx, cases: CaseDecor[], tous: Record<string, IdDecor>, coin: (col: number, lig: number) => { x: number; y: number }, t: number): void {
  for (const passe of PASSES) {
    const ici = cases.filter((c) => passe.includes(c.decor));
    const voisinsDe = (c: CaseDecor) => (ids: IdDecor[]): Voisins => {
      const a = (dc: number, dl: number) => {
        const d = tous[`${c.col + dc},${c.lig + dl}`];
        return d !== undefined && ids.includes(d);
      };
      return { n: a(0, -1), s: a(0, 1), o: a(-1, 0), e: a(1, 0) };
    };
    const dansCase = (c: CaseDecor, decalage: number, dessin: () => void) => {
      const p = coin(c.col, c.lig);
      ctx.save();
      ctx.translate(p.x + decalage * t, p.y + decalage * t);
      ctx.scale(t, t);
      dessin();
      ctx.restore();
    };
    // Ombres d'abord, pour qu'aucune ne tombe sur la case voisine du même mur.
    for (const c of ici) {
      const mur = MURS.includes(c.decor);
      if (!mur && !PLATEFORMES.includes(c.decor)) continue;
      dansCase(c, mur ? 0.06 : 0.1, () => {
        ctx.fillStyle = DECOR.ombre;
        ctx.fill(mur ? formeBande(voisinsDe(c)(MURS), largeurMur(c.decor)) : formeRaccordee(voisinsDe(c)([c.decor]), 0.03, 0.1));
      });
    }
    for (const c of ici) dansCase(c, 0, () => dessinerUn(ctx, c, voisinsDe(c)));
  }
}
