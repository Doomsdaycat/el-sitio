// Réglages du MJ dans le panneau de la scène immersive : grille de l'image, pions de PNJ,
// personnages joueurs présents, brouillard.

import { Fragment, useRef, useState } from "react";
import { BoutonConfirmer } from "./BoutonConfirmer.tsx";
import {
  COULEURS_PIONS,
  MARQUEURS,
  NOM_PION_MAX,
  TAILLE_CASE_MAX,
  TAILLE_CASE_MIN,
  type Case,
  type EtatPion,
  type Grille,
  type Pion,
  TAILLES_PION,
  type TaillePion,
} from "../../shared/carte.ts";
import { CATEGORIES_PNJ, PLACER_MAX } from "../../shared/pnj.ts";
import type { Reponse } from "../../shared/messages.ts";
import { FORMATS_IMAGE, urlImage, type Scene } from "../../shared/scenes.ts";
import { AVATAR_TAILLE_MAX } from "../../shared/fiche.ts";
import { jeton, socket } from "./connexion.ts";
import { editerPnj, ouvrirFichePion, ouvrirGestion, useEtat } from "./etat.ts";
import { NomPionModifiable } from "./FichePnjJeu.tsx";
import { Bascule } from "./Bascule.tsx";
import { BlocReglages, PanneauReglages } from "./ReglagesScene.tsx";

// ---------------------------------------------------------------------------
// Réglages du MJ : grille de l'image, pions de PNJ de la scène

