// Gestion › Personnages : un joueur peut avoir plusieurs personnages dans la partie. Il en crée, choisit
// l'actif (celui de « Lancer les dés »), montre ou cache chacun, et en duplique un vers une autre partie.
// Le MJ voit et règle ceux de tous les joueurs.

import { useState, type FormEvent } from "react";
import { FORMES_FAMILLES } from "../../shared/fiche.ts";
import type { Reponse } from "../../shared/messages.ts";
import { PERSONNAGES_MAX, type DestinationPersonnage, type PersonnageJoueur } from "../../shared/personnages.ts";
import { Bascule } from "./Bascule.tsx";
import { BoutonConfirmer } from "./BoutonConfirmer.tsx";
import { liensOuverts, socket } from "./connexion.ts";
import { useEtat } from "./etat.ts";
import { MedaillonPnj } from "./GestionPnj.tsx";

const nomFamille = (valeur: string) => FORMES_FAMILLES.flatMap((x) => [x.m, x.f]).find((x) => x?.valeur === valeur)?.nom ?? "";

/** Choix de l'autre partie ; la copie y est indépendante de l'original. */
function Duplication({ personnage, estMj }: { personnage: PersonnageJoueur; estMj: boolean }) {
  const [liste, setListe] = useState<DestinationPersonnage[] | null>(null);
  const [choix, setChoix] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);

  function basculer() {
    setMessage(null);
    if (liste) return setListe(null);
    socket.emit("personnage:destinations", { jetons: estMj ? [] : liensOuverts() }, (l) => {
      setListe(l);
      setChoix(l[0]?.cle ?? "");
    });
  }

  function dupliquer() {
    const vers = liste?.find((x) => x.cle === choix);
    if (!vers) return;
    socket.emit("personnage:dupliquer", { id: personnage.id, vers: vers.cle }, (r: Reponse) => {
      setMessage(r.ok ? { ok: true, texte: `Copié dans « ${vers.partie} ». Il y est caché : à montrer depuis Gestion, dans cette partie.` } : { ok: false, texte: r.erreur });
      if (r.ok) setListe(null);
    });
  }

  return (
    <>
      <button type="button" className="secondaire" aria-expanded={liste !== null} title="Copie indépendante dans une autre partie" onClick={basculer}>
        📑 Dupliquer vers…
      </button>
      {liste && (
        <div className="duplication-personnage">
          {liste.length === 0 ? (
            <p className="discret petit">
              {estMj
                ? "Aucun joueur dans tes autres parties pour l'instant."
                : "Aucune autre partie connue de ce navigateur. Ouvre une fois ici ton lien d'invitation à l'autre partie, puis reviens."}
            </p>
          ) : (
            <>
              <select value={choix} onChange={(e) => setChoix(e.target.value)} aria-label="Partie où copier ce personnage">
                {liste.map((x) => (
                  <option key={x.cle} value={x.cle}>
                    {x.partie} · {x.joueur}
                  </option>
                ))}
              </select>
              <button type="button" onClick={dupliquer}>
                Copier
              </button>
            </>
          )}
        </div>
      )}
      {message && <p className={message.ok ? "succes petit duplication-personnage" : "erreur duplication-personnage"}>{message.texte}</p>}
    </>
  );
}

