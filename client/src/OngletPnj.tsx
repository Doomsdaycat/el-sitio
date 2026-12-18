// Onglet « PNJ » de la zone centrale (MJ seul) : les PNJ de cette partie, c'est-à-dire les fiches
// de la bibliothèque placées au moins une fois dans une de ses scènes (le serveur s'en souvient
// même quand les pions sont retirés). À gauche la liste, à droite la fiche (jets compris) et ses
// pions, scène par scène.

import { useMemo, useState } from "react";
import type { Pion } from "../../shared/carte.ts";
import type { Reponse } from "../../shared/messages.ts";
import { CATEGORIES_PNJ, TAILLES_PNJ, TEXTE_PNJ_MAX, type FichePnj } from "../../shared/pnj.ts";
import { socket } from "./connexion.ts";
import { ouvrirFichePion, preparerScene, useEtat } from "./etat.ts";
import { DetailFichePnj, NomPionModifiable, PresenterPnj, PsPion } from "./FichePnjJeu.tsx";
import { ChoixPortrait, MedaillonPnj, modifierFichePnj } from "./GestionPnj.tsx";
import { avecEtiquettes, FiltresEtiquettes } from "./Etiquettes.tsx";
import { ChampTexte } from "./Fiches.tsx";

/** Pions d'une fiche, scène par scène (dans l'ordre des scènes). */
function usePionsParScene(pnjId: string | null) {
  const scenes = useEtat("scenes") ?? [];
  return scenes
    .map((s) => ({ scene: s, pions: s.pions.filter((p) => pnjId !== null && p.pnjId === pnjId) }))
    .filter((x) => x.pions.length > 0);
}

/** « 3 pions · 1 mort », ou « aucun pion ». */
function resumePions(pions: Pion[]): string {
  if (pions.length === 0) return "aucun pion";
  const morts = pions.filter((p) => p.etat === "mort").length;
  return `${pions.length} pion${pions.length > 1 ? "s" : ""}${morts > 0 ? ` · ${morts} mort${morts > 1 ? "s" : ""}` : ""}`;
}

export function OngletPnj({ surAllerSurScene }: { surAllerSurScene: () => void }) {
  const bibliotheque = useEtat("pnj");
  const ids = useEtat("pnjPartie");
  const scenes = useEtat("scenes") ?? [];
  const [choisi, setChoisi] = useState<string | null>(null);
  const [recherche, setRecherche] = useState("");
  const [filtresEtiquettes, setFiltresEtiquettes] = useState<string[]>([]);

  const fiches = useMemo(
    () => ids.map((id) => bibliotheque.find((f) => f.id === id)).filter((f): f is FichePnj => f !== undefined),
    [ids, bibliotheque],
  );
  const r = recherche.trim().toLowerCase();
  const visibles = fiches.filter(
    (f) => avecEtiquettes(f, filtresEtiquettes) && (r === "" || f.nom.toLowerCase().includes(r) || f.etiquettes.some((e) => e.toLowerCase().includes(r))),
  );
  const fiche = visibles.find((f) => f.id === choisi) ?? visibles[0];
  const pionsDe = (id: string) => scenes.flatMap((s) => s.pions.filter((p) => p.pnjId === id));

  if (fiches.length === 0) {
    return (
      <div className="onglet-pnj vide">
        <p className="discret">
          Aucun PNJ dans cette partie pour l'instant. Place un PNJ de la bibliothèque dans une scène (⚙️ réglages de la scène › « Pions de
          PNJ et de monstres ») : il apparaîtra ici, et y restera même si tu retires ses pions.
        </p>
      </div>
    );
  }

  return (
    <div className="onglet-pnj">
      <nav className="liste-pnj-partie defile" aria-label="PNJ de la partie">
        {fiches.length > 8 && (
          <input type="search" value={recherche} placeholder="Chercher (nom, étiquette)…" aria-label="Chercher un PNJ" onChange={(e) => setRecherche(e.target.value)} />
        )}
        <FiltresEtiquettes fiches={fiches} quoi="les PNJ" actifs={filtresEtiquettes} changer={setFiltresEtiquettes} limite={5} />
        {visibles.map((f) => (
          <button
            key={f.id}
            type="button"
            className={f.id === fiche?.id ? "entree-pnj-partie actif" : "entree-pnj-partie"}
            aria-current={f.id === fiche?.id}
            onClick={() => setChoisi(f.id)}
          >
            <MedaillonPnj nom={f.nom} image={f.image} />
            <span className="texte-entree-pnj">
              <span className="nom-pnj">{f.nom}</span>
              <span className="discret petit">
                {CATEGORIES_PNJ.find((c) => c.id === f.categorie)?.nom} · {resumePions(pionsDe(f.id))}
              </span>
            </span>
          </button>
        ))}
        {visibles.length === 0 && <p className="discret petit">Aucun PNJ ne correspond.</p>}
      </nav>
      {fiche && <FichePartie key={fiche.id} fiche={fiche} surAllerSurScene={surAllerSurScene} />}
    </div>
  );
}

