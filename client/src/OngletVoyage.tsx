// Onglet « Voyage » de la zone centrale (MJ seul) : gestionnaire de voyage V1. Marche par
// intervalles (éclaireur, distance, horloge +6 h, marche forcée), le groupe et son équipement
// (l'inventaire étant du texte libre, le MJ coche couverture, fourrure, tente), camp, froid,
// se nourrir. Les jets sont lancés par le serveur depuis les fiches et vont au journal.

import { useState } from "react";
import type { Reponse } from "../../shared/messages.ts";
import {
  equipementDe,
  INTERVALLES_MAX,
  INTERVALLES_NORMAUX,
  KM_INTERVALLE,
  PLACES_TENTE,
  type EquipementVoyage,
  type EtatVoyage,
  type Saison,
  type Tente,
} from "../../shared/voyage.ts";
import { Bascule } from "./Bascule.tsx";
import { socket } from "./connexion.ts";
import { useEtat } from "./etat.ts";

type Nourrir = "chasser" | "pecher" | "glaner" | "cuisiner";

export function OngletVoyage() {
  const voyage = useEtat("voyage");
  const fiches = useEtat("fiches");
  const presents = useEtat("presents");
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [chasseur, setChasseur] = useState<number | null>(null);
  const [filet, setFilet] = useState(false);
  const [cuisine, setCuisine] = useState(false);

  if (!voyage) return <div className="onglet-voyage">Chargement…</div>;
  const e: EtatVoyage = voyage;
  // Nom du personnage, sinon celui du joueur (comme dans le journal).
  const persos = (fiches ?? []).map((f) => ({
    id: f.joueurId,
    nom: f.nomPersonnage.trim() || presents?.find((p) => p.id === f.joueurId)?.nom || "Sans nom",
  }));
  const repondre = (r: Reponse) => {
    setEnvoi(false);
    setErreur(r.ok ? null : r.erreur);
  };
  const regler = (d: Partial<EtatVoyage> & { remettreTotal?: boolean }) => socket.emit("mj:voyage:reglages", d, repondre);
  const agir = (evenement: "mj:voyage:avancer" | "mj:voyage:epuiser" | "mj:voyage:camp" | "mj:voyage:froid") => {
    setEnvoi(true);
    socket.emit(evenement, {}, repondre);
  };
  const equiper = (id: number, changement: Partial<EquipementVoyage>) =>
    regler({ equipement: { ...e.equipement, [String(id)]: { ...equipementDe(e, id), ...changement } } });
  const nourrir = (action: Nourrir) => {
    const joueurId = chasseur ?? persos[0]?.id;
    if (joueurId === undefined) return;
    setEnvoi(true);
    socket.emit("mj:voyage:nourrir", { joueurId, action, filet, cuisine }, repondre);
  };

  const plein = e.intervallesJour >= INTERVALLES_MAX;
  const prochainForce = e.intervallesJour === INTERVALLES_NORMAUX;
  const choixPerso = (valeur: number | null, changer: (id: number | null) => void, vide: string) => (
    <select value={valeur ?? ""} onChange={(ev) => changer(ev.target.value === "" ? null : Number(ev.target.value))}>
      <option value="">{vide}</option>
      {persos.map((p) => (
        <option key={p.id} value={p.id}>
          {p.nom}
        </option>
      ))}
    </select>
  );

  return (
    <div className="onglet-voyage defile">
      {erreur && <p className="erreur voyage-erreur">{erreur}</p>}

      <section className="encadre bloc-voyage">
        <h3>🧭 Marche</h3>
        <p className="compte-voyage">
          <strong>Jour {e.jour}</strong> · {e.kmJour} km aujourd'hui · intervalles de marche {e.intervallesJour} / {INTERVALLES_NORMAUX}
          {e.intervallesJour > INTERVALLES_NORMAUX && " (+1 forcé)"}
          <span className="discret">
            {" "}
            · total {e.kmTotal} km{" "}
            {e.kmTotal > 0 && (
              <button type="button" className="lien" onClick={() => regler({ remettreTotal: true })}>
                remettre à zéro
              </button>
            )}
          </span>
        </p>
        <div className="ligne-voyage">
          <Bascule actif={e.mode === "pied"} surChangement={() => regler({ mode: "pied" })}>
            🚶 À pied ({KM_INTERVALLE.pied} km)
          </Bascule>
          <Bascule actif={e.mode === "cheval"} surChangement={() => regler({ mode: "cheval" })}>
            🐎 À cheval ({KM_INTERVALLE.cheval} km)
          </Bascule>
          <Bascule actif={e.sentier} surChangement={(a) => regler({ sentier: a })} aide="Sur une route ou un sentier : pas d'éclaireur, pas de jet.">
            🛤️ Sur un sentier
          </Bascule>
        </div>
        {!e.sentier && (
          <div className="ligne-voyage">
            <label className="champ-voyage">
              Éclaireur {choixPerso(e.eclaireurId, (id) => regler({ eclaireurId: id }), "Choisir…")}
            </label>
            <Bascule ton="danger" actif={e.sansCarte} surChangement={(a) => regler({ sansCarte: a })} aide="Pas de carte : un fléau sur le jet de SURVIE de l'éclaireur.">
              Sans carte
            </Bascule>
            <Bascule actif={e.longueVue} surChangement={(a) => regler({ longueVue: a })} aide="Une longue-vue : une faveur sur le jet de l'éclaireur.">
              Longue-vue
            </Bascule>
            <Bascule ton="danger" actif={e.terrainDifficile} surChangement={(a) => regler({ terrainDifficile: a })} aide="Terrain particulièrement difficile : un fléau sur le jet de l'éclaireur.">
              Terrain difficile
            </Bascule>
          </div>
        )}
        <div className="ligne-voyage">
          <button type="button" disabled={envoi || plein} onClick={() => agir("mj:voyage:avancer")}>
            Avancer d'un intervalle (+6 h)
          </button>
          {plein ? (
            <span className="discret">Trois intervalles aujourd'hui : plus de marche avant demain.</span>
          ) : prochainForce ? (
            <span className="attention">Le prochain intervalle est une marche forcée : le groupe sera Épuisé.</span>
          ) : (
            !e.sentier && <span className="discret">Éclaireur : SURVIE. Dragon = raccourci (distance ×2), échec = incident.</span>
          )}
        </div>
        {e.intervallesJour > INTERVALLES_NORMAUX && (
          <div className="ligne-voyage">
            <button type="button" className="secondaire" disabled={envoi} onClick={() => agir("mj:voyage:epuiser")}>
              😩 Rendre le groupe Épuisé
            </button>
          </div>
        )}
      </section>

      <section className="encadre bloc-voyage">
        <h3>👥 Le groupe</h3>
        {persos.length === 0 ? (
          <p className="discret">Aucun personnage pour l'instant.</p>
        ) : (
          <ul className="groupe-voyage">
            {persos.map((p) => {
              const eq = equipementDe(e, p.id);
              return (
                <li key={p.id}>
                  <span className={eq.present ? "nom-voyageur" : "nom-voyageur discret"}>{p.nom}</span>
                  <Bascule petit actif={eq.present} surChangement={(a) => equiper(p.id, { present: a })} aide="Fait partie du groupe (camp, froid, marche forcée).">
                    Présent
                  </Bascule>
                  <Bascule petit actif={eq.couverture} surChangement={(a) => equiper(p.id, { couverture: a })} aide="Froid : pas de fléau.">
                    Couverture
                  </Bascule>
                  <Bascule petit actif={eq.fourrure} surChangement={(a) => equiper(p.id, { fourrure: a })} aide="Couverture en fourrure : pas de fléau au camp, une faveur contre le froid.">
                    Fourrure
                  </Bascule>
                </li>
              );
            })}
          </ul>
        )}
        <p className="discret petit">L'outil ne lit pas l'inventaire : coche ce que chacun a vraiment.</p>
      </section>

      <section className="encadre bloc-voyage">
        <h3>⛺ Camp et froid</h3>
        <div className="ligne-voyage">
          <label className="champ-voyage">
            Tente
            <select value={e.tente} onChange={(ev) => regler({ tente: ev.target.value as Tente })}>
              <option value="aucune">Pas de tente</option>
              <option value="petite">Petite ({PLACES_TENTE.petite} places)</option>
              <option value="grande">Grande ({PLACES_TENTE.grande} places)</option>
            </select>
          </label>
          {e.tente !== "aucune" && (
            <label className="champ-voyage">
              montée par {choixPerso(e.tenteParId, (id) => regler({ tenteParId: id }), "Choisir…")}
            </label>
          )}
        </div>
        <div className="ligne-voyage">
          <button type="button" disabled={envoi} onClick={() => agir("mj:voyage:camp")}>
            ⛺ Établir le camp
          </button>
          <button type="button" className="secondaire" disabled={envoi} onClick={() => agir("mj:voyage:froid")}>
            ❄️ Jet contre le froid
          </button>
        </div>
        <p className="discret petit">
          Camp : SURVIE pour chacun, fléau sans fourrure ; qui monte la tente a une faveur et, s'il réussit, abrite les suivants sans jet. Sans réussite, pas
          de sommeil ni de repos. Froid : SURVIE, fléau sans couverture, faveur avec une fourrure ; un échec retire 1D6 PS et 1D6 PV de la fiche.
        </p>
      </section>

      <section className="encadre bloc-voyage">
        <h3>🍖 Se nourrir</h3>
        <div className="ligne-voyage">
          <label className="champ-voyage">
            Qui {choixPerso(chasseur ?? persos[0]?.id ?? null, setChasseur, "Choisir…")}
          </label>
          <label className="champ-voyage">
            Saison
            <select value={e.saison} onChange={(ev) => regler({ saison: ev.target.value as Saison })}>
              <option value="autre">Printemps ou été</option>
              <option value="automne">Automne</option>
              <option value="hiver">Hiver</option>
            </select>
          </label>
        </div>
        <div className="ligne-voyage">
          <button type="button" className="secondaire" disabled={envoi} onClick={() => nourrir("chasser")} title="CHASSE ET PÊCHE pour traquer ; réussi : la table de chasse est proposée sous le jet.">
            🏹 Chasser
          </button>
          <button type="button" className="secondaire" disabled={envoi} onClick={() => nourrir("pecher")} title={`CHASSE ET PÊCHE ; réussi : ${filet ? "1D6" : "1D4"} rations.`}>
            🎣 Pêcher
          </button>
          <Bascule petit actif={filet} surChangement={setFilet} aide="Avec un filet : 1D6 rations au lieu de 1D4 (canne).">
            Filet
          </Bascule>
          <button type="button" className="secondaire" disabled={envoi} onClick={() => nourrir("glaner")} title="SURVIE (fléau en hiver, faveur en automne) ; réussi : 1D3 rations.">
            🍄 Glaner
          </button>
          <button type="button" className="secondaire" disabled={envoi} onClick={() => nourrir("cuisiner")} title="SURVIE : jusqu'à dix rations cuites.">
            🍲 Cuisiner
          </button>
          <Bascule petit actif={cuisine} surChangement={setCuisine} aide="Cuisine de campagne : une faveur pour cuisiner.">
            Cuisine de campagne
          </Bascule>
        </div>
        <p className="discret petit">Chaque activité occupe un intervalle : avance l'horloge à la main. Les rations ne sont pas ajoutées à l'inventaire.</p>
      </section>
    </div>
  );
}
