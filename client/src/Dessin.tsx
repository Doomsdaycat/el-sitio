// Dessin à main levée sur les scènes : barre d'options du crayon (commune à la carte et à
// l'illustration) et traits de l'illustration (SVG posé sur l'image). Sur la carte immersive,
// les traits sont dessinés par Konva (CarteDessins.tsx : TraitsCarte).
// Le serveur décide : un trait n'apparaît pour de bon que lorsqu'il revient dans la scène.

import { useState } from "react";
import { COULEURS_DESSIN, EPAISSEURS_DESSIN, peutModifierTrait, type TraitDessin } from "../../shared/dessin.ts";
import type { Reponse } from "../../shared/messages.ts";
import { BoutonConfirmer } from "./BoutonConfirmer.tsx";
import { socket } from "./connexion.ts";

/** Ce que fait le crayon : tracer, déplacer un trait, ou effacer un trait (gomme). */
export type ModeDessin = "tracer" | "deplacer" | "gomme";

export interface ReglagesDessin {
  mode: ModeDessin;
  couleur: string;
  epaisseur: (typeof EPAISSEURS_DESSIN)[number]["id"];
}

/** Réglages du crayon, gardés tant qu'on reste sur la page. */
export function useReglagesDessin() {
  return useState<ReglagesDessin>({ mode: "tracer", couleur: COULEURS_DESSIN[0].id, epaisseur: "moyen" });
}

/** Épaisseur d'un nouveau trait, en pixels de l'image. */
export function epaisseurTrait(r: ReglagesDessin, largeurImage: number, hauteurImage: number): number {
  const part = EPAISSEURS_DESSIN.find((e) => e.id === r.epaisseur)?.part ?? EPAISSEURS_DESSIN[1].part;
  return Math.max(1, part * Math.max(largeurImage, hauteurImage));
}

/**
 * Ajoute un point au trait en cours s'il est assez loin du précédent (distance en pixels de
 * l'image) : trait lisse, sans milliers de points.
 */
export function ajouterPoint(points: number[], x: number, y: number, distanceMin: number): number[] {
  const n = points.length;
  if (n >= 2 && Math.hypot(points[n - 2] - x, points[n - 1] - y) < distanceMin) return points;
  return [...points, Math.round(x * 10) / 10, Math.round(y * 10) / 10];
}

/** Envoie un trait terminé. Un simple clic devient un point (deux fois le même point). */
export function envoyerTrait(sceneId: string, r: ReglagesDessin, epaisseur: number, points: number[], fin: (r: Reponse) => void) {
  const complet = points.length === 2 ? [...points, points[0], points[1]] : points;
  socket.emit("dessin:ajouter", { sceneId, trait: { couleur: r.couleur, epaisseur, points: complet } }, fin);
}

export function effacerTrait(sceneId: string, id: string, fin: (r: Reponse) => void) {
  socket.emit("dessin:effacer", { sceneId, id }, fin);
}

export function deplacerTrait(sceneId: string, id: string, dx: number, dy: number, fin: (r: Reponse) => void) {
  socket.emit("dessin:deplacer", { sceneId, id, dx, dy }, fin);
}

export function annulerTrait(sceneId: string, fin: (r: Reponse) => void) {
  socket.emit("dessin:annuler", { sceneId }, fin);
}

