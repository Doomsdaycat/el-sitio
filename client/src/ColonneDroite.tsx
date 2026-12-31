// Colonne de droite : un seul bloc à deux onglets, « Journal » et « Combat »
// (l'ordre d'initiative et le dernier jet), avec la barre pour lancer les dés toujours en bas.
// Quand un combat commence, tout le monde passe sur Combat ; quand il finit, retour sur Journal.
// Elle se replie en une fine bande d'icônes au bord de l'écran, pour laisser la place à la scène :
// la bande garde les pastilles (nouveaux jets, « à toi »), et chaque icône rouvre au bon endroit.
// Laisser la souris sur la bande l'ouvre par-dessus la scène, le temps du survol : la bordure vire
// au vert pendant l'attente, pour ne pas s'ouvrir quand on ne fait que passer.

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { idCombat, estSonTour } from "../../shared/combat.ts";
import { Combat } from "./Combat.tsx";
import { useMiens } from "./noms.ts";
import { ChevronDouble } from "./Chevron.tsx";
import { replierColonne, useEtat } from "./etat.ts";
import { Entree, Journal } from "./Journal.tsx";
import { PanneauJet } from "./PanneauJet.tsx";

type Onglet = "jets" | "combat";

/** Survol de la bande : attente avant l'ouverture, puis délai avant la fermeture en sortant (ms). */
const CHARGE = 700;
const FERMETURE = 300;

/** Colonne repliée, ouverte par-dessus la scène tant que la souris y reste. */
function useSurvol(repliee: boolean) {
  const [phase, setPhase] = useState<"non" | "charge" | "ouverte">("non");
  const zone = useRef<HTMLDivElement>(null);
  const minuterie = useRef(0);
  const attendre = (ms: number, suite: () => void) => {
    window.clearTimeout(minuterie.current);
    minuterie.current = window.setTimeout(suite, ms);
  };
  const fermer = () => {
    window.clearTimeout(minuterie.current);
    setPhase("non");
  };

  useEffect(() => fermer, [repliee]);

  // Ouverte : Échap, ou un clic ailleurs, la referme (même si l'on tapait dans un de ses champs).
  useEffect(() => {
    if (phase !== "ouverte") return;
    const touche = (e: KeyboardEvent) => e.key === "Escape" && fermer();
    const clic = (e: PointerEvent) => !zone.current?.contains(e.target as Node) && fermer();
    window.addEventListener("keydown", touche);
    window.addEventListener("pointerdown", clic);
    return () => {
      window.removeEventListener("keydown", touche);
      window.removeEventListener("pointerdown", clic);
    };
  }, [phase]);

  function entrer(e: ReactPointerEvent) {
    // Au doigt, on touche les icônes ; bouton enfoncé : on déplace un pion ou la carte.
    if (!repliee || e.pointerType !== "mouse" || e.buttons !== 0) return;
    if (window.matchMedia("(max-width: 1000px)").matches) return;
    if (phase === "ouverte") return window.clearTimeout(minuterie.current);
    setPhase("charge");
    attendre(CHARGE, () => setPhase("ouverte"));
  }

  function sortir() {
    if (phase !== "ouverte") return fermer();
    attendre(FERMETURE, () => {
      // On tape dans un champ de la colonne : elle reste, la souris peut s'éloigner.
      if (!zone.current?.querySelector("input:focus, select:focus, textarea:focus")) setPhase("non");
    });
  }

  return { zone, phase: repliee ? phase : "non", entrer, sortir };
}

