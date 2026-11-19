// Panneau pour lancer les dés : jet de compétence ou jet libre, sur une ligne.
// Les options (pour qui, faveurs et fléaux, jet secret, raccourcis) se déplient au besoin ;
// repliées, celles qui sont actives restent rappelées en bref.
// Le navigateur n'invente aucun résultat : il envoie la demande, le serveur lance.

import { useState, type FormEvent } from "react";
import {
  BONUS_MAX,
  FORMULE_MAX,
  LIBELLE_MAX,
  VALEUR_MAX,
  VALEUR_MIN,
} from "../../shared/jets.ts";
import type { Reponse } from "../../shared/messages.ts";
import { socket } from "./connexion.ts";
import { nomCampAffiche } from "./noms.ts";
import { apresJet, changerReglages, choisirCibleOpposition, useEtat } from "./etat.ts";

type Mode = "competence" | "libre";

/** Valeur proposée au départ : une compétence moyenne. */
const VALEUR_DEFAUT = 10;

/** Dés proposés en jet libre : un clic ajoute un dé (deux clics sur D6 donnent 2D6). */
const DES_LIBRES = [3, 4, 6, 8, 10, 12, 20];

/** Ajoute un dé à faces à une formule : « 1D6 » + D6 → « 2D6 », « 1D8 » + D6 → « 1D8+1D6 ». */
function ajouterDe(formule: string, faces: number): string {
  const f = formule.replace(/\s+/g, "").toUpperCase();
  const motif = new RegExp(`(^|[+-])(\\d*)D${faces}(?!\\d)`);
  const trouve = motif.exec(f);
  if (trouve) {
    const nombre = (trouve[2] === "" ? 1 : Number(trouve[2])) + 1;
    return f.slice(0, trouve.index) + `${trouve[1]}${nombre}D${faces}` + f.slice(trouve.index + trouve[0].length);
  }
  return `${f}${f === "" ? "" : "+"}1D${faces}`;
}

function Compteur(props: {
  nom: string;
  valeur: number;
  surChangement: (n: number) => void;
  classe: string;
}) {
  const { nom, valeur, surChangement, classe } = props;
  return (
    <div className={`compteur ${classe}`}>
      <span className="compteur-nom">{nom}</span>
      <button
        type="button"
        className="secondaire"
        onClick={() => surChangement(Math.max(0, valeur - 1))}
        disabled={valeur === 0}
        aria-label={`Une ${nom.toLowerCase()} de moins`}
      >
        −
      </button>
      <span className="compteur-valeur" aria-live="polite">
        {valeur}
      </span>
      <button
        type="button"
        className="secondaire"
        onClick={() => surChangement(Math.min(BONUS_MAX, valeur + 1))}
        disabled={valeur === BONUS_MAX}
        aria-label={`Une ${nom.toLowerCase()} de plus`}
      >
        +
      </button>
    </div>
  );
}

