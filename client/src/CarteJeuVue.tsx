// Une carte du jeu (arme de fortune ou trésor), mise en page pour être lue d'un coup d'œil :
// titre, valeur ou dé, sous-table, puis une ligne par règle. Sert dans Gestion › Cartes et sur la
// grille (arme de fortune posée).

import type { CarteJeu } from "../../shared/cartes.ts";
import { iconeTresor } from "../../shared/icones.ts";
import { IconeObjet, IllustrationJeu } from "./iconesObjets.tsx";

export function CarteJeuVue({ carte }: { carte: CarteJeu }) {
  const regles = carte.texte.split("\n").filter((l) => l.trim() !== "");
  return (
    <article className="carte-jeu">
      <header>
        {carte.genre === "tresor" && <IllustrationJeu cle={iconeTresor(carte)} />}
        <h4>
          {carte.icone && (
            <>
              <IconeObjet icone={carte.icone} />{" "}
            </>
          )}
          {carte.titre}
        </h4>
        {carte.valeur && <span className="etiquette">{carte.valeur}</span>}
        {carte.de && <span className="etiquette">{carte.de}</span>}
      </header>
      {carte.lignes.length > 0 && (
        <ol className="sous-table-carte">
          {carte.lignes.map((l, i) => (
            <li key={i}>
              <span className="de-ligne">{i + 1}</span>
              {l}
            </li>
          ))}
        </ol>
      )}
      {regles.length > 0 && (
        <ul className="regles-carte">
          {regles.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      )}
    </article>
  );
}
