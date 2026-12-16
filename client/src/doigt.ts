// Gestes au doigt (tablette) sur la carte et les illustrations : pincer à deux doigts zoome et
// déplace la vue, quel que soit l'outil choisi. Un seul doigt fait ce que fait la souris.
// Les gestes du doigt sont lus avant tout le monde (phase de capture) : dès que le deuxième doigt
// se pose, plus rien n'arrive à l'outil en cours, jusqu'à ce que tous les doigts soient levés.

import { useEffect, useRef } from "react";

export interface Pincement {
  /** Le deuxième doigt se pose : abandonner ce que le premier avait commencé (trait, pion glissé…). */
  surDebut: () => void;
  /** Zoom (facteur) vers x, y dans la zone, et déplacement du milieu des deux doigts depuis la dernière fois. */
  surPincer: (facteur: number, x: number, y: number, dx: number, dy: number) => void;
}

/** Commandes posées par-dessus la scène (menus, champs) : elles gardent leurs propres gestes. */
const COMMANDES = "button, input, textarea, select, a, label, .bulle-objet, .actions-selection";

export function usePincement(zone: HTMLElement | null, gestes: Pincement) {
  const actuels = useRef(gestes);
  actuels.current = gestes;

  useEffect(() => {
    if (!zone) return;
    const doigts = new Map<number, { x: number; y: number }>();
    let pince = false;
    let avant: { ecart: number; x: number; y: number } | null = null;

    const mesurer = () => {
      const [a, b] = [...doigts.values()];
      const r = zone.getBoundingClientRect();
      return { ecart: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), x: (a.x + b.x) / 2 - r.left, y: (a.y + b.y) / 2 - r.top };
    };
    const surPointeur = (e: PointerEvent) => {
      if (e.pointerType !== "touch") return;
      if (e.type === "pointerdown") {
        if ((e.target as Element).closest(COMMANDES)) return;
        // Premier doigt d'un nouveau geste : on oublie un doigt dont la levée nous aurait échappé.
        if (e.isPrimary) {
          doigts.clear();
          pince = false;
        }
        doigts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (doigts.size === 2) {
          if (!pince) actuels.current.surDebut();
          pince = true;
          avant = mesurer();
        }
      } else if (!doigts.has(e.pointerId)) {
        return;
      } else if (e.type === "pointermove") {
        doigts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pince && doigts.size === 2 && avant) {
          const m = mesurer();
          actuels.current.surPincer(m.ecart / avant.ecart, m.x, m.y, m.x - avant.x, m.y - avant.y);
          avant = m;
        }
      } else {
        // Doigt levé (ou geste repris par le système).
        doigts.delete(e.pointerId);
        avant = doigts.size === 2 ? mesurer() : null;
        if (e.type === "pointercancel" && !pince) actuels.current.surDebut();
      }
      if (pince) e.stopPropagation();
    };
    const surTouche = (e: TouchEvent) => {
      if ((e.target as Element).closest(COMMANDES)) return;
      if (pince) {
        e.stopPropagation();
        if (e.cancelable) e.preventDefault();
        if (e.touches.length === 0) pince = false;
      } else if (e.type === "touchend" && e.cancelable) {
        // Pas de « fausse souris » après un toucher : il serait compté deux fois.
        e.preventDefault();
      }
    };
    const pointeurs = ["pointerdown", "pointermove", "pointerup", "pointercancel"] as const;
    const touches = ["touchstart", "touchmove", "touchend", "touchcancel"] as const;
    for (const t of pointeurs) zone.addEventListener(t, surPointeur, true);
    for (const t of touches) zone.addEventListener(t, surTouche, { capture: true, passive: false });
    return () => {
      for (const t of pointeurs) zone.removeEventListener(t, surPointeur, true);
      for (const t of touches) zone.removeEventListener(t, surTouche, true);
    };
  }, [zone]);
}
