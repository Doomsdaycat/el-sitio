// Menu à formulations masculine et féminine (famille, profession de la fiche) : une ligne par
// entrée, son nom puis ♂ et ♀ cliquables ; la forme qui n'est pas choisie est grisée. Un clic sur
// le nom garde la forme en cours. Fermé, le menu montre le mot choisi, sans symbole.
// (Un menu déroulant natif ne permet pas de boutons dans ses lignes, d'où ce menu maison.)

import { useEffect, useRef, useState } from "react";
import type { FormesGenre } from "../../shared/fiche.ts";
import { Chevron } from "./Chevron.tsx";

export function MenuGenre(props: {
  libelle: string;
  /** Texte quand rien n'est choisi (« Profession ? »). */
  vide: string;
  entrees: FormesGenre[];
  valeur: string;
  desactive?: boolean;
  changer: (valeur: string) => void;
}) {
  const { entrees, valeur } = props;
  const [ouvert, setOuvert] = useState(false);
  const zone = useRef<HTMLDivElement>(null);
  const choisie = entrees.find((e) => e.m.valeur === valeur || e.f?.valeur === valeur);
  // Forme en cours : féminine si le mot choisi est la forme féminine d'une entrée.
  const genre: "m" | "f" = choisie?.f?.valeur === valeur ? "f" : "m";
  const nomChoisi = choisie ? (genre === "f" ? choisie.f!.nom : choisie.m.nom) : valeur;

  useEffect(() => {
    if (!ouvert) return;
    const dehors = (e: PointerEvent) => {
      if (!zone.current?.contains(e.target as Node)) setOuvert(false);
    };
    const touche = (e: KeyboardEvent) => e.key === "Escape" && setOuvert(false);
    document.addEventListener("pointerdown", dehors);
    window.addEventListener("keydown", touche);
    return () => {
      document.removeEventListener("pointerdown", dehors);
      window.removeEventListener("keydown", touche);
    };
  }, [ouvert]);

  const choisir = (v: string) => {
    setOuvert(false);
    if (v !== valeur) props.changer(v);
  };

  return (
    <div className="menu-genre" ref={zone}>
      <button
        type="button"
        className={valeur ? "bouton-menu-genre" : "bouton-menu-genre vide"}
        aria-label={props.libelle}
        aria-haspopup="listbox"
        aria-expanded={ouvert}
        disabled={props.desactive}
        onClick={() => setOuvert((o) => !o)}
      >
        {valeur ? nomChoisi : props.vide}
        {!props.desactive && <Chevron menu petit />}
      </button>
      {ouvert && (
        <ul className="liste-menu-genre defile" role="listbox" aria-label={props.libelle}>
          {valeur && (
            <li>
              <button type="button" className="nom-menu-genre discret" onClick={() => choisir("")}>
                {props.vide}
              </button>
            </li>
          )}
          {entrees.map((e) => {
            const actif = e === choisie;
            // Le nom suit la forme en cours (« Artisane » si l'on a choisi une forme féminine).
            const forme = genre === "f" && e.f ? e.f : e.m;
            return (
              <li key={e.m.valeur} className={actif ? "actif" : undefined} role="option" aria-selected={actif}>
                <button type="button" className="nom-menu-genre" onClick={() => choisir(forme.valeur)}>
                  {forme.nom}
                </button>
                {e.f && (
                  <span className="genres-menu">
                    <button
                      type="button"
                      className={genre === "m" ? "genre actif" : "genre"}
                      title={e.m.nom}
                      aria-label={`${e.m.nom} (masculin)`}
                      onClick={() => choisir(e.m.valeur)}
                    >
                      ♂
                    </button>
                    <button
                      type="button"
                      className={genre === "f" ? "genre actif" : "genre"}
                      title={e.f.nom}
                      aria-label={`${e.f.nom} (féminin)`}
                      onClick={() => choisir(e.f!.valeur)}
                    >
                      ♀
                    </button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
