// Bibliothèque d'images (MJ, panneau Gestion, onglet « Images ») : dépôt, renommage,
// étiquettes, suppression, et « Nouvelle scène » à partir d'une image.

import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { toutesEtiquettes } from "../../shared/pnj.ts";
import { avecEtiquettes, FiltresEtiquettes, SaisieEtiquettes } from "./Etiquettes.tsx";
import { DossierImages } from "./DossierImages.tsx";
import { BoutonConfirmer } from "./BoutonConfirmer.tsx";
import type { Reponse } from "../../shared/messages.ts";
import { FORMATS_IMAGE, IMAGE_NOM_MAX, IMAGE_TAILLE_MAX, urlImage, type ImageBibliotheque } from "../../shared/scenes.ts";
import { jeton, socket } from "./connexion.ts";
import { fermerGestion, ouvrirPresentation, useEtat } from "./etat.ts";

export function mega(octets: number): string {
  return `${(octets / 1024 / 1024).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo`;
}

export function deposer(fichier: File, progression: (pourcent: number) => void): Promise<Reponse> {
  return new Promise((resoudre) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/images");
    xhr.setRequestHeader("X-Brumeland-Jeton", jeton ?? "");
    xhr.setRequestHeader("X-Nom-Fichier", encodeURIComponent(fichier.name));
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) progression(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      try {
        resoudre(JSON.parse(xhr.responseText) as Reponse);
      } catch {
        resoudre({ ok: false, erreur: `Envoi refusé (code ${xhr.status}).` });
      }
    };
    xhr.onerror = () => resoudre({ ok: false, erreur: "Envoi interrompu : vérifie la connexion." });
    xhr.send(fichier);
  });
}

function CarteImage(props: {
  image: ImageBibliotheque;
  etiquettesConnues: string[];
  surNouvelleScene: () => void;
  surErreur: (e: string | null) => void;
}) {
  const { image, surNouvelleScene, surErreur } = props;
  const [nom, setNom] = useState<string | null>(null);
  // Étiquettes envoyées dont le serveur n'a pas encore renvoyé la liste : gardées en attendant,
  // pour qu'une saisie rapide (« forêt, nuit, ») ne reparte pas de l'ancienne liste.
  const [enAttente, setEnAttente] = useState<string[] | null>(null);
  useEffect(() => setEnAttente(null), [image.etiquettes]);
  const repondre = (r: Reponse) => surErreur(r.ok ? null : r.erreur);

  function renommer() {
    if (nom !== null && nom.trim() !== "" && nom !== image.nom) {
      socket.emit("mj:renommerImage", { id: image.id, nom }, repondre);
    }
    setNom(null);
  }

  function supprimer() {
    socket.emit("mj:supprimerImage", { id: image.id }, repondre);
  }

  return (
    <li className="carte-image">
      <button type="button" className="vignette" onClick={surNouvelleScene} title="Créer une scène avec cette image">
        <img src={urlImage(image.id, "vignette")} alt="" loading="lazy" />
      </button>
      <input
        className="nom-image"
        aria-label="Nom de l'image"
        maxLength={IMAGE_NOM_MAX}
        value={nom ?? image.nom}
        onFocus={() => setNom(image.nom)}
        onChange={(e) => setNom(e.target.value)}
        onBlur={renommer}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            setNom(null);
            e.currentTarget.blur();
          }
        }}
      />
      <SaisieEtiquettes
        valeur={enAttente ?? image.etiquettes}
        changer={(etiquettes) => {
          setEnAttente(etiquettes);
          socket.emit("mj:image:etiquettes", { id: image.id, etiquettes }, (r: Reponse) => {
            if (!r.ok) setEnAttente(null);
            repondre(r);
          });
        }}
        proposees={props.etiquettesConnues}
        liste="etiquettes-images"
        exemple="carte, taverne, forêt…"
      />
      <p className="discret petit utilisation">
        {image.scenes.length === 0
          ? "Aucune scène"
          : `${image.scenes.length > 1 ? "Scènes" : "Scène"} : ${image.scenes.join(", ")}`}
      </p>
      <div className="carte-image-actions">
        <span className="discret petit">{mega(image.taille)}</span>
        <button type="button" className="secondaire" onClick={surNouvelleScene}>
          Nouvelle scène
        </button>
        <button
          type="button"
          className="secondaire"
          title="Préparer une présentation avec cette image (onglet Présentations)"
          onClick={() =>
            socket.emit("mj:presentation:creer", { image: image.id }, (r: Reponse) => {
              if (!r.ok) return surErreur(r.erreur);
              fermerGestion();
              ouvrirPresentation(r.id ?? null);
            })
          }
        >
          🎭 Présentation
        </button>
        <BoutonConfirmer variante="lien" confirmation="Confirmer" surConfirmer={supprimer}>
          Supprimer
        </BoutonConfirmer>
      </div>
    </li>
  );
}

