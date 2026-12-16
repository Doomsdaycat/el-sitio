// Horloge du jour, dans la barre du haut : un petit ciel en pixels (couleur selon l'heure,
// soleil ou lune sur leur course, étoiles la nuit), le jour et l'intervalle. Le MJ l'ouvre
// d'un clic pour avancer d'une période (15 min) ou d'un intervalle (6 h), ou corriger.

import { useEffect, useRef, useState } from "react";
import {
  heureDecimale,
  METEOS,
  momentDe,
  plageIntervalle,
  texteHeure,
  type ActionHorloge,
  type Meteo,
} from "../../shared/horloge.ts";
import { socket } from "./connexion.ts";
import { useEtat } from "./etat.ts";
import { dessinerCiel, HAUTEUR_CIEL, LARGEUR_CIEL } from "./cielPixels.ts";

/** Petit ciel en pixels pour une valeur de l'horloge. */
export function CielPixels({ horloge, meteo = "degage", className }: { horloge: number; meteo?: Meteo; className?: string }) {
  const toile = useRef<HTMLCanvasElement>(null);
  const h = heureDecimale(momentDe(horloge));
  useEffect(() => {
    const ctx = toile.current?.getContext("2d");
    if (ctx) dessinerCiel(ctx, h, meteo);
  }, [h, meteo]);
  return <canvas ref={toile} width={LARGEUR_CIEL} height={HAUTEUR_CIEL} className={`ciel-pixels ${className ?? ""}`} aria-hidden="true" />;
}

// --- Horloge de la barre du haut ---

export function Horloge({ estMj }: { estMj: boolean }) {
  const etatHorloge = useEtat("horloge");
  const [ouverte, setOuverte] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const zone = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ouverte) return;
    const dehors = (e: MouseEvent) => {
      if (!zone.current?.contains(e.target as Node)) setOuverte(false);
    };
    const echap = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOuverte(false);
    };
    document.addEventListener("pointerdown", dehors);
    document.addEventListener("keydown", echap);
    return () => {
      document.removeEventListener("pointerdown", dehors);
      document.removeEventListener("keydown", echap);
    };
  }, [ouverte]);

  if (etatHorloge === null) return null;
  const { valeur: horloge, meteo } = etatHorloge;
  const m = momentDe(horloge);
  const nomMeteo = METEOS.find((x) => x.id === meteo)?.nom ?? "";
  const aide = `Jour ${m.jour}, ${m.nomIntervalle.toLowerCase()} (${plageIntervalle(m.intervalle)}), ${texteHeure(m)}, temps ${nomMeteo.toLowerCase()}`;

  const choisirMeteo = (choix: Meteo) => {
    setErreur(null);
    socket.emit("mj:meteo", { meteo: choix }, (r) => {
      if (!r.ok) setErreur(r.erreur);
    });
  };

  const agir = (action: ActionHorloge, sens: 1 | -1 = 1) => {
    setErreur(null);
    socket.emit("mj:horloge", { action, sens }, (r) => {
      if (!r.ok) setErreur(r.erreur);
    });
  };

  const contenu = (
    <>
      <CielPixels horloge={horloge} meteo={meteo} />
      <span className="horloge-texte">
        <strong>Jour {m.jour}</strong> · {m.nomIntervalle}
        <span className="discret"> · {texteHeure(m)}</span>
      </span>
    </>
  );

  if (!estMj) {
    return (
      <div className="horloge" title={aide}>
        {contenu}
      </div>
    );
  }

  return (
    <div className="horloge" ref={zone}>
      <button
        type="button"
        className={ouverte ? "bouton-horloge actif" : "bouton-horloge"}
        aria-expanded={ouverte}
        title={`${aide}. Cliquer pour faire passer le temps.`}
        onClick={() => setOuverte((o) => !o)}
      >
        {contenu}
      </button>
      {ouverte && (
        <div className="horloge-detail" role="group" aria-label="Faire passer le temps">
          <p className="discret petit">
            {m.nomIntervalle} du jour {m.jour} ({plageIntervalle(m.intervalle)}), période {m.periode + 1} sur 24
          </p>
          <div className="horloge-avancer">
            <button type="button" onClick={() => agir("periode")} title="Une période : explorer une pièce, période de repos">
              +15 min
            </button>
            <button type="button" onClick={() => agir("intervalle")} title="Un intervalle : randonnée de 15 km, intervalle de repos">
              +6 h
            </button>
            <button type="button" className="secondaire" onClick={() => agir("matin")} title="Aller au début du Matin suivant">
              Matin suivant
            </button>
          </div>
          <div className="horloge-corriger">
            <span className="discret petit">Corriger :</span>
            <button type="button" className="secondaire" onClick={() => agir("periode", -1)}>
              −15 min
            </button>
            <button type="button" className="secondaire" onClick={() => agir("intervalle", -1)}>
              −6 h
            </button>
          </div>
          <div className="horloge-meteo">
            <span className="discret petit">Météo :</span>
            <div className="choix-segments">
              {METEOS.map((x) => (
                <button
                  key={x.id}
                  type="button"
                  className={meteo === x.id ? "choix actif" : "choix"}
                  aria-pressed={meteo === x.id}
                  onClick={() => choisirMeteo(x.id)}
                >
                  {x.nom}
                </button>
              ))}
            </div>
          </div>
          {erreur && <p className="erreur">{erreur}</p>}
        </div>
      )}
    </div>
  );
}
