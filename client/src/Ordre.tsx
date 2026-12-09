// Réordonner une liste (scènes, armes, protections…) : poignée ⋮⋮ à glisser et flèches ↑ ↓.
// La liste ne change qu'une fois le serveur d'accord : `deplacer` envoie le nouvel ordre complet.
// Design system : rubrique « Listes réordonnables » de docs/design-system/composants.md.

import { useState, type DragEvent } from "react";

/** Ce qu'il faut à une ligne : ses classes, ses gestionnaires de dépôt et ses commandes. */
export interface OrdreLigne {
  /** « glissee », « survolee-dessus » ou « survolee-dessous » (à ajouter à la ligne). */
  classes: string[];
  surDragOver: (e: DragEvent) => void;
  surDrop: (e: DragEvent) => void;
  commandes: { rang: number; total: number; nom: string; deplacer: (versRang: number) => void; surDebutGlisse: () => void; surFinGlisse: () => void };
}

/**
 * Glisser-déposer et flèches pour une liste d'éléments à identifiant. `envoyer` reçoit tous les
 * identifiants dans le nouvel ordre.
 */
export function useOrdre<T extends { id: string }>(liste: T[], envoyer: (ids: string[]) => void) {
  const [glisseeId, setGlisseeId] = useState<string | null>(null);
  const [survoleeId, setSurvoleeId] = useState<string | null>(null);

  function deplacer(id: string, versRang: number) {
    const ids = liste.map((x) => x.id).filter((x) => x !== id);
    ids.splice(Math.max(0, Math.min(versRang, ids.length)), 0, id);
    envoyer(ids);
  }
  function finir() {
    setGlisseeId(null);
    setSurvoleeId(null);
  }

  return (element: T, nom: string): OrdreLigne => {
    const rang = liste.findIndex((x) => x.id === element.id);
    const classes: string[] = [];
    if (glisseeId === element.id) classes.push("glissee");
    else if (glisseeId && survoleeId === element.id) {
      // La ligne glissée viendra au-dessus, ou en dessous si elle descend.
      classes.push(liste.findIndex((x) => x.id === glisseeId) < rang ? "survolee-dessous" : "survolee-dessus");
    }
    return {
      classes,
      surDragOver: (e) => {
        if (!glisseeId) return;
        e.preventDefault();
        setSurvoleeId(element.id);
      },
      surDrop: (e) => {
        e.preventDefault();
        // Déposée sur une autre ligne : elle prend sa place.
        if (glisseeId && glisseeId !== element.id) deplacer(glisseeId, rang);
        finir();
      },
      commandes: {
        rang,
        total: liste.length,
        nom,
        deplacer: (versRang) => deplacer(element.id, versRang),
        surDebutGlisse: () => setGlisseeId(element.id),
        surFinGlisse: finir,
      },
    };
  };
}

/**
 * Poignée à glisser et flèches ↑ ↓, en colonne à gauche de la ligne. `fleches={false}` : la
 * poignée seule, là où la ligne est basse (fiche).
 */
export function CommandesOrdre({ commandes: c, fleches = true }: { commandes: OrdreLigne["commandes"]; fleches?: boolean }) {
  return (
    <div className="ordre-scene">
      <span
        className="poignee"
        draggable
        title={`Glisser pour déplacer « ${c.nom} »`}
        aria-hidden="true"
        onDragStart={(e) => {
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", c.nom);
          c.surDebutGlisse();
        }}
        onDragEnd={c.surFinGlisse}
      >
        ⋮⋮
      </span>
      {fleches && (
        <>
          <button type="button" className="fleche" aria-label={`Monter « ${c.nom} »`} disabled={c.rang === 0} onClick={() => c.deplacer(c.rang - 1)}>
            ↑
          </button>
          <button
            type="button"
            className="fleche"
            aria-label={`Descendre « ${c.nom} »`}
            disabled={c.rang === c.total - 1}
            onClick={() => c.deplacer(c.rang + 1)}
          >
            ↓
          </button>
        </>
      )}
    </div>
  );
}