export function ColonneDroite({ moiId, estMj }: { moiId: number; estMj: boolean }) {
  const combat = useEtat("combat");
  const journal = useEtat("journal");
  const repliee = useEtat("colonneRepliee");
  const { zone, phase, entrer, sortir } = useSurvol(repliee);
  const survolee = phase === "ouverte";
  const visible = !repliee || survolee;
  const [onglet, setOnglet] = useState<Onglet>(() => (combat ? "combat" : "jets"));

  // Combat qui commence ou qui finit : on bascule d'onglet.
  const enCombat = combat !== null;
  const avant = useRef(enCombat);
  useEffect(() => {
    if (enCombat !== avant.current) setOnglet(enCombat ? "combat" : "jets");
    avant.current = enCombat;
  }, [enCombat]);

  // Jets arrivés pendant qu'on ne voit pas le journal (pastille sur « Journal »). On retient le
  // dernier jet vu, pas leur nombre : le journal affiché est limité aux plus récents.
  const dernierId = journal ? journal.reduce((m, e) => Math.max(m, e.id), 0) : null;
  const vu = useRef<number | null>(null);
  if (vu.current === null || (onglet === "jets" && visible)) vu.current = dernierId;
  const dernierVu = vu.current;
  const nouveaux = dernierVu === null ? 0 : (journal ?? []).filter((e) => e.id > dernierVu).length;

  const miens = useMiens(moiId);
  const monTour = miens.some((id) => estSonTour(combat, id));
  // Pendant un combat : son dernier jet seulement (ni présentation, ni voyage, ni jet d'un absent).
  const dernier = (combat ? journal?.findLast((e) => e.combat === idCombat(combat)) : journal?.at(-1)) ?? null;

  function rouvrir(o?: Onglet) {
    if (o) setOnglet(o);
    replierColonne(false);
  }

  /** Rouvre la colonne, prêt à taper dans la barre « Lancer les dés ». */
  function rouvrirDes() {
    rouvrir();
    requestAnimationFrame(() => document.querySelector<HTMLInputElement>(".bloc-droite .formulaire-jet input")?.focus());
  }

  return (
    <div
      ref={zone}
      className={["colonne-droite", repliee && "repliee", survolee && "survolee"].filter(Boolean).join(" ")}
      onPointerEnter={entrer}
      onPointerLeave={sortir}
    >
    {repliee && (
      <nav
        className={phase === "non" ? "carte bande-droite" : "carte bande-droite en-charge"}
        style={phase === "charge" ? { transitionDuration: `${CHARGE}ms` } : undefined} aria-label="Colonne de droite repliée">
        <button type="button" className="bouton-bande" title="Rouvrir la colonne" aria-label="Rouvrir la colonne" aria-expanded={false} onClick={() => rouvrir()}>
          <ChevronDouble gauche />
        </button>
        <button type="button" className="bouton-bande" title={nouveaux > 0 ? `Journal : ${nouveaux} ${nouveaux > 1 ? "nouveaux" : "nouveau"}` : "Journal"} aria-label="Journal" onClick={() => rouvrir("jets")}>
          📜
          {nouveaux > 0 && <span className="etiquette accent">{nouveaux > 99 ? "99+" : nouveaux}</span>}
        </button>
        <button
          type="button"
          className={monTour ? "bouton-bande mon-tour" : "bouton-bande"}
          title={!combat ? "Combat" : monTour ? "Combat : à toi de jouer" : combat.phase === "round" ? `Combat : round ${combat.round}` : "Combat : préparation"}
          aria-label="Combat"
          onClick={() => rouvrir("combat")}
        >
          ⚔️
          {combat && <span className="etiquette accent">{monTour ? "à toi" : combat.phase === "round" ? `R${combat.round}` : "…"}</span>}
        </button>
        <button type="button" className="bouton-bande" title="Lancer les dés" aria-label="Lancer les dés" onClick={rouvrirDes}>
          🎲
        </button>
      </nav>
    )}
    {/* Repliée, la colonne reste en place mais cachée : un jet en préparation n'est pas perdu. */}
    <section className="carte bloc-droite" hidden={!visible}>
      <div className="onglets-droite" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={onglet === "jets"}
          className={onglet === "jets" ? "onglet-droite actif" : "onglet-droite"}
          onClick={() => setOnglet("jets")}
        >
          📜 Journal
          {nouveaux > 0 && <span className="etiquette accent">{nouveaux}</span>}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={onglet === "combat"}
          className={["onglet-droite", onglet === "combat" ? "actif" : "", monTour ? "mon-tour" : ""].join(" ").trim()}
          onClick={() => setOnglet("combat")}
        >
          ⚔️ Combat
          {combat && (
            <span className="etiquette accent">
              {monTour ? "à toi" : combat.phase === "round" ? `round ${combat.round}` : "préparation"}
            </span>
          )}
        </button>
        <button type="button" className="replier-colonne" title={repliee ? "Garder la colonne ouverte" : "Replier la colonne"} aria-label={repliee ? "Garder la colonne ouverte" : "Replier la colonne"} aria-expanded={!repliee} onClick={() => replierColonne(!repliee)}>
          <ChevronDouble gauche={repliee} />
        </button>
      </div>

      <div className="corps-droite">
        {!visible ? null : onglet === "jets" ? (
          <Journal moiId={moiId} estMj={estMj} />
        ) : (
          <div className="onglet-combat defile">
            <Combat moiId={moiId} estMj={estMj} />
            {!combat && !estMj && <p className="discret">Pas de combat en cours.</p>}
            {dernier && (
              <div className="dernier-jet">
                <span className="discret petit">{combat ? "Dernier jet du combat" : "Dernier jet"}</span>
                <ol className="liste-journal">
                  <Entree entree={dernier} journal={journal ?? []} moiId={moiId} estMj={estMj} />
                </ol>
              </div>
            )}
          </div>
        )}
      </div>

      <PanneauJet estMj={estMj} moiId={moiId} />
    </section>
    </div>
  );
}