/** Dépose un portrait de PNJ et le pose sur ce pion (HTTP, comme l'avatar d'une fiche). */
async function deposerPortrait(pionId: string, fichier: File): Promise<Reponse> {
  if (fichier.size > AVATAR_TAILLE_MAX) {
    return { ok: false, erreur: `Image trop lourde : ${AVATAR_TAILLE_MAX / 1024 / 1024} Mo au plus.` };
  }
  try {
    const r = await fetch(`/api/portraits?pion=${encodeURIComponent(pionId)}`, {
      method: "POST",
      headers: { "X-Brumeland-Jeton": jeton ?? "", "X-Nom-Fichier": encodeURIComponent(fichier.name) },
      body: fichier,
    });
    return (await r.json()) as Reponse;
  } catch {
    return { ok: false, erreur: "Envoi interrompu : vérifie la connexion." };
  }
}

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
  const grille = scene.grille;
  const changerGrille = (changement: Partial<Grille>) =>
    socket.emit("mj:grille", { imageId: scene.image.id, grille: { ...grille, ...changement } }, repondre);
  const pnj = scene.pions.filter((p) => p.type === "pnj");
  const pj = scene.pions.filter((p) => p.type === "pj");
  const modifierPion = (id: string, changement: { etat?: EtatPion; cache?: boolean; image?: string | null; marqueurs?: string[] }) =>
    socket.emit("mj:modifierPion", { id, ...changement }, repondre);
  // Marqueurs de situation : le pion dont la liste est ouverte.
  const [choixMarqueurs, setChoixMarqueurs] = useState<string | null>(null);
  const boutonMarqueurs = (p: Pion, nom: string) => (
    <button
      type="button"
      className={choixMarqueurs === p.id || p.marqueurs.length > 0 ? "secondaire actif" : "secondaire"}
      title="Marqueurs de situation (empoisonné, endormi…)"
      aria-label={`Marqueurs de ${nom}`}
      aria-expanded={choixMarqueurs === p.id}
      onClick={() => setChoixMarqueurs((c) => (c === p.id ? null : p.id))}
    >
      🌀
    </button>
  );
  const listeMarqueurs = (p: Pion) =>
    choixMarqueurs === p.id && (
      <li className="choix-marqueurs">
        {p.type === "pj" && <p className="discret petit">Ils suivent le personnage dans toutes les scènes.</p>}
        <div className="marqueurs-pion">
          {MARQUEURS.map((m) => {
            const actif = p.marqueurs.includes(m.id);
            return (
              <button
                key={m.id}
                type="button"
                className={actif ? "marqueur actif" : "marqueur"}
                title={m.aide}
                aria-pressed={actif}
                onClick={() =>
                  modifierPion(p.id, { marqueurs: actif ? p.marqueurs.filter((x) => x !== m.id) : [...p.marqueurs, m.id] })
                }
              >
                {m.icone} {m.nom}
              </button>
            );
          })}
        </div>
      </li>
    );
  // Choix du portrait d'un PNJ : le pion dont la liste des portraits est ouverte.
  const portraits = useEtat("portraits");
  const [choixImage, setChoixImage] = useState<string | null>(null);
  const [envoiPortrait, setEnvoiPortrait] = useState(false);
  const choixFichier = useRef<HTMLInputElement>(null);
  async function ajouterPortrait(pionId: string, fichier: File) {
    setEnvoiPortrait(true);
    repondre(await deposerPortrait(pionId, fichier));
    setEnvoiPortrait(false);
  }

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
                      {p.marqueurs.length > 0 && <span title={MARQUEURS.filter((m) => p.marqueurs.includes(m.id)).map((m) => m.nom).join(", ")}>{MARQUEURS.filter((m) => p.marqueurs.includes(m.id)).map((m) => m.icone).join("")}</span>}
                    </span>
                    <span className="actions-pion">
                      {boutonMarqueurs(p, nomDuPion(p))}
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
                  {listeMarqueurs(p)}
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
                    <button
                      type="button"
                      className={choixImage === p.id ? "bouton-image-pion actif" : "bouton-image-pion"}
                      title="Choisir l'image du pion"
                      aria-label={`Image de ${p.nom}`}
                      aria-expanded={choixImage === p.id}
                      onClick={() => setChoixImage((c) => (c === p.id ? null : p.id))}
                    >
                      {p.image ? (
                        <img className="pastille-image" src={urlImage(p.image)} alt="" style={{ borderColor: p.couleur }} />
                      ) : (
                        <span className="pastille-couleur" style={{ background: p.couleur }} />
                      )}
                    </button>
                    <span className="nom-pion">
                      <NomPionModifiable pion={p} />
                      {p.taille > 1 && <span className="discret petit"> {p.taille}×{p.taille}</span>}
                      {p.etat === "mort" && <span className="etiquette danger plein">mort</span>}
                      {p.marqueurs.length > 0 && <span title={MARQUEURS.filter((m) => p.marqueurs.includes(m.id)).map((m) => m.nom).join(", ")}>{MARQUEURS.filter((m) => p.marqueurs.includes(m.id)).map((m) => m.icone).join("")}</span>}
                      {p.cache && <span className="etiquette pointilles">caché</span>}
                    </span>
                    {p.ps && (
                      <span className={p.ps.actuels === 0 ? "ps-mini zero" : "ps-mini"} title="Points de santé">
                        {p.ps.actuels}/{p.ps.max}
                      </span>
                    )}
                    <span className="actions-pion">
                      {p.pnjId && (
                        <button type="button" className="secondaire" title="Ouvrir sa fiche (ou clic sur le pion)" aria-label={`Fiche de ${p.nom}`} onClick={() => ouvrirFichePion(p.id)}>
                          📜
                        </button>
                      )}
                      {boutonMarqueurs(p, p.nom)}
                      <button
                        type="button"
                        className={p.cache ? "secondaire actif" : "secondaire"}
                        title={p.cache ? "Révéler aux joueurs" : "Cacher aux joueurs"}
                        aria-label={p.cache ? `Révéler ${p.nom}` : `Cacher ${p.nom}`}
                        onClick={() => modifierPion(p.id, { cache: !p.cache })}
                      >
                        🙈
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
                  {listeMarqueurs(p)}
                  {choixImage === p.id && (
                    <li className="choix-image-pion">
                      <p className="discret petit">Portrait de « {p.nom} » (les portraits sont à part de la bibliothèque des cartes) :</p>
                      <div className="vignettes-pion defile">
                        <button
                          type="button"
                          className={p.image === null ? "vignette-pion sans actif" : "vignette-pion sans"}
                          title="Sans portrait (pastille de couleur)"
                          onClick={() => modifierPion(p.id, { image: null })}
                        >
                          <span style={{ background: p.couleur }} />
                        </button>
                        {portraits.map((i) => (
                          <button
                            key={i.id}
                            type="button"
                            className={p.image === i.id ? "vignette-pion actif" : "vignette-pion"}
                            title={i.nom}
                            aria-label={`Portrait ${i.nom}`}
                            onClick={() => modifierPion(p.id, { image: i.id })}
                          >
                            <img src={urlImage(i.id)} alt="" loading="lazy" />
                          </button>
                        ))}
                        <button
                          type="button"
                          className="vignette-pion ajouter"
                          title={`Ajouter un portrait (${FORMATS_IMAGE}, ${AVATAR_TAILLE_MAX / 1024 / 1024} Mo au plus)`}
                          aria-label="Ajouter un portrait"
                          disabled={envoiPortrait}
                          onClick={() => choixFichier.current?.click()}
                        >
                          {envoiPortrait ? "…" : "＋"}
                        </button>
                      </div>
                      <input
                        ref={choixFichier}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        hidden
                        onChange={(e) => {
                          const fichier = e.target.files?.[0];
                          e.target.value = "";
                          if (fichier) void ajouterPortrait(p.id, fichier);
                        }}
                      />
                      {p.image && portraits.some((i) => i.id === p.image) && (
                        <BoutonConfirmer
                          variante="lien"
                          classe="a-droite"
                          confirmation="Confirmer : supprimer ce portrait"
                          aide="Supprimer ce portrait pour de bon (les pions qui l'utilisent reprennent leur couleur)"
                          surConfirmer={() => socket.emit("mj:supprimerImage", { id: p.image! }, repondre)}
                        >
                          Supprimer ce portrait
                          {(() => {
                            const n = portraits.find((i) => i.id === p.image)?.pions ?? 0;
                            return n > 1 ? ` (utilisé par ${n} pions)` : "";
                          })()}
                        </BoutonConfirmer>
                      )}
                    </li>
                  )}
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
        </>
      )}
      {erreur && <p className="erreur">{erreur}</p>}
    </PanneauReglages>
  );
}

