// Barre pour lancer les dés, en bas de la colonne de droite : jet de compétence, jet libre ou
// table aléatoire (terreur, incidents…), sur une ligne.
// Les options (pour qui, faveurs et fléaux, jet secret) se déplient au besoin ;
// repliées, celles qui sont actives restent rappelées en bref.
// Le navigateur n'invente aucun résultat : il envoie la demande, le serveur lance.

import { Chevron } from "./Chevron.tsx";
import { useState, type FormEvent } from "react";
import {
  BONUS_MAX,
  FORMULE_MAX,
  LIBELLE_MAX,
  VALEUR_MAX,
  VALEUR_MIN,
} from "../../shared/jets.ts";
import type { Reponse } from "../../shared/messages.ts";
import { GROUPES_TABLES } from "../../shared/tables.ts";
import { Bascule } from "./Bascule.tsx";
import { socket } from "./connexion.ts";
import { nomCampAffiche, nomPersonnage } from "./noms.ts";
import { manoeuvre } from "../../shared/manoeuvres.ts";
import { apresJet, changerAnimationDes, changerReglages, choisirCibleOpposition, useEtat } from "./etat.ts";

type Mode = "competence" | "libre" | "table";

/** Valeur de la liste des tables pour « Trésor au hasard » (cartes du jeu). */
const TRESOR = "carte:tresor";

/** Valeur proposée au départ : une compétence moyenne. */
const VALEUR_DEFAUT = 10;


