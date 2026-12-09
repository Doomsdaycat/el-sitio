// Jets contre la mort d'un personnage à 0 PS : compteur (3 réussites, 3 échecs), jet de CON lancé
// par le serveur, échec automatique quand il reçoit des dégâts, et « Sauvé par des Soins ».

import { useState } from "react";
import { accorder, JETS_MORT_LIMITE, type Fiche } from "../../shared/fiche.ts";
import type { Reponse } from "../../shared/messages.ts";
import { socket } from "./connexion.ts";

/** Trois cases : ✓ (réussites) ou ✗ (échecs). */
function Cases({ n, signe, classe }: { n: number; signe: string; classe: string }) {
  return (
    <span className={`cases-mort ${classe}`} aria-label={`${n} sur ${JETS_MORT_LIMITE}`}>
      {Array.from({ length: JETS_MORT_LIMITE }, (_, i) => (
        <span key={i} className={i < n ? "case-mort pleine" : "case-mort"}>
          {i < n ? signe : ""}
        </span>
      ))}
    </span>
  );
}

/**
 * @param peutLancer le joueur de ce personnage, ou le MJ.
 * @param estMj correction possible (remise à zéro, décès annulé).
 */
export function JetsMort({ fiche, peutLancer, estMj, compact = false }: { fiche: Fiche; peutLancer: boolean; estMj: boolean; compact?: boolean }) {
  const [erreur, setErreur] = useState<string | null>(null);
  const repondre = (r: Reponse) => setErreur(r.ok ? null : r.erreur);
  if (fiche.psActuels > 0 && !fiche.decede) return null;

  if (fiche.decede) {
    return (
      <div className="encadre danger jets-mort decede">
        <strong>† {accorder(fiche, "Mort", "Morte")}</strong>
        <span className="discret petit">Trois jets contre la mort ratés.</span>
        {estMj && !compact && (
          <button type="button" className="lien" onClick={() => socket.emit("fiche:modifier", { joueurId: fiche.joueurId, modification: { champ: "mortRemiseAZero" } }, repondre)}>
            Annuler (correction)
          </button>
        )}
        {erreur && <p className="erreur">{erreur}</p>}
      </div>
    );
  }

  return (
    <div className={compact ? "encadre danger jets-mort compact" : "encadre danger jets-mort"}>
      <div className="ligne-jets-mort">
        <span className="titre-jets-mort">💀 Jets contre la mort</span>
        <span title="Réussites (3 : 1D6 PS rendus)">
          <Cases n={fiche.jetsMort.reussites} signe="✓" classe="reussites" />
        </span>
        <span title="Échecs (3 : mort)">
          <Cases n={fiche.jetsMort.echecs} signe="✗" classe="echecs" />
        </span>
      </div>
      {peutLancer && (
        <div className="boutons-tour">
          <button
            type="button"
            title="Jet de CON, à son tour chaque round ; pas de chance forcée. Dragon = 2 réussites, Démon = 2 échecs."
            onClick={() => socket.emit("jet:mort", { joueurId: fiche.joueurId }, repondre)}
          >
            🎲 Jet contre la mort
          </button>
          {!compact && (
            <button
              type="button"
              className="secondaire"
              title="Des dégâts reçus à 0 PS comptent comme un jet raté"
              onClick={() => socket.emit("fiche:modifier", { joueurId: fiche.joueurId, modification: { champ: "mortDegats" } }, repondre)}
            >
              Dégâts reçus (+1 échec)
            </button>
          )}
        </div>
      )}
      {!compact && (
        <button
          type="button"
          className="lien"
          title="Quelqu'un a réussi un jet de SOINS (ou un sort) : fin des jets, 1D6 PS rendus"
          onClick={() => socket.emit("mort:sauver", { joueurId: fiche.joueurId }, repondre)}
        >
          ❤️ {accorder(fiche, "Sauvé", "Sauvée")} par des Soins (+1D6 PS)
        </button>
      )}
      {erreur && <p className="erreur">{erreur}</p>}
    </div>
  );
}
