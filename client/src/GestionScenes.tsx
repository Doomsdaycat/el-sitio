// Scènes de la partie (MJ) : onglet « Scènes » du panneau Gestion (liste, ordre, nouvelle scène).

import { useEffect, useRef, useState } from "react";
import { BoutonConfirmer } from "./BoutonConfirmer.tsx";
import type { Reponse } from "../../shared/messages.ts";
import { SCENE_NOM_MAX, TYPES_SCENE, urlImage, type Scene as SceneDonnees, type TypeScene } from "../../shared/scenes.ts";
import { socket } from "./connexion.ts";
import { fermerGestion, ouvrirGestion, ouvrirReglages, preparerScene, proposerScene, useEtat } from "./etat.ts";

// ---------------------------------------------------------------------------
// Scènes de la partie (MJ) : onglet « Scènes » du panneau Gestion

/** Glisser-déposer et flèches pour réordonner « Mes scènes ». */
interface Ordre {
  rang: number;
  total: number;
  deplacer: (versRang: number) => void;
  glisseeId: string | null;
  /** Survolée pendant un glisser : la scène glissée viendra au-dessus, ou en dessous si elle descend. */
  survolee: "dessus" | "dessous" | null;
  surDebutGlisse: () => void;
  surSurvol: () => void;
  surFinGlisse: () => void;
  surDepot: () => void;
}

function LigneScene(props: {
  scene: SceneDonnees;
  montree: boolean;
  preparee: boolean;
  surErreur: (e: string | null) => void;
  ordre: Ordre;
}) {
  const { scene, montree, preparee, surErreur, ordre } = props;
  const repondre = (r: Reponse) => surErreur(r.ok ? null : r.erreur);

  function supprimer() {
    socket.emit("mj:supprimerScene", { id: scene.id }, repondre);
  }

  const classes = ["ligne-scene"];
  if (montree) classes.push("montree");
  if (preparee) classes.push("preparee");
  if (ordre.glisseeId === scene.id) classes.push("glissee");
  if (ordre.survolee && ordre.glisseeId !== scene.id) classes.push(`survolee-${ordre.survolee}`);

  return (
    <li
      className={classes.join(" ")}
      onDragOver={(e) => {
        if (!ordre.glisseeId) return;
        e.preventDefault();
        ordre.surSurvol();
      }}
      onDrop={(e) => {
        e.preventDefault();
        ordre.surDepot();
      }}
    >
      <div className="ordre-scene">
        <span
          className="poignee"
          draggable
          title="Glisser pour déplacer la scène"
          aria-hidden="true"
          onDragStart={(e) => {
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", scene.id);
            ordre.surDebutGlisse();
          }}
          onDragEnd={ordre.surFinGlisse}
        >
          ⋮⋮
        </span>
        <button type="button" className="fleche" aria-label={`Monter « ${scene.nom} »`} disabled={ordre.rang === 0} onClick={() => ordre.deplacer(ordre.rang - 1)}>
          ↑
        </button>
        <button
          type="button"
          className="fleche"
          aria-label={`Descendre « ${scene.nom} »`}
          disabled={ordre.rang === ordre.total - 1}
          onClick={() => ordre.deplacer(ordre.rang + 1)}
        >
          ↓
        </button>
      </div>
      <img className="ligne-scene-vignette" src={urlImage(scene.image.id)} alt="" loading="lazy" />
      <div className="ligne-scene-infos">
        <strong className="ligne-scene-nom">{scene.nom}</strong>
        <span className="discret petit">
          {scene.type === "immersive" ? "Immersive" : "Illustration"} · {scene.image.nom}
          {montree && <span className="etiquette plein">montrée</span>}
        </span>
      </div>
      <div className="ligne-scene-actions">
        <button
          type="button"
          className="secondaire"
          title="Afficher cette scène sur ton écran (les joueurs ne la voient pas tant qu'elle n'est pas montrée)"
          onClick={() => {
            preparerScene(montree ? null : scene.id);
            fermerGestion();
          }}
        >
          Ouvrir
        </button>
        {montree ? (
          <button type="button" className="secondaire" onClick={() => socket.emit("mj:montrerScene", { id: null }, repondre)}>
            Ne plus montrer
          </button>
        ) : (
          <button
            type="button"
            onClick={() =>
              socket.emit("mj:montrerScene", { id: scene.id }, (r: Reponse) => {
                repondre(r);
                if (r.ok) preparerScene(null);
              })
            }
          >
            Montrer
          </button>
        )}
        <BoutonConfirmer variante="lien" confirmation="Confirmer" surConfirmer={supprimer}>
          Supprimer
        </BoutonConfirmer>
      </div>
    </li>
  );
}

/**
 * Onglet « Scènes » du panneau Gestion (MJ) : les scènes de la partie, dans l'ordre choisi,
 * et la création d'une scène (préremplie depuis l'onglet Images).
 */
