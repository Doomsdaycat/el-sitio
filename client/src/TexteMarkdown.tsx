// Texte long (Portrait et Notes de la fiche, texte d'une présentation) lu en markdown : mis en forme en lecture, texte brut
// pendant qu'on l'écrit. Un clic sur le texte passe en écriture, quitter le champ revient à la
// lecture. Mise en forme : RenduMarkdown.tsx.

import { useState, type MouseEvent, type ReactNode } from "react";
import { ChampTexte } from "./Fiches.tsx";
import { RenduMarkdown } from "./RenduMarkdown.tsx";

/** Aide-mémoire au-dessus du texte : ce qu'on tape, puis ce que cela donne. */
const AIDE_MARKDOWN: [string, string][] = [
  ["# Titre", "titre"],
  ["## Titre", "sous-titre"],
  ["**mot**", "gras"],
  ["*mot*", "italique"],
  ["- ", "liste"],
  ["1. ", "liste numérotée"],
  ["> ", "citation"],
  ["---", "trait"],
];

export function TexteMarkdown(props: {
  label: string;
  valeur: string;
  hauteur: number;
  modifiable: boolean;
  placeholder?: string;
} & (
  | { max: number; surValider: (texte: string) => void; champ?: undefined }
  /** Champ d'écriture fourni par l'appelant (qui enregistre lui-même), sans aide-mémoire. */
  | { champ: (surQuitter: () => void) => ReactNode }
)) {
  const { label, valeur, hauteur, modifiable, placeholder } = props;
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
        {props.champ ? (
          props.champ(() => setEdition(false))
        ) : (
          <>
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
              max={props.max}
              multiligne
              hauteur={hauteur}
              placeholder={placeholder}
              autoFocus
              surQuitter={() => setEdition(false)}
              surValider={props.surValider}
            />
          </>
        )}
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
        <RenduMarkdown texte={valeur} />
      ) : (
        <p className="texte-markdown-vide">{modifiable ? placeholder || "Cliquer pour écrire…" : "Rien d'écrit pour l'instant."}</p>
      )}
    </section>
  );
}
