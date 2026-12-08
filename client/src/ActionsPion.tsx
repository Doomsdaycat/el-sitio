// MJ : actions sur un pion (marqueurs de situation, cacher, mort ou à terre, portrait, retirer),
// partagées par la liste des pions des réglages de la scène et le panneau qui s'ouvre quand on
// clique sur un pion de la carte.

import { useRef, useState } from "react";
import { BoutonConfirmer } from "./BoutonConfirmer.tsx";
import { MARQUEURS, type EtatPion, type Pion } from "../../shared/carte.ts";
import type { Reponse } from "../../shared/messages.ts";
import { FORMATS_IMAGE, urlImage } from "../../shared/scenes.ts";
import { AVATAR_TAILLE_MAX } from "../../shared/fiche.ts";
import { jeton, socket } from "./connexion.ts";
import { ouvrirFichePion, useEtat } from "./etat.ts";

/** Ce qui est déplié sous les boutons d'un pion. */
export type ExtensionPion = "marqueurs" | "portrait" | null;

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

function modifierPion(id: string, changement: { etat?: EtatPion; cache?: boolean; image?: string | null; marqueurs?: string[] }, repondre: (r: Reponse) => void) {
  socket.emit("mj:modifierPion", { id, ...changement }, repondre);
}

/** Icônes des marqueurs posés, avec leurs noms au survol. */
export function IconesMarqueurs({ pion }: { pion: Pion }) {
  const poses = MARQUEURS.filter((m) => pion.marqueurs.includes(m.id));
  if (poses.length === 0) return null;
  return <span title={poses.map((m) => m.nom).join(", ")}>{poses.map((m) => m.icone).join("")}</span>;
}

/** Pastille (ou portrait) d'un pion de PNJ : un clic ouvre le choix du portrait. */
export function BoutonImagePion({ pion, ouvert, basculer }: { pion: Pion; ouvert: boolean; basculer: () => void }) {
  return (
    <button
      type="button"
      className={ouvert ? "bouton-image-pion actif" : "bouton-image-pion"}
      title="Choisir l'image du pion"
      aria-label={`Image de ${pion.nom}`}
      aria-expanded={ouvert}
      onClick={basculer}
    >
      {pion.image ? (
        <img className="pastille-image" src={urlImage(pion.image)} alt="" style={{ borderColor: pion.couleur }} />
      ) : (
        <span className="pastille-couleur" style={{ background: pion.couleur }} />
      )}
    </button>
  );
}

/**
 * Boutons d'un pion. `fiche` : bouton 📜 qui ouvre sa fiche (liste des réglages) ; `portrait` :
 * bouton 🖼 qui déplie le choix du portrait (panneau du pion, où il n'y a pas de pastille).
 */
