// Contenu d'un coffre (MJ) : une carte de trésor au hasard, une carte choisie, un objet ou une arme
// de la bibliothèque (Gestion › Objets), ou un texte écrit.
// Sert dans la barre de l'outil Objets (avant de poser) et dans le menu d'un coffre déjà posé.

import { useEffect, useMemo, useState } from "react";
import { CATEGORIES_ARTICLES, cleCoffre, refDeCoffre } from "../../shared/articles.ts";
import type { CarteJeu } from "../../shared/cartes.ts";
import { CONTENU_COFFRE_MAX } from "../../shared/objets.ts";
import { useEtat } from "./etat.ts";

export interface Contenu {
  /** Carte de trésor ou objet de la bibliothèque (« article:… », « arme:… »), ou null pour le hasard. */
  tresorId: string | null;
  /** Texte écrit : s'il n'est pas vide, il passe avant la carte. */
  contenu: string;
}

const ECRIT = "ecrit";

/** Nom d'une carte de trésor dans les menus : avec sa quantité de pièces (« Pièces d'or · 2D6×5 PO »). */
export const nomTresor = (c: Pick<CarteJeu, "titre" | "valeur">): string => (c.valeur ? `${c.titre} · ${c.valeur}` : c.titre);

export function ChoixContenuCoffre(props: {
  valeur: Contenu;
  surChangement: (c: Contenu) => void;
  /** Texte envoyé à chaque frappe (barre d'outils) ou seulement en quittant le champ (coffre posé). */
  aLaFin?: boolean;
  desactive?: boolean;
}) {
  const articles = useEtat("articles");
  const armes = useEtat("armes");
  const tresors = (useEtat("cartes") ?? []).filter((c) => c.genre === "tresor");
  const { valeur, surChangement, aLaFin = false, desactive = false } = props;
  // « Contenu écrit » reste choisi même tant que le texte est vide.
  const [ecrit, setEcrit] = useState(valeur.contenu !== "");
  const [texte, setTexte] = useState(valeur.contenu);
  useEffect(() => {
    setTexte(valeur.contenu);
    if (valeur.contenu !== "") setEcrit(true);
  }, [valeur.contenu]);
  const choix = ecrit ? ECRIT : (valeur.tresorId ?? "");
  return (
    <>
      <select
        value={choix}
        disabled={desactive}
        aria-label="Contenu du coffre"
        onChange={(e) => {
          const v = e.target.value;
          setEcrit(v === ECRIT);
          if (v === ECRIT) return;
          setTexte("");
          surChangement({ tresorId: v || null, contenu: "" });
        }}
      >
        <option value={ECRIT}>✏️ Contenu écrit…</option>
        <option value="">🎲 Trésor au hasard</option>
        {CATEGORIES_ARTICLES.map((c) => {
          const siens = articles.filter((a) => a.categorie === c.id);
          return siens.length === 0 ? null : (
            <optgroup key={c.id} label={c.pluriel}>
              {siens.map((a) => (
                <option key={a.id} value={cleCoffre({ genre: "article", id: a.id })}>
                  {c.icone} {a.nom}
                </option>
              ))}
            </optgroup>
          );
        })}
        {armes.length > 0 && (
          <optgroup label="Armes">
            {armes.map((a) => (
              <option key={a.id} value={cleCoffre({ genre: "arme", id: a.id })}>
                ⚔️ {a.nom}
              </option>
            ))}
          </optgroup>
        )}
        {tresors.length > 0 && (
          <optgroup label="Cartes de trésor">
            {tresors.map((c) => (
              <option key={c.id} value={c.id}>
                💰 {nomTresor(c)}
              </option>
            ))}
          </optgroup>
        )}
      </select>
      {ecrit && (
        <input
          className="contenu-coffre"
          value={texte}
          maxLength={CONTENU_COFFRE_MAX}
          placeholder="12 PO, une clé rouillée…"
          aria-label="Contenu écrit du coffre"
          disabled={desactive}
          onChange={(e) => {
            setTexte(e.target.value);
            if (!aLaFin) surChangement({ tresorId: null, contenu: e.target.value });
          }}
          onBlur={() => aLaFin && texte !== valeur.contenu && surChangement({ tresorId: null, contenu: texte })}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        />
      )}
    </>
  );
}

/** Nom de tout ce qu'un coffre peut contenir : objets, armes et cartes de trésor, avec leur icône. */
export function useTitresCoffre(): Map<string, string> {
  const articles = useEtat("articles");
  const armes = useEtat("armes");
  const cartes = useEtat("cartes");
  return useMemo(
    () =>
      new Map([
        ...articles.map((a): [string, string] => [cleCoffre({ genre: "article", id: a.id }), `${CATEGORIES_ARTICLES.find((c) => c.id === a.categorie)?.icone ?? "📦"} ${a.nom}`]),
        ...armes.map((a): [string, string] => [cleCoffre({ genre: "arme", id: a.id }), `⚔️ ${a.nom}`]),
        ...cartes.filter((c) => c.genre === "tresor").map((c): [string, string] => [c.id, `💰 ${nomTresor(c)}`]),
      ]),
    [articles, armes, cartes],
  );
}

/** Ce que contient un coffre, en une ligne (survol du MJ). */
export function resumeContenu(c: Contenu, titres: Map<string, string>): string {
  if (c.contenu.trim()) return `✏️ ${c.contenu.trim()}`;
  if (c.tresorId) return titres.get(c.tresorId) ?? (refDeCoffre(c.tresorId) ? "⚠️ Objet retiré de la bibliothèque : choisis un autre contenu" : "💰 carte disparue (tirée au hasard)");
  return "🎲 Un trésor au hasard";
}
