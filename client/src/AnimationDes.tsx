// Animation des lancers de dés : fenêtre au centre de l'écran, chez tous, à chaque jet. Les dés
// (déjà tirés par le serveur) roulent un peu plus d'une seconde puis se posent sur leur valeur ;
// le verdict s'affiche, le jet entre alors au journal, et la fenêtre se ferme seule (ou d'un clic,
// ou avec Échap). Jet secret vu par un joueur : les dés roulent sans résultat.

import type { Acteur } from "../../shared/personnages.ts";
import { useEffect, useMemo, useRef, useState } from "react";
import { AIDE_CONTRE_ATTAQUE, formuleDegats, peutLancerDegatsPar, type EntreeJournal } from "../../shared/jets.ts";
import type { Reponse } from "../../shared/messages.ts";
import { choixCritiques, CRITIQUES, type ChoixCritique } from "../../shared/manoeuvres.ts";
import { socket } from "./connexion.ts";
import {
  CHIFFRE_DEMON,
  CHIFFRE_ECHEC,
  CHIFFRE_REUSSITE,
  dessinerDe,
  dessinerEtincelles,
  dessinerFlamme,
  dessinerPlaque,
  formeDuDe,
  IVOIRE,
  nouveauRoulis,
  OR,
  orientation,
  orientationRepos,
  SANG,
  TAILLE_DE,
  TERNE,
  type Forme,
} from "./desPixels.ts";
import { fermerLancer, publierLancer, useEtat } from "./etat.ts";
import { nomAuteur, nomPour } from "./noms.ts";

/** Durée du roulis (ms), et temps d'affichage une fois les dés posés. */
const DUREE_ROULIS = 1250;
/** D'autres jets attendent leur tour : roulis plus court, verdict montré au moins ce temps. */
const DUREE_ROULIS_COURT = 700;
const DUREE_VERDICT_COURT = 1500;
const DUREE_VERDICT = 4200;
/** Jet libre : plus long, pour lire le détail (« 4 + 6 + 3 + 8 »). */
const DUREE_VERDICT_LIBRE = 6000;
/** Au-delà, les dés suivants ne sont pas dessinés (« +N dés »). */
const DES_MAX = 12;

interface DeAnime {
  forme: Forme;
  faces: number;
  valeur: number | null;
  /** Dé écarté (faveur ou fléau) : grisé et barré une fois posé. */
  ecarte?: boolean;
}

type Verdict =
  | { genre: "dragon" | "demon" | "reussite" | "echec" }
  | { genre: "total"; texte: string; detail: string | null }
  | { genre: "secret" };

interface Mise {
  des: DeAnime[];
  plaques: string[];
  caches: number;
  sousTitre: string | null;
  verdict: Verdict;
}

function signe(n: number, premier: boolean): string {
  if (n < 0) return `-${-n}`;
  return premier ? String(n) : `+${n}`;
}

function texteBonus(faveurs: number, fleaux: number): string[] {
  return [faveurs > 0 ? `${faveurs} faveur${faveurs > 1 ? "s" : ""}` : "", fleaux > 0 ? `${fleaux} fléau${fleaux > 1 ? "x" : ""}` : ""].filter(Boolean);
}

