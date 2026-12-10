// Bouton d'attaque avec ses attaques spéciales (fiche de personnage et fiche de PNJ) : le bouton
// lance une attaque ordinaire, la petite flèche à côté ouvre la liste des attaques spéciales
// possibles avec cette arme (renverser, désarmer, agripper, point faible). Et les deux réglages
// du prochain jet d'attaque : cible à terre, attaque surprise (shared/manoeuvres.ts).

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { effetDeLArme, manoeuvre, SUPPLEMENT_A_TERRE, type IdManoeuvre } from "../../shared/manoeuvres.ts";
import { Bascule } from "./Bascule.tsx";
import { changerReglages, useEtat } from "./etat.ts";

export function BoutonAttaque(props: {
  children: ReactNode;
  titre: string;
  possibles: IdManoeuvre[];
  /** Traits de l'arme : le menu dit ce qu'ils changent (faveur du renversement…). */
  traits?: string | null;
  surAttaque: (manoeuvre: IdManoeuvre | null) => void;
  /** Précision affichée après une attaque du menu, à la place de celle des traits (« 14 m » pour Lancer). */
  precisions?: Partial<Record<IdManoeuvre, string>>;
  /** Grisé (arme lancée…) : le titre dit pourquoi. */
  desactive?: boolean;
}) {
  // Le menu est posé sur la page (portail, position fixe) : jamais coupé par une zone qui défile.
  // Il s'ouvre sous la flèche, ou au-dessus s'il manque de place en bas.
  const [position, setPosition] = useState<CSSProperties | null>(null);
  const ouvert = position !== null;
  const setOuvert = (o: boolean) => setPosition(o ? placer() : null);
  const zone = useRef<HTMLSpanElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  function placer(): CSSProperties | null {
    const r = zone.current?.getBoundingClientRect();
    if (!r) return null;
    const right = window.innerWidth - r.right;
    return r.bottom + 200 > window.innerHeight ? { position: "fixed", right, bottom: window.innerHeight - r.top + 4 } : { position: "fixed", right, top: r.bottom + 4 };
  }

  useEffect(() => {
    if (!ouvert) return;
    const dehors = (e: PointerEvent) => {
      if (!zone.current?.contains(e.target as Node) && !menu.current?.contains(e.target as Node)) setPosition(null);
    };
    const touche = (e: KeyboardEvent) => e.key === "Escape" && setPosition(null);
    const fermer = () => setPosition(null);
    document.addEventListener("pointerdown", dehors);
    document.addEventListener("keydown", touche);
    window.addEventListener("scroll", fermer, true);
    window.addEventListener("resize", fermer);
    return () => {
      document.removeEventListener("pointerdown", dehors);
      document.removeEventListener("keydown", touche);
      window.removeEventListener("scroll", fermer, true);
      window.removeEventListener("resize", fermer);
    };
  }, [ouvert]);

  if (props.possibles.length === 0) {
    return (
      <button type="button" className="secondaire" title={props.titre} onClick={() => props.surAttaque(null)}>
        {props.children}
      </button>
    );
  }
  return (
    <span className="bouton-attaque" ref={zone}>
      <button type="button" className="secondaire attaque-simple" title={props.titre} disabled={props.desactive} onClick={() => props.surAttaque(null)}>
        {props.children}
      </button>
      <button
        type="button"
        className={ouvert ? "secondaire attaque-speciale actif" : "secondaire attaque-speciale"}
        title="Attaques spéciales : renverser, désarmer, agripper…"
        aria-label="Attaques spéciales"
        aria-haspopup="menu"
        aria-expanded={ouvert}
        disabled={props.desactive}
        onClick={() => setOuvert(!ouvert)}
      >
        ▾
      </button>
      {position &&
        createPortal(
        <div ref={menu} className="menu-medaillon menu-attaque" style={position} role="menu" aria-label="Attaques spéciales">
          {props.possibles.map((id) => {
            const m = manoeuvre(id)!;
            return (
              <button
                key={id}
                type="button"
                role="menuitem"
                title={m.aide}
                onClick={() => {
                  setOuvert(false);
                  props.surAttaque(id);
                }}
              >
                {m.icone} {m.nom}
                {(props.precisions?.[id] ?? effetDeLArme(id, props.traits)) && (
                  <span className="discret petit"> · {props.precisions?.[id] ?? effetDeLArme(id, props.traits)}</span>
                )}
              </button>
            );
          })}
        </div>,
          document.body,
        )}
    </span>
  );
}

/**
 * Réglages du prochain jet d'attaque : cible à terre, attaque surprise (remis à zéro après le jet).
 * La cible est l'adversaire attaqué, jamais le personnage ou le PNJ de la fiche : « Ma cible » sur
 * une fiche de personnage, « Sa cible » sur une fiche de PNJ.
 */
export function SituationAttaque({ pnj = false }: { pnj?: boolean }) {
  const { cibleATerre, surprise } = useEtat("reglages");
  return (
    <span className="situation-attaque">
      <Bascule
        petit
        actif={cibleATerre}
        aide={`L'adversaire attaqué est à terre (et l'attaquant debout) : une faveur, et +${SUPPLEMENT_A_TERRE} aux dégâts`}
        surChangement={(a) => changerReglages({ cibleATerre: a })}
      >
        🎯 {pnj ? "Sa" : "Ma"} cible est à terre
      </Bascule>
      <Bascule
        petit
        actif={surprise}
        aide="Attaque surprise : une faveur, la cible ne peut ni parer ni esquiver ; un dé de dégâts de plus avec une arme discrète"
        surChangement={(a) => changerReglages({ surprise: a })}
      >
        🥷 Surprise
      </Bascule>
    </span>
  );
}
