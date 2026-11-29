// Brouillard de guerre des scènes immersives : calque noir uni (cases cachées) qui déborde en
// fondu sur les cases révélées voisines, et aperçu de la zone que le MJ révèle ou recouvre.

import Konva from "konva";
import { useEffect, useMemo, useRef } from "react";
import { Image as ImageKonva, Shape } from "react-konva";
import { type Case, type Grille } from "../../shared/carte.ts";
import { casesDuRectangle, cleCase, type Brouillard } from "../../shared/brouillard.ts";
import { BROUILLARD, BROUILLARD_TRANSPARENT, GRIS_RECOUVRIR, OMBRE, OR_CLAIR, OR_CLAIR_LEGER } from "./couleurs.ts";

/** Toutes les cases qui touchent l'image (la grille peut déborder un peu sur les bords). */
export function casesDeLImage(l: number, h: number, g: Grille): Case[] {
  const colMin = Math.floor(-g.decalageX / g.taille);
  const ligMin = Math.floor(-g.decalageY / g.taille);
  const colMax = Math.floor((l - 1 - g.decalageX) / g.taille);
  const ligMax = Math.floor((h - 1 - g.decalageY) / g.taille);
  return casesDuRectangle({ col: colMin, lig: ligMin }, { col: colMax, lig: ligMax });
}

/** Résolution maximale du calque du brouillard (plus léger sur une grande carte). */
export const BROUILLARD_RESOLUTION_MAX = 1600;
/** Le brouillard déborde toujours de 20 % d'une case sur les cases révélées voisines, en fondu. */
export const BROUILLARD_DEBORDEMENT = 0.2;
const COULEUR_BROUILLARD = BROUILLARD;

/**
 * Brouillard de guerre : toutes les cases non révélées sont couvertes, en noir uni. Une case
 * cachée reste entièrement opaque pour les joueurs ; sur chaque case révélée qui la touche, le
 * brouillard déborde de 20 % de case en fondu (bords flous). Le MJ voit à travers un voile.
 */
export function CoucheBrouillard(props: { brouillard: Brouillard; grille: Grille; l: number; h: number; estMj: boolean }) {
  const { brouillard, grille, l, h, estMj } = props;
  const noeud = useRef<Konva.Image>(null);

  const calque = useMemo(() => {
    const e = Math.min(1, BROUILLARD_RESOLUTION_MAX / Math.max(l, h));
    const toile = document.createElement("canvas");
    toile.width = Math.max(1, Math.round(l * e));
    toile.height = Math.max(1, Math.round(h * e));
    return toile;
  }, [l, h]);

  useEffect(() => {
    const ctx = calque.getContext("2d");
    if (!ctx) return;
    const e = calque.width / l;
    const t = grille.taille * e;
    const d = t * BROUILLARD_DEBORDEMENT;
    const reveles = new Set(brouillard.reveles);
    const cases = casesDeLImage(l, h, grille);
    const dansImage = new Set(cases.map(cleCase));
    // Une case de l'image est cachée si elle n'est pas révélée (hors de l'image : rien).
    const cachee = (col: number, lig: number) => {
      const cle = cleCase({ col, lig });
      return dansImage.has(cle) && !reveles.has(cle);
    };
    const coin = (col: number, lig: number) => ({
      x: (grille.decalageX + col * grille.taille) * e,
      y: (grille.decalageY + lig * grille.taille) * e,
    });

    ctx.clearRect(0, 0, calque.width, calque.height);
    ctx.fillStyle = COULEUR_BROUILLARD;
    for (const c of cases) {
      if (!cachee(c.col, c.lig)) continue;
      const { x, y } = coin(c.col, c.lig);
      // Un léger chevauchement évite les fines lignes claires entre deux cases.
      ctx.fillRect(x - 0.5, y - 0.5, t + 1, t + 1);
    }

    /** Bande en fondu le long d'un bord (opaque côté brouillard, transparente 20 % plus loin). */
    const bande = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number) => {
      const degrade = ctx.createLinearGradient(x0, y0, x1, y1);
      degrade.addColorStop(0, COULEUR_BROUILLARD);
      degrade.addColorStop(1, BROUILLARD_TRANSPARENT);
      ctx.fillStyle = degrade;
      ctx.fillRect(rx, ry, rw, rh);
    };
    /** Quart de disque en fondu dans un coin (brouillard seulement en diagonale). */
    const quart = (cx: number, cy: number) => {
      const degrade = ctx.createRadialGradient(cx, cy, 0, cx, cy, d);
      degrade.addColorStop(0, COULEUR_BROUILLARD);
      degrade.addColorStop(1, BROUILLARD_TRANSPARENT);
      ctx.fillStyle = degrade;
      ctx.beginPath();
      ctx.arc(cx, cy, d, 0, Math.PI * 2);
      ctx.fill();
    };

    for (const c of cases) {
      if (cachee(c.col, c.lig)) continue;
      const { x, y } = coin(c.col, c.lig);
      const g = cachee(c.col - 1, c.lig);
      const dr = cachee(c.col + 1, c.lig);
      const ha = cachee(c.col, c.lig - 1);
      const ba = cachee(c.col, c.lig + 1);
      if (g) bande(x, 0, x + d, 0, x, y, d, t);
      if (dr) bande(x + t, 0, x + t - d, 0, x + t - d, y, d, t);
      if (ha) bande(0, y, 0, y + d, x, y, t, d);
      if (ba) bande(0, y + t, 0, y + t - d, x, y + t - d, t, d);
      // Coins : brouillard seulement en diagonale (les deux voisins directs sont révélés).
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, t, t);
      ctx.clip();
      if (!g && !ha && cachee(c.col - 1, c.lig - 1)) quart(x, y);
      if (!dr && !ha && cachee(c.col + 1, c.lig - 1)) quart(x + t, y);
      if (!g && !ba && cachee(c.col - 1, c.lig + 1)) quart(x, y + t);
      if (!dr && !ba && cachee(c.col + 1, c.lig + 1)) quart(x + t, y + t);
      ctx.restore();
    }
    noeud.current?.getLayer()?.batchDraw();
  }, [calque, brouillard.reveles, grille, l, h]);

  return <ImageKonva ref={noeud} image={calque} width={l} height={h} listening={false} opacity={estMj ? 0.55 : 1} />;
}

/** MJ : aperçu des cases qu'il est en train de révéler (doré) ou de recouvrir (sombre). */
export function ApercuBrouillard(props: { cases: Case[]; grille: Grille; reveler: boolean; echelle: number }) {
  const { cases, grille, reveler, echelle } = props;
  return (
    <Shape
      listening={false}
      sceneFunc={(ctx, forme) => {
        ctx.beginPath();
        for (const c of cases) {
          ctx.rect(grille.decalageX + c.col * grille.taille, grille.decalageY + c.lig * grille.taille, grille.taille, grille.taille);
        }
        ctx.fillStrokeShape(forme);
      }}
      fill={reveler ? OR_CLAIR_LEGER : OMBRE}
      stroke={reveler ? OR_CLAIR : GRIS_RECOUVRIR}
      strokeWidth={2 / echelle}
    />
  );
}

