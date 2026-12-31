// Colonne de droite : un seul bloc à deux onglets, « Journal » et « Combat »
// (l'ordre d'initiative et le dernier jet), avec la barre pour lancer les dés toujours en bas.
// Quand un combat commence, tout le monde passe sur Combat ; quand il finit, retour sur Journal.

import { useEffect, useRef, useState } from "react";
import { idCombat, estSonTour } from "../../shared/combat.ts";
import { Combat } from "./Combat.tsx";
import { useMiens } from "./noms.ts";
import { useEtat } from "./etat.ts";
import { Entree, Journal } from "./Journal.tsx";
import { PanneauJet } from "./PanneauJet.tsx";

type Onglet = "jets" | "combat";

export function ColonneDroite({ moiId, estMj }: { moiId: number; estMj: boolean }) {
  const combat = useEtat("combat");
  const journal = useEtat("journal");
  const [onglet, setOnglet] = useState<Onglet>(() => (combat ? "combat" : "jets"));

  // Combat qui commence ou qui finit : on bascule d'onglet.
  const enCombat = combat !== null;
  const avant = useRef(enCombat);
  useEffect(() => {
    if (enCombat !== avant.current) setOnglet(enCombat ? "combat" : "jets");
    avant.current = enCombat;
  }, [enCombat]);

  // Jets arrivés pendant qu'on regarde l'onglet Combat (pastille sur « Journal »).
  const nombre = journal?.length ?? 0;
  const vus = useRef(nombre);
  if (onglet === "jets") vus.current = nombre;
  const nouveaux = Math.max(0, nombre - vus.current);

  const miens = useMiens(moiId);
  const monTour = miens.some((id) => estSonTour(combat, id));
  // Pendant un combat : son dernier jet seulement (ni présentation, ni voyage, ni jet d'un absent).
  const dernier = (combat ? journal?.findLast((e) => e.combat === idCombat(combat)) : journal?.at(-1)) ?? null;

  return (
    <section className="carte bloc-droite">
      <div className="onglets-droite" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={onglet === "jets"}
          className={onglet === "jets" ? "onglet-droite actif" : "onglet-droite"}
          onClick={() => setOnglet("jets")}
        >
          📜 Journal
          {nouveaux > 0 && <span className="etiquette accent">{nouveaux}</span>}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={onglet === "combat"}
          className={["onglet-droite", onglet === "combat" ? "actif" : "", monTour ? "mon-tour" : ""].join(" ").trim()}
          onClick={() => setOnglet("combat")}
        >
          ⚔️ Combat
          {combat && (
            <span className="etiquette accent">
              {monTour ? "à toi" : combat.phase === "round" ? `round ${combat.round}` : "préparation"}
            </span>
          )}
        </button>
      </div>

      <div className="corps-droite">
        {onglet === "jets" ? (
          <Journal moiId={moiId} estMj={estMj} />
        ) : (
          <div className="onglet-combat defile">
            <Combat moiId={moiId} estMj={estMj} />
            {!combat && !estMj && <p className="discret">Pas de combat en cours.</p>}
            {dernier && (
              <div className="dernier-jet">
                <span className="discret petit">{combat ? "Dernier jet du combat" : "Dernier jet"}</span>
                <ol className="liste-journal">
                  <Entree entree={dernier} journal={journal ?? []} moiId={moiId} estMj={estMj} />
                </ol>
              </div>
            )}
          </div>
        )}
      </div>

      <PanneauJet estMj={estMj} moiId={moiId} />
    </section>
  );
}
