// À qui montrer une présentation : « Tous », ou un ou plusieurs joueurs. Partagé par l'onglet
// « Présentations » et par « Présenter aux joueurs » d'un PNJ.

import type { Destinataire } from "../../shared/presentations.ts";
import { Bascule } from "./Bascule.tsx";
import { useEtat } from "./etat.ts";
import { nomPersonnage } from "./noms.ts";

/** « Liska », « Liska et Tobbe », « Liska, Tobbe et Mira ». */
export function enumerer(noms: string[]): string {
  return noms.length < 2 ? (noms[0] ?? "") : `${noms.slice(0, -1).join(", ")} et ${noms.at(-1)}`;
}

/** Joueurs de la partie qui ont choisi leur nom, avec le nom de leur personnage actif. */
export function useJoueurs(): { id: number; nom: string; connecte: boolean }[] {
  const presents = useEtat("presents") ?? [];
  const fiches = useEtat("fiches");
  const personnages = useEtat("personnages");
  const actif = (id: number) => personnages.find((x) => x.joueurId === id && x.actif)?.id ?? id;
  return presents
    .filter((p) => p.role === "joueur" && p.nom !== null)
    .map((p) => ({ id: p.id, nom: nomPersonnage(fiches, actif(p.id), p.nom!), connecte: p.connecte }));
}

/** Noms des joueurs choisis (« Liska et Tobbe »), ou null quand c'est pour tous. */
export function nomsChoisis(choisis: number[] | null | undefined, joueurs: { id: number; nom: string }[]): string | null {
  if (!choisis) return null;
  return enumerer(joueurs.filter((j) => choisis.includes(j.id)).map((j) => j.nom)) || "un joueur parti";
}

/** Destinataires d'une présentation déjà montrée, vus par `moiId` : « toi », « toi et Tobbe »… */
export function useNomsDestinataires(destinataires: Destinataire[] | undefined, moiId: number | undefined): string | null {
  const fiches = useEtat("fiches");
  if (!destinataires) return null;
  const autres = destinataires.filter((d) => d.id !== moiId).map((d) => nomPersonnage(fiches, d.id, d.nom));
  return enumerer(autres.length < destinataires.length ? ["toi", ...autres] : autres);
}

export function ChoixDestinataires(props: { choisis: number[] | null; surChangement: (choisis: number[] | null) => void }) {
  const { choisis, surChangement } = props;
  const joueurs = useJoueurs();
  if (joueurs.length === 0) return null;
  const basculer = (id: number, actif: boolean) => {
    // Un joueur parti depuis n'est pas gardé ; plus personne de choisi = tous.
    const suite = joueurs.map((j) => j.id).filter((x) => (x === id ? actif : choisis?.includes(x)));
    surChangement(suite.length > 0 ? suite : null);
  };
  const absents = joueurs.filter((j) => !j.connecte && choisis?.includes(j.id)).map((j) => j.nom);
  return (
    <div className="choix-destinataires" role="group" aria-label="Montrer à">
      <span className="discret petit">Montrer à :</span>
      <Bascule petit actif={choisis === null} surChangement={() => surChangement(null)} aide="Tous les joueurs voient la présentation">
        Tous
      </Bascule>
      {joueurs.map((j) => (
        <Bascule
          key={j.id}
          petit
          actif={choisis?.includes(j.id) ?? false}
          surChangement={(actif) => basculer(j.id, actif)}
          aide="Seuls les joueurs choisis voient la présentation et sa ligne au journal"
        >
          {j.nom}
        </Bascule>
      ))}
      {absents.length > 0 && (
        <span className="discret petit">
          {enumerer(absents)} hors ligne : présentation à retrouver au journal (« Revoir »).
        </span>
      )}
    </div>
  );
}