/**
 * Bibliothèque d'images (MJ), commune à toutes les parties : elle est dans le panneau Gestion.
 * « Nouvelle scène » avec une image préremplit le formulaire de « Mes scènes ».
 */
export function Bibliotheque(props: { surNouvelleScene: (b: { imageId: string; nom: string }) => void }) {
  const images = useEtat("images");
  const [envois, setEnvois] = useState<{ nom: string; pourcent: number }[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);
  const [survol, setSurvol] = useState(false);
  const [recherche, setRecherche] = useState("");
  const [filtresEtiquettes, setFiltresEtiquettes] = useState<string[]>([]);
  const choix = useRef<HTMLInputElement>(null);
  const etiquettesConnues = useMemo(() => toutesEtiquettes(images ?? []), [images]);
  // Un filtre dont l'étiquette n'existe plus (retirée de sa dernière image) est oublié.
  const actifs = useMemo(
    () => filtresEtiquettes.filter((e) => etiquettesConnues.some((c) => c.toLowerCase() === e.toLowerCase())),
    [filtresEtiquettes, etiquettesConnues],
  );
  // Plus récentes d'abord ; filtrées par étiquettes et par la recherche (nom, étiquette, scène).
  const visibles = useMemo(() => {
    const r = recherche.trim().toLowerCase();
    const contient = (t: string) => t.toLowerCase().includes(r);
    return [...(images ?? [])]
      .reverse()
      .filter((i) => avecEtiquettes(i, actifs) && (r === "" || contient(i.nom) || i.etiquettes.some(contient) || i.scenes.some(contient)));
  }, [images, recherche, actifs]);

  async function envoyer(fichiers: FileList | File[]) {
    setErreur(null);
    for (const fichier of Array.from(fichiers)) {
      if (fichier.size > IMAGE_TAILLE_MAX) {
        setErreur(`« ${fichier.name} » est trop lourde (${mega(fichier.size)}) : ${mega(IMAGE_TAILLE_MAX)} au plus.`);
        continue;
      }
      setEnvois((l) => [...l, { nom: fichier.name, pourcent: 0 }]);
      const r = await deposer(fichier, (pourcent) =>
        setEnvois((l) => l.map((e) => (e.nom === fichier.name ? { ...e, pourcent } : e))),
      );
      setEnvois((l) => l.filter((e) => e.nom !== fichier.name));
      if (!r.ok) setErreur(`« ${fichier.name} » : ${r.erreur}`);
    }
  }

  function surDepot(e: DragEvent) {
    e.preventDefault();
    setSurvol(false);
    if (e.dataTransfer.files.length > 0) void envoyer(e.dataTransfer.files);
  }

  return (
    <section className="bibliotheque">
      <p className="discret petit">
        Les joueurs ne voient jamais la bibliothèque. Elle est commune à toutes tes parties, et une
        image peut servir à plusieurs scènes.
      </p>
      <div
        className={survol ? "zone-depot survol" : "zone-depot"}
        onDragOver={(e) => {
          e.preventDefault();
          setSurvol(true);
        }}
        onDragLeave={() => setSurvol(false)}
        onDrop={surDepot}
      >
        <p>
          Dépose tes images ici, ou{" "}
          <button type="button" className="lien" onClick={() => choix.current?.click()}>
            choisis des fichiers
          </button>
        </p>
        <p className="discret petit">
          {FORMATS_IMAGE}, {mega(IMAGE_TAILLE_MAX)} au plus par image.
        </p>
        <input
          ref={choix}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files) void envoyer(e.target.files);
            e.target.value = "";
          }}
        />
      </div>
      <DossierImages etiquettesConnues={etiquettesConnues} />
      {envois.map((e) => (
        <div key={e.nom} className="envoi">
          <span>{e.nom}</span>
          <progress max={100} value={e.pourcent} />
          <span className="discret petit">{e.pourcent} %</span>
        </div>
      ))}
      {erreur && <p className="erreur">{erreur}</p>}
      {images && images.length > 0 && (
        <input
          className="recherche-pnj"
          type="search"
          value={recherche}
          placeholder="Chercher une image (nom, étiquette, scène)…"
          aria-label="Chercher une image"
          onChange={(e) => setRecherche(e.target.value)}
        />
      )}
      <FiltresEtiquettes fiches={images ?? []} quoi="les images" actifs={actifs} changer={setFiltresEtiquettes} />
      {images && images.length > 0 && visibles.length === 0 && <p className="discret">Aucune image ne correspond.</p>}
      {visibles.length > 0 && (
        <ul className="grille-images">
          {visibles.map((image) => (
            <CarteImage
              key={image.id}
              image={image}
              etiquettesConnues={etiquettesConnues}
              surNouvelleScene={() => props.surNouvelleScene({ imageId: image.id, nom: image.nom })}
              surErreur={setErreur}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

