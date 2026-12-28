// Onglet « Présentations » de la zone centrale (MJ seul) : présentations préparées à l'avance et
// enregistrées avec la partie (une image de la bibliothèque, un titre, un texte), montrées aux
// joueurs d'un clic. À gauche la liste (réordonnable), à droite la présentation telle que les
// joueurs la verront, modifiable sur place (enregistrée en tapant).
// Avec une image, le texte d'accompagnement est limité ; sans image, il ne l'est pas.

import { useEffect, useRef, useState } from "react";
import type { Reponse } from "../../shared/messages.ts";
import {
  aererTexte,
  erreurPresentation,
  sansMarkdown,
  TEXTE_AVEC_IMAGE_MAX,
  TITRE_PRESENTATION_MAX,
  type PresentationPreparee, lirePolice, POLICES_PRESENTATION } from "../../shared/presentations.ts";
import { urlImage } from "../../shared/scenes.ts";
import { BoutonConfirmer } from "./BoutonConfirmer.tsx";
import { ImagePresentation, ReglageImagePresentation } from "./ImagePresentation.tsx";
import { socket } from "./connexion.ts";
import { ChoixDestinataires, nomsChoisis, useJoueurs } from "./Destinataires.tsx";
import { ouvrirGestion, ouvrirPresentation, useEtat } from "./etat.ts";
import { CommandesOrdre, useOrdre } from "./Ordre.tsx";
import { TexteMarkdown } from "./TexteMarkdown.tsx";
import { ZoneTexte } from "./ZoneTexte.tsx";

/** Délai avant d'enregistrer ce qu'on tape (titre, texte). */
const DELAI_ENREGISTREMENT = 500;

/** Au-delà de ce nombre d'images, un champ permet de les filtrer par nom. */
const FILTRE_A_PARTIR_DE = 12;

const simplifier = (texte: string) => texte.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Montre une présentation aux joueurs choisis pour elle, tous par défaut (fenêtre et ligne au journal). */
function montrer(id: string, surErreur: (e: string | null) => void) {
  socket.emit("mj:presentation:montrer", { id }, (r: Reponse) => surErreur(r.ok ? null : r.erreur));
}

