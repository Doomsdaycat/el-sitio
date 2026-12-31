// Tirage de l'initiative, chez tous : les cartes arrivent au centre, dos visible, rangées dans
// l'ordre (la plus petite agit en premier). Le MJ clique sur l'ensemble des cartes pour retourner la
// suivante, dans l'ordre, chez tout le monde, avec le nom du combattant ; une fois toutes vues, un clic du MJ les envoie, chez tous, vers
// l'ordre du combat (rien ne part tout seul). Un joueur peut passer (chez lui seulement), par exemple si le MJ a perdu sa connexion. Suit la bascule « Animation des dés ». Le dos est celui du jeu
// si le MJ l'a déposé (Gestion › Cartes), sinon il est dessiné ici ; la face l'est toujours.

import { estASoi, type Acteur } from "../../shared/personnages.ts";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { cartesDe } from "../../shared/combat.ts";
import { DOS_INITIATIVE, urlIconeJeu } from "../../shared/icones.ts";
import { useNoms } from "./Combat.tsx";
import { envoyerCartesTirage, fermerTirage, publierTirage, retournerCarteTirage, useEtat } from "./etat.ts";

/** Temps (ms) : lecture quand le MJ n'a pas l'animation (ou a déjà repris le combat), départ. */
const LECTURE = 2600;
const DEPART = 500;

/** Beige du papier des cartes du jeu, un peu plus foncé vers les bords. */
const PARCHEMIN = "#dccfae";
const PARCHEMIN_BORD = "#c4b48c";
const PLAQUE = "#3f6b52";
const PLAQUE_BORD = "#26443a";

const Papier = ({ id }: { id: string }) => (
  <>
    <radialGradient id={id} cx="50%" cy="50%" r="75%">
      <stop offset="45%" stopColor={PARCHEMIN} />
      <stop offset="100%" stopColor={PARCHEMIN_BORD} />
    </radialGradient>
    <rect width="100" height="140" fill={`url(#${id})`} />
  </>
);

/** Filet orné du haut et du bas des cartes. */
const Filet = ({ y }: { y: number }) => (
  <g fill={PLAQUE} stroke={PLAQUE_BORD} strokeWidth="1">
    <path d={`M8 ${y} l5 -4 l5 4 l-5 4 z M82 ${y} l5 -4 l5 4 l-5 4 z M42 ${y} l8 -6 l8 6 l-8 6 z`} />
    <path d={`M18 ${y - 1} h24 v2 h-24 z M58 ${y - 1} h24 v2 h-24 z`} />
  </g>
);

function Dos() {
  const version = useEtat("icones")[DOS_INITIATIVE];
  if (version)
    return (
      <span className="dos papier">
        <img src={urlIconeJeu(DOS_INITIATIVE, version)} alt="" />
      </span>
    );
  return (
    <svg className="dos" viewBox="0 0 100 140" aria-hidden="true">
      <Papier id="papier-dos" />
      <Filet y={12} />
      <Filet y={128} />
      {/* Épée en biais. */}
      <g transform="rotate(35 50 70)" stroke="#3a342a" strokeWidth="1.2">
        <path d="M46 52 h8 v46 l-4 9 l-4 -9 z" fill="#a9a79c" />
        <path d="M36 47 h28 v5 h-28 z" fill="#8a7440" />
        <path d="M47.5 31 h5 v16 h-5 z" fill="#6b4a2c" />
        <circle cx="50" cy="29" r="4" fill="#8a7440" />
      </g>
    </svg>
  );
}

const Face = ({ valeur, cachee }: { valeur: number; cachee: boolean }) => (
  <svg className="face" viewBox="0 0 100 140" role="img" aria-label={`Carte ${valeur}`} aria-hidden={cachee}>
    <Papier id="papier-face" />
    <Filet y={12} />
    <Filet y={128} />
    <path d="M50 28 l13 12 h25 l-3 9 l3 10 l-3 11 l3 11 l-3 10 l3 9 h-25 l-13 12 l-13 -12 h-25 l3 -9 l-3 -10 l3 -11 l-3 -11 l3 -10 l-3 -9 h25 z" fill={PLAQUE} stroke={PLAQUE_BORD} strokeWidth="2.5" />
    <text x="50" y="87" textAnchor="middle" fontFamily='"MedievalSharp", Georgia, serif' fontSize="48" fill="#f1efe6">
      {valeur}
    </text>
  </svg>
);

