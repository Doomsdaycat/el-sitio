// Flèche de dépliage du design system (composants.md, « Dépliants »), à la manière de Notion :
// chevron fin tourné vers la droite quand c'est fermé, vers le bas quand c'est ouvert (rotation
// animée). Normal : dans un petit carré qui s'éclaire au survol de sa ligne (listes, blocs).
// « petit » : sans carré, à la suite d'un texte (liens « Options », « Lire tout »). « menu » :
// toujours vers le bas (bouton qui ouvre une liste). Dans un <details>, l'ouverture suit [open].

export function Chevron({ ouvert = false, petit = false, menu = false }: { ouvert?: boolean; petit?: boolean; menu?: boolean }) {
  const classes = ["chevron-depliant", petit && "petit", (ouvert || menu) && "ouvert"].filter(Boolean).join(" ");
  const taille = petit ? 12 : 14;
  return (
    <span className={classes} aria-hidden="true">
      <svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M9 6l6 6-6 6" />
      </svg>
    </span>
  );
}
