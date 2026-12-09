// MJ : panneau « Réglages de la scène », à la place de la scène quand il est ouvert. Il réunit
// tout ce qui règle une scène : nom, type, image et suppression (bloc « Scène »), puis les blocs
// propres au type de scène (personnages, pions, brouillard), tous visibles, en colonnes.

import { useEffect, useState, type ReactNode } from "react";
import { BoutonConfirmer } from "./BoutonConfirmer.tsx";
import type { Reponse } from "../../shared/messages.ts";
import { SCENE_NOM_MAX, TYPES_SCENE, type Scene, type TypeScene } from "../../shared/scenes.ts";
import { socket } from "./connexion.ts";
import { ouvrirReglages, useEtat } from "./etat.ts";

/** Un bloc du panneau : une carte avec son titre (tous les blocs sont visibles, sur plusieurs colonnes). */
export function BlocReglages({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section className="bloc-panneau">
      <h4 className="titre-bloc">{titre}</h4>
      <div className="bloc-panneau-contenu">{children}</div>
    </section>
  );
}

/** Nom, type, image de la scène, et sa suppression. */
function BlocScene({ scene }: { scene: Scene }) {
  const images = useEtat("images") ?? [];
  const [nom, setNom] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const repondre = (r: Reponse) => setErreur(r.ok ? null : r.erreur);
  const modifier = (changement: { nom?: string; type?: TypeScene; imageId?: string }) =>
    socket.emit("mj:modifierScene", { id: scene.id, ...changement }, repondre);

  return (
    <BlocReglages titre="Scène">
      <label className="champ-panneau">
        <span>Nom</span>
        <input
          maxLength={SCENE_NOM_MAX}
          value={nom ?? scene.nom}
          onFocus={() => setNom(scene.nom)}
          onChange={(e) => setNom(e.target.value)}
          onBlur={() => {
            if (nom !== null && nom.trim() !== "" && nom !== scene.nom) modifier({ nom });
            setNom(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
        />
      </label>
      <label className="champ-panneau">
        <span>Type</span>
        <select value={scene.type} onChange={(e) => modifier({ type: e.target.value as TypeScene })}>
          {TYPES_SCENE.map((t) => (
            <option key={t.id} value={t.id}>
              {t.nom}
            </option>
          ))}
        </select>
      </label>
      <p className="discret petit">{TYPES_SCENE.find((t) => t.id === scene.type)?.aide}</p>
      <label className="champ-panneau">
        <span>Image</span>
        <select value={scene.image.id} onChange={(e) => modifier({ imageId: e.target.value })}>
          {images.map((i) => (
            <option key={i.id} value={i.id}>
              {i.nom}
            </option>
          ))}
        </select>
      </label>
      <BoutonConfirmer
        variante="lien" classe="supprimer-scene"
        confirmation="Confirmer : supprimer la scène"
        surConfirmer={() => {
          socket.emit("mj:supprimerScene", { id: scene.id }, repondre);
        }}
      >
        Supprimer la scène
      </BoutonConfirmer>
      {erreur && <p className="erreur">{erreur}</p>}
    </BlocReglages>
  );
}

/**
 * Panneau des réglages : il prend toute la place de la scène (la carte ne sert qu'à la grille,
 * réglée avec l'outil « 📐 Grille »). `avant` passe avant le bloc « Scène » (personnages et PNJ
 * d'une scène immersive). Échap ou ✕ : retour à la scène.
 */
export function PanneauReglages({ scene, avant, children }: { scene: Scene; avant?: ReactNode; children?: ReactNode }) {
  const gestionOuverte = useEtat("gestionOuverte");
  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || gestionOuverte) return;
      const cible = e.target as HTMLElement | null;
      if (cible && (cible.tagName === "INPUT" || cible.tagName === "TEXTAREA" || cible.tagName === "SELECT" || cible.isContentEditable)) return;
      ouvrirReglages(false);
    };
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, [gestionOuverte]);
  return (
    <aside className="panneau-reglages plein defile" aria-label="Réglages de la scène">
      <div className="panneau-reglages-entete">
        <h3>Réglages de la scène</h3>
        <span className="discret petit">Toi seul vois ces réglages.</span>
        <button
          type="button"
          className="secondaire fermer-reglages"
          aria-label="Fermer les réglages"
          title="Revenir à la scène (Échap)"
          onClick={() => ouvrirReglages(false)}
        >
          ✕
        </button>
      </div>
      <div className="blocs-reglages">
        {avant}
        <BlocScene scene={scene} />
        {children}
      </div>
    </aside>
  );
}

/** Bouton « Réglages » de la barre de la scène (MJ). */
export function BoutonReglages() {
  const ouverts = useEtat("reglagesOuverts");
  return (
    <button
      type="button"
      className={ouverts ? "bouton-reglages secondaire actif" : "bouton-reglages secondaire"}
      aria-expanded={ouverts}
      aria-label="Réglages de la scène"
      title="Réglages de la scène : nom, type, image, personnages, pions, brouillard"
      onClick={() => ouvrirReglages(!ouverts)}
    >
      ⚙️
    </button>
  );
}
