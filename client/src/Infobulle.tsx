// Infobulle maison : s'affiche tout de suite (sans le délai du navigateur), au-dessus du pointeur
// qu'elle suit. Elle est posée sur la page entière (portail) : jamais coupée par le bas de la
// fiche, d'une colonne qui défile ou de l'écran. Au clavier, elle s'ouvre au-dessus de l'élément.

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

export function Infobulle(p: {
  /** Contenu de la bulle. */
  bulle: ReactNode;
  /** Texte lu par les lecteurs d'écran (la bulle elle-même leur est cachée). */
  libelle: string;
  className?: string;
  /** L'enfant se prend déjà au clavier (un bouton) : la bulle ne crée pas un second arrêt. */
  sansFocus?: boolean;
  children: ReactNode;
}) {
  const [pointeur, setPointeur] = useState<{ x: number; y: number } | null>(null);
  // Au doigt : toucher montre la bulle, toucher ailleurs la ferme.
  const [touchee, setTouchee] = useState(false);
  useEffect(() => {
    if (!touchee) return;
    const fermer = () => {
      setTouchee(false);
      setPointeur(null);
    };
    document.addEventListener("pointerdown", fermer, true);
    return () => document.removeEventListener("pointerdown", fermer, true);
  }, [touchee]);
  // Largeur de la bulle (20 rem au plus) : on la garde entière dans la largeur de la fenêtre.
  const demiLargeur = 10 * parseFloat(getComputedStyle(document.documentElement).fontSize) + 8;
  const x = pointeur ? Math.max(demiLargeur, Math.min(window.innerWidth - demiLargeur, pointeur.x)) : 0;
  return (
    <span
      className={p.className ? `avec-infobulle ${p.className}` : "avec-infobulle"}
      tabIndex={p.sansFocus ? undefined : 0}
      aria-label={p.sansFocus ? undefined : p.libelle}
      onPointerUp={(e) => {
        // Un bouton garde son action au toucher ; sa bulle s'ouvre avec, sans attendre.
        if (e.pointerType !== "touch") return;
        setPointeur({ x: e.clientX, y: e.currentTarget.getBoundingClientRect().top });
        setTouchee(true);
      }}
      onMouseMove={(e) => setPointeur({ x: e.clientX, y: e.clientY })}
      onMouseLeave={() => setPointeur(null)}
      onFocus={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        setPointeur({ x: r.left + r.width / 2, y: r.top });
      }}
      onBlur={() => setPointeur(null)}
    >
      {p.children}
      {pointeur &&
        createPortal(
          <span className="infobulle" aria-hidden="true" style={{ left: x, top: pointeur.y }}>
            {p.bulle}
          </span>,
          document.body,
        )}
    </span>
  );
}
