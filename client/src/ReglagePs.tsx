// Boutons − / + autour d'un nombre de PS. Un clic change de 1 ; en restant appuyé, la valeur
// défile de plus en plus vite (pas de 1, puis 2, puis 5). Pendant l'appui, la valeur n'est
// qu'affichée ; elle est envoyée au serveur au relâchement (une seule demande).

import { useEffect, useRef, useState, type MouseEvent, type PointerEvent as EvenementPointeur, type ReactNode } from "react";
import { repartirPs } from "../../shared/fiche.ts";

const PREMIER_DELAI = 400;
const DELAI_DEPART = 150;
const DELAI_MIN = 35;

/** Pas et délai du n-ième défilement (n = 0 au premier). */
function rythme(n: number): { pas: number; delai: number } {
  return { pas: n < 20 ? 1 : n < 40 ? 2 : 5, delai: Math.max(DELAI_MIN, DELAI_DEPART * 0.88 ** n) };
}

/**
 * Boutons − / + qui défilent en restant appuyé (PS, pièces de la bourse…). `affiche` = valeur à
 * montrer (provisoire pendant l'appui) ; `bouton(sens)` = propriétés des boutons − et +.
 */
export function useReglageAppuye(props: { actuels: number; min?: number; max: number; changer: (n: number) => void; unite: string }) {
  const { actuels, min = 0, max, changer, unite } = props;
  // Valeur affichée pendant un appui (null : celle du serveur).
  const [enCours, setEnCours] = useState<number | null>(null);
  const valeur = useRef(actuels);
  const minuteur = useRef<number | null>(null);
  const appuye = useRef(false);

  const arreterMinuteur = () => {
    if (minuteur.current !== null) window.clearTimeout(minuteur.current);
    minuteur.current = null;
  };
  useEffect(() => arreterMinuteur, []);

  // Après le relâchement, la valeur provisoire reste affichée jusqu'à ce que le serveur renvoie
  // la nouvelle (sinon l'ancienne réapparaît un instant) ; filet de sécurité de 2 s (refus…).
  const attente = useRef<number | null>(null);
  useEffect(() => {
    if (appuye.current) return;
    setEnCours(null);
  }, [actuels]);
  useEffect(() => () => {
    if (attente.current !== null) window.clearTimeout(attente.current);
  }, []);

  const borne = (n: number) => Math.max(min, Math.min(max, n));

  const appuyer = (sens: 1 | -1) => (e: EvenementPointeur<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    appuye.current = true;
    if (attente.current !== null) window.clearTimeout(attente.current);
    // On repart de la valeur affichée (une réponse du serveur peut être encore attendue).
    valeur.current = borne((enCours ?? actuels) + sens);
    setEnCours(valeur.current);
    let n = 0;
    const suivant = (delai: number) => {
      minuteur.current = window.setTimeout(() => {
        const { pas, delai: prochain } = rythme(n++);
        valeur.current = borne(valeur.current + sens * pas);
        setEnCours(valeur.current);
        if (valeur.current > min && valeur.current < max) suivant(prochain);
      }, delai);
    };
    suivant(PREMIER_DELAI);
  };

  const relacher = () => {
    if (!appuye.current) return;
    appuye.current = false;
    arreterMinuteur();
    if (valeur.current === actuels) {
      if (attente.current !== null) window.clearTimeout(attente.current);
      setEnCours(null);
      return;
    }
    changer(valeur.current);
    if (attente.current !== null) window.clearTimeout(attente.current);
    attente.current = window.setTimeout(() => setEnCours(null), 2000);
  };

  const bouton = (sens: 1 | -1) => ({
    type: "button" as const,
    // Au doigt, l'appui long fait défiler la valeur : pas de bulle d'aide dessus (TitreAuDoigt).
    "data-appui-long": true,
    className: "secondaire",
    "aria-label": `${sens < 0 ? "Moins" : "Plus"} 1 ${unite} (rester appuyé pour aller plus vite)`,
    title: `Clic : 1 ${unite}. Rester appuyé : de plus en plus vite.`,
    disabled: enCours === null && (sens < 0 ? actuels <= min : actuels >= max),
    onPointerDown: appuyer(sens),
    onPointerUp: relacher,
    onPointerCancel: relacher,
    onLostPointerCapture: relacher,
    // Clavier (Entrée, Espace) : un pas à chaque appui.
    onClick: (e: MouseEvent) => {
      if (e.detail === 0) changer(borne(actuels + sens));
    },
  });

  return { affiche: enCours ?? actuels, bouton };
}

/** `temporaires` : PS temporaires, perdus en premier ; `changer` reçoit alors le total (PS + temporaires). */
export function ReglagePs(props: { actuels: number; max: number; temporaires?: number; changer: (n: number) => void; suffixe?: ReactNode }) {
  const { actuels, max, temporaires = 0, changer, suffixe } = props;
  const { affiche: total, bouton } = useReglageAppuye({ actuels: actuels + temporaires, max: max + temporaires, changer, unite: "PS" });
  const { ps: affiche, temporaires: restants } = repartirPs(actuels, temporaires, max, total);
  return (
    <span className="ps-pnj">
      <button {...bouton(-1)}>−</button>
      <span className={affiche === 0 ? "ps-combat zero" : "ps-combat"} title="Points de santé">
        {affiche}
        {restants > 0 && (
          <span className="ps-temporaires" title="PS temporaires, perdus en premier">
            +{restants}
          </span>
        )}
        /{max}
        {suffixe}
      </span>
      <button {...bouton(1)}>+</button>
    </span>
  );
}
