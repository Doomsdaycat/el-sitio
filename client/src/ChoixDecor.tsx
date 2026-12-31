// Palette des décors (outil Décors, MJ) : un bouton montre le décor choisi ; il ouvre la liste, avec
// le dessin, le nom et l'effet de chacun.

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { DECORS, infosDecor, type IdDecor } from "../../shared/decors.ts";
import { BoutonConfirmer } from "./BoutonConfirmer.tsx";
import { Chevron } from "./Chevron.tsx";
import { dessinerDecors } from "./dessinDecors.ts";
import { useMenuFlottant } from "./menuFlottant.ts";

/** Le dessin d'un décor, seul dans sa case. */
function VignetteDecor({ decor }: { decor: IdDecor }) {
  const toile = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = toile.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, 72, 72);
    dessinerDecors(ctx, [{ col: 0, lig: 0, decor }], { "0,0": decor }, () => ({ x: 6, y: 6 }), 60);
  }, [decor]);
  return <canvas ref={toile} className="vignette-decor" width={72} height={72} aria-hidden="true" />;
}

export function ChoixDecor(props: {
  decor: IdDecor;
  gomme: boolean;
  /** Nombre de cases décorées sur la carte. */
  nombre: number;
  choisir: (decor: IdDecor) => void;
  viderTout: () => void;
}) {
  const { position, ouvert, bouton, menu, basculer, fermer } = useMenuFlottant(420, 580);
  return (
    <>
      <button
        ref={bouton}
        type="button"
        className={props.gomme ? "secondaire choix-decor" : "secondaire choix-decor actif"}
        aria-haspopup="dialog"
        aria-expanded={ouvert}
        title="Choisir le décor à poser"
        onClick={basculer}
      >
        <VignetteDecor decor={props.decor} />
        <span className="nom-decor">{infosDecor(props.decor).nom}</span>
        <Chevron menu petit />
      </button>
      {position &&
        createPortal(
          <div ref={menu} className="menu-decors defile" style={position} role="dialog" aria-label="Décors">
            <ul>
              {DECORS.map((d) => (
                <li key={d.id}>
                  <button
                    type="button"
                    className={d.id === props.decor && !props.gomme ? "actif" : undefined}
                    onClick={() => {
                      props.choisir(d.id);
                      fermer();
                    }}
                  >
                    <VignetteDecor decor={d.id} />
                    <span>
                      <strong>{d.nom}</strong>
                      <span className="discret petit">{d.effet}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {props.nombre > 0 && (
              <BoutonConfirmer
                variante="lien"
                confirmation="Effacer tous les décors ?"
                surConfirmer={() => {
                  props.viderTout();
                  fermer();
                }}
              >
                ✕ Tout effacer ({props.nombre} case{props.nombre > 1 ? "s" : ""})
              </BoutonConfirmer>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
