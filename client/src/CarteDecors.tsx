// Décors du champ de bataille sur la carte (scène immersive) : un seul calque, redessiné seulement
// quand les décors ou la grille changent, posé sur l'image et sous la grille, les dessins, le
// brouillard et les pions. Le MJ voit en transparence les décors cachés aux joueurs.

import Konva from "konva";
import { useEffect, useMemo, useRef } from "react";
import { Image as ImageKonva } from "react-konva";
import type { Grille } from "../../shared/carte.ts";
import type { Decors } from "../../shared/decors.ts";
import { dessinerDecors } from "./dessinDecors.ts";

/** Résolution maximale du calque (plus léger sur une grande carte). */
const DECORS_RESOLUTION_MAX = 2400;
const OPACITE_CACHE = 0.45;

export function CoucheDecors({ decors, grille, l, h }: { decors: Decors; grille: Grille; l: number; h: number }) {
  const noeud = useRef<Konva.Image>(null);
  // Le serveur renvoie toute la scène à chaque pion déplacé : on ne redessine que si les décors changent.
  const cle = useMemo(() => JSON.stringify(decors), [decors]);
  const calque = useMemo(() => {
    const e = Math.min(1, DECORS_RESOLUTION_MAX / Math.max(l, h));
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
    const coin = (col: number, lig: number) => ({ x: (grille.decalageX + col * grille.taille) * e, y: (grille.decalageY + lig * grille.taille) * e });
    const caches = new Set(decors.caches);
    const cases = Object.entries(decors.cases).map(([c, decor]) => {
      const [col, lig] = c.split(",").map(Number);
      return { col, lig, decor, cache: caches.has(c) };
    });
    ctx.clearRect(0, 0, calque.width, calque.height);
    const montres = cases.filter((c) => !c.cache);
    dessinerDecors(ctx, montres, decors.cases, coin, t);
    if (montres.length < cases.length) {
      const voile = document.createElement("canvas");
      voile.width = calque.width;
      voile.height = calque.height;
      const ctxVoile = voile.getContext("2d");
      if (ctxVoile) {
        dessinerDecors(ctxVoile, cases.filter((c) => c.cache), decors.cases, coin, t);
        ctx.globalAlpha = OPACITE_CACHE;
        ctx.drawImage(voile, 0, 0);
        ctx.globalAlpha = 1;
      }
    }
    noeud.current?.getLayer()?.batchDraw();
  }, [calque, cle, grille.taille, grille.decalageX, grille.decalageY, l, h]); // eslint-disable-line react-hooks/exhaustive-deps

  return <ImageKonva ref={noeud} image={calque} width={l} height={h} listening={false} />;
}
