// Avatars et portraits dans leur cadre rond, selon leur cadrage (zoom et centre, rangés avec
// l'image) ; et l'éditeur de cadrage, ouvert après un dépôt ou par « Recadrer ».

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as EvenementPointeur } from "react";
import { createPortal } from "react-dom";
import { cadrageBorne, CADRAGE_NEUTRE, carreVisible, ZOOM_MAX, ZOOM_MIN, type Cadrage } from "../../shared/cadrage.ts";
import type { Reponse } from "../../shared/messages.ts";
import { urlImage } from "../../shared/scenes.ts";
import { socket } from "./connexion.ts";
import { FOND_CARTE } from "./couleurs.ts";
import { BoutonCouleur } from "./Dessin.tsx";
import { recadrer, useEtat } from "./etat.ts";

/** Place de l'image dans son cadre carré, en % du cadre (le carré visible le remplit). */
function placeImage(c: Cadrage, l: number, h: number): CSSProperties {
  const { cote, gauche, haut } = carreVisible(c, l, h);
  const k = 100 / cote;
  return {
    position: "absolute",
    left: `${-gauche * k}%`,
    top: `${-haut * k}%`,
    width: `${l * k}%`,
    height: `${h * k}%`,
    maxWidth: "none",
    objectFit: "fill",
  };
}

/**
 * Image d'avatar ou de portrait recadrée : `className` donne la taille, le bord et l'arrondi du
 * cadre (médaillon, pastille). Avant que l'image soit chargée : recadrage au centre.
 */
