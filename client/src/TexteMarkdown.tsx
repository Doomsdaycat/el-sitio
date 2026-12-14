// Texte long de la fiche (Portrait, Notes) lu en markdown : mis en forme en lecture, texte brut
// pendant qu'on l'écrit. Un clic sur le texte passe en écriture, quitter le champ revient à la
// lecture. Un simple retour à la ligne est gardé (remark-breaks) : les textes écrits avant le
// markdown, ligne par ligne, s'affichent comme avant. Aucun HTML n'est interprété (react-markdown l'ignore) et les images sont refusées :
// une fiche est visible de tous, rien ne doit y charger quoi que ce soit d'ailleurs.

import { useState, type MouseEvent } from "react";
import Markdown from "react-markdown";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";
import { ChampTexte } from "./Fiches.tsx";

/** Aide-mémoire au-dessus du texte : ce qu'on tape, puis ce que cela donne. */
const AIDE_MARKDOWN: [string, string][] = [
  ["# Titre", "titre"],
  ["## Titre", "sous-titre"],
  ["**mot**", "gras"],
  ["*mot*", "italique"],
  ["~~mot~~", "barré"],
  ["- ", "liste"],
  ["1. ", "liste numérotée"],
  ["> ", "citation"],
  ["[texte](https://…)", "lien"],
  ["---", "trait"],
];

export function TexteMarkdown(props: {
  label: string;
  valeur: string;
  max: number;
  hauteur: number;
  modifiable: boolean;
  placeholder?: string;
  surValider: (texte: string) => void;
}) {
  const { label, valeur, max, hauteur, modifiable, placeholder, surValider } = props;
  const [edition, setEdition] = useState(false);

  if (edition && modifiable) {
    return (
      <div
        className="texte-markdown-edition"
        onKeyDown={(e) => {
          // Échap : enregistre et revient à la lecture.
          if (e.key === "Escape" && e.target instanceof HTMLTextAreaElement) e.target.blur();
        }}
      >
        <ul className="aide-markdown" aria-label="Mise en forme">
          {AIDE_MARKDOWN.map(([syntaxe, effet]) => (
            <li key={effet}>
              <code>{syntaxe}</code> {effet}
            </li>
          ))}
        </ul>
        <ChampTexte
          label={label}
          valeur={valeur}
          max={max}
          multiligne
          hauteur={hauteur}
          placeholder={placeholder}
          autoFocus
          surQuitter={() => setEdition(false)}
          surValider={surValider}
        />
      </div>
    );
  }

  function ouvrir(e: MouseEvent<HTMLElement>) {
    // Un clic sur un lien l'ouvre, il ne passe pas en écriture ; une sélection de texte (pour le
    // copier) non plus.
    if (!modifiable || (e.target as HTMLElement).closest("a")) return;
    if (window.getSelection()?.toString()) return;
    setEdition(true);
  }

  return (
    // Une zone nommée (pas un bouton) : le lecteur d'écran lit le texte et ses liens ;
    // l'invitation à modifier passe par la description (title), Entrée ouvre l'écriture.
    <section
      className={`texte-markdown${modifiable ? " modifiable" : ""}`}
      style={{ minHeight: hauteur }}
      aria-label={label}
      tabIndex={modifiable ? 0 : undefined}
      title={modifiable ? "Cliquer (ou Entrée) pour modifier" : undefined}
      onClick={ouvrir}
      onKeyDown={(e) => {
        if (modifiable && e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          setEdition(true);
        }
      }}
    >
      {valeur.trim() ? (
        <Markdown
          remarkPlugins={[remarkGfm, remarkBreaks]}
          disallowedElements={["img"]}
          unwrapDisallowed
          components={{
            a: ({ node: _node, ...lien }) => <a {...lien} target="_blank" rel="noopener noreferrer" />,
          }}
        >
          {valeur}
        </Markdown>
      ) : (
        <p className="texte-markdown-vide">{modifiable ? placeholder || "Cliquer pour écrire…" : "Rien d'écrit pour l'instant."}</p>
      )}
    </section>
  );
}