export function OngletPresentations() {
  const liste = useEtat("presentations");
  const ouverte = useEtat("presentationOuverte");
  const joueurs = useJoueurs();
  const [choisi, setChoisi] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const repondre = (r: Reponse) => setErreur(r.ok ? null : r.erreur);

  // Présentation créée depuis la bibliothèque d'images : on l'ouvre.
  useEffect(() => {
    if (!ouverte) return;
    setChoisi(ouverte);
    ouvrirPresentation(null);
  }, [ouverte]);

  const ordre = useOrdre(liste, (ids) => socket.emit("mj:presentation:ordre", { ids }, repondre));
  const courante = liste.find((p) => p.id === choisi) ?? liste[0];

  const creer = () =>
    socket.emit("mj:presentation:creer", {}, (r: Reponse) => {
      repondre(r);
      if (r.ok && r.id) setChoisi(r.id);
    });

  return (
    <div className={liste.length === 0 ? "onglet-presentations vide" : "onglet-presentations"}>
      <nav className="liste-pnj-partie liste-presentations defile" aria-label="Présentations préparées">
        <button type="button" className="secondaire nouvelle-presentation" onClick={creer}>
          ＋ Nouvelle présentation
        </button>
        {erreur && <p className="erreur petit">{erreur}</p>}
        <ul>
          {liste.map((p) => {
            const ligne = ordre(p, p.titre || "Sans titre");
            const refus = erreurPresentation(p);
            const pour = nomsChoisis(p.destinataires, joueurs);
            return (
              <li
                key={p.id}
                className={["entree-presentation", p.id === courante?.id ? "actif" : "", ...ligne.classes].join(" ")}
                onDragOver={ligne.surDragOver}
                onDrop={ligne.surDrop}
              >
                <CommandesOrdre commandes={ligne.commandes} fleches={false} />
                <button type="button" className="choisir-presentation" aria-current={p.id === courante?.id} onClick={() => setChoisi(p.id)}>
                  {p.image ? (
                    <img className="vignette-presentation" src={urlImage(p.image, "vignette")} alt="" loading="lazy" />
                  ) : (
                    <span className="vignette-presentation sans-image" aria-hidden="true">
                      📜
                    </span>
                  )}
                  <span className="texte-entree-pnj">
                    <span className={p.titre ? "nom-pnj" : "nom-pnj discret"}>{p.titre || "Sans titre"}</span>
                    {pour && <span className="petit pour-presentation">pour {pour}</span>}
                    {p.texte && <span className="discret petit extrait-presentation">{sansMarkdown(p.texte)}</span>}
                  </span>
                </button>
                <button
                  type="button"
                  className="secondaire montrer-presentation"
                  disabled={refus !== null}
                  title={refus ?? (pour ? `Présenter seulement à ${pour}` : "Présenter aux joueurs")}
                  aria-label={`Présenter « ${p.titre || "Sans titre"} » ${pour ? `seulement à ${pour}` : "aux joueurs"}`}
                  onClick={() => montrer(p.id, setErreur)}
                >
                  🎭
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
      {courante ? (
        <EditeurPresentation key={courante.id} presentation={courante} />
      ) : (
        <p className="discret">
          Prépare ici ce que tu veux montrer aux joueurs pendant la partie : un lieu, un objet, une lettre, une illustration
          d'ambiance… Une image de la bibliothèque, un titre et un texte, enregistrés avec la partie et présentés d'un clic.
        </p>
      )}
    </div>
  );
}

function EditeurPresentation({ presentation: p }: { presentation: PresentationPreparee }) {
  const [titre, setTitre] = useState(p.titre);
  const [texte, setTexte] = useState(p.texte);
  const [choixImage, setChoixImage] = useState(false);
  const [ajuster, setAjuster] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const repondre = (r: Reponse) => setErreur(r.ok ? null : r.erreur);

  // Enregistrement en tapant, un peu après la dernière touche ; et en quittant la présentation.
  const enAttente = useRef<{ titre?: string; texte?: string }>({});
  const minuteur = useRef<number | undefined>(undefined);
  const envoyer = () => {
    window.clearTimeout(minuteur.current);
    const champs = enAttente.current;
    enAttente.current = {};
    if (Object.keys(champs).length > 0) socket.emit("mj:presentation:modifier", { id: p.id, ...champs }, repondre);
  };
  const changer = (champs: { titre?: string; texte?: string }) => {
    enAttente.current = { ...enAttente.current, ...champs };
    window.clearTimeout(minuteur.current);
    minuteur.current = window.setTimeout(envoyer, DELAI_ENREGISTREMENT);
  };
  useEffect(() => envoyer, []); // eslint-disable-line react-hooks/exhaustive-deps

  const choisirImage = (image: string | null) => {
    socket.emit("mj:presentation:modifier", { id: p.id, image }, repondre);
    setChoixImage(false);
    setAjuster(false);
  };

  const pour = nomsChoisis(p.destinataires, useJoueurs());
  const refus = erreurPresentation({ titre: titre.trim(), image: p.image, texte: texte.trim() });
  const placeholderTexte = p.image ? "Texte d'accompagnement (facultatif)" : "Texte : description, lettre, inscription… (facultatif)";
  const trop = p.image !== null && texte.trim().length > TEXTE_AVEC_IMAGE_MAX;

  return (
    <article className="editeur-presentation defile" aria-label={`Présentation : ${p.titre || "Sans titre"}`}>
      <div className="actions-editeur-presentation">
        <button
          type="button"
          disabled={refus !== null}
          title={refus ?? `Montrer ${pour ? `seulement à ${pour}` : "à tous les joueurs"} (fenêtre au centre et ligne au journal)`}
          onClick={() => {
            envoyer();
            montrer(p.id, setErreur);
          }}
        >
          🎭 {pour ? `Présenter à ${pour}` : "Présenter aux joueurs"}
        </button>
        <BoutonConfirmer variante="lien" classe="a-droite" confirmation="Supprimer ?" surConfirmer={() => socket.emit("mj:presentation:supprimer", { id: p.id }, repondre)}>
          Supprimer
        </BoutonConfirmer>
      </div>
      <ChoixDestinataires
        choisis={p.destinataires ?? null}
        surChangement={(destinataires) => socket.emit("mj:presentation:modifier", { id: p.id, destinataires }, repondre)}
      />
      {erreur && <p className="erreur">{erreur}</p>}

      {/* La présentation telle que les joueurs la verront. */}
      <div className={`apercu-editeur-presentation police-${lirePolice(p.police)}`}>
        {p.image ? (
          <>
            {ajuster ? (
              <ReglageImagePresentation
                image={p.image}
                cadrage={p.cadrage ?? null}
                enregistrer={(cadrage) => socket.emit("mj:presentation:modifier", { id: p.id, cadrage }, repondre)}
                fermer={() => setAjuster(false)}
              />
            ) : (
              <ImagePresentation image={p.image} cadrage={p.cadrage} />
            )}
            <div className="boutons-image-presentation">
              {!ajuster && (
                <button type="button" className="secondaire" title="Zoomer et choisir la partie de l'image montrée" onClick={() => setAjuster(true)}>
                  ✂️ Ajuster l'image
                </button>
              )}
              <button type="button" className="secondaire" aria-expanded={choixImage} onClick={() => setChoixImage((o) => !o)}>
                🖼️ Changer l'image
              </button>
              <button type="button" className="lien" onClick={() => choisirImage(null)}>
                Retirer l'image
              </button>
            </div>
          </>
        ) : (
          <button type="button" className="secondaire ajouter-image-presentation" aria-expanded={choixImage} onClick={() => setChoixImage((o) => !o)}>
            🖼️ Ajouter une image
            <span className="discret petit">Sans image, le texte n'est pas limité.</span>
          </button>
        )}
        {choixImage && <ChoixImage choisie={p.image} surChoix={choisirImage} />}

        <label className="police-presentation petit">
          Écriture
          <select
            value={lirePolice(p.police)}
            aria-label="Police du titre et du texte"
            onChange={(e) => socket.emit("mj:presentation:modifier", { id: p.id, police: lirePolice(e.target.value) }, repondre)}
          >
            {POLICES_PRESENTATION.map((x) => (
              <option key={x.id} value={x.id}>
                {x.nom}
              </option>
            ))}
          </select>
        </label>
        <input
          className="titre-editeur-presentation"
          value={titre}
          maxLength={TITRE_PRESENTATION_MAX}
          placeholder="Titre (facultatif)"
          aria-label="Titre"
          onChange={(e) => {
            setTitre(e.target.value);
            changer({ titre: e.target.value });
          }}
        />
        <div className="texte-editeur-presentation">
          {/* Markdown : mis en forme en lecture, texte brut pendant qu'on l'écrit. */}
          <TexteMarkdown
            label="Texte"
            valeur={aererTexte(texte)}
            hauteur={p.image ? 72 : 200}
            modifiable
            placeholder={placeholderTexte}
            champ={(surQuitter) => (
              <ZoneTexte
                autoFocus
                value={texte}
                maxLength={p.image && !trop ? TEXTE_AVEC_IMAGE_MAX : undefined}
                hauteur={p.image ? 72 : 200}
                placeholder={placeholderTexte}
                aria-label="Texte"
                onBlur={surQuitter}
                onChange={(e) => {
                  setTexte(e.target.value);
                  changer({ texte: e.target.value });
                }}
              />
            )}
          />
          {p.image && (
            <p className={trop ? "erreur petit compteur-presentation" : "discret petit compteur-presentation"}>
              {texte.trim().length} / {TEXTE_AVEC_IMAGE_MAX}
              {trop && " : trop long avec une image, raccourcis-le ou retire l'image."}
            </p>
          )}
        </div>
      </div>
    </article>
  );
}

/** Choix d'une image de la bibliothèque (vignettes, filtre par nom au-delà de 12 images). */
function ChoixImage({ choisie, surChoix }: { choisie: string | null; surChoix: (id: string) => void }) {
  const images = useEtat("images") ?? [];
  const [filtre, setFiltre] = useState("");
  const recherche = simplifier(filtre.trim());
  const visibles = [...images].reverse().filter((i) => !recherche || simplifier(i.nom).includes(recherche));
  return (
    <section className="choix-image-presentation encadre" aria-label="Choisir une image">
      {images.length >= FILTRE_A_PARTIR_DE && (
        <input type="search" value={filtre} placeholder="Filtrer par nom" aria-label="Filtrer les images" onChange={(e) => setFiltre(e.target.value)} />
      )}
      {images.length === 0 && <p className="discret petit">La bibliothèque d'images est vide.</p>}
      <ul className="vignettes-choix-presentation defile">
        {visibles.map((i) => (
          <li key={i.id}>
            <button
              type="button"
              className={i.id === choisie ? "vignette-choix-presentation choisie" : "vignette-choix-presentation"}
              title={i.nom}
              aria-label={i.nom}
              aria-pressed={i.id === choisie}
              onClick={() => surChoix(i.id)}
            >
              <img src={urlImage(i.id, "vignette")} alt="" loading="lazy" />
            </button>
          </li>
        ))}
      </ul>
      <p className="discret petit">
        Les images viennent de la bibliothèque :{" "}
        <button type="button" className="lien" onClick={() => ouvrirGestion("images")}>
          en déposer une nouvelle
        </button>
        .
      </p>
    </section>
  );
}
