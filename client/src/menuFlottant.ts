// Menu ouvert par un bouton d'une barre d'outils et posé sur la page (portail), pour ne pas être coupé
// par la barre qui défile. Il s'ouvre sous le bouton, ou au-dessus si la place manque ; un clic
// ailleurs, Échap ou une fenêtre redimensionnée le ferme.

import { useEffect, useRef, useState, type CSSProperties } from "react";

export function useMenuFlottant(largeur: number, hauteur: number) {
  const [position, setPosition] = useState<CSSProperties | null>(null);
  const bouton = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const ouvert = position !== null;
  const fermer = () => setPosition(null);

  useEffect(() => {
    if (!ouvert) return;
    const dehors = (e: PointerEvent) => {
      if (!bouton.current?.contains(e.target as Node) && !menu.current?.contains(e.target as Node)) fermer();
    };
    const touche = (e: KeyboardEvent) => e.key === "Escape" && fermer();
    document.addEventListener("pointerdown", dehors);
    document.addEventListener("keydown", touche);
    window.addEventListener("resize", fermer);
    return () => {
      document.removeEventListener("pointerdown", dehors);
      document.removeEventListener("keydown", touche);
      window.removeEventListener("resize", fermer);
    };
  }, [ouvert]);

  function basculer() {
    if (ouvert) return fermer();
    const r = bouton.current!.getBoundingClientRect();
    const left = Math.max(8, Math.min(r.left, window.innerWidth - largeur));
    setPosition(
      r.bottom + hauteur > window.innerHeight && r.top > window.innerHeight / 2
        ? { position: "fixed", left, bottom: window.innerHeight - r.top + 4 }
        : // Sous le bouton : jamais plus haut que la place qui reste, le menu défile.
          { position: "fixed", left, top: r.bottom + 4, maxHeight: Math.min(hauteur, window.innerHeight - r.bottom - 12) },
    );
  }

  return { position, ouvert, bouton, menu, basculer, fermer };
}