export function ImageCadree(props: { id: string; className?: string; style?: CSSProperties }) {
  const cadrage = useEtat("cadrages")[props.id] ?? CADRAGE_NEUTRE;
  const [taille, setTaille] = useState<{ l: number; h: number } | null>(null);
  return (
    <span className={`image-cadree ${props.className ?? ""}`} style={{ ...(cadrage.fond ? { background: cadrage.fond } : {}), ...props.style }}>
      <img
        src={urlImage(props.id, "portrait")}
        alt=""
        loading="lazy"
        draggable={false}
        onLoad={(e) => setTaille({ l: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
        style={taille ? placeImage(cadrage, taille.l, taille.h) : { width: "100%", height: "100%", objectFit: "cover" }}
      />
    </span>
  );
}

/** Taille du cadre de l'éditeur, en pixels. */
const COTE_EDITEUR = 288;

/**
 * Éditeur de cadrage (fenêtre au centre) : glisser pour déplacer l'image, molette ou curseur pour
 * zoomer ; couleur du fond derrière les parties transparentes. Enregistré pour tous à « Enregistrer » ; Échap ou « Annuler » ferme sans rien changer.
 */
export function EditeurCadrage() {
  const id = useEtat("recadrage");
  if (!id) return null;
  return <Editeur key={id} id={id} />;
}

function Editeur({ id }: { id: string }) {
  const depart = useEtat("cadrages")[id] ?? CADRAGE_NEUTRE;
  const [c, setC] = useState<Cadrage>(depart);
  const [taille, setTaille] = useState<{ l: number; h: number } | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const glisse = useRef<{ x: number; y: number; c: Cadrage } | null>(null);
  const cadre = useRef<HTMLDivElement>(null);

  const changer = (n: Cadrage) => setC(taille ? cadrageBorne(n, taille.l, taille.h) : n);

  // Échap ou un clic à côté ferme d'abord le sélecteur de couleur s'il est ouvert, pas l'éditeur.
  // (Écouteurs posés avant ceux du sélecteur : ils le voient encore ouvert.)
  const selecteurOuvert = useRef(false);
  useEffect(() => {
    const ouvert = () => document.querySelector(".fenetre-cadrage .selecteur-couleur") !== null;
    const touche = (e: KeyboardEvent) => e.key === "Escape" && !ouvert() && recadrer(null);
    const appui = () => (selecteurOuvert.current = ouvert());
    window.addEventListener("keydown", touche);
    window.addEventListener("pointerdown", appui, true);
    return () => {
      window.removeEventListener("keydown", touche);
      window.removeEventListener("pointerdown", appui, true);
    };
  }, []);

  // Molette : zoom (écouteur non passif, pour que la page ne défile pas).
  useEffect(() => {
    const el = cadre.current;
    if (!el) return;
    const molette = (e: WheelEvent) => {
      e.preventDefault();
      setC((x) => {
        const n = { ...x, zoom: Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, x.zoom * Math.exp(-e.deltaY * 0.0015))) };
        return taille ? cadrageBorne(n, taille.l, taille.h) : n;
      });
    };
    el.addEventListener("wheel", molette, { passive: false });
    return () => el.removeEventListener("wheel", molette);
  }, [taille]);

  function appuyer(e: EvenementPointeur<HTMLDivElement>) {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    glisse.current = { x: e.clientX, y: e.clientY, c };
  }
  function bouger(e: EvenementPointeur<HTMLDivElement>) {
    const g = glisse.current;
    if (!g || !taille) return;
    // Un pixel du cadre = (côté visible / côté du cadre) pixels de l'image ; l'image suit la souris.
    const { cote } = carreVisible(g.c, taille.l, taille.h);
    const k = cote / COTE_EDITEUR;
    changer({ ...g.c, x: g.c.x - ((e.clientX - g.x) * k) / taille.l, y: g.c.y - ((e.clientY - g.y) * k) / taille.h });
  }

  function enregistrer() {
    socket.emit("image:cadrer", { id, cadrage: c }, (r: Reponse) => {
      if (r.ok) recadrer(null);
      else setErreur(r.erreur);
    });
  }

  return createPortal(
    <div className="fond-cadrage" onPointerDown={(e) => e.target === e.currentTarget && !selecteurOuvert.current && recadrer(null)}>
      <div className="fenetre-cadrage" role="dialog" aria-label="Recadrer l'image">
        <h3>Recadrer l'image</h3>
        <div
          ref={cadre}
          className="cadre-editeur"
          style={{ width: COTE_EDITEUR, height: COTE_EDITEUR, background: c.fond ?? FOND_CARTE }}
          onPointerDown={appuyer}
          onPointerMove={bouger}
          onPointerUp={() => (glisse.current = null)}
          onPointerCancel={() => (glisse.current = null)}
        >
          <img
            src={urlImage(id, "portrait")}
            alt=""
            draggable={false}
            onLoad={(e) => {
              const t = { l: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight };
              setTaille(t);
              setC((x) => cadrageBorne(x, t.l, t.h));
            }}
            style={taille ? placeImage(c, taille.l, taille.h) : { visibility: "hidden" }}
          />
          <span className="masque-cadrage" aria-hidden="true" />
        </div>
        <label className="zoom-cadrage">
          <span aria-hidden="true">🔍</span>
          <input
            type="range"
            min={ZOOM_MIN}
            max={ZOOM_MAX}
            step={0.01}
            value={c.zoom}
            aria-label="Zoom"
            onChange={(e) => changer({ ...c, zoom: Number(e.target.value) })}
          />
        </label>
        <div className="fond-image-cadrage">
          <span>Fond</span>
          <span className="discret petit">derrière les parties transparentes</span>
          {c.fond && (
            <button type="button" className="lien petit" onClick={() => setC(({ fond: _fond, ...x }) => x)}>
              Par défaut
            </button>
          )}
          <BoutonCouleur couleur={c.fond ?? FOND_CARTE} aide="Couleur du fond" surChoix={(fond) => setC((x) => ({ ...x, fond }))} />
        </div>
        <p className="discret petit">Glisse l'image pour la déplacer ; molette ou curseur pour zoomer.</p>
        {erreur && <p className="erreur">{erreur}</p>}
        <div className="actions-cadrage">
          <button type="button" className="lien" onClick={() => changer({ ...CADRAGE_NEUTRE, fond: c.fond })}>
            Recentrer
          </button>
          <span />
          <button type="button" className="secondaire" onClick={() => recadrer(null)}>
            Annuler
          </button>
          <button type="button" onClick={enregistrer}>
            Enregistrer
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * Vignette d'un portrait dans un choix de portraits : un clic la choisit ; au survol, ✂️ en haut
 * à droite ouvre l'éditeur de cadrage. La vignette montre le portrait recadré.
 */
export function VignettePortrait(props: { id: string; nom: string; actif: boolean; choisir: () => void }) {
  return (
    <span className="zone-vignette">
      <button
        type="button"
        className={props.actif ? "vignette-pion actif" : "vignette-pion"}
        title={props.nom}
        aria-label={`Portrait ${props.nom}`}
        onClick={props.choisir}
      >
        <ImageCadree id={props.id} className="remplit-vignette" />
      </button>
      <button type="button" className="recadrer-vignette" title="Recadrer ce portrait (zoom et position)" aria-label={`Recadrer ${props.nom}`} onClick={() => recadrer(props.id)}>
        ✂️
      </button>
    </span>
  );
}
