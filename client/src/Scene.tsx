// Onglet Scène : la scène montrée (illustration ou immersive) ; pour le MJ, le menu et les
// réglages de la scène. La liste des scènes et la bibliothèque d'images (panneau Gestion) sont
// dans GestionScenes.tsx et Bibliotheque.tsx.

import type { Reponse } from "../../shared/messages.ts";
import { Carte } from "./Carte.tsx";
import { MenuScenes } from "./MenuScenes.tsx";
import { BoutonReglages } from "./ReglagesScene.tsx";
import { socket } from "./connexion.ts";
import { preparerScene, useEtat } from "./etat.ts";
import { usePleinEcran } from "./pleinEcran.ts";
import { Affichage, PreparerIllustration } from "./Illustration.tsx";

// ---------------------------------------------------------------------------
// Onglet Scène

export function Scene({ estMj, moiId }: { estMj: boolean; moiId: number }) {
  const active = useEtat("scene");
  const scenes = useEtat("scenes");
  const prepareeId = useEtat("scenePreparee");
  const reglagesOuverts = useEtat("reglagesOuverts");
  const pleinEcran = usePleinEcran();

  // Le MJ peut ouvrir une autre scène pour la préparer ; les joueurs voient la scène montrée.
  const preparee =
    estMj && prepareeId && prepareeId !== active?.id ? scenes?.find((s) => s.id === prepareeId) ?? null : null;
  const affichee = preparee ?? active;

  // MJ : le menu des scènes (avec l'état « montrée » ou « en préparation ») à la place du nom.
  const entete = estMj ? <MenuScenes afficheeId={affichee?.id ?? null} /> : undefined;
  const bandeau = !estMj ? undefined : preparee ? (
    <>
      <button
        type="button"
        onClick={() =>
          socket.emit("mj:montrerScene", { id: preparee.id }, (r: Reponse) => {
            if (r.ok) preparerScene(null);
          })
        }
      >
        Montrer à tous
      </button>
      <button type="button" className="lien" onClick={() => preparerScene(null)}>
        {active ? "Revenir à la scène montrée" : "Fermer"}
      </button>
      <BoutonReglages />
    </>
  ) : (
    active && (
      <>
        <button
          type="button"
          className="secondaire"
          onClick={() => socket.emit("mj:montrerScene", { id: null }, () => undefined)}
        >
          Ne plus montrer la scène
        </button>
        <BoutonReglages />
      </>
    )
  );

  return (
    <div className={pleinEcran && affichee ? "scene en-plein-ecran" : "scene"}>
      {affichee === null ? (
        <>
          {estMj && <div className="barre barre-scene barre-scene-seule">{entete}</div>}
          <p className="discret scene-vide">
            {estMj
              ? "Aucune scène montrée. Choisis une scène dans le menu ci-dessus (ou crée-en une), puis clique sur « Montrer à tous »."
              : "Le MJ n'a pas encore montré de scène."}
          </p>
        </>
      ) : affichee.type === "immersive" ? (
        <Carte key={affichee.id} scene={affichee} moiId={moiId} estMj={estMj} bandeau={bandeau} entete={entete} />
      ) : (
        <div className={estMj && reglagesOuverts ? "scene-et-reglages reglages-plein" : "scene-et-reglages"}>
          <Affichage
            id={affichee.image.id}
            titre={affichee.nom}
            bandeau={bandeau}
            entete={entete}
            brouillard={affichee.brouillard}
            sceneId={affichee.id}
            estMj={estMj}
            dessins={affichee.dessins}
            moiId={moiId}
          />
          {estMj && reglagesOuverts && <PreparerIllustration scene={affichee} />}
        </div>
      )}
    </div>
  );
}

