// Image d'un objet ou d'une arme de la bibliothèque du MJ : image de la bibliothèque, icône du jeu
// (« @jeu:potion ») ou, à défaut, un emoji. Affichage, et choix dans un formulaire.

import { useRef, useState } from "react";
import { CATEGORIES_ARTICLES, type Article } from "../../shared/articles.ts";
import { iconeJeuDe, urlIconeJeu } from "../../shared/icones.ts";
import type { Reponse } from "../../shared/messages.ts";
import { FORMATS_IMAGE, urlImage, type VersionImage } from "../../shared/scenes.ts";
import { deposer } from "./Bibliotheque.tsx";
import { ChoixImage } from "./ChoixImage.tsx";
import { socket } from "./connexion.ts";
import { useEtat } from "./etat.ts";
import { ChoixIconeJeu } from "./IconesJeu.tsx";

/** Étiquette donnée aux images déposées depuis la fiche d'un objet, pour les retrouver dans Gestion › Images. */
const ETIQUETTE_OBJET = "objet";

export const emojiArticle = (a: Pick<Article, "categorie">): string => CATEGORIES_ARTICLES.find((c) => c.id === a.categorie)?.icone ?? "📦";

/** `defaut` : emoji montré sans image (rien si absent). */
export function ImageArticle(props: { image: string | null; defaut?: string; version?: VersionImage; classe: string; alt?: string }) {
  const icones = useEtat("icones");
  const { image, defaut, version = "vignette", classe, alt = "" } = props;
  const cle = image ? iconeJeuDe(image) : null;
  const url = cle ? (icones[cle] ? urlIconeJeu(cle, icones[cle]) : null) : image && !image.startsWith("@") ? urlImage(image, version) : null;
  if (url) return <img className={cle ? `${classe} image-icone-jeu` : classe} src={url} alt={alt} loading="lazy" />;
  return defaut ? (
    <span className={`${classe} sans-image`} aria-hidden="true">
      {defaut}
    </span>
  ) : null;
}

/** Choix de l'image : bibliothèque, dépôt d'une nouvelle, ou icône du jeu. */
export function ChoixImageArticle(props: { valeur: string | null; defaut: string; changer: (image: string | null) => void; surErreur: (e: string | null) => void }) {
  const [ouvert, setOuvert] = useState(false);
  const [envoi, setEnvoi] = useState<number | null>(null);
  const fichier = useRef<HTMLInputElement>(null);

  async function ajouter(f: File) {
    setEnvoi(0);
    const r = await deposer(f, setEnvoi);
    setEnvoi(null);
    if (!r.ok) return props.surErreur(r.erreur);
    if (!r.id) return;
    socket.emit("mj:image:etiquettes", { id: r.id, etiquettes: [ETIQUETTE_OBJET] }, (rep: Reponse) => !rep.ok && props.surErreur(rep.erreur));
    props.changer(r.id);
    setOuvert(false);
  }

  return (
    <div className="choix-image-article">
      <ImageArticle image={props.valeur} defaut={props.defaut} classe="vignette-article" />
      <button type="button" className="secondaire" aria-expanded={ouvert} onClick={() => setOuvert((o) => !o)}>
        🖼️ {props.valeur ? "Changer l'image" : "Choisir une image"}
      </button>
      <button type="button" className="secondaire" disabled={envoi !== null} title={FORMATS_IMAGE} onClick={() => fichier.current?.click()}>
        {envoi === null ? "＋ Déposer une image" : `Dépôt : ${envoi} %`}
      </button>
      <ChoixIconeJeu valeur={props.valeur ?? ""} choisir={props.changer} />
      {props.valeur && (
        <button type="button" className="lien" onClick={() => props.changer(null)}>
          Retirer l'image
        </button>
      )}
      <input
        ref={fichier}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void ajouter(f);
        }}
      />
      {ouvert && (
        <ChoixImage
          choisie={props.valeur}
          surChoix={(id) => {
            props.changer(id);
            setOuvert(false);
          }}
        />
      )}
    </div>
  );
}
