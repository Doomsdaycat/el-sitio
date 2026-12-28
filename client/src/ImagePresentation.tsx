// Image d'une présentation (onglet Présentations, fenêtre chez tous) : l'image garde sa forme et sa
// hauteur fixe ; le MJ peut zoomer et choisir la partie montrée (cadrage rangé avec la
// présentation, règles dans shared/cadrage.ts : fenetreVisible). En réglage : glisser = déplacer,
// molette ou curseur = zoomer.

import { useEffect, useRef, useState } from "react";
import { CADRAGE_NEUTRE, fenetreBornee, fenetreVisible, ZOOM_MAX, ZOOM_MIN, type Cadrage } from "../../shared/cadrage.ts";
import { urlImage } from "../../shared/scenes.ts";

export function ImagePresentation(props: { image: string; cadrage?: Cadrage | null; alt?: string; reglage?: boolean; surChangement?: (c: Cadrage) => void }) {
  const { image, alt = "", reglage = false, surChangement } = props;
  const cadrage = props.cadrage ?? CADRAGE_NEUTRE;
  const cadre = useRef<HTMLSpanElement>(null);
  const glisse = useRef<{ x: number; y: number; depart: Cadrage } | null>(null);
  const actuel = useRef(cadrage);
  actuel.current = cadrage;
  // Proportions de l'image : le cadre les garde, à hauteur fixe, sans dépasser la largeur offerte.
  const [ratio, setRatio] = useState<number | null>(null);
  useEffect(() => {
    setRatio(null);
    const img = new window.Image();
    img.onload = () => img.naturalHeight > 0 && setRatio(img.naturalWidth / img.naturalHeight);
    img.src = urlImage(image, "ecran");
    return () => {
      img.onload = null;
    };
  }, [image]);

  // Molette : zoom (écouteur non passif, pour ne pas faire défiler l'onglet en même temps).
  useEffect(() => {
    const el = cadre.current;
    if (!el || !reglage || !surChangement) return;
    const molette = (e: WheelEvent) => {
      e.preventDefault();
      const c = actuel.current;
      const zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, c.zoom * Math.exp(-e.deltaY * 0.0015)));
      surChangement(fenetreBornee({ ...c, zoom }));
    };
    el.addEventListener("wheel", molette, { passive: false });
    return () => el.removeEventListener("wheel", molette);
  }, [reglage, surChangement]);

  if (ratio === null || (!reglage && cadrage.zoom <= 1)) return <img className="image-presentation" src={urlImage(image, "ecran")} alt={alt} />;

  const { fraction, gauche, haut } = fenetreVisible(cadrage);
  const echelle = 100 / fraction;
  return (
    <span
      ref={cadre}
      className={reglage ? "image-presentation cadree en-reglage" : "image-presentation cadree"}
      style={{ aspectRatio: String(ratio), width: `calc(var(--hauteur-image-presentation) * ${ratio})`, maxWidth: "100%" }}
      role={reglage ? "application" : undefined}
      aria-label={reglage ? "Glisser pour déplacer l'image, molette pour zoomer" : undefined}
      onPointerDown={(e) => {
        if (!reglage || e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        glisse.current = { x: e.clientX, y: e.clientY, depart: cadrage };
      }}
      onPointerMove={(e) => {
        const g = glisse.current;
        if (!g || !surChangement) return;
        const boite = e.currentTarget.getBoundingClientRect();
        const f = fenetreVisible(g.depart).fraction;
        surChangement(
          fenetreBornee({
            ...g.depart,
            x: g.depart.x - ((e.clientX - g.x) / boite.width) * f,
            y: g.depart.y - ((e.clientY - g.y) / boite.height) * f,
          }),
        );
      }}
      onPointerUp={() => (glisse.current = null)}
      onPointerCancel={() => (glisse.current = null)}
    >
      <img
        className="vue-image"
        src={urlImage(image, "ecran")}
        alt={alt}
        draggable={false}
        style={{ width: `${echelle}%`, height: `${echelle}%`, left: `${-gauche * echelle}%`, top: `${-haut * echelle}%` }}
      />
    </span>
  );
}

/** Réglage du cadrage dans l'éditeur : l'image en réglage, puis zoom, Recentrer et Terminé. Enregistré peu après le dernier geste. */
export function ReglageImagePresentation(props: { image: string; cadrage: Cadrage | null; enregistrer: (c: Cadrage | null) => void; fermer: () => void }) {
  const [c, setC] = useState<Cadrage>(props.cadrage ?? CADRAGE_NEUTRE);
  const minuteur = useRef<number | undefined>(undefined);
  const enAttente = useRef<Cadrage | null | undefined>(undefined);
  const envoyer = () => {
    window.clearTimeout(minuteur.current);
    if (enAttente.current !== undefined) props.enregistrer(enAttente.current);
    enAttente.current = undefined;
  };
  const changer = (n: Cadrage | null) => {
    setC(n ?? CADRAGE_NEUTRE);
    enAttente.current = n;
    window.clearTimeout(minuteur.current);
    minuteur.current = window.setTimeout(envoyer, 400);
  };
  useEffect(() => envoyer, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <ImagePresentation image={props.image} cadrage={c} reglage surChangement={changer} />
      <div className="reglage-image-presentation">
        <label className="petit">
          🔍 Zoom
          <input
            type="range"
            min={ZOOM_MIN}
            max={ZOOM_MAX}
            step={0.05}
            value={c.zoom}
            aria-label="Zoom de l'image"
            onChange={(e) => changer(fenetreBornee({ ...c, zoom: Number(e.target.value) }))}
          />
        </label>
        <span className="discret petit">Glisser pour déplacer</span>
        <button type="button" className="lien" onClick={() => changer(null)}>
          Image entière
        </button>
        <button
          type="button"
          className="secondaire"
          onClick={() => {
            envoyer();
            props.fermer();
          }}
        >
          Terminé
        </button>
      </div>
    </>
  );
}