function LignePersonnage({ personnage: p, estMj }: { personnage: PersonnageJoueur; estMj: boolean }) {
  // La fiche d'un personnage visible est à jour en direct ; celle d'un caché, telle qu'il l'a laissée.
  const fiche = useEtat("fiches")?.find((f) => f.joueurId === p.id);
  const [erreur, setErreur] = useState<string | null>(null);
  const repondre = (r: Reponse) => setErreur(r.ok ? null : r.erreur);
  const nom = (fiche?.nomPersonnage ?? p.nom).trim() || `Personnage de ${p.joueur}`;
  const detail = [nomFamille(fiche?.famille ?? p.famille), fiche?.profession ?? p.profession].filter(Boolean).join(" · ");
  return (
    <li className={p.cache ? "personnage-joueur cache" : "personnage-joueur"}>
      <MedaillonPnj nom={nom} image={fiche ? fiche.avatar : p.avatar} />
      <span className="identite-personnage">
        <strong>{nom}</strong>
        {p.actif && <span className="etiquette accent">actif</span>}
        {p.cache && <span className="etiquette pointilles">caché</span>}
        {detail && <span className="discret petit">{detail}</span>}
      </span>
      <span className="actions-personnage">
        {!p.actif && (
          <button
            type="button"
            title="Le rendre actif : « Lancer les dés » lance pour lui. Il apparaît dans la partie, à côté des autres."
            onClick={() => socket.emit("personnage:jouer", { id: p.id }, repondre)}
          >
            Jouer
          </button>
        )}
        <Bascule
          actif={!p.cache}
          aide={p.cache ? "Caché : ni onglet, ni pion. Clic pour le montrer." : "Visible de tous. Clic pour retirer son onglet et son pion, sans rien perdre."}
          surChangement={(visible) => socket.emit("personnage:montrer", { id: p.id, visible }, repondre)}
        >
          Visible
        </Bascule>
        <Duplication personnage={p} estMj={estMj} />
        {p.id !== p.joueurId && (
          <BoutonConfirmer
            variante="secondaire"
            confirmation="Confirmer : fiche effacée"
            surConfirmer={() => socket.emit("personnage:supprimer", { id: p.id }, repondre)}
          >
            Supprimer
          </BoutonConfirmer>
        )}
      </span>
      {erreur && <p className="erreur">{erreur}</p>}
    </li>
  );
}

function NouveauPersonnage({ joueurId }: { joueurId: number }) {
  const [nom, setNom] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  function creer(e: FormEvent) {
    e.preventDefault();
    socket.emit("personnage:creer", { nom, joueurId }, (r: Reponse) => {
      setErreur(r.ok ? null : r.erreur);
      if (r.ok) setNom("");
    });
  }
  return (
    <form className="ajout" onSubmit={creer}>
      <input value={nom} onChange={(e) => setNom(e.target.value)} maxLength={60} placeholder="Nom du nouveau personnage" aria-label="Nom du nouveau personnage" />
      <button type="submit" disabled={nom.trim() === ""}>
        ➕ Nouveau personnage
      </button>
      {erreur && <p className="erreur">{erreur}</p>}
    </form>
  );
}

export function GestionPersonnages({ estMj, moiId }: { estMj: boolean; moiId: number }) {
  const personnages = useEtat("personnages");
  const joueurs = estMj ? [...new Set(personnages.map((p) => p.joueurId))] : [moiId];
  return (
    <section className="carte">
      <p className="discret">
        {estMj ? "Un joueur peut avoir plusieurs personnages en même temps. " : "Tu peux avoir plusieurs personnages en même temps. "}
        Chaque personnage visible a son onglet, son pion et sa carte en combat ; « Lancer les dés » lance pour l'actif. Un nouveau
        personnage est caché tant qu'on ne le montre pas.
      </p>
      {joueurs.length === 0 && <p className="discret">Aucun personnage : ils apparaissent quand les joueurs ont choisi leur nom.</p>}
      {joueurs.map((id) => {
        const siens = personnages.filter((p) => p.joueurId === id);
        return (
          <div key={id} className="personnages-du-joueur">
            {estMj && <h3>{siens[0]?.joueur}</h3>}
            <ul className="liste-personnages">
              {siens.map((p) => (
                <LignePersonnage key={p.id} personnage={p} estMj={estMj} />
              ))}
            </ul>
            {siens.length < PERSONNAGES_MAX && <NouveauPersonnage joueurId={id} />}
          </div>
        );
      })}
    </section>
  );
}
