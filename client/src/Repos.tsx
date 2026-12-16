// Repos d'un personnage (règles de Dragonbane) : round de repos (1D6 PV), période de repos
// (1D6 PS, 2D6 si soigné par un autre ; 1D6 PV ; un état ; méditation de l'elfe), intervalle de
// repos (tout revient). Dés tirés par le serveur ; round et période une fois par intervalle de
// l'horloge du jour (le MJ peut passer outre).

import { useEffect, useRef, useState } from "react";
import { estFeminin, psMax, pvMax, type Fiche } from "../../shared/fiche.ts";
import { PERIODES_PAR_INTERVALLE } from "../../shared/horloge.ts";
import { ETATS, nomEtat, type IdEtat } from "../../shared/jets.ts";
import type { Reponse } from "../../shared/messages.ts";
import { dejaPris, peutMediter, type SorteRepos } from "../../shared/repos.ts";
import { Bascule } from "./Bascule.tsx";
import { BoutonConfirmer } from "./BoutonConfirmer.tsx";
import { socket } from "./connexion.ts";
import { useEtat } from "./etat.ts";

/** Numéro de l'intervalle en cours de l'horloge du jour. */
export function useIntervalle(): number {
  const horloge = useEtat("horloge");
  return Math.floor((horloge?.valeur ?? 0) / PERIODES_PAR_INTERVALLE);
}

const AIDE_DEJA = "Déjà pris pendant cet intervalle : une seule fois par intervalle (le MJ fait avancer l'horloge, ou passe outre).";

/** Bloc « Repos » de la fiche (joueur du personnage ou MJ), sauf à 0 PS ou mort. */
export function Repos({ fiche, estMj }: { fiche: Fiche; estMj: boolean }) {
  const intervalle = useIntervalle();
  const [periodeOuverte, setPeriodeOuverte] = useState(false);
  const [soigne, setSoigne] = useState(false);
  const [meditation, setMeditation] = useState(false);
  const [etats, setEtats] = useState<IdEtat[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);
  const zone = useRef<HTMLDivElement>(null);

  // Panneau de la période : fermé par un clic à côté ou Échap.
  useEffect(() => {
    if (!periodeOuverte) return;
    const dehors = (e: MouseEvent) => {
      if (!zone.current?.contains(e.target as Node)) setPeriodeOuverte(false);
    };
    const echap = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPeriodeOuverte(false);
    };
    document.addEventListener("pointerdown", dehors);
    document.addEventListener("keydown", echap);
    return () => {
      document.removeEventListener("pointerdown", dehors);
      document.removeEventListener("keydown", echap);
    };
  }, [periodeOuverte]);

  if (fiche.psActuels === 0 || fiche.decede) return null;

  const feminin = estFeminin(fiche);
  const elfe = peutMediter(fiche);
  const permis = meditation ? 2 : 1;
  const deja = (sorte: SorteRepos) => dejaPris(fiche, sorte, intervalle);
  const bloque = (sorte: SorteRepos) => deja(sorte) && !estMj;
  const complet = fiche.psActuels >= psMax(fiche) && fiche.pvActuels >= pvMax(fiche) && fiche.etats.length === 0;

  const reposer = (sorte: SorteRepos, options: { soigne?: boolean; meditation?: boolean; etats?: IdEtat[] } = {}) => {
    setErreur(null);
    socket.emit("repos:prendre", { joueurId: fiche.joueurId, sorte, ...options }, (r: Reponse) => {
      if (!r.ok) setErreur(r.erreur);
      else if (sorte === "periode") {
        setPeriodeOuverte(false);
        setSoigne(false);
        setMeditation(false);
        setEtats([]);
      }
    });
  };

  const choisirEtat = (id: IdEtat, actif: boolean) => {
    if (!actif) setEtats((l) => l.filter((x) => x !== id));
    // Au-delà du nombre permis, le plus ancien choix laisse la place.
    else setEtats((l) => [...l, id].slice(-permis));
  };

  const classe = (sorte: SorteRepos, base = "secondaire") => [base, deja(sorte) ? "deja-pris" : null].filter(Boolean).join(" ");

  return (
    <div className="repos" ref={zone}>
      <div className="repos-ligne">
        <span className="jauge-sigle" title="Repos">
          ⛺
        </span>
        <div className="repos-boutons">
          <button
            type="button"
            className={classe("round")}
            disabled={bloque("round")}
            title={deja("round") ? `Round de repos. ${AIDE_DEJA}` : "Round de repos : 1D6 PV (une action en combat), une fois par intervalle"}
            onClick={() => reposer("round")}
          >
            Round
          </button>
          <button
            type="button"
            className={classe("periode", periodeOuverte ? "secondaire actif" : "secondaire")}
            disabled={bloque("periode")}
            aria-expanded={periodeOuverte}
            title={deja("periode") ? `Période de repos. ${AIDE_DEJA}` : "Période de repos (15 min) : 1D6 PS (2D6 si soigné), 1D6 PV, un état, une fois par intervalle"}
            onClick={() => setPeriodeOuverte((o) => !o)}
          >
            Période
          </button>
          <BoutonConfirmer
            confirmation="Confirmer"
            aide={
              complet
                ? "Intervalle de repos (6 h) dans un lieu sûr : rien à récupérer pour l'instant (PS et PV au maximum, aucun état)"
                : "Intervalle de repos (6 h) dans un lieu sûr : tous les PS, tous les PV, plus aucun état"
            }
            surConfirmer={() => reposer("intervalle")}
          >
            Intervalle
          </BoutonConfirmer>
        </div>
      </div>
      {periodeOuverte && (
        <div className="repos-periode">
          <strong className="petit">Période de repos</strong>
          <div className="repos-options">
            <Bascule petit actif={soigne} aide="Quelqu'un d'autre s'occupe de toi et réussit un jet de SOINS (il ne se repose pas) : 2D6 PS" surChangement={setSoigne}>
              {feminin ? "Soignée" : "Soigné"} par un autre (2D6 PS)
            </Bascule>
            {elfe && (
              <Bascule
                petit
                actif={meditation}
                aide="Méditation profonde (elfe) : +1D6 PS, +1D6 PV et un état de plus ; on ne peut pas te réveiller"
                surChangement={(a) => {
                  setMeditation(a);
                  if (!a) setEtats((l) => l.slice(-1));
                }}
              >
                Méditation
              </Bascule>
            )}
          </div>
          {fiche.etats.length > 0 && (
            <div className="repos-options">
              <span className="discret petit">{permis > 1 ? "Récupérer de deux états :" : "Récupérer d'un état :"}</span>
              {ETATS.filter((e) => fiche.etats.includes(e.id)).map((e) => (
                <Bascule key={e.id} petit ton="danger" actif={etats.includes(e.id)} surChangement={(a) => choisirEtat(e.id, a)}>
                  {nomEtat(e, feminin)}
                </Bascule>
              ))}
            </div>
          )}
          <div className="repos-options">
            <button type="button" onClick={() => reposer("periode", { soigne, meditation, etats })}>
              Se reposer
            </button>
            <button type="button" className="lien" onClick={() => setPeriodeOuverte(false)}>
              Annuler
            </button>
          </div>
        </div>
      )}
      {erreur && <p className="erreur petit">{erreur}</p>}
    </div>
  );
}
