// Molette de souris et trackpad sur la carte et les illustrations.
// - Pincer à deux doigts (le navigateur l'envoie comme une molette avec Ctrl) : zoom, sensible.
// - Glisser à deux doigts sur un trackpad : déplace la vue.
// - Cran de molette de souris : zoom vers le pointeur.
// Un trackpad se reconnaît à ses petits pas (souvent fractionnaires) ou à un mouvement de côté ;
// un geste reconnu le reste tant qu'il continue (pas de bascule zoom / déplacement en plein geste).

export type GesteMolette = { type: "zoom"; facteur: number } | { type: "deplacer"; dx: number; dy: number };

/** Sensibilité du pincement (trackpad) et d'un cran de molette (souris). */
const SENSIBILITE_PINCE = 0.012;
const SENSIBILITE_MOLETTE = 0.0015;
/** Durée sans événement après laquelle un nouveau geste commence (ms). */
const FIN_DE_GESTE = 250;

let dernier = 0;
let trackpad = false;

function ressembleATrackpad(e: WheelEvent): boolean {
  if (e.deltaMode !== 0) return false; // lignes ou pages : molette de souris
  if (e.deltaX !== 0) return true;
  const y = Math.abs(e.deltaY);
  return !Number.isInteger(e.deltaY) || y < 16;
}

export function lireMolette(e: WheelEvent): GesteMolette {
  if (e.ctrlKey) return { type: "zoom", facteur: Math.exp(-e.deltaY * SENSIBILITE_PINCE) };
  const maintenant = performance.now();
  if (maintenant - dernier > FIN_DE_GESTE) trackpad = ressembleATrackpad(e);
  else if (!trackpad && ressembleATrackpad(e)) trackpad = true;
  dernier = maintenant;
  if (trackpad) return { type: "deplacer", dx: e.deltaX, dy: e.deltaY };
  return { type: "zoom", facteur: Math.exp(-e.deltaY * SENSIBILITE_MOLETTE) };
}