/** Ce que la fenêtre montre pour ce jet : les dés, les valeurs fixes, le verdict. */
function miseEnScene(entree: EntreeJournal): Mise {
  const r = entree.resultat;
  if (r === null) return { des: [{ forme: 20, faces: 20, valeur: null }], plaques: [], caches: 0, sousTitre: null, verdict: { genre: "secret" } };
  if (r.type === "competence") {
    const bonus = texteBonus(r.faveurs, r.fleaux);
    const sousTitre = r.contreLaMort ? "jet contre la mort" : [`valeur ${r.valeur}`, ...bonus].join(" · ");
    return {
      des: r.des.map((v, i) => ({ forme: 20, faces: 20, valeur: v, ecarte: r.des.length > 1 && i !== r.indexGarde })),
      plaques: [],
      caches: 0,
      sousTitre,
      verdict: { genre: r.dragon ? "dragon" : r.demon ? "demon" : r.reussi ? "reussite" : "echec" },
    };
  }
  if (r.type === "table") {
    return {
      des: [{ forme: formeDuDe(r.faces), faces: r.faces, valeur: r.de }],
      plaques: [],
      caches: 0,
      sousTitre: `${r.nom} (D${r.faces})`,
      verdict: { genre: "total", texte: `= ${r.de}`, detail: r.titre || null },
    };
  }
  if (r.type === "libre") {
    const desDe = (termes: typeof r.termes, ecarte: boolean): DeAnime[] =>
      termes.flatMap((t) => t.des.map((v) => ({ forme: formeDuDe(t.faces === 3 ? 6 : t.faces), faces: t.faces, valeur: v, ecarte })));
    // Faveur ou fléau : les lancers écartés sont grisés et barrés, après celui qu'on garde et ses
    // valeurs fixes.
    const tous = [...desDe(r.termes, false), ...(r.ecartes ?? []).flatMap((e) => desDe(e.termes, true))];
    const plaques = r.termes.filter((t) => t.nombre === 0).map((t) => signe(t.signe * t.fixe, false));
    const morceaux = r.termes.flatMap((t, i) => (t.nombre === 0 ? [signe(t.signe * t.fixe, i === 0)] : t.des.map((v, j) => signe(t.signe * v, i === 0 && j === 0))));
    const detail = morceaux.length > 1 ? morceaux.join(" ").replace(/ \+/g, " + ").replace(/ -/g, " − ") : null;
    const moitie = r.avantMoitie !== undefined ? `moitié de ${detail ? `${detail} = ` : ""}${r.avantMoitie}` : null;
    return {
      des: tous.slice(0, DES_MAX),
      plaques,
      caches: Math.max(0, tous.length - DES_MAX),
      sousTitre: [r.formule, ...texteBonus(r.faveurs ?? 0, r.fleaux ?? 0)].join(" · "),
      verdict: { genre: "total", texte: `= ${r.total}`, detail: moitie ?? detail },
    };
  }
  return { des: [], plaques: [], caches: 0, sousTitre: null, verdict: { genre: "secret" } };
}

/** Ornement de coin du cadre, en pixels (retourné pour les trois autres coins). */
function Coin({ place }: { place: "hg" | "hd" | "bg" | "bd" }) {
  return (
    <svg className={`coin-lancer ${place}`} viewBox="0 0 10 10" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="0" y="0" width="5" height="5" fill="var(--lancer-ombre)" />
      <rect x="1" y="1" width="3" height="3" fill="var(--lancer-cadre)" />
      <rect x="2" y="2" width="1" height="1" fill="var(--accent)" />
      <rect x="4" y="2" width="5" height="1" fill="var(--lancer-cadre)" />
      <rect x="2" y="4" width="1" height="5" fill="var(--lancer-cadre)" />
      <rect x="5" y="4" width="1" height="1" fill="var(--accent)" />
    </svg>
  );
}

const MOTS: Record<"dragon" | "demon" | "reussite" | "echec", string> = { dragon: "Dragon", demon: "Démon", reussite: "Réussite", echec: "Échec" };

type Moi = Acteur;

export function AnimationDes({ moi }: { moi: Moi }) {
  const lancer = useEtat("lancer");
  const file = useEtat("fileLancers");
  if (!lancer) return null;
  return <Fenetre key={lancer.entree.id} entree={lancer.entree} moi={moi} enAttente={file.length} />;
}

/**
 * Attaque réussie lancée depuis une arme, ou parade tombée sur un Dragon (contre-attaque) :
 * l'attaquant (ou le MJ) lance les dégâts depuis la fenêtre ; pour lui, elle ne se ferme pas
 * seule. Les dégâts s'enchaînent dans la même fenêtre.
 */
