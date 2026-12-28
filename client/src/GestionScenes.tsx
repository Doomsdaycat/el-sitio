// Scènes de la partie (MJ) : onglet « Scènes » du panneau Gestion (liste, ordre, nouvelle scène).

import { useEffect, useRef, useState } from "react";
import { BoutonConfirmer } from "./BoutonConfirmer.tsx";
import type { Reponse } from "../../shared/messages.ts";
import { SCENE_NOM_MAX, TYPES_SCENE, urlImage, type Scene as SceneDonnees, type TypeScene } from "../../shared/scenes.ts";
import { CommandesOrdre, useOrdre, type OrdreLigne } from "./Ordre.tsx";
import { socket } from "./connexion.ts";
import { fermerGestion, ouvrirGestion, ouvrirReglages, preparerScene, proposerScene, useEtat } from "./etat.ts";

// ---------------------------------------------------------------------------
// Scènes de la partie (MJ) : onglet « Scènes » du panneau Gestion

function LigneScene(props: {
  scene: SceneDonnees;
  montree: boolean;
  preparee: boolean;
  surErreur: (e: string | null) => void;
  ordre: OrdreLigne;
}) {
  const { scene, montree, preparee, surErreur, ordre } = props;
  const repondre = (r: Reponse) => surErreur(r.ok ? null : r.erreur);

  function supprimer() {
    socket.emit("mj:supprimerScene", { id: scene.id }, repondre);
  }

  const classes = ["ligne-scene"];
  if (montree) classes.push("montree");
  if (preparee) classes.push("preparee");
  classes.push(...ordre.classes);

  return (
    <li
      className={classes.join(" ")}
      onDragOver={ordre.surDragOver}
      onDrop={ordre.surDrop}
    >
      <CommandesOrdre commandes={ordre.commandes} />
      <img className="ligne-scene-vignette" src={urlImage(scene.image.id, "vignette")} alt="" loading="lazy" />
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
  const ordre = useOrdre(scenes ?? [], (ids) => socket.emit("mj:ordonnerScenes", { ids }, (r: Reponse) => setErreur(r.ok ? null : r.erreur)));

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
          {scenes.map((s) => (
            <LigneScene
              key={s.id}
              scene={s}
              montree={active?.id === s.id}
              preparee={preparee === s.id}
              surErreur={setErreur}
              ordre={ordre(s, s.nom)}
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

