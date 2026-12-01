// Bouton d'une action à confirmer (supprimer, tout recouvrir, vider le journal…) : un premier clic
// le change en « Confirmer… » (rouge) pendant 4 secondes, un second clic lance l'action.

import { useEffect, useRef, useState, type ReactNode } from "react";

export function BoutonConfirmer(props: {
  children: ReactNode;
  /** Texte du bouton en attente de confirmation. */
  confirmation: string;
  surConfirmer: () => void;
  /** Apparence au repos : contour (« secondaire ») ou lien. */
  variante?: "secondaire" | "lien";
  /** Classes en plus (placement). */
  classe?: string;
  aide?: string;
  /** Bouton grisé (rien à faire pour l'instant). */
  desactive?: boolean;
}) {
  const { children, confirmation, surConfirmer, variante = "secondaire", classe, aide, desactive } = props;
  const [attente, setAttente] = useState(false);
  const minuterie = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(minuterie.current), []);

  return (
    <button
      type="button"
      className={[attente ? "danger" : variante, classe].filter(Boolean).join(" ")}
      title={aide}
      disabled={desactive}
      onClick={() => {
        window.clearTimeout(minuterie.current);
        if (!attente) {
          setAttente(true);
          minuterie.current = window.setTimeout(() => setAttente(false), 4000);
          return;
        }
        setAttente(false);
        surConfirmer();
      }}
    >
      {attente ? confirmation : children}
    </button>
  );
}