function BoutonsDegats({ entree, moi }: { entree: EntreeJournal; moi: Moi }) {
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoye, setEnvoye] = useState(false);
  const r = entree.resultat;
  if (r?.type !== "competence" || !(r.arme || r.sort?.formule)) return null;
  const sort = r.sort;
  const lancer = (double: boolean, critique: ChoixCritique | null = null) => {
    setEnvoye(true);
    socket.emit("jet:degats", critique ? { id: entree.id, critique } : { id: entree.id, double }, (rep: Reponse) => {
      if (!rep.ok) {
        setErreur(rep.erreur);
        setEnvoye(false);
      }
    });
  };
  return (
    <div className={r.dragon && r.arme?.action !== "parade" ? "degats-lancer critique" : "degats-lancer"} onClick={(e) => e.stopPropagation()}>
      <span className="boutons-degats">
        {sort?.formule ? (
          <>
            <button type="button" className={r.dragon ? "secondaire" : undefined} disabled={envoye} title={`Lancer ${sort.formule}`} onClick={() => lancer(false)}>
              {sort.effet === "soins" ? "❤️ Soins" : "💥 Dégâts"}
            </button>
            {r.dragon && (
              <button type="button" disabled={envoye} title={`Dragon : lancer ${formuleDegats({ degats: sort.formule, bonus: null }, true)} (dés doublés)`} onClick={() => lancer(true)}>
                {sort.effet === "soins" ? "❤️ Soins ×2" : "💥 Dégâts ×2"}
              </button>
            )}
          </>
        ) : !r.arme ? null : r.arme.action === "parade" ? (
          <button type="button" disabled={envoye} title={`${AIDE_CONTRE_ATTAQUE} Lancer ${formuleDegats(r.arme)}.`} onClick={() => lancer(false)}>
            ⚔️ Contre-attaque
          </button>
        ) : (
          <>
            <button type="button" className={r.dragon ? "secondaire" : undefined} disabled={envoye} title={`Lancer ${formuleDegats(r.arme)}`} onClick={() => lancer(false)}>
              💥 Dégâts
            </button>
            {r.dragon &&
              choixCritiques(r.arme).map((c) => (
                <button
                  key={c}
                  type="button"
                  disabled={envoye}
                  title={`${CRITIQUES[c].aide} Lancer ${formuleDegats(r.arme!, c === "double")}.`}
                  onClick={() => lancer(false, c)}
                >
                  {CRITIQUES[c].icone} {CRITIQUES[c].nom}
                </button>
              ))}
          </>
        )}
      </span>
      <button type="button" className="lien plus-tard" onClick={fermerLancer}>
        Plus tard
      </button>
      {erreur && <p className="erreur">{erreur}</p>}
    </div>
  );
}

