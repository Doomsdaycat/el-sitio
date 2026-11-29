// Réglages du MJ dans le panneau de la scène immersive : grille de l'image, pions de PNJ,
// personnages joueurs présents, brouillard.

import { useState } from "react";
import { BoutonConfirmer } from "./BoutonConfirmer.tsx";
import {
  COULEURS_PIONS,
  NOM_PION_MAX,
  TAILLE_CASE_MAX,
  TAILLE_CASE_MIN,
  type Case,
  type EtatPion,
  type Grille,
  type Pion,
} from "../../shared/carte.ts";
import type { Reponse } from "../../shared/messages.ts";
import { type Scene } from "../../shared/scenes.ts";
import { socket } from "./connexion.ts";
import { Bascule } from "./Bascule.tsx";
import { BlocReglages, PanneauReglages } from "./ReglagesScene.tsx";

// ---------------------------------------------------------------------------
// Réglages du MJ : grille de l'image, pions de PNJ de la scène

export function Reglage(props: {
  nom: string;
  valeur: number;
  pas: number;
  min?: number;
  max?: number;
  surChangement: (v: number) => void;
}) {
  const { nom, valeur, pas, min, max, surChangement } = props;
  const [brouillon, setBrouillon] = useState<string | null>(null);
  const borner = (v: number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, Math.round(v * 10) / 10));
  return (
    <label className="reglage">
      <span>{nom}</span>
      <span className="reglage-valeurs">
        <button type="button" className="secondaire" onClick={() => surChangement(borner(valeur - pas))}>
          −
        </button>
        <input
          className="champ-nombre"
          inputMode="decimal"
          value={brouillon ?? String(valeur).replace(".", ",")}
          onFocus={(e) => {
            setBrouillon(String(valeur).replace(".", ","));
            e.currentTarget.select();
          }}
          onChange={(e) => setBrouillon(e.target.value)}
          onBlur={() => {
            const v = Number((brouillon ?? "").replace(",", "."));
            setBrouillon(null);
            if (Number.isFinite(v) && v !== valeur) surChangement(borner(v));
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
        />
        <button type="button" className="secondaire" onClick={() => surChangement(borner(valeur + pas))}>
          +
        </button>
      </span>
    </label>
  );
}

export function ReglagesMj(props: {
  scene: Scene;
  centreVue: () => Case;
  nomDuPion: (p: Pion) => string;
  nomDuJoueur: (joueurId: number) => string;
  toutesLesCases: () => Case[];
  envoyerBrouillard: (cases: Case[], reveler: boolean) => void;
  choisirOutilBrouillard: () => void;
}) {
  const { scene, centreVue, nomDuPion, nomDuJoueur, toutesLesCases, envoyerBrouillard, choisirOutilBrouillard } = props;
  const [ajouterCache, setAjouterCache] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [nom, setNom] = useState("");
  const [couleur, setCouleur] = useState<string>("#d9645a");
  const [taille, setTaille] = useState<1 | 2 | 3>(1);
  const repondre = (r: Reponse) => setErreur(r.ok ? null : r.erreur);
  const grille = scene.grille;
  const changerGrille = (changement: Partial<Grille>) =>
    socket.emit("mj:grille", { imageId: scene.image.id, grille: { ...grille, ...changement } }, repondre);
  const pnj = scene.pions.filter((p) => p.type === "pnj");
  const pj = scene.pions.filter((p) => p.type === "pj");
  const modifierPion = (id: string, changement: { etat?: EtatPion; cache?: boolean }) =>
    socket.emit("mj:modifierPion", { id, ...changement }, repondre);

  return (
    <PanneauReglages scene={scene}>
      <BlocReglages titre="☁️ Brouillard de guerre">
        <Bascule
          actif={scene.brouillard.actif}
          aide="Les joueurs ne voient que les cases révélées"
          surChangement={(actif) => {
            socket.emit("mj:brouillard:activer", { sceneId: scene.id, actif }, repondre);
            if (actif) choisirOutilBrouillard();
          }}
        >
          ☁️ Brouillard sur cette scène
        </Bascule>
        {scene.brouillard.actif && (
          <>
            <p className="discret petit">
              Les joueurs ne voient que les cases révélées (toi, tu vois la carte à travers un voile).
              Avec l'outil <strong>Brouillard</strong>, en haut de la carte : <strong>Révéler</strong> ou{" "}
              <strong>Recouvrir</strong>, par <strong>zone</strong> (trace un rectangle) ou au <strong>pinceau</strong>.
              Un PNJ entièrement dans le brouillard n'est pas envoyé aux joueurs.
            </p>
            <div className="boutons-participants">
              <button type="button" className="secondaire" onClick={() => envoyerBrouillard(toutesLesCases(), true)}>
                Tout révéler
              </button>
              <BoutonConfirmer
                variante="secondaire"
                confirmation="Confirmer : tout recouvrir"
                surConfirmer={() => {
                  socket.emit("mj:brouillard:toutCacher", { sceneId: scene.id }, repondre);
                }}
              >
                Tout recouvrir
              </BoutonConfirmer>
            </div>
          </>
        )}
      </BlocReglages>
      {(
        <>
          <BlocReglages titre="Grille (1 case = 2 m)">
            <p className="discret petit">
              Ajuste la taille, puis le décalage, jusqu'à ce que la grille tombe sur celle dessinée sur
              l'image. La grille est liée à l'image « {scene.image.nom} » : elle vaut pour toutes les
              scènes qui l'utilisent.
            </p>
            <div className="ligne-reglages">
              <Reglage nom="Taille d'une case (px)" valeur={grille.taille} pas={1} min={TAILLE_CASE_MIN} max={TAILLE_CASE_MAX} surChangement={(v) => changerGrille({ taille: v })} />
              <Reglage nom="Décalage horizontal" valeur={grille.decalageX} pas={1} surChangement={(v) => changerGrille({ decalageX: v })} />
              <Reglage nom="Décalage vertical" valeur={grille.decalageY} pas={1} surChangement={(v) => changerGrille({ decalageY: v })} />
              <Bascule actif={grille.visible} surChangement={(visible) => changerGrille({ visible })}>
                # Grille visible
              </Bascule>
            </div>
          </BlocReglages>

          <BlocReglages titre="Pions de PNJ et de monstres">
            {pnj.length > 0 ? (
              <ul className="liste-pions-panneau">
                {pnj.map((p) => (
                  <li key={p.id} className={p.cache ? "cache" : undefined}>
                    <span className="pastille-couleur" style={{ background: p.couleur }} />
                    <span className="nom-pion">
                      {p.nom}
                      {p.taille > 1 && <span className="discret petit"> {p.taille}×{p.taille}</span>}
                      {p.etat === "mort" && <span className="etiquette danger plein">mort</span>}
                      {p.cache && <span className="etiquette pointilles">caché</span>}
                    </span>
                    <span className="actions-pion">
                      <button
                        type="button"
                        className={p.cache ? "secondaire actif" : "secondaire"}
                        title={p.cache ? "Révéler aux joueurs" : "Cacher aux joueurs"}
                        aria-label={p.cache ? `Révéler ${p.nom}` : `Cacher ${p.nom}`}
                        onClick={() => modifierPion(p.id, { cache: !p.cache })}
                      >
                        {p.cache ? "🙈" : "👁"}
                      </button>
                      <button
                        type="button"
                        className={p.etat === "mort" ? "secondaire actif" : "secondaire"}
                        title={p.etat === "mort" ? "Pas mort" : "Mort"}
                        aria-label={p.etat === "mort" ? `${p.nom} : pas mort` : `${p.nom} : mort`}
                        onClick={() => modifierPion(p.id, { etat: p.etat === "mort" ? "normal" : "mort" })}
                      >
                        💀
                      </button>
                      <button
                        type="button"
                        className="secondaire"
                        title="Retirer le pion de la scène"
                        aria-label={`Retirer ${p.nom}`}
                        onClick={() => socket.emit("mj:retirerPion", { id: p.id }, repondre)}
                      >
                        ✕
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="discret petit">Aucun PNJ dans cette scène.</p>
            )}
            <form
              className="ajout-pion-panneau"
              onSubmit={(e) => {
                e.preventDefault();
                socket.emit("mj:ajouterPion", { sceneId: scene.id, nom, couleur, taille, cache: ajouterCache, ...centreVue() }, (r: Reponse) => {
                  repondre(r);
                  if (r.ok) setNom("");
                });
              }}
            >
              <span className="titre-sous-bloc">Ajouter un PNJ</span>
              <input value={nom} onChange={(e) => setNom(e.target.value)} maxLength={NOM_PION_MAX} placeholder="ex. : Gobelin 1" aria-label="Nom du pion" />
              <div className="ligne-ajout-pion">
                <select value={couleur} onChange={(e) => setCouleur(e.target.value)} aria-label="Couleur">
                  {COULEURS_PIONS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nom}
                    </option>
                  ))}
                </select>
                <select value={taille} onChange={(e) => setTaille(Number(e.target.value) as 1 | 2 | 3)} aria-label="Taille">
                  <option value={1}>1 case</option>
                  <option value={2}>2 × 2 cases</option>
                  <option value={3}>3 × 3 cases</option>
                </select>
              </div>
              <div className="ligne-ajout-pion">
                <Bascule petit actif={ajouterCache} aide="Le pion n'est pas envoyé aux joueurs tant que tu ne le révèles pas" surChangement={setAjouterCache}>
                  🙈 Caché aux joueurs
                </Bascule>
                <button type="submit" className="secondaire" disabled={nom.trim() === ""}>
                  Ajouter
                </button>
              </div>
              <p className="discret petit">
                Le pion apparaît au centre de ta vue ; fais-le glisser où tu veux. Caché, tu le vois en
                transparence et tu le révèles au bon moment.
              </p>
            </form>
          </BlocReglages>

          <BlocReglages titre="Personnages joueurs">
            {pj.length === 0 && scene.pjAbsents.length === 0 ? (
              <p className="discret petit">Les personnages apparaissent ici quand les joueurs ont choisi leur nom.</p>
            ) : (
              <ul className="liste-pions-panneau">
                {pj.map((p) => (
                  <li key={p.id}>
                    <span className="pastille-couleur" style={{ background: p.couleur }} />
                    <span className="nom-pion">
                      {nomDuPion(p)}
                      {p.etat === "a-terre" && <span className="etiquette danger plein">à terre</span>}
                    </span>
                    <span className="actions-pion">
                      <button
                        type="button"
                        className={p.etat === "a-terre" ? "secondaire actif" : "secondaire"}
                        title={p.etat === "a-terre" ? "Relever" : "À terre"}
                        onClick={() => modifierPion(p.id, { etat: p.etat === "a-terre" ? "normal" : "a-terre" })}
                      >
                        {p.etat === "a-terre" ? "Relever" : "À terre"}
                      </button>
                      <button
                        type="button"
                        className="secondaire"
                        title="Retirer ce personnage de la scène (il n'est pas dans ce lieu)"
                        aria-label={`Retirer ${nomDuPion(p)} de la scène`}
                        onClick={() => socket.emit("mj:presenceJoueur", { sceneId: scene.id, joueurId: p.joueurId!, present: false }, repondre)}
                      >
                        ✕
                      </button>
                    </span>
                  </li>
                ))}
                {scene.pjAbsents.map((joueurId) => (
                  <li key={`absent-${joueurId}`} className="absent">
                    <span className="pastille-couleur vide" />
                    <span className="nom-pion">
                      {nomDuJoueur(joueurId)}
                      <span className="etiquette pointilles">pas dans la scène</span>
                    </span>
                    <span className="actions-pion">
                      <button
                        type="button"
                        className="secondaire"
                        title="Remettre ce personnage dans la scène, là où il était"
                        onClick={() => socket.emit("mj:presenceJoueur", { sceneId: scene.id, joueurId, present: true }, repondre)}
                      >
                        Remettre
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </BlocReglages>
        </>
      )}
      {erreur && <p className="erreur">{erreur}</p>}
    </PanneauReglages>
  );
}

