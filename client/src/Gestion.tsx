// Panneau Gestion du MJ : glisse par-dessus la droite de l'écran, la table reste visible.
// Onglets : invitations des joueurs, scènes de la partie, images (bibliothèque commune),
// tables aléatoires (communes), mes parties, export et import. Son ouverture et son onglet sont dans etat.ts (on peut l'ouvrir
// depuis ailleurs, par exemple le menu des scènes).

import { useEffect, useRef } from "react";
import { choisirOngletGestion, fermerGestion, ouvrirGestion, proposerScene, useEtat, type OngletGestion } from "./etat.ts";
import { Export } from "./Export.tsx";
import { Invitations } from "./Invitations.tsx";
import { Parties } from "./Parties.tsx";
import { Bibliotheque } from "./Bibliotheque.tsx";
import { GestionScenes } from "./GestionScenes.tsx";
import { GestionTables } from "./GestionTables.tsx";

const ONGLETS: { id: OngletGestion; libelle: string }[] = [
  { id: "invitations", libelle: "Invitations" },
  { id: "scenes", libelle: "Scènes" },
  { id: "images", libelle: "Images" },
  { id: "tables", libelle: "Tables" },
  { id: "parties", libelle: "Mes parties" },
  { id: "export", libelle: "Export et import" },
];

export function Gestion() {
  const onglet = useEtat("ongletGestion");

  const panneau = useRef<HTMLElement>(null);

  // Échap, ou un clic en dehors du panneau, le ferme. Le bouton ⚙️ de la barre du haut est
  // laissé de côté : il ouvre et ferme le panneau lui-même.
  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => {
      if (e.key === "Escape") fermerGestion();
    };
    const surClic = (e: PointerEvent) => {
      const cible = e.target as Element | null;
      if (!cible || panneau.current?.contains(cible) || cible.closest(".bouton-gestion")) return;
      fermerGestion();
    };
    window.addEventListener("keydown", surTouche);
    document.addEventListener("pointerdown", surClic, true);
    return () => {
      window.removeEventListener("keydown", surTouche);
      document.removeEventListener("pointerdown", surClic, true);
    };
  }, []);

  return (
    <aside className="gestion" aria-label="Gestion" ref={panneau}>
      <div className="gestion-entete">
        <h2>Gestion</h2>
        <button type="button" className="secondaire fermer-gestion" aria-label="Fermer la gestion" onClick={fermerGestion}>
          ✕
        </button>
      </div>
      <div className="onglets onglets-gestion" role="tablist">
        {ONGLETS.map((o) => (
          <button
            key={o.id}
            type="button"
            role="tab"
            aria-selected={onglet === o.id}
            className={onglet === o.id ? "onglet actif" : "onglet"}
            onClick={() => choisirOngletGestion(o.id)}
          >
            {o.libelle}
          </button>
        ))}
      </div>
      <div className="gestion-contenu">
        {onglet === "invitations" && <Invitations />}
        {onglet === "scenes" && <GestionScenes />}
        {onglet === "images" && (
          <Bibliotheque
            surNouvelleScene={(b) => {
              // Le formulaire « Nouvelle scène » est dans l'onglet Scènes : on y passe, prérempli.
              proposerScene(b);
              ouvrirGestion("scenes");
            }}
          />
        )}
        {onglet === "tables" && <GestionTables />}
        {onglet === "parties" && <Parties />}
        {onglet === "export" && <Export />}
      </div>
    </aside>
  );
}
