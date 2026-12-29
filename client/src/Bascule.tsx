// Bouton bascule : remplace les cases à cocher dans tout l'outil (docs/design-system/composants.md).
// Éteint : contour gris. Allumé : contour et texte accent (ou rouge pour un malus), fond teinté,
// coche « ✓ » devant le texte. Lu comme un bouton enfoncé ou non par les lecteurs d'écran.

import type { ReactNode } from "react";
import { Infobulle } from "./Infobulle.tsx";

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

/**
 * Bascule en icône seule, quand la place manque (lignes d'armes, de protections, de sorts) :
 * l'icône dit l'état, le texte est dans l'infobulle. Éteinte : icône grisée ; allumée : contour
 * et fond accent, comme une bascule.
 */
export function BasculeIcone(props: {
  actif: boolean;
  surChangement: (actif: boolean) => void;
  /** Icône affichée, la même allumée ou éteinte (grisée) : 🗡️ en main, ✨ préparé… */
  icone: ReactNode;
  /** Nom de l'état, en gras dans la bulle et lu par les lecteurs d'écran. */
  libelle: string;
  /** Explication sous le nom, dans la bulle (ce que fait le clic). */
  aide?: string;
  desactive?: boolean;
}) {
  const { actif, surChangement, icone, libelle, aide, desactive = false } = props;
  return (
    <Infobulle
      sansFocus
      libelle={libelle}
      className="porte-bascule-icone"
      bulle={
        <>
          <strong>{libelle}</strong>
          {aide && <span>{aide}</span>}
        </>
      }
    >
      <button
        type="button"
        className={actif ? "bascule-icone allume" : "bascule-icone"}
        aria-pressed={actif}
        aria-label={aide ? `${libelle} : ${aide}` : libelle}
        disabled={desactive}
        onClick={() => surChangement(!actif)}
      >
        {icone}
      </button>
    </Infobulle>
  );
}