function Fenetre({ entree, moi, enAttente }: { entree: EntreeJournal; moi: Moi; enAttente: number }) {
  const fiches = useEtat("fiches");
  // Des jets attendaient déjà quand celui-ci a commencé : il roule moins longtemps.
  const roulisCourt = useRef(enAttente > 0);
  const poseA = useRef(0);
  const mise = useMemo(() => miseEnScene(entree), [entree]);
  const toiles = useRef<(HTMLCanvasElement | null)[]>([]);
  const plaques = useRef<(HTMLCanvasElement | null)[]>([]);
  const effets = useRef<(HTMLCanvasElement | null)[]>([]);
  const [pose, setPose] = useState(false);
  // Clic (ou Échap) pendant le roulis : les dés se posent tout de suite ; après le verdict : on ferme.
  const passer = useRef(false);
  const posesRef = useRef(false);
  const cliquer = () => {
    if (posesRef.current) fermerLancer();
    else passer.current = true;
  };

  // Roulis des dés, puis position finale et couleurs du verdict.
  useEffect(() => {
    const roulis = mise.des.map(() => ({ ...nouveauRoulis(), retard: Math.random() * 0.15 }));
    const debut = performance.now();
    let image = 0;
    const pas = (t: number) => {
      let fini = true;
      mise.des.forEach((d, i) => {
        const cv = toiles.current[i];
        if (!cv) return;
        const dureeRoulis = roulisCourt.current ? DUREE_ROULIS_COURT : DUREE_ROULIS;
        const k = passer.current ? 1 : Math.max(0, Math.min(1, ((t - debut) / dureeRoulis - roulis[i].retard) / (1 - roulis[i].retard)));
        if (k < 1) fini = false;
        const e = 1 - Math.pow(1 - k, 3);
        const saut = Math.abs(Math.sin(k * Math.PI * 3)) * (1 - k);
        const affiche = d.valeur === null ? null : String(k < 1 ? 1 + Math.floor(Math.random() * d.faces) : d.valeur);
        if (k < 1) dessinerDe(cv, d.forme, orientation(d.forme, roulis[i], e), IVOIRE, affiche, { saut });
      });
      if (!fini) {
        image = requestAnimationFrame(pas);
        return;
      }
      // Posés : couleurs du verdict.
      const v = mise.verdict;
      mise.des.forEach((d, i) => {
        const cv = toiles.current[i];
        if (!cv) return;
        const m = orientationRepos(d.forme);
        const texte = d.valeur === null ? "?" : String(d.valeur);
        if (d.ecarte) dessinerDe(cv, d.forme, m, TERNE, texte, { barre: true });
        else if (v.genre === "dragon") dessinerDe(cv, d.forme, m, OR, texte);
        else if (v.genre === "demon") dessinerDe(cv, d.forme, m, SANG, texte, { chiffre: CHIFFRE_DEMON });
        else if (v.genre === "reussite") dessinerDe(cv, d.forme, m, IVOIRE, texte, { chiffre: CHIFFRE_REUSSITE });
        else if (v.genre === "echec") dessinerDe(cv, d.forme, m, IVOIRE, texte, { chiffre: CHIFFRE_ECHEC });
        else dessinerDe(cv, d.forme, m, IVOIRE, texte);
      });
      posesRef.current = true;
      poseA.current = performance.now();
      setPose(true);
      publierLancer();
    };
    image = requestAnimationFrame(pas);
    return () => cancelAnimationFrame(image);
  }, [mise]);

  // Valeurs fixes (« +8 ») : dessinées une fois.
  useEffect(() => {
    mise.plaques.forEach((p, i) => {
      const cv = plaques.current[i];
      if (cv) dessinerPlaque(cv, p);
    });
  }, [mise]);

  // Fermeture : seule après le verdict, ou d'un clic ou avec Échap (pendant le roulis : passer au verdict).
  useEffect(() => {
    const touche = (e: KeyboardEvent) => e.key === "Escape" && cliquer();
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  }, []);
  const duree = entree.resultat?.type === "libre" ? DUREE_VERDICT_LIBRE : DUREE_VERDICT;
  // L'attaquant (ou le MJ) d'une attaque réussie a les boutons de dégâts : pas de fermeture seule.
  const degats = useMemo(() => peutLancerDegatsPar(entree, moi), [entree, moi]);
  // D'autres jets attendent : le verdict reste au moins un instant, puis on passe au suivant
  // (même avec les boutons de dégâts : ils restent sous le jet, dans le journal).
  const presse = enAttente > 0;
  useEffect(() => {
    if (!pose || (degats && !presse)) return;
    const delai = presse ? Math.max(0, DUREE_VERDICT_COURT - (performance.now() - poseA.current)) : duree;
    const minuterie = window.setTimeout(fermerLancer, delai);
    return () => window.clearTimeout(minuterie);
  }, [pose, duree, degats, presse]);

  // Étincelles (Dragon) ou flammes (Démon) de chaque côté du verdict.
  const genre = mise.verdict.genre;
  useEffect(() => {
    if (!pose || (genre !== "dragon" && genre !== "demon")) return;
    let image = 0;
    const boucle = (t: number) => {
      effets.current.forEach((cv, i) => {
        if (!cv) return;
        if (genre === "dragon") dessinerEtincelles(cv, t, i === 0 ? 0.5 : 0);
        else dessinerFlamme(cv, t, i === 0 ? 0 : 0.37);
      });
      image = requestAnimationFrame(boucle);
    };
    image = requestAnimationFrame(boucle);
    return () => cancelAnimationFrame(image);
  }, [pose, genre]);

  const pour = nomPour(entree, fiches);
  const v = mise.verdict;
  const taille = mise.des.length === 1 ? "un" : mise.des.length === 2 ? "deux" : mise.des.length <= 4 ? "quatre" : "beaucoup";

  return (
    <div className="fond-lancer" onClick={cliquer}>
      <div className={pose && genre === "demon" ? "fenetre-lancer secoue" : "fenetre-lancer"} role="status" aria-live="polite">
        <Coin place="hg" />
        <Coin place="hd" />
        <Coin place="bg" />
        <Coin place="bd" />
        {/* Temps restant avant la fermeture : une barre dans la bande verte du bas du cadre, qui se vide. */}
        {pose && !degats && !presse && <span className="minuteur-lancer" style={{ animationDuration: `${duree}ms` }} aria-hidden="true" />}
        {/* Ligne toujours réservée (la fenêtre ne change pas de taille quand un jet arrive), vide sans attente. */}
        <p
          className="en-attente-lancer"
          title={presse ? "D'autres jets attendent leur tour : un clic ou Échap pour passer." : undefined}
          aria-hidden={!presse}
        >
          {presse ? `${enAttente} en attente` : "\u00a0"}
        </p>
        <p className="qui-lancer">
          {nomAuteur(entree, fiches)}
          {entree.secret && !entree.revele && entree.resultat && (
            <span className="icone-secret" title="Jet secret : les joueurs ne voient pas le résultat" aria-label="jet secret">
              {" 🥷"}
            </span>
          )}
          {entree.libelle && <> · {entree.libelle}</>}
        </p>
        {(pour || mise.sousTitre) && <p className="sous-titre-lancer">{[pour && `pour ${pour}`, mise.sousTitre].filter(Boolean).join(" · ")}</p>}
        <div className={`des-lancer ${taille}`}>
          {mise.des.map((d, i) => (
            <canvas style={d.ecarte ? { order: 1 } : undefined} key={i} ref={(c) => void (toiles.current[i] = c)} width={TAILLE_DE} height={TAILLE_DE} aria-hidden="true" />
          ))}
          {mise.plaques.map((_, i) => (
            <canvas key={`p${i}`} className="plaque-lancer" ref={(c) => void (plaques.current[i] = c)} width={(mise.plaques[i].length * 4 - 1) * 2 + 8} height={14} aria-hidden="true" />
          ))}
          {mise.caches > 0 && <span className="discret">+{mise.caches} dés</span>}
        </div>
        <div className={pose ? "verdict-lancer vu" : "verdict-lancer"}>
          {v.genre === "secret" ? (
            <span className="discret secret-lancer">Le MJ lance les dés en secret…</span>
          ) : v.genre === "total" ? (
            <>
              <span className="total-lancer">{v.texte}</span>
              {v.detail && <span className="detail-lancer">{v.detail}</span>}
            </>
          ) : (
            <span className={`mot-verdict ${v.genre}`}>
              {(v.genre === "dragon" || v.genre === "demon") && <canvas className={v.genre === "dragon" ? "effet-verdict miroir" : "effet-verdict"} ref={(c) => void (effets.current[0] = c)} width={16} height={16} />}
              {MOTS[v.genre]}
              {(v.genre === "dragon" || v.genre === "demon") && <canvas className={v.genre === "demon" ? "effet-verdict miroir" : "effet-verdict"} ref={(c) => void (effets.current[1] = c)} width={16} height={16} />}
            </span>
          )}
        </div>
        {pose && degats && <BoutonsDegats entree={entree} moi={moi} />}
      </div>
    </div>
  );
}
