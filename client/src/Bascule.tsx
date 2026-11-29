// Bouton bascule : remplace les cases à cocher dans tout l'outil (docs/design-system/composants.md).
// Éteint : contour gris. Allumé : contour et texte accent (ou rouge pour un malus), fond teinté,
// coche « ✓ » devant le texte. Lu comme un bouton enfoncé ou non par les lecteurs d'écran.

import type { ReactNode } from "react";

export function Bascule(props: {
  actif: boolean;
  surChangement: (actif: boolean) => void;
  children: ReactNode;
  /** Explication au survol (les boutons restent courts). */
  aide?: string;
  /** « danger » : allumé en rouge (états de la fiche, malus). */
  ton?: "accent" | "danger";
  desactive?: boolean;
  petit?: boolean;
}) {
  const { actif, surChangement, children, aide, ton = "accent", desactive = false, petit = false } = props;
  const classes = ["bascule", ton];
  if (actif) classes.push("allume");
  if (petit) classes.push("petit");
  return (
    <button
      type="button"
      className={classes.join(" ")}
      aria-pressed={actif}
      title={aide}
      disabled={desactive}
      onClick={() => surChangement(!actif)}
    >
      {children}
    </button>
  );
}
