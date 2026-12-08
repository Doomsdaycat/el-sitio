// Zone de texte qui grandit avec le texte, poignée sur toute la largeur du bas (fiches de
// personnage, éditeur de PNJ, tables aléatoires). Le design system l'impose pour tout texte sur
// plusieurs lignes (composants.md, « Champs »).

import { useEffect, useRef, useState, type PointerEvent, type TextareaHTMLAttributes } from "react";

/** Hauteur de départ d'une zone de texte (environ 5 lignes) et hauteur minimale à la poignée. */
const ZONE_HAUTEUR_DEPART = 120;
const ZONE_HAUTEUR_MIN = 48;

/**
 * Zone de texte qui grandit toute seule pour montrer tout le texte, avec une poignée sur
 * toute la largeur du bas pour choisir sa hauteur à la main (jamais moins que le texte).
 */
export function ZoneTexte({ hauteur = ZONE_HAUTEUR_DEPART, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { hauteur?: number }) {
  const zone = useRef<HTMLTextAreaElement>(null);
  const [choisie, setChoisie] = useState(hauteur);

  function ajuster(hauteur = choisie) {
    const t = zone.current;
    if (!t) return;
    t.style.height = "0px";
    t.style.height = `${Math.max(hauteur, t.scrollHeight + 2)}px`;
  }

  useEffect(() => ajuster());

  function tirer(e: PointerEvent<HTMLDivElement>) {
    const t = zone.current;
    if (!t) return;
    e.preventDefault();
    const poignee = e.currentTarget;
    poignee.setPointerCapture(e.pointerId);
    const depart = { y: e.clientY, h: t.offsetHeight };
    const bouger = (ev: globalThis.PointerEvent) => {
      const h = Math.max(ZONE_HAUTEUR_MIN, depart.h + ev.clientY - depart.y);
      setChoisie(h);
      ajuster(h);
    };
    const finir = () => {
      poignee.removeEventListener("pointermove", bouger);
      poignee.removeEventListener("pointerup", finir);
      poignee.removeEventListener("pointercancel", finir);
      // La hauteur retenue est celle qu'on voit (le texte peut l'avoir rendue plus grande).
      if (zone.current) setChoisie(zone.current.offsetHeight);
    };
    poignee.addEventListener("pointermove", bouger);
    poignee.addEventListener("pointerup", finir);
    poignee.addEventListener("pointercancel", finir);
  }

  return (
    <div className="zone-texte">
      <textarea ref={zone} {...props} />
      <div className="poignee-texte" title="Tirer pour changer la hauteur" aria-hidden="true" onPointerDown={tirer} />
    </div>
  );
}
