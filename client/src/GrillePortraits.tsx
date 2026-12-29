// Choix d'un portrait déposé : « sans portrait », les vignettes et ＋ pour en ajouter un. Partagé par
// les fiches de PNJ et les pions. Recherche dès qu'il y en a beaucoup, par le nom de l'image ou par
// celui d'un PNJ qui l'utilise.

import { useMemo, useState } from "react";
import { AVATAR_TAILLE_MAX } from "../../shared/fiche.ts";
import { cleIllustration } from "../../shared/pnj.ts";
import { FORMATS_IMAGE } from "../../shared/scenes.ts";
import { useEtat } from "./etat.ts";
import { VignettePortrait } from "./ImageCadree.tsx";

/** Nombre de portraits au-delà duquel le champ de recherche apparaît. */
const RECHERCHE_DES = 12;

export function GrillePortraits(props: {
  valeur: string | null;
  /** Couleur de la pastille « sans portrait ». */
  couleur: string;
  choisir: (image: string | null) => void;
  envoi: boolean;
  ajouter: () => void;
}) {
  const portraits = useEtat("portraits");
  const pnj = useEtat("pnj");
  const [recherche, setRecherche] = useState("");
  const textes = useMemo(() => {
    const noms = new Map<string, string>();
    for (const f of pnj) if (f.image) noms.set(f.image, `${noms.get(f.image) ?? ""} ${f.nom}`);
    return new Map(portraits.map((p) => [p.id, cleIllustration(`${p.nom} ${noms.get(p.id) ?? ""}`)]));
  }, [portraits, pnj]);
  const cle = cleIllustration(recherche);
  const visibles = cle === "" ? portraits : portraits.filter((p) => textes.get(p.id)?.includes(cle));
  return (
    <>
      {portraits.length > RECHERCHE_DES && (
        <input
          className="recherche-pnj"
          type="search"
          value={recherche}
          placeholder="Chercher un portrait (image ou PNJ)…"
          aria-label="Chercher un portrait"
          onChange={(e) => setRecherche(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
        />
      )}
      <div className="vignettes-pion defile">
        <button
          type="button"
          className={props.valeur === null ? "vignette-pion sans actif" : "vignette-pion sans"}
          title="Sans portrait (pastille de couleur)"
          onClick={() => props.choisir(null)}
        >
          <span style={{ background: props.couleur }} />
        </button>
        {visibles.map((i) => (
          <VignettePortrait key={i.id} id={i.id} nom={i.nom} actif={props.valeur === i.id} choisir={() => props.choisir(i.id)} />
        ))}
        <button
          type="button"
          className="vignette-pion ajouter"
          title={`Ajouter un portrait (${FORMATS_IMAGE}, ${AVATAR_TAILLE_MAX / 1024 / 1024} Mo au plus)`}
          aria-label="Ajouter un portrait"
          disabled={props.envoi}
          onClick={props.ajouter}
        >
          {props.envoi ? "…" : "＋"}
        </button>
      </div>
      {cle !== "" && visibles.length === 0 && <p className="discret petit">Aucun portrait ne correspond.</p>}
    </>
  );
}