/** Ligne 3 de la barre de la scène : couleur, épaisseur, mode, annuler, tout effacer (MJ). */
export function BarreDessin(props: {
  sceneId: string;
  estMj: boolean;
  moiId: number;
  traits: TraitDessin[];
  reglages: ReglagesDessin;
  surReglages: (r: ReglagesDessin) => void;
  surErreur: (e: string | null) => void;
}) {
  const { reglages: r, surReglages } = props;
  const repondre = (x: Reponse) => props.surErreur(x.ok ? null : x.erreur);
  const mesTraits = props.traits.some((t) => t.auteurId === props.moiId);
  return (
    <div className="barre barre-options barre-dessin">
      <span className="nom-options">Dessin :</span>
      <span className="groupe-outils" role="group" aria-label="Ce que fait le crayon">
        {(
          [
            ["tracer", "✏️ Tracer", "Dessiner à main levée"],
            ["deplacer", "✋ Déplacer un trait", "Glisser un trait (les tiens ; le MJ : tous)"],
            ["gomme", "🧽 Gomme", "Cliquer sur un trait pour l'effacer (les tiens ; le MJ : tous)"],
          ] as const
        ).map(([id, nom, aide]) => (
          <button
            key={id}
            type="button"
            title={aide}
            className={r.mode === id ? "outil actif" : "outil secondaire"}
            onClick={() => surReglages({ ...r, mode: id })}
          >
            {nom}
          </button>
        ))}
      </span>
      <span className="choix-couleurs" role="group" aria-label="Couleur">
        {COULEURS_DESSIN.map((c) => (
          <button
            key={c.id}
            type="button"
            className={r.couleur === c.id ? "couleur-dessin actif" : "couleur-dessin"}
            style={{ background: c.id }}
            title={c.nom}
            aria-label={`Couleur ${c.nom}`}
            aria-pressed={r.couleur === c.id}
            onClick={() => surReglages({ ...r, couleur: c.id, mode: "tracer" })}
          />
        ))}
      </span>
      <span className="groupe-outils" role="group" aria-label="Épaisseur">
        {EPAISSEURS_DESSIN.map((e, i) => (
          <button
            key={e.id}
            type="button"
            title={`Trait ${e.nom.toLowerCase()}`}
            aria-label={`Trait ${e.nom.toLowerCase()}`}
            className={r.epaisseur === e.id ? "outil actif epaisseur-dessin" : "outil secondaire epaisseur-dessin"}
            onClick={() => surReglages({ ...r, epaisseur: e.id, mode: "tracer" })}
          >
            <span style={{ height: 2 + i * 3, background: r.couleur }} />
          </button>
        ))}
      </span>
      {/* Toujours affichés (grisés s'il n'y a rien à effacer) : le bandeau garde sa taille. */}
      <span className="actions-dessin">
        <button
          type="button"
          className="secondaire"
          disabled={!mesTraits}
          title="Effacer mon dernier trait (Ctrl + Z, souris sur la scène)"
          onClick={() => annulerTrait(props.sceneId, repondre)}
        >
          ↶ Annuler
        </button>
        {props.estMj && (
          <BoutonConfirmer
            variante="secondaire"
            desactive={props.traits.length === 0}
            confirmation="Confirmer : tout effacer"
            aide="Effacer tous les dessins de cette scène"
            surConfirmer={() => socket.emit("mj:dessin:toutEffacer", { sceneId: props.sceneId }, repondre)}
          >
            Tout effacer
          </BoutonConfirmer>
        )}
      </span>
    </div>
  );
}

/** Chemin SVG d'un trait (points en pixels de l'image). */
function cheminSvg(points: number[]): string {
  let d = `M${points[0]} ${points[1]}`;
  for (let i = 2; i < points.length; i += 2) d += `L${points[i]} ${points[i + 1]}`;
  return d;
}

/**
 * Traits d'une illustration, en SVG posé exactement sur l'image (repère : pixels de l'image).
 * En mode Déplacer ou Gomme, les traits qu'on peut modifier réagissent à la souris.
 */
export function TraitsIllustration(props: {
  traits: TraitDessin[];
  enCours: { points: number[]; couleur: string; epaisseur: number } | null;
  largeur: number;
  hauteur: number;
  rect: { left: number; top: number; width: number; height: number };
  mode: ModeDessin | null;
  moi: { id: number; role: "mj" | "joueur" };
  /** Décalage du trait qu'on glisse, en pixels de l'image. */
  glisse: { id: string; dx: number; dy: number } | null;
  surTraitPresse: (t: TraitDessin, e: React.PointerEvent) => void;
}) {
  const actifs = props.mode === "deplacer" || props.mode === "gomme";
  return (
    <svg
      className={actifs ? "calque-dessin actif" : "calque-dessin"}
      viewBox={`0 0 ${props.largeur} ${props.hauteur}`}
      preserveAspectRatio="none"
      style={{ left: props.rect.left, top: props.rect.top, width: props.rect.width, height: props.rect.height }}
    >
      {props.traits.map((t) => {
        const modifiable = actifs && peutModifierTrait(t, props.moi);
        const g = props.glisse?.id === t.id ? props.glisse : null;
        return (
          <path
            key={t.id}
            d={cheminSvg(t.points)}
            stroke={t.couleur}
            strokeWidth={t.epaisseur}
            transform={g ? `translate(${g.dx} ${g.dy})` : undefined}
            className={modifiable ? `trait-dessin ${props.mode}` : "trait-dessin"}
            onPointerDown={modifiable ? (e) => props.surTraitPresse(t, e) : undefined}
          />
        );
      })}
      {props.enCours && props.enCours.points.length >= 2 && (
        <path
          d={cheminSvg(props.enCours.points.length === 2 ? [...props.enCours.points, ...props.enCours.points] : props.enCours.points)}
          stroke={props.enCours.couleur}
          strokeWidth={props.enCours.epaisseur}
          className="trait-dessin"
        />
      )}
    </svg>
  );
}
