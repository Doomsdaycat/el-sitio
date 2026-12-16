// Affichage d'un texte en markdown (fiche, présentations). Un simple retour à la ligne est gardé
// (remark-breaks). Aucun HTML n'est interprété (react-markdown l'ignore) et les images sont
// refusées : ces textes sont vus des autres, rien ne doit y charger quoi que ce soit d'ailleurs.

import Markdown from "react-markdown";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";

export function RenduMarkdown({ texte }: { texte: string }) {
  return (
    <Markdown
      remarkPlugins={[remarkGfm, remarkBreaks]}
      disallowedElements={["img"]}
      unwrapDisallowed
      components={{
        a: ({ node: _node, ...lien }) => <a {...lien} target="_blank" rel="noopener noreferrer" />,
      }}
    >
      {texte}
    </Markdown>
  );
}
