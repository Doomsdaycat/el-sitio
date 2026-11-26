// Fin de séance : le MJ l'ouvre, chaque joueur répond aux 5 questions du livre (un marqueur de
// progression par « oui », sur une compétence pas encore cochée), puis lance ses jets de
// progression. Le MJ suit l'avancement, peut lancer pour un absent, puis clôt la fin de séance.

import { useEffect, useState } from "react";
import { COMPETENCES, competenceDuMarqueur, QUESTIONS_FIN_SEANCE, type Fiche } from "../../shared/fiche.ts";
import type { Reponse } from "../../shared/messages.ts";
import { socket } from "./connexion.ts";
import { useEtat } from "./etat.ts";
import { nomPersonnage } from "./noms.ts";

/** Compétences et écoles d'une fiche, pour choisir où placer un marqueur. */
function choixPossibles(f: Fiche): { cle: string; nom: string }[] {
  return [
    ...COMPETENCES.map((c) => ({ cle: c.id as string, nom: c.nom })),
    ...f.ecoles.map((e) => ({ cle: `ecole:${e.id}`, nom: `${e.nom} (magie)` })),
  ];
}

function nomsMarqueurs(f: Fiche): string[] {
  return (f.marqueurs ?? []).map((cle) => competenceDuMarqueur(f, cle)?.nom ?? "?");
}

/** Écran du joueur : questions, puis jets de progression. */
function PartJoueur({ fiche, repondu, lance }: { fiche: Fiche; repondu: boolean; lance: boolean }) {
  const [choix, setChoix] = useState<string[]>(QUESTIONS_FIN_SEANCE.map(() => ""));
  const [erreur, setErreur] = useState<string | null>(null);
  const repondre = (r: Reponse) => setErreur(r.ok ? null : r.erreur);
  const possibles = choixPossibles(fiche).filter((c) => !(fiche.marqueurs ?? []).includes(c.cle));

  if (lance) {
    return <p>Tes jets de progression sont faits : le résultat est dans le journal, et ta fiche est à jour.</p>;
  }
  if (!repondu) {
    return (
      <>
        <p className="discret">
          Pour chaque « oui » dont tu peux te justifier, choisis une compétence pas encore cochée : elle reçoit un
          marqueur. Le MJ a le dernier mot.
        </p>
        {nomsMarqueurs(fiche).length > 0 && (
          <p className="discret petit">Déjà cochées pendant la séance : {nomsMarqueurs(fiche).join(", ")}.</p>
        )}
        <ol className="questions-fin-seance">
          {QUESTIONS_FIN_SEANCE.map((q, i) => (
            <li key={q}>
              <span>
                {q}
                {i === QUESTIONS_FIN_SEANCE.length - 1 && <span className="discret petit"> (règle facultative)</span>}
              </span>
              <select
                value={choix[i]}
                aria-label={q}
                onChange={(e) => setChoix((c) => c.map((x, j) => (j === i ? e.target.value : x)))}
              >
                <option value="">Non</option>
                {possibles
                  .filter((p) => p.cle === choix[i] || !choix.includes(p.cle))
                  .map((p) => (
                    <option key={p.cle} value={p.cle}>
                      Oui : {p.nom}
                    </option>
                  ))}
              </select>
            </li>
          ))}
        </ol>
        <button
          type="button"
          onClick={() =>
            socket.emit("progression:repondre", { joueurId: fiche.joueurId, cles: choix.filter((c) => c !== "") }, repondre)
          }
        >
          Valider mes réponses
        </button>
        {erreur && <p className="erreur">{erreur}</p>}
      </>
    );
  }
  const noms = nomsMarqueurs(fiche);
  return (
    <>
      <p>
        {noms.length === 0 ? "Aucun marqueur de progression." : `Tes marqueurs : ${noms.join(", ")}.`}
      </p>
      <p className="discret petit">
        Un D20 par marqueur : s'il dépasse ton niveau, la compétence monte de 1 (18 au plus). Les marqueurs sont ensuite
        effacés.
      </p>
      <button type="button" onClick={() => socket.emit("progression:lancer", { joueurId: fiche.joueurId }, repondre)}>
        🎲 Lancer mes jets de progression
      </button>
      {erreur && <p className="erreur">{erreur}</p>}
    </>
  );
}

/** Écran du MJ : avancement de chaque joueur, jets pour un absent, clôture. */
function PartMj() {
  const fin = useEtat("finSeance");
  const fiches = useEtat("fiches") ?? [];
  const presents = useEtat("presents");
  const [erreur, setErreur] = useState<string | null>(null);
  const repondre = (r: Reponse) => setErreur(r.ok ? null : r.erreur);
  return (
    <>
      <p className="discret">
        Chaque joueur répond aux questions et lance ses jets. Tu peux retirer un marqueur sur sa fiche avant ses jets, ou
        lancer pour un joueur absent.
      </p>
      <ul className="avancement-fin-seance">
        {fiches.map((f) => {
          const etat = fin?.joueurs[String(f.joueurId)];
          const joueur = presents?.find((p) => p.id === f.joueurId)?.nom ?? "?";
          const noms = nomsMarqueurs(f);
          return (
            <li key={f.joueurId}>
              <span className="nom-avancement">
                <strong>{nomPersonnage(fiches, f.joueurId, joueur)}</strong>
                <span className="discret petit">
                  {etat?.lance ? " · jets faits" : etat?.repondu ? " · a répondu" : " · pas encore répondu"}
                  {!etat?.lance && noms.length > 0 && ` · ${noms.join(", ")}`}
                </span>
              </span>
              {!etat?.lance && (
                <button
                  type="button"
                  className="secondaire"
                  onClick={() => socket.emit("progression:lancer", { joueurId: f.joueurId }, repondre)}
                >
                  Lancer pour lui
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <button type="button" className="secondaire" onClick={() => socket.emit("mj:finSeance", { ouvrir: false }, repondre)}>
        Clore la fin de séance
      </button>
      {erreur && <p className="erreur">{erreur}</p>}
    </>
  );
}

export function FinSeance({ moiId, estMj }: { moiId: number; estMj: boolean }) {
  const fin = useEtat("finSeance");
  const fiches = useEtat("fiches");
  const [reduite, setReduite] = useState(false);
  // Nouvelle fin de séance : la fenêtre s'ouvre chez tout le monde.
  const ouverte = fin !== null;
  useEffect(() => {
    if (ouverte) setReduite(false);
  }, [ouverte]);
  if (!fin) return null;

  const maFiche = fiches?.find((f) => f.joueurId === moiId);
  const etat = fin.joueurs[String(moiId)] ?? { repondu: false, lance: false };

  if (reduite) {
    return (
      <button type="button" className="rappel-fin-seance" onClick={() => setReduite(false)}>
        🏁 Fin de séance en cours · Ouvrir
      </button>
    );
  }
  return (
    <div className="voile-fin-seance">
      <section className="carte fenetre-fin-seance" role="dialog" aria-label="Fin de séance">
        <div className="entete-fin-seance">
          <h2>🏁 Fin de séance</h2>
          <button type="button" className="secondaire" aria-label="Réduire" title="Réduire" onClick={() => setReduite(true)}>
            ▁
          </button>
        </div>
        {estMj ? (
          <PartMj />
        ) : maFiche ? (
          <PartJoueur fiche={maFiche} repondu={etat.repondu} lance={etat.lance} />
        ) : (
          <p className="discret">Tu n'as pas encore de fiche de personnage.</p>
        )}
      </section>
    </div>
  );
}