function FichePartie({ fiche, surAllerSurScene }: { fiche: FichePnj; surAllerSurScene: () => void }) {
  const parScene = usePionsParScene(fiche.id);
  const montree = useEtat("scene")?.id ?? null;
  const [erreur, setErreur] = useState<string | null>(null);
  const [portrait, setPortrait] = useState(false);
  const repondre = (r: Reponse) => setErreur(r.ok ? null : r.erreur);
  const categorie = CATEGORIES_PNJ.find((c) => c.id === fiche.categorie);
  const taille = TAILLES_PNJ.find((t) => t.id === fiche.taille);

  return (
    <article className="fiche-pnj-partie defile" aria-label={`Fiche de ${fiche.nom}`}>
      <header className="entete-fiche-pnj-partie">
        <button
          type="button"
          className={portrait ? "medaillon-cliquable actif" : "medaillon-cliquable"}
          title="Changer le portrait (repris par ses pions)"
          aria-label={`Portrait de ${fiche.nom}`}
          aria-expanded={portrait}
          onClick={() => setPortrait((o) => !o)}
        >
          <MedaillonPnj nom={fiche.nom} image={fiche.image} />
          <span className="crayon-medaillon" aria-hidden="true">
            🖼️
          </span>
        </button>
        <div className="titre-fiche-pnj">
          <h3>{fiche.nom}</h3>
          <span className="discret petit">
            {categorie?.nom}
            {taille && fiche.taille !== "normale" ? ` · ${taille.nom}` : ""} · {fiche.ps} PS
          </span>
          {fiche.etiquettes.length > 0 && (
            <span className="etiquettes-pnj">
              {fiche.etiquettes.map((e) => (
                <span key={e} className="etiquette">
                  {e}
                </span>
              ))}
            </span>
          )}
        </div>
        <button
          type="button"
          className="lien a-droite"
          title="Retire ce PNJ de la liste de la partie ; sa fiche reste dans la bibliothèque (Gestion › PNJ) et ses pions restent dans les scènes"
          onClick={() => socket.emit("mj:pnj:oublier", { id: fiche.id }, (r: Reponse) => setErreur(r.ok ? null : r.erreur))}
        >
          Retirer de la liste
        </button>
      </header>
      {portrait && (
        <div className="choix-image-pion">
          <p className="discret petit">Portrait de « {fiche.nom} » : ses pions le prennent aussi, sauf ceux à qui tu as donné leur propre image.</p>
          <ChoixPortrait valeur={fiche.image} changer={(image) => modifierFichePnj(fiche, { image }, repondre)} surErreur={setErreur} />
        </div>
      )}
      {erreur && <p className="erreur">{erreur}</p>}

      <div className="corps-fiche-pnj-partie">
        <section className="fiche-pnj-jeu">
          <PresenterPnj pionId={null} pnjId={fiche.id} />
          <DetailFichePnj fiche={fiche} pionId={null} sansNotes />
          <div className="notes-pnj-partie">
            <h4>Notes</h4>
            <ChampTexte
              label={`Notes sur ${fiche.nom}`}
              valeur={fiche.notes}
              max={TEXTE_PNJ_MAX}
              multiligne
              placeholder="Ce que le groupe sait de lui, ce qu'il veut, ce qui s'est passé…"
              surValider={(notes) => modifierFichePnj(fiche, { notes }, repondre)}
            />
          </div>
        </section>

        <section className="pions-pnj-partie">
          <h4>Ses pions</h4>
          {parScene.length === 0 && <p className="discret petit">Plus aucun pion dans les scènes de la partie.</p>}
          {parScene.map(({ scene, pions }) => (
            <div key={scene.id} className="scene-pions-pnj">
              <span className="discret petit">🗺️ {scene.nom}</span>
              <ul>
                {pions.map((p) => (
                  <li key={p.id} className={p.etat === "mort" ? "mort" : undefined}>
                    <span className="nom-pion-partie">
                      <NomPionModifiable pion={p} />
                      {p.etat === "mort" && <span className="etiquette danger plein">mort</span>}
                      {p.cache && <span className="etiquette pointilles">caché</span>}
                    </span>
                    <PsPion pion={p} />
                    <button
                      type="button"
                      className="secondaire"
                      title="Ouvrir la scène et la fiche de ce pion à côté de la carte"
                      aria-label={`Voir ${p.nom} sur la carte`}
                      onClick={() => {
                        // La scène montrée s'affiche sans « préparation » (comme dans le menu des scènes).
                        preparerScene(scene.id === montree ? null : scene.id);
                        ouvrirFichePion(p.id);
                        surAllerSurScene();
                      }}
                    >
                      🗺️ Voir
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      </div>
    </article>
  );
}
