// Gestion : grande fenêtre au centre de l'écran (façon réglages de Notion), menu des
// rubriques à gauche, contenu à droite. Échap, ✕ ou un clic sur le fond la ferme.
// Un joueur n'y trouve que ses personnages. Onglets du MJ : personnages, invitations des joueurs, scènes de la partie, images (bibliothèque commune),
// tables aléatoires, objets, armes et PNJ (communs), mes parties, export et import. Son ouverture et son onglet sont dans etat.ts (on peut l'ouvrir
// depuis ailleurs, par exemple le menu des scènes).

import { useEffect, useRef } from "react";
import { choisirOngletGestion, fermerGestion, ouvrirGestion, proposerScene, useEtat, type OngletGestion } from "./etat.ts";
import { Export } from "./Export.tsx";
import { Invitations } from "./Invitations.tsx";
import { Parties } from "./Parties.tsx";
import { Bibliotheque } from "./Bibliotheque.tsx";
import { GestionScenes } from "./GestionScenes.tsx";
import { GestionTables } from "./GestionTables.tsx";
import { GestionObjets } from "./GestionObjets.tsx";
import { GestionCartes } from "./GestionCartes.tsx";
import { GestionSorts } from "./GestionSorts.tsx";
import { GestionPersonnages } from "./GestionPersonnages.tsx";
import { GestionPnj } from "./GestionPnj.tsx";

/** Rubriques en deux groupes : ce qui touche la partie, puis la bibliothèque commune à toutes les parties. */
const RANGEES: { titre: string; onglets: { id: OngletGestion; icone: string; libelle: string }[] }[] = [
  {
    titre: "Cette partie",
    onglets: [
      { id: "personnages", icone: "🎭", libelle: "Personnages" },
      { id: "invitations", icone: "🎟️", libelle: "Invitations" },
      { id: "scenes", icone: "🗺️", libelle: "Scènes" },
      { id: "parties", icone: "📚", libelle: "Mes parties" },
      { id: "export", icone: "📦", libelle: "Export" },
    ],
  },
  {
    titre: "Bibliothèque",
    onglets: [
      { id: "images", icone: "🖼️", libelle: "Images" },
      { id: "tables", icone: "🎲", libelle: "Tables" },
      { id: "cartes", icone: "🃏", libelle: "Cartes" },
      { id: "objets", icone: "🎒", libelle: "Objets" },
      { id: "sorts", icone: "✨", libelle: "Sorts" },
      { id: "pnj", icone: "👹", libelle: "PNJ" },
    ],
  },
];

/** Un joueur n'a que ses personnages. */
const RANGEES_JOUEUR: typeof RANGEES = [{ titre: "Cette partie", onglets: [{ id: "personnages", icone: "🎭", libelle: "Mes personnages" }] }];

export function Gestion({ estMj, moiId }: { estMj: boolean; moiId: number }) {
  const choisi = useEtat("ongletGestion");
  const onglet: OngletGestion = estMj ? choisi : "personnages";
  const rangees = estMj ? RANGEES : RANGEES_JOUEUR;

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

  const courant = rangees.flatMap((r) => r.onglets).find((o) => o.id === onglet);

  return (
    <div className="fond-gestion">
      <section className="gestion" role="dialog" aria-modal="true" aria-label="Gestion" ref={panneau}>
        <nav className="menu-gestion defile" role="tablist" aria-orientation="vertical">
          <h2 className="titre-menu-gestion">Gestion</h2>
          {rangees.map((r) => (
            <div key={r.titre} className="groupe-gestion">
              <span className="titre-groupe-gestion">{r.titre}</span>
              {r.onglets.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  role="tab"
                  aria-selected={onglet === o.id}
                  className={onglet === o.id ? "entree-gestion actif" : "entree-gestion"}
                  onClick={() => choisirOngletGestion(o.id)}
                >
                  <span className="icone-entree" aria-hidden="true">
                    {o.icone}
                  </span>
                  {o.libelle}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <button type="button" className="secondaire fermer-gestion" aria-label="Fermer la gestion" onClick={fermerGestion}>
          ✕
        </button>
        <div className="page-gestion defile">
          <h3 className="gestion-entete">{courant?.libelle}</h3>
      <div className="gestion-contenu">
        {onglet === "personnages" && <GestionPersonnages estMj={estMj} moiId={moiId} />}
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
        {onglet === "cartes" && <GestionCartes />}
        {onglet === "objets" && <GestionObjets />}
        {onglet === "sorts" && <GestionSorts />}
        {onglet === "pnj" && <GestionPnj />}
        {onglet === "parties" && <Parties />}
        {onglet === "export" && <Export />}
          </div>
        </div>
      </section>
    </div>
  );
}
