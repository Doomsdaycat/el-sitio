// Repos d'un personnage (règles de Dragonbane) : round de repos (1D6 PV), période de repos
// (1D6 PS, 2D6 si soigné par un autre ; 1D6 PV ; un état ; méditation de l'elfe), intervalle de
// repos (tout revient). Dés tirés par le serveur ; round et période une fois par intervalle de
// l'horloge du jour (le MJ peut passer outre).

import { useEffect, useRef, useState } from "react";
import { estFeminin, psMax, pvMax, type Fiche } from "../../shared/fiche.ts";
import { HEURE_DEBUT, INTERVALLES, PERIODES_PAR_INTERVALLE } from "../../shared/horloge.ts";
import { ETATS, nomEtat, type IdEtat } from "../../shared/jets.ts";
import type { Reponse } from "../../shared/messages.ts";
import { dejaPris, peutMediter, type SorteRepos } from "../../shared/repos.ts";
import { Bascule } from "./Bascule.tsx";
import { BoutonConfirmer } from "./BoutonConfirmer.tsx";
import { socket } from "./connexion.ts";
import { useEtat } from "./etat.ts";
import { Infobulle } from "./Infobulle.tsx";

/** Numéro de l'intervalle en cours de l'horloge du jour. */
export function useIntervalle(): number {
  const horloge = useEtat("horloge");
  return Math.floor((horloge?.valeur ?? 0) / PERIODES_PAR_INTERVALLE);
}

/** Aide d'un repos : ce qu'on récupère, à quelles conditions, et s'il est possible maintenant. */
function AideRepos(p: { titre: string; duree: string; gains: string[]; conditions: string; etat: string; bloque?: boolean }) {
  return (
    <>
      <strong>
        {p.titre} <span className="discret">· {p.duree}</span>
      </strong>
      {p.gains.map((g) => (
        <span key={g}>✓ {g}</span>
      ))}
      <span className="discret">{p.conditions}</span>
      <span className={p.bloque ? "repos-etat bloque" : "repos-etat"}>{p.etat}</span>
    </>
  );
}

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
  // Prochain intervalle de l'horloge : le round et la période y redeviennent possibles.
  const suivant = (intervalle + 1) % INTERVALLES.length;
  const retour = `${INTERVALLES[suivant]}, ${(HEURE_DEBUT + suivant * 6) % 24} h`;
  const disponibilite = (sorte: SorteRepos) =>
    !deja(sorte)
      ? "Possible maintenant, une fois par intervalle de 6 h."
      : `Déjà pris. De nouveau possible au prochain intervalle (${retour})${estMj ? ", mais le MJ peut passer outre." : "."}`;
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
        <Infobulle
          className="jauge-sigle"
          libelle="Repos : récupérer des PS, des PV et des états"
          bulle={
            <>
              <strong>Se reposer</strong>
              <span>Récupère des PS, des PV et des états. Plus le repos est long, plus il rend.</span>
              <span className="discret">Survole chaque bouton pour savoir ce qu'il apporte.</span>
            </>
          }
        >
          ⛺
        </Infobulle>
        <div className="repos-boutons">
          <Infobulle
            sansFocus
            libelle="Round de repos"
            bulle={
              <AideRepos
                titre="Round de repos"
                duree="10 secondes"
                gains={["1D6 PV"]}
                conditions="Ne rend pas de PS. En combat, il prend ton action."
                etat={disponibilite("round")}
                bloque={deja("round")}
              />
            }
          >
            <button type="button" className={classe("round")} disabled={bloque("round")} onClick={() => reposer("round")}>
              Round <span className="repos-duree">10 s</span>
            </button>
          </Infobulle>
          <Infobulle
            sansFocus
            libelle="Période de repos"
            bulle={
              <AideRepos
                titre="Période de repos"
                duree="15 minutes"
                gains={["1D6 PS, ou 2D6 si quelqu'un te soigne (jet de SOINS réussi)", "1D6 PV", "Un état de ton choix"]}
                conditions="Aucun effet si un événement dramatique l'interrompt."
                etat={disponibilite("periode")}
                bloque={deja("periode")}
              />
            }
          >
            <button
              type="button"
              className={classe("periode", periodeOuverte ? "secondaire actif" : "secondaire")}
              disabled={bloque("periode")}
              aria-expanded={periodeOuverte}
              onClick={() => setPeriodeOuverte((o) => !o)}
            >
              Période <span className="repos-duree">15 min</span>
            </button>
          </Infobulle>
          <Infobulle
            sansFocus
            libelle="Intervalle de repos"
            bulle={
              <AideRepos
                titre="Intervalle de repos"
                duree="6 heures"
                gains={["Tous les PS", "Tous les PV", "Plus aucun état"]}
                conditions="Dans un lieu sûr, sans ennemi. Aucun effet si un combat ou un travail ardu l'interrompt."
                etat={complet ? "Rien à récupérer : PS et PV au maximum, aucun état." : "Possible à tout moment, en deux clics."}
              />
            }
          >
            <BoutonConfirmer confirmation="Confirmer" surConfirmer={() => reposer("intervalle")}>
              Intervalle <span className="repos-duree">6 h</span>
            </BoutonConfirmer>
          </Infobulle>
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