export function Compteur(props: {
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

export function PanneauJet({ estMj, moiId }: { estMj: boolean; moiId: number }) {
  const [modeChoisi, setMode] = useState<Mode>("competence");
  // Jet en opposition : choisi avec le bouton « S'opposer » du journal.
  const cible = useEtat("cibleOpposition");
  // Résister à une attaque spéciale : la compétence à lancer (depuis la fiche ou ici).
  const resistance = cible?.resultat?.type === "competence" ? manoeuvre(cible.resultat.arme?.manoeuvre) : undefined;
  // Une opposition se fait toujours avec un jet de compétence ou de caractéristique ;
  // le mode Table est réservé au MJ.
  const mode: Mode = cible || (modeChoisi === "table" && !estMj) ? "competence" : modeChoisi;
  const [libelle, setLibelle] = useState("");
  // Valeur moyenne par défaut, ajustable avec − / + ou en tapant le chiffre.
  const [valeur, setValeur] = useState(String(VALEUR_DEFAUT));
  // Faveurs, fléaux et « secret » sont partagés avec les jets en un clic depuis la fiche.
  const { faveurs, fleaux, secret, ouverte } = useEtat("reglages");
  const animationDes = useEtat("animationDes");
  const setOuverte = (o: boolean) => changerReglages({ ouverte: o });
  const setFaveurs = (n: number) => changerReglages({ faveurs: n });
  const setFleaux = (n: number) => changerReglages({ fleaux: n });
  const setSecret = (s: boolean) => changerReglages({ secret: s });
  const [formule, setFormule] = useState("");
  // Mode Table : la table choisie (par défaut, la première remplie).
  const tables = useEtat("tables");
  const [tableChoisie, setTable] = useState("");
  const remplies = tables.filter((t) => t.lignes.length > 0);
  // Trésor au hasard (cartes du jeu, MJ) : proposé dans la même liste, groupe « Cartes ».
  const avecTresors = useEtat("cartes").some((c) => c.genre === "tresor");
  const tresor = avecTresors && (tableChoisie === TRESOR || remplies.length === 0);
  const table = tresor ? undefined : (remplies.find((t) => t.cle === tableChoisie) ?? remplies[0]);
  // MJ : pour qui lance-t-il ? "" = PNJ ou monstre, sinon l'id du joueur.
  const [pour, setPour] = useState("");
  const fiches = useEtat("fiches");
  const personnages = useEtat("personnages").filter((p) => !p.cache);
  const joueurs = personnages.map((p) => ({ id: p.id, nom: nomPersonnage(fiches, p.id, p.joueur) }));
  // Joueur à plusieurs personnages en jeu : on lance pour l'actif (Gestion › Personnages).
  const miens = estMj ? [] : personnages.filter((p) => p.joueurId === moiId);
  const actif = miens.length > 1 ? miens.find((p) => p.actif) : undefined;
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
    } else if (mode === "table") {
      if (tresor) socket.emit("mj:tresor:tirer", { secret: estMj && secret }, terminer);
      else if (table) socket.emit("jet:table", { cle: table.cle, secret: estMj && secret, pourId }, terminer);
    } else {
      socket.emit("jet:libre", { libelle, formule, faveurs, fleaux, secret: estMj && secret, pourId }, terminer);
    }
  }

  const valeurOk =
    /^\d+$/.test(valeur) && Number(valeur) >= VALEUR_MIN && Number(valeur) <= VALEUR_MAX;
  const pret = mode === "competence" ? valeurOk : mode === "table" ? table !== undefined || tresor : formule.trim() !== "";

  // Rappel des options actives quand elles sont repliées (faveurs posées depuis une fiche…).
  const pourNom = joueurs.find((j) => j.id === (pourId ?? actif?.id))?.nom ?? null;
  // Forme courte (une seule ligne), forme longue au survol.
  const rappel = [
    pourNom ? `pour ${pourNom}` : null,
    mode !== "table" && faveurs > 0 ? `${faveurs} fav.` : null,
    mode !== "table" && fleaux > 0 ? `${fleaux} fl.` : null,
    estMj && secret ? "secret" : null,
  ].filter((x): x is string => x !== null);
  const rappelLong = [
    pourNom ? `pour ${pourNom}` : null,
    mode !== "table" && faveurs > 0 ? `${faveurs} faveur${faveurs > 1 ? "s" : ""}` : null,
    mode !== "table" && fleaux > 0 ? `${fleaux} fléau${fleaux > 1 ? "x" : ""}` : null,
    estMj && secret ? "jet secret" : null,
  ].filter((x): x is string => x !== null);

  return (
    <div className="barre-jet">
      <div className="panneau-jet-entete">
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
            {estMj && (
              <button
                type="button"
                role="tab"
                aria-selected={mode === "table"}
                className={mode === "table" ? "mode actif" : "mode"}
                onClick={() => setMode("table")}
              >
                Table
              </button>
            )}
          </span>
        )}
        <button
          type="button"
          className="lien bouton-options"
          aria-expanded={options}
          title={!options && rappelLong.length > 0 ? `Options actives : ${rappelLong.join(", ")}` : undefined}
          onClick={() => setOptions((o) => !o)}
        >
          <Chevron petit ouvert={options} /> {options ? "Masquer les options" : "Options"}
          {!options && rappel.length > 0 && <span className="rappel-options"> · {rappel.join(" · ")}</span>}
        </button>
      </div>

      {cible && (
        <div className="encadre accent bandeau-opposition">
          <p>
            <strong>Jet en opposition</strong> à {nomCampAffiche(cible, fiches)}
            {cible.libelle && <> ({cible.libelle})</>}
          </p>
          {resistance?.resistance && (
            <p className="petit">
              Résiste avec : <strong>{resistance.resistance}</strong>
              {resistance.aideResistance && <span className="discret"> · {resistance.aideResistance}</span>}
            </p>
          )}
          {estMj && (
            <Bascule
              actif={ouverte}
              aide="Opposition ouverte : personne n'agit (bras de fer, poison, maladie…) ; chacun peut forcer la chance, une égalité impose de relancer"
              surChangement={setOuverte}
            >
              Opposition ouverte
            </Bascule>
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
        {/* Les options se déplient au-dessus de la ligne de lancer (la barre est en bas du bloc). */}
        {options && (
          <div className="encadre pointilles options-jet">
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
            {mode !== "table" && (
              <div className="compteurs">
                <Compteur nom="Faveurs" valeur={faveurs} surChangement={setFaveurs} classe="faveur" />
                <Compteur nom="Fléaux" valeur={fleaux} surChangement={setFleaux} classe="fleau" />
              </div>
            )}
            {mode === "libre" && (faveurs > 0 || fleaux > 0) && (
              <p className="discret petit">
                {faveurs === fleaux
                  ? "Faveurs et fléaux s'annulent : la formule est lancée une fois."
                  : `La formule est lancée ${1 + Math.abs(faveurs - fleaux)} fois : on garde le ${faveurs > fleaux ? "plus grand" : "plus petit"} total.`}
              </p>
            )}
            {estMj && (
              <Bascule actif={secret} aide="Les joueurs ne voient pas le résultat (tu pourras le révéler)" surChangement={setSecret}>
                🥷 Jet secret
              </Bascule>
            )}
            <Bascule actif={animationDes} aide="Montrer les dés qui roulent et les cartes d'initiative au milieu de l'écran (réglage de ce navigateur)" surChangement={changerAnimationDes}>
              🎲 Animation des dés
            </Bascule>
          </div>
        )}
        <div className="ligne-jet">
          {mode === "table" ? (
            <select
              className="champ-libelle"
              value={tresor ? TRESOR : (table?.cle ?? "")}
              onChange={(e) => setTable(e.target.value)}
              aria-label="Table à lancer"
              disabled={remplies.length === 0 && !avecTresors}
            >
              {remplies.length === 0 && !avecTresors && <option value="">Aucune table remplie (Gestion › Tables)</option>}
              {GROUPES_TABLES.map((g) => (
                <optgroup key={g} label={g}>
                  {tables
                    .filter((t) => t.groupe === g)
                    .map((t) => (
                      <option key={t.cle} value={t.cle} disabled={t.lignes.length === 0}>
                        {t.nom} (D{t.faces}){t.lignes.length === 0 ? " · vide" : ""}
                      </option>
                    ))}
                </optgroup>
              ))}
              {avecTresors && (
                <optgroup label="Cartes">
                  <option value={TRESOR}>💰 Trésor (carte au hasard)</option>
                </optgroup>
              )}
            </select>
          ) : (
          <input
            className="champ-libelle"
            value={libelle}
            onChange={(e) => setLibelle(e.target.value)}
            maxLength={LIBELLE_MAX}
            aria-label={mode === "competence" ? "Préciser l'action (facultatif)" : "Action (facultatif)"}
            placeholder={mode === "competence" ? "Préciser l'action (facultatif)" : "Action (facultatif)"}
          />
          )}
          {mode === "table" ? null : mode === "competence" ? (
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


        {erreur && <p className="erreur">{erreur}</p>}
      </form>
    </div>
  );
}
