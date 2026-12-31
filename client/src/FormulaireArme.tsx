// Formulaire d'une arme, partagé par la fiche d'un personnage et par la liste d'armes du MJ.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { COMPETENCES, DESCRIPTION_OBJET_MAX, TEXTE_COURT_MAX, type Arme, type ModeleArme } from "../../shared/fiche.ts";
import { Bascule } from "./Bascule.tsx";
import { useEtat } from "./etat.ts";
import { ZoneTexte } from "./ZoneTexte.tsx";

const COMPETENCES_ARMES = COMPETENCES.filter((c) => c.arme);

/** Groupes de la liste, dans l'ordre où ils arrivent. */
export function groupesArmes(armes: ModeleArme[]): { groupe: string; armes: ModeleArme[] }[] {
  const groupes: { groupe: string; armes: ModeleArme[] }[] = [];
  for (const a of armes) {
    const g = groupes.find((x) => x.groupe === a.groupe);
    if (g) g.armes.push(a);
    else groupes.push({ groupe: a.groupe, armes: [a] });
  }
  return groupes;
}

export type BrouillonArme = Omit<Arme, "id" | "enMain" | "lancee"> & { id?: string };
export const armeVide = (): BrouillonArme => ({
  nom: "",
  competence: "epees",
  degats: "",
  portee: "2",
  solidite: null,
  forRequise: null,
  mains: 1,
  traits: "",
  sansBonus: false,
});

/** Nombre facultatif tapé dans un champ : vide = null. */
const nombreOuNull = (texte: string): number | null => (texte.trim() === "" ? null : Number(texte));

/**
 * Formulaire d'une arme : celui de la fiche, et celui de la liste du MJ (Gestion › Objets › Armes), qui
 * y ajoute ses propres champs (`children`) et n'a pas besoin du choix dans la liste (`sansListe`).
 */
export function FormulaireArme(p: {
  depart: BrouillonArme;
  surEnregistrer: (a: BrouillonArme) => void;
  surAnnuler: () => void;
  sansListe?: boolean;
  /** Appelé à chaque changement, avec l'arme telle qu'elle serait enregistrée. */
  surChangement?: (a: BrouillonArme) => void;
  children?: ReactNode;
}) {
  const [a, setA] = useState(p.depart);
  const [solidite, setSolidite] = useState(a.solidite === null ? "" : String(a.solidite));
  const [forRequise, setForRequise] = useState(a.forRequise === null ? "" : String(a.forRequise));
  const complete = { ...a, solidite: nombreOuNull(solidite), forRequise: nombreOuNull(forRequise) };
  const { surChangement } = p;
  const premier = useRef(true);
  useEffect(() => {
    if (premier.current) premier.current = false;
    else surChangement?.(complete);
  }, [a, solidite, forRequise]); // eslint-disable-line react-hooks/exhaustive-deps
  const champ = (cle: keyof BrouillonArme) => (e: { target: { value: string } }) => setA({ ...a, [cle]: e.target.value });
  const modeles = useEtat("armes");

  // Une arme de la liste remplit tout le formulaire (on garde l'arme en cours de modification).
  function choisirModele(nom: string) {
    const m = modeles.find((x) => x.nom === nom);
    if (!m) return;
    const { nom: nomArme, competence, degats, portee, mains, traits, sansBonus, description } = m;
    setA({ ...a, nom: nomArme, competence, degats, portee, mains, traits, sansBonus, description, solidite: m.solidite, forRequise: m.forRequise });
    setSolidite(m.solidite === null ? "" : String(m.solidite));
    setForRequise(m.forRequise === null ? "" : String(m.forRequise));
  }

  return (
    <form
      className="formulaire-arme"
      onSubmit={(e) => {
        e.preventDefault();
        p.surEnregistrer(complete);
      }}
    >
      {!p.sansListe && modeles.length > 0 && (
        <label className="champ-fiche large choix-modele-arme">
          <span>📖 Choisir dans la liste (remplit le formulaire)</span>
          <select value="" onChange={(e) => choisirModele(e.target.value)}>
            <option value="">Arme du livre…</option>
            {groupesArmes(modeles).map((g) => (
              <optgroup key={g.groupe} label={g.groupe}>
                {g.armes.map((m) => (
                  <option key={m.nom} value={m.nom}>
                    {m.nom} · {m.degats}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
      )}
      <label className="champ-fiche large">
        <span>Arme</span>
        <input value={a.nom} onChange={champ("nom")} maxLength={TEXTE_COURT_MAX} placeholder="ex. : Épée longue" autoFocus />
      </label>
      <label className="champ-fiche">
        <span>Compétence</span>
        <select value={a.competence} onChange={champ("competence")}>
          {COMPETENCES_ARMES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nom}
            </option>
          ))}
        </select>
      </label>
      <div className="champ-fiche">
        <span>Prise</span>
        <div className="choix-segments">
          {([1, 2] as const).map((n) => (
            <button key={n} type="button" className={a.mains === n ? "choix actif" : "choix"} aria-pressed={a.mains === n} onClick={() => setA({ ...a, mains: n })}>
              {n}M
            </button>
          ))}
        </div>
      </div>
      <label className="champ-fiche">
        <span>Dégâts</span>
        <input value={a.degats} onChange={champ("degats")} maxLength={8} placeholder="2D8" />
      </label>
      <label className="champ-fiche">
        <span>Portée</span>
        <input value={a.portee} onChange={champ("portee")} maxLength={10} placeholder="2, FOR, 30…" />
      </label>
      <label className="champ-fiche">
        <span>Solidité</span>
        <input value={solidite} onChange={(e) => setSolidite(e.target.value.replace(/\D/g, "").slice(0, 2))} inputMode="numeric" placeholder="—" />
      </label>
      <label className="champ-fiche">
        <span>FOR requise</span>
        <input value={forRequise} onChange={(e) => setForRequise(e.target.value.replace(/\D/g, "").slice(0, 2))} inputMode="numeric" placeholder="—" />
      </label>
      <label className="champ-fiche large">
        <span>Traits</span>
        <input value={a.traits} onChange={champ("traits")} maxLength={TEXTE_COURT_MAX} placeholder="ex. : perforante, tranchante, peut se lancer" />
      </label>
      <label className="champ-fiche large">
        <span>Description ou effet (facultatif, lisible au survol de l'arme)</span>
        <ZoneTexte
          hauteur={48}
          value={a.description ?? ""}
          maxLength={DESCRIPTION_OBJET_MAX}
          placeholder="ex. : lame gravée de runes, brille près des morts-vivants"
          onChange={(e) => setA({ ...a, description: e.target.value })}
        />
      </label>
      {p.children}
      <div className="actions-formulaire-arme">
        <Bascule petit actif={a.sansBonus} aide="Arbalètes : pas de bonus aux dégâts" surChangement={(v) => setA({ ...a, sansBonus: v })}>
          Pas de bonus aux dégâts
        </Bascule>
        <button type="button" className="lien" onClick={p.surAnnuler}>
          Annuler
        </button>
        <button type="submit" disabled={a.nom.trim() === "" || a.degats.trim() === ""}>
          Enregistrer
        </button>
      </div>
    </form>
  );
}
