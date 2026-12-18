// Étiquettes (PNJ de la bibliothèque, images de la bibliothèque) : saisie dans une fiche et
// filtres en tête d'une liste. Règles (nombre, longueur) dans shared/pnj.ts.

import { useState } from "react";
import { ETIQUETTE_MAX, ETIQUETTES_MAX, toutesEtiquettes } from "../../shared/pnj.ts";
import { Chevron } from "./Chevron.tsx";

/**
 * Étiquettes d'une fiche : pastilles retirables, et un champ pour en ajouter (Entrée ou
 * virgule) ; les étiquettes déjà utilisées ailleurs (`proposees`) sont proposées.
 * `liste` : identifiant de la liste de propositions (unique dans la page).
 */
export function SaisieEtiquettes(props: {
  valeur: string[];
  changer: (v: string[]) => void;
  proposees: string[];
  liste: string;
  exemple?: string;
}) {
  const [saisie, setSaisie] = useState("");
  const proposees = props.proposees.filter((e) => !props.valeur.some((v) => v.toLowerCase() === e.toLowerCase()));
  // Plusieurs étiquettes d'un coup (« forêt, carte, ») : un seul envoi avec toute la liste.
  const ajouter = (...textes: string[]) => {
    setSaisie("");
    const liste = [...props.valeur];
    for (const texte of textes) {
      const t = texte.trim().replace(/\s+/g, " ").slice(0, ETIQUETTE_MAX);
      if (t === "" || liste.length >= ETIQUETTES_MAX || liste.some((v) => v.toLowerCase() === t.toLowerCase())) continue;
      // Même écriture que l'étiquette existante (« Modèle » plutôt que « modèle »).
      liste.push(proposees.find((e) => e.toLowerCase() === t.toLowerCase()) ?? t);
    }
    if (liste.length > props.valeur.length) props.changer(liste);
  };
  return (
    <div className="saisie-etiquettes">
      {props.valeur.map((e) => (
        <span key={e} className="etiquette accent">
          {e}
          <button type="button" className="retirer-etiquette" aria-label={`Retirer l'étiquette ${e}`} onClick={() => props.changer(props.valeur.filter((x) => x !== e))}>
            ✕
          </button>
        </span>
      ))}
      {props.valeur.length < ETIQUETTES_MAX && (
        <>
          <input
            value={saisie}
            list={props.liste}
            maxLength={ETIQUETTE_MAX}
            placeholder={props.valeur.length === 0 ? `${props.exemple ?? "modèle, campagne, en jeu…"} (Entrée pour ajouter)` : "＋ étiquette"}
            aria-label="Ajouter une étiquette"
            onChange={(e) => {
              const v = e.target.value;
              // Une virgule, ou un choix dans la liste proposée, ajoute l'étiquette tout de suite.
              if (v.includes(",")) return ajouter(...v.split(","));
              if (proposees.includes(v)) return ajouter(v);
              setSaisie(v);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                ajouter(saisie);
              } else if (e.key === "Backspace" && saisie === "" && props.valeur.length > 0) {
                props.changer(props.valeur.slice(0, -1));
              }
            }}
            onBlur={() => ajouter(saisie)}
          />
          <datalist id={props.liste}>
            {proposees.map((e) => (
              <option key={e} value={e} />
            ))}
          </datalist>
        </>
      )}
    </div>
  );
}

/** Éléments qui portent toutes les étiquettes demandées (la casse ne compte pas). */
export function avecEtiquettes(f: { etiquettes: string[] }, etiquettes: string[]): boolean {
  const siennes = f.etiquettes.map((e) => e.toLowerCase());
  return etiquettes.every((e) => siennes.includes(e.toLowerCase()));
}

/**
 * Filtres par étiquette, chacune avec son nombre d'éléments, les plus utilisées d'abord : un
 * clic filtre la liste (plusieurs se cumulent), « Tout afficher » enlève les filtres. Au-delà de
 * `limite`, les autres sont repliées (une étiquette active reste toujours visible).
 * `quoi` : ce que la liste contient, pour l'aide au survol (« les PNJ », « les images »).
 */
export function FiltresEtiquettes(props: {
  fiches: { etiquettes: string[] }[];
  actifs: string[];
  changer: (actifs: string[]) => void;
  quoi: string;
  limite?: number;
}) {
  const [toutes, setToutes] = useState(false);
  const limite = props.limite ?? 8;
  const comptees = toutesEtiquettes(props.fiches)
    .map((e) => ({ e, nombre: props.fiches.filter((f) => avecEtiquettes(f, [e])).length }))
    .sort((x, y) => y.nombre - x.nombre || x.e.localeCompare(y.e, "fr"));
  if (comptees.length === 0) return null;
  const visibles = toutes ? comptees : comptees.filter((c, i) => i < limite || props.actifs.includes(c.e));
  const cachees = comptees.length - visibles.length;
  return (
    <div className="filtres-etiquettes" role="group" aria-label="Filtrer par étiquette">
      <span className="discret petit">🏷️ Étiquettes :</span>
      {visibles.map(({ e, nombre }) => {
        const actif = props.actifs.includes(e);
        return (
          <button
            key={e}
            type="button"
            className={actif ? "filtre-etiquette actif" : "filtre-etiquette"}
            aria-pressed={actif}
            title={actif ? "Ne plus filtrer sur cette étiquette" : `Afficher seulement ${props.quoi} « ${e} »`}
            onClick={() => props.changer(actif ? props.actifs.filter((x) => x !== e) : [...props.actifs, e])}
          >
            {e} <span className="nombre-etiquette">{nombre}</span>
          </button>
        );
      })}
      {(cachees > 0 || toutes) && comptees.length > limite && (
        <button type="button" className="lien" aria-expanded={toutes} onClick={() => setToutes((t) => !t)}>
          <Chevron petit ouvert={toutes} /> {toutes ? "Moins" : `${cachees} autre${cachees > 1 ? "s" : ""}`}
        </button>
      )}
      {props.actifs.length > 0 && (
        <button type="button" className="lien" onClick={() => props.changer([])}>
          Tout afficher
        </button>
      )}
    </div>
  );
}
