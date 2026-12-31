// Choix d'une image de la bibliothèque : une présentation, un objet ou une arme.

import { useState } from "react";
import { urlImage } from "../../shared/scenes.ts";
import { ouvrirGestion, useEtat } from "./etat.ts";

/** Au-delà de ce nombre d'images, un champ permet de les filtrer. */
const FILTRE_A_PARTIR_DE = 12;

const simplifier = (texte: string) => texte.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Choix d'une image de la bibliothèque (vignettes, filtre par nom au-delà de 12 images). */
export function ChoixImage({ choisie, surChoix }: { choisie: string | null; surChoix: (id: string) => void }) {
  const images = useEtat("images") ?? [];
  const [filtre, setFiltre] = useState("");
  const recherche = simplifier(filtre.trim());
  const visibles = [...images].reverse().filter((i) => !recherche || simplifier(`${i.nom} ${i.etiquettes.join(" ")}`).includes(recherche));
  return (
    <section className="choix-image-presentation encadre" aria-label="Choisir une image">
      {images.length >= FILTRE_A_PARTIR_DE && (
        <input type="search" value={filtre} placeholder="Filtrer (nom, étiquette)" aria-label="Filtrer les images" onChange={(e) => setFiltre(e.target.value)} />
      )}
      {images.length === 0 && <p className="discret petit">La bibliothèque d'images est vide.</p>}
      <ul className="vignettes-choix-presentation defile">
        {visibles.map((i) => (
          <li key={i.id}>
            <button
              type="button"
              className={i.id === choisie ? "vignette-choix-presentation choisie" : "vignette-choix-presentation"}
              title={i.nom}
              aria-label={i.nom}
              aria-pressed={i.id === choisie}
              onClick={() => surChoix(i.id)}
            >
              <img src={urlImage(i.id, "vignette")} alt="" loading="lazy" />
            </button>
          </li>
        ))}
      </ul>
      <p className="discret petit">
        Les images viennent de la bibliothèque :{" "}
        <button type="button" className="lien" onClick={() => ouvrirGestion("images")}>
          en déposer une nouvelle
        </button>
        .
      </p>
    </section>
  );
}