export function TirageInitiative({ moi }: { moi: Acteur }) {
  const tirage = useEtat("tirage");
  const { nom } = useNoms();
  // Les cartes de ce tirage, figées : un changement du combat pendant l'animation ne les bouge pas.
  const [depart] = useState(tirage);
  const cartes = depart ? [...depart.combat.cartes].sort((a, b) => a.valeur - b.valeur) : [];
  const estMj = moi.role === "mj";
  const [part, setPart] = useState(false);
  const places = useRef(new Map<number, HTMLDivElement>());
  // Le MJ fait déjà avancer le combat (page rechargée, par exemple) : plus rien à attendre.
  const reprise = !!tirage?.combat.cartes.some((c) => c.jouee);
  const toutes = !!tirage?.toutes || reprise;
  const signal = tirage?.depart ?? (reprise ? "lecture" : null);
  const estVue = (c: { valeur: number; combattantId: string }) =>
    toutes || !!tirage?.vues.includes(c.valeur) || !!depart?.gardes.includes(c.combattantId);
  // Prochaine carte à retourner : toujours dans l'ordre.
  const prochaine = cartes.find((c) => !estVue(c));
  const fini = !prochaine;
  const active = estMj && !fini && !part;

  const passer = () => {
    if (part) return;
    if (!estMj) setPart(true);
    else if (fini) envoyerCartesTirage(false);
    else retournerCarteTirage(null);
  };

  useEffect(() => {
    if (part || !signal) return;
    const minuterie = window.setTimeout(() => setPart(true), signal === "lecture" ? LECTURE : 0);
    return () => window.clearTimeout(minuterie);
  }, [signal, part]);

  useEffect(() => {
    const touche = (e: KeyboardEvent) => e.key === "Escape" && passer();
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  });

  // Départ : l'ordre du combat s'affiche, et chaque carte vole vers sa ligne (ou s'efface sur place
  // si l'onglet Combat n'est pas ouvert).
  useEffect(() => {
    if (!part) return;
    publierTirage();
    const image = requestAnimationFrame(() => {
      for (const [valeur, el] of places.current) {
        const de = el.getBoundingClientRect();
        const a = document.querySelector(`[data-carte-initiative="${valeur}"]`)?.getBoundingClientRect();
        if (a && a.width > 0) {
          const x = a.left + a.width / 2 - (de.left + de.width / 2);
          const y = a.top + a.height / 2 - (de.top + de.height / 2);
          el.style.transform = `translate(${x}px, ${y}px) scale(${a.width / de.width})`;
        }
        el.style.opacity = "0";
      }
    });
    const minuterie = window.setTimeout(fermerTirage, DEPART);
    return () => {
      cancelAnimationFrame(image);
      window.clearTimeout(minuterie);
    };
  }, [part]);

  if (!depart) return null;
  return (
    <div className={part ? "fond-tirage part" : "fond-tirage"} onClick={(e) => estMj && fini && e.detail < 2 && passer()} role="status">
      <h2>Round {depart.combat.round}</h2>
      {/* MJ : une seule zone cliquable, toutes les cartes ; chaque clic retourne la suivante. */}
      <div
        className={active ? "zone-tirage active" : "zone-tirage"}
        role={active ? "button" : undefined}
        tabIndex={active ? 0 : undefined}
        aria-label={active ? "Retourner la prochaine carte" : undefined}
        onClick={active ? () => retournerCarteTirage(prochaine.valeur) : undefined}
        onKeyDown={(e) => {
          if (!active || (e.key !== "Enter" && e.key !== " ")) return;
          e.preventDefault();
          retournerCarteTirage(prochaine.valeur);
        }}
      >
        <ol className={["cartes-tirage", cartes.length > 5 ? "nombreuses" : "", toutes ? "toutes" : ""].join(" ")}
          // Au-delà de cinq cartes : deux rangées équilibrées.
          style={{ "--par-ligne": cartes.length > 5 ? Math.ceil(cartes.length / 2) : cartes.length } as CSSProperties}
        >
          {cartes.map((c, i) => {
            const x = depart.combat.combattants.find((y) => y.id === c.combattantId);
            if (!x) return null;
            const garde = depart.gardes.includes(x.id);
            const vue = estVue(c);
            const siennes = cartesDe(depart.combat, x.id);
            const rang = siennes.length > 1 ? `carte ${siennes.findIndex((s) => s.valeur === c.valeur) + 1} sur ${siennes.length}` : null;
            const aMoi = x.type === "pj" && estASoi(moi, x.joueurId);
            return (
              <li key={c.valeur} style={{ "--rang": i } as CSSProperties}>
                <div
                  className={["carte-tirage", vue ? "visible" : "", active && c === prochaine ? "prochaine" : ""].join(" ")}
                  ref={(el) => {
                    if (el) places.current.set(c.valeur, el);
                    else places.current.delete(c.valeur);
                  }}
                >
                  <Dos />
                  <Face valeur={c.valeur} cachee={!vue} />
                </div>
                <p className={["nom-tirage", vue ? "vu" : "", aMoi ? "moi" : ""].join(" ")} aria-hidden={!vue}>
                  <strong>{vue && nom(x)}</strong>
                  {vue && (rang || garde) && <small>{[rang, garde && "🎖 carte gardée"].filter(Boolean).join(" · ")}</small>}
                </p>
              </li>
            );
          })}
        </ol>
      </div>
      <p className="aide-tirage">
        {!estMj ? "Le MJ retourne les cartes…" : fini ? "Clique n'importe où pour lancer le round." : "Clique sur les cartes pour les retourner une à une, chez tous."}
        {!(estMj && fini) && (
          <button
            type="button"
            className="lien"
            onClick={(e) => {
              e.stopPropagation();
              passer();
            }}
          >
            {estMj ? "Tout retourner" : "Passer"}
          </button>
        )}
      </p>
    </div>
  );
}
