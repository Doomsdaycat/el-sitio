// Réglages du MJ dans le panneau de la scène immersive : pions de PNJ, personnages joueurs
// présents, brouillard. (La grille se règle avec l'outil « 📐 Grille » de la barre de la carte.)

import { Fragment, useState } from "react";
import { BoutonConfirmer } from "./BoutonConfirmer.tsx";
import { COULEURS_PIONS, NOM_PION_MAX, type Case, type Pion, TAILLES_PION, type TaillePion } from "../../shared/carte.ts";
import { CATEGORIES_PNJ, PLACER_MAX } from "../../shared/pnj.ts";
import type { Reponse } from "../../shared/messages.ts";
import type { Scene } from "../../shared/scenes.ts";
import { socket } from "./connexion.ts";
import { editerPnj, ouvrirGestion, useEtat } from "./etat.ts";
import { NomPionModifiable } from "./FichePnjJeu.tsx";
import { ActionsPion, BoutonImagePion, DetailActionsPion, IconesMarqueurs, type ExtensionPion } from "./ActionsPion.tsx";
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
  const [taille, setTaille] = useState<TaillePion>(1);
  // Placer des PNJ de la bibliothèque.
  const bibliotheque = useEtat("pnj");
  const [pnjChoisi, setPnjChoisi] = useState("");
  const [nombrePnj, setNombrePnj] = useState(1);
  const repondre = (r: Reponse) => setErreur(r.ok ? null : r.erreur);
  const pnj = scene.pions.filter((p) => p.type === "pnj");
  const pj = scene.pions.filter((p) => p.type === "pj");
  // Ce qui est déplié sous un pion de la liste (marqueurs ou portrait), un seul à la fois.
  const [deplie, setDeplie] = useState<{ id: string; quoi: ExtensionPion } | null>(null);
  const extensionDe = (p: Pion): ExtensionPion => (deplie?.id === p.id ? deplie.quoi : null);
  const changerExtension = (p: Pion) => (quoi: ExtensionPion) => setDeplie(quoi ? { id: p.id, quoi } : null);
  const detail = (p: Pion) =>
    extensionDe(p) && (
      <li className="detail-pion">
        <DetailActionsPion pion={p} extension={extensionDe(p)} repondre={repondre} />
      </li>
    );

  return (
    <PanneauReglages
      scene={scene}
      avant={
        <>
          <BlocReglages titre="Personnages joueurs">
            {pj.length === 0 && scene.pjAbsents.length === 0 ? (
              <p className="discret petit">Les personnages apparaissent ici quand les joueurs ont choisi leur nom.</p>
            ) : (
              <ul className="liste-pions-panneau">
                {pj.map((p) => (
                  <Fragment key={p.id}>
                  <li>
                    <span className="pastille-couleur" style={{ background: p.couleur }} />
                    <span className="nom-pion">
                      {nomDuPion(p)}
                      {p.etat === "a-terre" && <span className="etiquette danger plein">à terre</span>}
                      <IconesMarqueurs pion={p} />
                    </span>
                    <ActionsPion pion={p} nom={nomDuPion(p)} sceneId={scene.id} extension={extensionDe(p)} changerExtension={changerExtension(p)} repondre={repondre} />
                  </li>
                  {detail(p)}
                  </Fragment>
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

          <BlocReglages titre="Pions de PNJ et de monstres">
            {pnj.length > 0 ? (
              <ul className="liste-pions-panneau">
                {pnj.map((p) => (
                  <Fragment key={p.id}>
                  <li className={p.cache ? "cache" : undefined}>
                    <BoutonImagePion
                      pion={p}
                      ouvert={extensionDe(p) === "portrait"}
                      basculer={() => changerExtension(p)(extensionDe(p) === "portrait" ? null : "portrait")}
                    />
                    <span className="nom-pion">
                      <NomPionModifiable pion={p} />
                      {p.taille > 1 && <span className="discret petit"> {p.taille}×{p.taille}</span>}
                      {p.etat === "mort" && <span className="etiquette danger plein">mort</span>}
                      {p.etat === "a-terre" && <span className="etiquette danger plein">à terre</span>}
                      <IconesMarqueurs pion={p} />
                      {p.cache && <span className="etiquette pointilles">caché</span>}
                    </span>
                    {p.ps && (
                      <span className={p.ps.actuels === 0 ? "ps-mini zero" : "ps-mini"} title="Points de santé">
                        {p.ps.actuels}/{p.ps.max}
                      </span>
                    )}
                    <ActionsPion pion={p} nom={p.nom} sceneId={scene.id} extension={extensionDe(p)} changerExtension={changerExtension(p)} repondre={repondre} fiche />
                  </li>
                  {detail(p)}
                  </Fragment>
                ))}
              </ul>
            ) : (
              <p className="discret petit">Aucun PNJ dans cette scène.</p>
            )}
            <form
              className="ajout-pion-panneau"
              onSubmit={(e) => {
                e.preventDefault();
                socket.emit(
                  "mj:pnj:placer",
                  { sceneId: scene.id, pnjId: pnjChoisi, nombre: nombrePnj, cache: ajouterCache, ...centreVue() },
                  (r: Reponse) => {
                    repondre(r);
                    if (r.ok) setNombrePnj(1);
                  },
                );
              }}
            >
              <span className="titre-sous-bloc">Depuis la bibliothèque</span>
              {bibliotheque.length === 0 ? (
                <p className="discret petit">
                  Bibliothèque vide :{" "}
                  <button type="button" className="lien" onClick={() => ouvrirGestion("pnj")}>
                    crée ou importe des PNJ
                  </button>
                  .
                </p>
              ) : (
                <>
                  <select value={pnjChoisi} onChange={(e) => setPnjChoisi(e.target.value)} aria-label="PNJ de la bibliothèque">
                    <option value="">Choisir un PNJ…</option>
                    {CATEGORIES_PNJ.map((c) => (
                      <optgroup key={c.id} label={c.pluriel}>
                        {bibliotheque
                          .filter((f) => f.categorie === c.id)
                          .map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.nom}
                            </option>
                          ))}
                      </optgroup>
                    ))}
                  </select>
                  <div className="ligne-ajout-pion">
                    <select value={nombrePnj} onChange={(e) => setNombrePnj(Number(e.target.value))} aria-label="Nombre de pions">
                      {Array.from({ length: PLACER_MAX }, (_, i) => i + 1).map((n) => (
                        <option key={n} value={n}>
                          {n} pion{n > 1 ? "s" : ""}
                        </option>
                      ))}
                    </select>
                    <Bascule petit actif={ajouterCache} aide="Les pions ne sont pas envoyés aux joueurs tant que tu ne les révèles pas" surChangement={setAjouterCache}>
                      🙈 Cachés
                    </Bascule>
                    {/* Vert plein (bouton principal) dès qu'un PNJ est choisi. */}
                    <button type="submit" className={pnjChoisi === "" ? "secondaire" : undefined} disabled={pnjChoisi === ""}>
                      Placer
                    </button>
                  </div>
                  {pnjChoisi !== "" && (
                    <button type="button" className="lien a-droite" onClick={() => (editerPnj(pnjChoisi), ouvrirGestion("pnj"))}>
                      Voir sa fiche
                    </button>
                  )}
                </>
              )}
            </form>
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
              <span className="titre-sous-bloc">Pion simple (sans fiche)</span>
              <input value={nom} onChange={(e) => setNom(e.target.value)} maxLength={NOM_PION_MAX} placeholder="ex. : Gobelin 1" aria-label="Nom du pion" />
              <div className="ligne-ajout-pion">
                <select value={couleur} onChange={(e) => setCouleur(e.target.value)} aria-label="Couleur">
                  {COULEURS_PIONS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nom}
                    </option>
                  ))}
                </select>
                <select value={taille} onChange={(e) => setTaille(Number(e.target.value) as TaillePion)} aria-label="Taille">
                  {TAILLES_PION.map((t) => (
                    <option key={t} value={t}>
                      {t === 1 ? "1 case" : `${t} × ${t} cases`}
                    </option>
                  ))}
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
        </>
      }
    >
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
      {erreur && <p className="erreur">{erreur}</p>}
    </PanneauReglages>
  );
}