export function PanneauJet({ estMj }: { estMj: boolean }) {
  const [modeChoisi, setMode] = useState<Mode>("competence");
  // Jet en opposition : choisi avec le bouton « S'opposer » du journal.
  const cible = useEtat("cibleOpposition");
  // Une opposition se fait toujours avec un jet de compétence ou de caractéristique.
  const mode: Mode = cible ? "competence" : modeChoisi;
  const [libelle, setLibelle] = useState("");
  // Valeur moyenne par défaut, ajustable avec − / + ou en tapant le chiffre.
  const [valeur, setValeur] = useState(String(VALEUR_DEFAUT));
  // Faveurs, fléaux et « secret » sont partagés avec les jets en un clic depuis la fiche.
  const { faveurs, fleaux, secret, ouverte } = useEtat("reglages");
  const setOuverte = (o: boolean) => changerReglages({ ouverte: o });
  const setFaveurs = (n: number) => changerReglages({ faveurs: n });
  const setFleaux = (n: number) => changerReglages({ fleaux: n });
  const setSecret = (s: boolean) => changerReglages({ secret: s });
  const [formule, setFormule] = useState("");
  // MJ : pour qui lance-t-il ? "" = PNJ ou monstre, sinon l'id du joueur.
  const [pour, setPour] = useState("");
  const presents = useEtat("presents");
  const fiches = useEtat("fiches");
  const joueurs = (presents ?? []).filter((p) => p.role === "joueur" && p.nom !== null);
  // Si le joueur choisi disparaît de la liste (invitation supprimée), on revient à « PNJ ».
  const pourValide = joueurs.some((j) => String(j.id) === pour) ? pour : "";
  const pourId = estMj && pourValide !== "" ? Number(pourValide) : null;
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [options, setOptions] = useState(false);

  function terminer(r: Reponse) {
    setEnvoi(false);
    if (r.ok) {
      // Faveurs et fléaux valent pour un seul jet ; l'opposition éventuelle est faite.
      apresJet();
      setErreur(null);
    } else {
      setErreur(r.erreur);
    }
  }

  function surLancer(e: FormEvent) {
    e.preventDefault();
    setEnvoi(true);
    setErreur(null);
    if (mode === "competence") {
      socket.emit(
        "jet:competence",
        {
          libelle,
          valeur: Number(valeur),
          faveurs,
          fleaux,
          secret: estMj && secret,
          pourId,
          opposeA: cible?.id ?? null,
          ouverte: estMj && cible !== null && ouverte,
        },
        terminer,
      );
    } else {
      socket.emit("jet:libre", { libelle, formule, secret: estMj && secret, pourId }, terminer);
    }
  }

  const valeurOk =
    /^\d+$/.test(valeur) && Number(valeur) >= VALEUR_MIN && Number(valeur) <= VALEUR_MAX;
  const pret = mode === "competence" ? valeurOk : formule.trim() !== "";

  // Rappel des options actives quand elles sont repliées (faveurs posées depuis une fiche…).
  const pourNom = pourId !== null ? joueurs.find((j) => j.id === pourId)?.nom : null;
  const rappel = [
    pourNom ? `pour ${pourNom}` : null,
    mode === "competence" && faveurs > 0 ? `${faveurs} faveur${faveurs > 1 ? "s" : ""}` : null,
    mode === "competence" && fleaux > 0 ? `${fleaux} fléau${fleaux > 1 ? "x" : ""}` : null,
    estMj && secret ? "secret" : null,
  ].filter((x): x is string => x !== null);

  return (
    <section className="carte panneau-jet">
      <div className="panneau-jet-entete">
        <h2>Lancer les dés</h2>
        {cible === null && (
          <span className="mode-jet" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "competence"}
              className={mode === "competence" ? "mode actif" : "mode"}
              onClick={() => setMode("competence")}
            >
              Compétence
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "libre"}
              className={mode === "libre" ? "mode actif" : "mode"}
              onClick={() => setMode("libre")}
            >
              Jet libre
            </button>
          </span>
        )}
      </div>

      {cible && (
        <div className="bandeau-opposition">
          <p>
            <strong>Jet en opposition</strong> à {nomCampAffiche(cible, fiches)}
            {cible.libelle && <> ({cible.libelle})</>}
          </p>
          {estMj && (
            <label className="case">
              <input
                type="checkbox"
                checked={ouverte}
                onChange={(e) => setOuverte(e.target.checked)}
              />
              <span>Opposition ouverte : personne n'agit (bras de fer, poison, maladie…)</span>
            </label>
          )}
          <button
            type="button"
            className="lien"
            onClick={() => {
              choisirCibleOpposition(null);
              setOuverte(false);
              setErreur(null);
            }}
          >
            Annuler l'opposition
          </button>
        </div>
      )}

      <form onSubmit={surLancer} className="formulaire-jet">
        <div className="ligne-jet">
          <input
            className="champ-libelle"
            value={libelle}
            onChange={(e) => setLibelle(e.target.value)}
            maxLength={LIBELLE_MAX}
            aria-label="Préciser l'action (facultatif)"
            placeholder="Préciser l'action (facultatif)"
          />
          {mode === "competence" ? (
            <span className="valeur-jet" title={`Valeur de la compétence ou de la caractéristique (de ${VALEUR_MIN} à ${VALEUR_MAX})`}>
              <button
                type="button"
                className="secondaire"
                aria-label="Valeur moins 1"
                disabled={Number(valeur || VALEUR_DEFAUT) <= VALEUR_MIN}
                onClick={() => setValeur(String(Math.max(VALEUR_MIN, Number(valeur || VALEUR_DEFAUT) - 1)))}
              >
                −
              </button>
              <input
                value={valeur}
                onChange={(e) => setValeur(e.target.value.replace(/\D/g, "").slice(0, 2))}
                onFocus={(e) => e.currentTarget.select()}
                inputMode="numeric"
                aria-label={`Valeur (de ${VALEUR_MIN} à ${VALEUR_MAX})`}
                className="champ-valeur"
              />
              <button
                type="button"
                className="secondaire"
                aria-label="Valeur plus 1"
                disabled={Number(valeur || VALEUR_DEFAUT) >= VALEUR_MAX}
                onClick={() => setValeur(String(Math.min(VALEUR_MAX, Number(valeur || VALEUR_DEFAUT) + 1)))}
              >
                +
              </button>
            </span>
          ) : (
            <input
              value={formule}
              onChange={(e) => setFormule(e.target.value)}
              maxLength={FORMULE_MAX}
              aria-label="Dés à lancer"
              placeholder="2D6+3"
              className="champ-formule"
            />
          )}
          <button type="submit" disabled={!pret || envoi} className="bouton-lancer">
            {secret && estMj ? "En secret" : "Lancer"}
          </button>
        </div>

        {mode === "libre" && (
          <div className="des-libres" role="group" aria-label="Ajouter un dé">
            {DES_LIBRES.map((f) => (
              <button key={f} type="button" className="secondaire" title={`Ajouter 1D${f}`} onClick={() => setFormule((x) => ajouterDe(x, f))}>
                D{f}
              </button>
            ))}
            {formule !== "" && (
              <button type="button" className="lien" title="Effacer les dés" onClick={() => setFormule("")}>
                Effacer
              </button>
            )}
          </div>
        )}

        {/* Un joueur en jet libre n'a pas d'options : pas de bouton. */}
        {(estMj || mode === "competence") && (
          <button type="button" className="lien bouton-options" aria-expanded={options} onClick={() => setOptions((o) => !o)}>
            {options ? "Masquer les options ▴" : "Options ▾"}
            {!options && rappel.length > 0 && <span className="rappel-options"> · {rappel.join(" · ")}</span>}
          </button>
        )}

        {options && (estMj || mode === "competence") && (
          <div className="options-jet">
            {estMj && (
              <label>
                <span>Pour qui ?</span>
                <select value={pourValide} onChange={(e) => setPour(e.target.value)}>
                  <option value="">PNJ ou monstre</option>
                  {joueurs.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.nom} (personnage joueur)
                    </option>
                  ))}
                </select>
              </label>
            )}
            {mode === "competence" && (
              <div className="compteurs">
                <Compteur nom="Faveurs" valeur={faveurs} surChangement={setFaveurs} classe="faveur" />
                <Compteur nom="Fléaux" valeur={fleaux} surChangement={setFleaux} classe="fleau" />
              </div>
            )}
            {estMj && (
              <label className="case">
                <input type="checkbox" checked={secret} onChange={(e) => setSecret(e.target.checked)} />
                <span>Jet secret (les joueurs ne voient pas le résultat)</span>
              </label>
            )}
          </div>
        )}
        {erreur && <p className="erreur">{erreur}</p>}
      </form>
    </section>
  );
}