export function GestionScenes() {
  const brouillon = useEtat("brouillonScene");
  const scenes = useEtat("scenes");
  const images = useEtat("images");
  const active = useEtat("scene");
  const preparee = useEtat("scenePreparee");
  const [erreur, setErreur] = useState<string | null>(null);
  const [nom, setNom] = useState("");
  const [type, setType] = useState<TypeScene>("illustration");
  const [imageId, setImageId] = useState("");
  const formulaire = useRef<HTMLFormElement>(null);
  const [glisseeId, setGlisseeId] = useState<string | null>(null);
  const [survoleeId, setSurvoleeId] = useState<string | null>(null);

  /** Déplace une scène à un rang donné ; la liste ne change qu'une fois le serveur d'accord. */
  function deplacer(id: string, versRang: number) {
    if (!scenes) return;
    const ids = scenes.map((x) => x.id).filter((x) => x !== id);
    ids.splice(Math.max(0, Math.min(versRang, ids.length)), 0, id);
    socket.emit("mj:ordonnerScenes", { ids }, (r: Reponse) => setErreur(r.ok ? null : r.erreur));
  }

  // « Nouvelle scène » depuis la bibliothèque (panneau Gestion) : on préremplit le formulaire.
  useEffect(() => {
    if (!brouillon) return;
    setImageId(brouillon.imageId);
    setNom(brouillon.nom);
    formulaire.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    formulaire.current?.querySelector("input")?.focus({ preventScroll: true });
    proposerScene(null);
  }, [brouillon]);

  const imageChoisie = images?.some((i) => i.id === imageId) ? imageId : "";

  return (
    <section className="mes-scenes">
      {scenes && scenes.length > 0 ? (
        <ul className="liste-scenes">
          {scenes.map((s, rang) => (
            <LigneScene
              key={s.id}
              scene={s}
              montree={active?.id === s.id}
              preparee={preparee === s.id}
              surErreur={setErreur}
              ordre={{
                rang,
                total: scenes.length,
                deplacer: (versRang) => deplacer(s.id, versRang),
                glisseeId,
                survolee:
                  survoleeId !== s.id
                    ? null
                    : scenes.findIndex((x) => x.id === glisseeId) < rang
                      ? "dessous"
                      : "dessus",
                surDebutGlisse: () => setGlisseeId(s.id),
                surSurvol: () => setSurvoleeId(s.id),
                surFinGlisse: () => {
                  setGlisseeId(null);
                  setSurvoleeId(null);
                },
                surDepot: () => {
                  // Déposée sur une autre scène : elle prend sa place.
                  if (glisseeId && glisseeId !== s.id) deplacer(glisseeId, rang);
                  setGlisseeId(null);
                  setSurvoleeId(null);
                },
              }}
            />
          ))}
        </ul>
      ) : (
        <p className="discret petit">Aucune scène pour l'instant : crée la première ci-dessous.</p>
      )}
      {erreur && <p className="erreur">{erreur}</p>}

      <form
        ref={formulaire}
        className="nouvelle-scene"
        onSubmit={(e) => {
          e.preventDefault();
          socket.emit("mj:creerScene", { nom, type, imageId: imageChoisie }, (r: Reponse) => {
            if (!r.ok) {
              setErreur(r.erreur);
              return;
            }
            setErreur(null);
            setNom("");
            // On ouvre la nouvelle scène pour la préparer, avec ses réglages.
            if (r.id) {
              preparerScene(r.id);
              ouvrirReglages(true);
              fermerGestion();
            }
          });
        }}
      >
        <h4>Nouvelle scène</h4>
        <input
          value={nom}
          onChange={(e) => setNom(e.target.value)}
          maxLength={SCENE_NOM_MAX}
          placeholder="ex. : Embuscade sur la route"
          aria-label="Nom de la scène"
        />
        <select value={type} onChange={(e) => setType(e.target.value as TypeScene)} aria-label="Type">
          {TYPES_SCENE.map((t) => (
            <option key={t.id} value={t.id} title={t.aide}>
              {t.nom}
            </option>
          ))}
        </select>
        <select value={imageChoisie} onChange={(e) => setImageId(e.target.value)} aria-label="Image">
          <option value="">— image —</option>
          {(images ?? []).map((i) => (
            <option key={i.id} value={i.id}>
              {i.nom}
            </option>
          ))}
        </select>
        <button type="submit" disabled={nom.trim() === "" || imageChoisie === ""}>
          Créer
        </button>
        <p className="discret petit aide-type">{TYPES_SCENE.find((t) => t.id === type)?.aide}</p>
        {(images ?? []).length === 0 && (
          <p className="discret petit">
            Dépose d'abord une image dans l'onglet{" "}
            <button type="button" className="lien" onClick={() => ouvrirGestion("images")}>
              Images
            </button>
            .
          </p>
        )}
      </form>
    </section>
  );
}