export function ActionsPion(props: {
  pion: Pion;
  nom: string;
  sceneId: string;
  extension: ExtensionPion;
  changerExtension: (e: ExtensionPion) => void;
  repondre: (r: Reponse) => void;
  fiche?: boolean;
  portrait?: boolean;
}) {
  const { pion: p, nom, sceneId, extension, changerExtension, repondre } = props;
  const basculer = (e: Exclude<ExtensionPion, null>) => changerExtension(extension === e ? null : e);
  const marqueurs = (
    <button
      type="button"
      className={extension === "marqueurs" || p.marqueurs.length > 0 ? "secondaire actif" : "secondaire"}
      title="Marqueurs de situation (empoisonné, endormi…)"
      aria-label={`Marqueurs de ${nom}`}
      aria-expanded={extension === "marqueurs"}
      onClick={() => basculer("marqueurs")}
    >
      🌀
    </button>
  );

  if (p.type === "pj") {
    return (
      <span className="actions-pion">
        {marqueurs}
        <button
          type="button"
          className={p.etat === "a-terre" ? "secondaire actif" : "secondaire"}
          title={p.etat === "a-terre" ? "Relever" : "À terre"}
          onClick={() => modifierPion(p.id, { etat: p.etat === "a-terre" ? "normal" : "a-terre" }, repondre)}
        >
          {p.etat === "a-terre" ? "Relever" : "À terre"}
        </button>
        <button
          type="button"
          className="secondaire"
          title="Retirer ce personnage de la scène (il n'est pas dans ce lieu)"
          aria-label={`Retirer ${nom} de la scène`}
          onClick={() => socket.emit("mj:presenceJoueur", { sceneId, joueurId: p.joueurId!, present: false }, repondre)}
        >
          ✕
        </button>
      </span>
    );
  }

  return (
    <span className="actions-pion">
      {props.fiche && p.pnjId && (
        <button type="button" className="secondaire" title="Ouvrir sa fiche (ou clic sur le pion)" aria-label={`Fiche de ${nom}`} onClick={() => ouvrirFichePion(p.id)}>
          📜
        </button>
      )}
      {props.portrait && (
        <button
          type="button"
          className={extension === "portrait" ? "secondaire actif" : "secondaire"}
          title="Choisir l'image du pion"
          aria-label={`Image de ${nom}`}
          aria-expanded={extension === "portrait"}
          onClick={() => basculer("portrait")}
        >
          🖼️
        </button>
      )}
      {marqueurs}
      <button
        type="button"
        className={p.cache ? "secondaire actif" : "secondaire"}
        title={p.cache ? "Révéler aux joueurs" : "Cacher aux joueurs"}
        aria-label={p.cache ? `Révéler ${nom}` : `Cacher ${nom}`}
        onClick={() => modifierPion(p.id, { cache: !p.cache }, repondre)}
      >
        🙈
      </button>
      <button
        type="button"
        className={p.etat === "mort" ? "secondaire actif" : "secondaire"}
        title={p.etat === "mort" ? "Pas mort" : "Mort"}
        aria-label={p.etat === "mort" ? `${nom} : pas mort` : `${nom} : mort`}
        onClick={() => modifierPion(p.id, { etat: p.etat === "mort" ? "normal" : "mort" }, repondre)}
      >
        💀
      </button>
      <button
        type="button"
        className="secondaire"
        title="Retirer le pion de la scène"
        aria-label={`Retirer ${nom}`}
        onClick={() => socket.emit("mj:retirerPion", { id: p.id }, repondre)}
      >
        ✕
      </button>
    </span>
  );
}

/** Ce qui se déplie sous les boutons : la liste des marqueurs ou le choix du portrait. */
export function DetailActionsPion({ pion: p, extension, repondre }: { pion: Pion; extension: ExtensionPion; repondre: (r: Reponse) => void }) {
  const portraits = useEtat("portraits");
  const [envoi, setEnvoi] = useState(false);
  const choixFichier = useRef<HTMLInputElement>(null);

  if (extension === "marqueurs") {
    return (
      <div className="choix-marqueurs">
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
                onClick={() => modifierPion(p.id, { marqueurs: actif ? p.marqueurs.filter((x) => x !== m.id) : [...p.marqueurs, m.id] }, repondre)}
              >
                {m.icone} {m.nom}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (extension !== "portrait") return null;
  return (
    <div className="choix-image-pion">
      <p className="discret petit">Portrait de « {p.nom} » (les portraits sont à part de la bibliothèque des cartes) :</p>
      <div className="vignettes-pion defile">
        <button
          type="button"
          className={p.image === null ? "vignette-pion sans actif" : "vignette-pion sans"}
          title="Sans portrait (pastille de couleur)"
          onClick={() => modifierPion(p.id, { image: null }, repondre)}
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
            onClick={() => modifierPion(p.id, { image: i.id }, repondre)}
          >
            <img src={urlImage(i.id)} alt="" loading="lazy" />
          </button>
        ))}
        <button
          type="button"
          className="vignette-pion ajouter"
          title={`Ajouter un portrait (${FORMATS_IMAGE}, ${AVATAR_TAILLE_MAX / 1024 / 1024} Mo au plus)`}
          aria-label="Ajouter un portrait"
          disabled={envoi}
          onClick={() => choixFichier.current?.click()}
        >
          {envoi ? "…" : "＋"}
        </button>
      </div>
      <input
        ref={choixFichier}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        hidden
        onChange={async (e) => {
          const fichier = e.target.files?.[0];
          e.target.value = "";
          if (!fichier) return;
          setEnvoi(true);
          repondre(await deposerPortrait(p.id, fichier));
          setEnvoi(false);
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
    </div>
  );
}
