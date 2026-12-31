// Présentation d'un PNJ : fenêtre au centre de l'écran, chez tous (ou chez les joueurs choisis), quand le MJ présente un PNJ
// (portrait en grand, nom, phrase d'accroche), ou fait une présentation libre (image entière,
// titre, texte : PresenterLibre.tsx). Chacun la ferme chez soi (clic à côté, ✕ ou Échap) ;
// le MJ peut aussi la fermer chez tous. « Revoir » dans le journal la rouvre.

import { useEffect } from "react";
import type { Reponse } from "../../shared/messages.ts";
import { urlImage } from "../../shared/scenes.ts";
import { initiales } from "./CarteDessins.tsx";
import { socket } from "./connexion.ts";
import { useNomsDestinataires } from "./Destinataires.tsx";
import { ImageArticle } from "./ImageArticle.tsx";
import { ImagePresentation } from "./ImagePresentation.tsx";
import { RenduMarkdown } from "./RenduMarkdown.tsx";
import { aererTexte, lirePolice } from "../../shared/presentations.ts";
import { montrerPresentation, useEtat } from "./etat.ts";

export function Presentation({ estMj, moiId }: { estMj: boolean; moiId: number }) {
  const p = useEtat("presentation");
  const pourQui = useNomsDestinataires(p?.destinataires, moiId);

  useEffect(() => {
    if (!p) return;
    const touche = (e: KeyboardEvent) => {
      if (e.key === "Escape") montrerPresentation(null);
    };
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  }, [p]);

  if (!p) return null;
  const fermer = () => montrerPresentation(null);

  return (
    <div className="fond-presentation" onClick={fermer}>
      <div
        key={p.id}
        className={p.libre ? `presentation police-${lirePolice(p.police)}` : "presentation"}
        role="dialog"
        aria-modal="true"
        aria-label={p.nom ? `Présentation : ${p.nom}` : "Présentation"}
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" className="secondaire fermer-presentation" title="Fermer (Échap)" aria-label="Fermer" onClick={fermer}>
          ✕
        </button>
        {p.libre ? (
          <>
            {p.image && <ImagePresentation image={p.image} cadrage={p.cadrage} alt={p.nom} />}
            {p.nom && <h2 className="nom-presentation">{p.nom}</h2>}
            {p.texte && (
              <div className="texte-presentation texte-markdown">
                <RenduMarkdown texte={aererTexte(p.texte)} />
              </div>
            )}
          </>
        ) : p.objet ? (
          <>
            <ImageArticle image={p.image} version="ecran" classe="image-presentation" alt={p.nom} />
            <h2 className="nom-presentation">{p.nom}</h2>
            {p.phrase && <p className="phrase-presentation">« {p.phrase} »</p>}
            {p.texte && (
              <div className="texte-presentation texte-markdown">
                <RenduMarkdown texte={aererTexte(p.texte)} />
              </div>
            )}
          </>
        ) : (
          <>
            {p.image ? (
              <img className="portrait-presentation" src={urlImage(p.image, "ecran")} alt={`Portrait de ${p.nom}`} />
            ) : (
              <span className="portrait-presentation sans-image" aria-hidden="true">
                {initiales(p.nom)}
              </span>
            )}
            <h2 className="nom-presentation">{p.nom}</h2>
            {p.phrase && <p className="phrase-presentation">« {p.phrase} »</p>}
          </>
        )}
        {!estMj && pourQui && <p className="discret petit">Montrée seulement à {pourQui}.</p>}
        {estMj && (
          <div className="actions-presentation">
            <span className="discret petit">{pourQui ? `Montrée seulement à ${pourQui}.` : "Les joueurs la ferment chez eux."}</span>
            <button
              type="button"
              className="secondaire"
              onClick={() => socket.emit("mj:presentation:fermer", {}, (r: Reponse) => r.ok && fermer())}
            >
              Fermer chez tous
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
