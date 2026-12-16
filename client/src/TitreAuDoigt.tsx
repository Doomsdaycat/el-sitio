// Au doigt, pas de survol : un appui long sur un élément qui a une aide (attribut « title »)
// l'affiche dans une bulle, sans déclencher le bouton. Posé une fois pour toute la page.

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

/** Durée d'un appui long, et temps d'affichage de la bulle (ms). */
const APPUI_LONG = 500;
const DUREE_BULLE = 4000;
/** Au-delà de ce déplacement (px), c'est un glissement, plus un appui. */
const TOLERANCE = 10;

export function TitreAuDoigt() {
  const [bulle, setBulle] = useState<{ texte: string; x: number; y: number } | null>(null);

  useEffect(() => {
    let attente: number | undefined;
    let depart = { x: 0, y: 0 };
    let montree = false;
    const arreter = () => window.clearTimeout(attente);
    const poser = (e: PointerEvent) => {
      arreter();
      setBulle(null);
      montree = false;
      if (e.pointerType !== "touch") return;
      // Les boutons sur lesquels on reste appuyé et les poignées qu'on glisse gardent leur geste.
      const cible = (e.target as Element).closest<HTMLElement>("[title]");
      if (!cible || !cible.title || cible.closest("[data-appui-long], [draggable=true], input, textarea")) return;
      depart = { x: e.clientX, y: e.clientY };
      attente = window.setTimeout(() => {
        montree = true;
        const r = cible.getBoundingClientRect();
        const marge = 10 * parseFloat(getComputedStyle(document.documentElement).fontSize) + 8;
        setBulle({ texte: cible.title, x: Math.max(marge, Math.min(window.innerWidth - marge, r.left + r.width / 2)), y: r.top });
      }, APPUI_LONG);
    };
    const bouger = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - depart.x, e.clientY - depart.y) > TOLERANCE) arreter();
    };
    const cliquer = (e: MouseEvent) => {
      if (!montree) return;
      // Clic qui suit l'appui long : on lisait l'aide, on ne voulait pas lancer l'action.
      montree = false;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("pointerdown", poser, true);
    window.addEventListener("pointermove", bouger, true);
    window.addEventListener("pointerup", arreter, true);
    window.addEventListener("pointercancel", arreter, true);
    window.addEventListener("click", cliquer, true);
    return () => {
      arreter();
      window.removeEventListener("pointerdown", poser, true);
      window.removeEventListener("pointermove", bouger, true);
      window.removeEventListener("pointerup", arreter, true);
      window.removeEventListener("pointercancel", arreter, true);
      window.removeEventListener("click", cliquer, true);
    };
  }, []);

  useEffect(() => {
    if (!bulle) return;
    const fin = window.setTimeout(() => setBulle(null), DUREE_BULLE);
    return () => window.clearTimeout(fin);
  }, [bulle]);

  if (!bulle) return null;
  return createPortal(
    <span className="infobulle" role="tooltip" style={{ left: bulle.x, top: bulle.y }}>
      {bulle.texte}
    </span>,
    document.body,
  );
}
