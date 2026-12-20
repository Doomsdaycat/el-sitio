// Dessin à main levée sur les scènes : barre d'options du crayon (commune à la carte et à
// l'illustration), sélecteur de couleur, sélection de traits (déplacer, dupliquer, recolorer,
// effacer) et traits de l'illustration (SVG posé sur l'image). Sur la carte immersive, les traits
// sont dessinés par Konva (CarteDessins.tsx : TraitsCarte).
// Le serveur décide : un trait n'apparaît (ou ne bouge) pour de bon que lorsqu'il revient dans la scène.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { COULEURS_DESSIN, EPAISSEURS_DESSIN, peutModifierTrait, type TraitDessin } from "../../shared/dessin.ts";
import type { Reponse } from "../../shared/messages.ts";
import { BoutonConfirmer } from "./BoutonConfirmer.tsx";
import { socket } from "./connexion.ts";

/** Ce que fait le crayon : tracer, sélectionner des traits, ou effacer un trait (gomme). */
export type ModeDessin = "tracer" | "selection" | "gomme";

export interface ReglagesDessin {
  mode: ModeDessin;
  couleur: string;
  epaisseur: (typeof EPAISSEURS_DESSIN)[number]["id"];
}

/** Réglages du crayon, gardés tant qu'on reste sur la page (couleur : la plus récente). */
export function useReglagesDessin() {
  return useState<ReglagesDessin>(() => ({ mode: "tracer", couleur: couleursRecentes()[0], epaisseur: "moyen" }));
}

/** Épaisseur d'un nouveau trait, en pixels de l'image. */
export function epaisseurTrait(r: ReglagesDessin, largeurImage: number, hauteurImage: number): number {
  const part = EPAISSEURS_DESSIN.find((e) => e.id === r.epaisseur)?.part ?? EPAISSEURS_DESSIN[1].part;
  return Math.max(1, part * Math.max(largeurImage, hauteurImage));
}

/**
 * Ajoute un point au trait en cours s'il est assez loin du précédent (distance en pixels de
 * l'image) : trait lisse, sans milliers de points.
 */
export function ajouterPoint(points: number[], x: number, y: number, distanceMin: number): number[] {
  const n = points.length;
  if (n >= 2 && Math.hypot(points[n - 2] - x, points[n - 1] - y) < distanceMin) return points;
  return [...points, Math.round(x * 10) / 10, Math.round(y * 10) / 10];
}

/** Envoie un trait terminé. Un simple clic devient un point (deux fois le même point). */
export function envoyerTrait(sceneId: string, r: ReglagesDessin, epaisseur: number, points: number[], fin: (r: Reponse) => void) {
  const complet = points.length === 2 ? [...points, points[0], points[1]] : points;
  socket.emit("dessin:ajouter", { sceneId, trait: { couleur: r.couleur, epaisseur, points: complet } }, fin);
}

export function effacerTrait(sceneId: string, id: string, fin: (r: Reponse) => void) {
  socket.emit("dessin:effacer", { sceneId, ids: [id] }, fin);
}

export function annulerTrait(sceneId: string, fin: (r: Reponse) => void) {
  socket.emit("dessin:annuler", { sceneId }, fin);
}

// ---------------------------------------------------------------------------
// Couleurs récentes (retenues par le navigateur de chacun)

const CLE_COULEURS = "brumeland.dessin.couleurs";
const COULEURS_RECENTES_MAX = 6;

export function couleursRecentes(): string[] {
  try {
    const brut = JSON.parse(localStorage.getItem(CLE_COULEURS) ?? "null");
    if (Array.isArray(brut) && brut.length > 0 && brut.every((c) => typeof c === "string" && /^#[0-9a-f]{6}$/.test(c))) {
      return brut.slice(0, COULEURS_RECENTES_MAX);
    }
  } catch {
    // Stockage indisponible : couleurs de départ.
  }
  return COULEURS_DESSIN.map((c) => c.id);
}

function retenirCouleur(c: string): void {
  try {
    const liste = [c, ...couleursRecentes().filter((x) => x !== c)].slice(0, COULEURS_RECENTES_MAX);
    localStorage.setItem(CLE_COULEURS, JSON.stringify(liste));
  } catch {
    // Stockage indisponible : la couleur ne sera pas retenue.
  }
}

// ---------------------------------------------------------------------------
// Icônes (traits simples, couleur du texte)

const CHEMINS_ICONES = {
  crayon: "M4 20l4-1 11-11-3-3L5 16l-1 4z M14 6l3 3",
  selection: "M5 3l14 8-6 2-2 6z",
  gomme: "M8 20h12 M4 15l9-9 6 6-7 7H8z M9 10l6 6",
  annuler: "M9 14L4 9l5-5 M4 9h10a6 6 0 010 12h-3",
  corbeille: "M4 7h16 M10 11v6 M14 11v6 M6 7l1 13h10l1-13 M9 7V4h6v3",
  dupliquer: "M10 8h9a1 1 0 011 1v10a1 1 0 01-1 1H10a1 1 0 01-1-1V9a1 1 0 011-1z M15 8V5a1 1 0 00-1-1H5a1 1 0 00-1 1v9a1 1 0 001 1h4",
  pipette: "M14 4l6 6 M16 6l-9 9-3 5 5-3 9-9",
  chevron: "M6 9l6 6 6-6",
} as const;

export function Icone({ nom, taille = 18 }: { nom: keyof typeof CHEMINS_ICONES; taille?: number }) {
  return (
    <svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={CHEMINS_ICONES[nom]} />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Sélecteur de couleur : carré (clarté, intensité), barre de teinte, code, pipette, récentes

function hexVersTsv(hex: string): { t: number; s: number; v: number } {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  let t = 0;
  if (d > 0) {
    if (max === r) t = ((g - b) / d) % 6;
    else if (max === g) t = (b - r) / d + 2;
    else t = (r - g) / d + 4;
    t = (t * 60 + 360) % 360;
  }
  return { t, s: max === 0 ? 0 : d / max, v: max };
}

function tsvVersHex(t: number, s: number, v: number): string {
  const f = (n: number) => {
    const k = (n + t / 60) % 6;
    const x = v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
    return Math.round(x * 255).toString(16).padStart(2, "0");
  };
  return `#${f(5)}${f(3)}${f(1)}`;
}

const borne = (n: number) => Math.min(1, Math.max(0, n));

/** Une couleur sombre se perd sur le fond de l'interface : on l'entoure alors d'un liseré clair. */
export function estSombre(hex: string): boolean {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b < 70;
}

/** Style d'un aperçu de couleur : la couleur, avec un liseré clair si elle est sombre. */
export const apercuCouleur = (c: string): React.CSSProperties => ({
  background: c,
  boxShadow: estSombre(c) ? "0 0 0 1.5px var(--discret)" : undefined,
});

/** Fenêtre de choix d'une couleur. `surChoix(c, fini)` : fini = la souris est relâchée (ou code validé). */
export function SelecteurCouleur(props: {
  couleur: string;
  surChoix: (c: string, fini: boolean) => void;
  surFermer: () => void;
  /** Position à l'écran (la fenêtre flotte au-dessus de tout, hors des barres qui défilent). */
  position: { left: number; top: number };
}) {
  const [tsv, setTsv] = useState(() => hexVersTsv(props.couleur));
  const [code, setCode] = useState(props.couleur);
  const [recentes] = useState(couleursRecentes);
  const boite = useRef<HTMLDivElement>(null);
  const courante = tsvVersHex(tsv.t, tsv.s, tsv.v);

  // Clic ailleurs (hors de la fenêtre et de sa pastille) ou Échap : on ferme.
  useEffect(() => {
    const dehors = (e: PointerEvent) => {
      const zone = boite.current?.parentElement ?? boite.current;
      if (zone && !zone.contains(e.target as Node)) props.surFermer();
    };
    const echap = (e: KeyboardEvent) => e.key === "Escape" && props.surFermer();
    window.addEventListener("pointerdown", dehors, true);
    window.addEventListener("keydown", echap);
    return () => {
      window.removeEventListener("pointerdown", dehors, true);
      window.removeEventListener("keydown", echap);
    };
  }, [props]);

  function choisir(c: string, fini: boolean) {
    setCode(c);
    if (fini) retenirCouleur(c);
    props.surChoix(c, fini);
  }

  function tsvChoisi(nouveau: { t: number; s: number; v: number }, fini: boolean) {
    setTsv(nouveau);
    choisir(tsvVersHex(nouveau.t, nouveau.s, nouveau.v), fini);
  }

  /** Glisser dans le carré ou la barre : la couleur suit la souris, choisie au relâcher. */
  function suivre(e: React.PointerEvent<HTMLDivElement>, calcul: (fx: number, fy: number) => { t: number; s: number; v: number }) {
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    const lire = (ev: { clientX: number; clientY: number }) => {
      const r = el.getBoundingClientRect();
      return calcul(borne((ev.clientX - r.left) / r.width), borne((ev.clientY - r.top) / r.height));
    };
    let dernier = lire(e);
    tsvChoisi(dernier, false);
    const bouger = (ev: PointerEvent) => {
      dernier = lire(ev);
      tsvChoisi(dernier, false);
    };
    const finir = () => {
      el.removeEventListener("pointermove", bouger);
      el.removeEventListener("pointerup", finir);
      el.removeEventListener("pointercancel", finir);
      tsvChoisi(dernier, true);
    };
    el.addEventListener("pointermove", bouger);
    el.addEventListener("pointerup", finir);
    el.addEventListener("pointercancel", finir);
  }

  function prendre(c: string) {
    setTsv(hexVersTsv(c));
    choisir(c, true);
  }

  const pipette = typeof window !== "undefined" && "EyeDropper" in window;

  return (
    <div ref={boite} className="selecteur-couleur" role="dialog" aria-label="Choisir une couleur" style={props.position}>
      <div
        className="carre-couleur"
        style={{ backgroundColor: tsvVersHex(tsv.t, 1, 1) }}
        onPointerDown={(e) => suivre(e, (fx, fy) => ({ t: tsv.t, s: fx, v: 1 - fy }))}
      >
        <span className="curseur-couleur" style={{ left: `${tsv.s * 100}%`, top: `${(1 - tsv.v) * 100}%` }} />
      </div>
      <div className="barre-teinte" onPointerDown={(e) => suivre(e, (fx) => ({ ...tsv, t: Math.min(359.9, fx * 360) }))}>
        <span className="curseur-teinte" style={{ left: `${(tsv.t / 360) * 100}%` }} />
      </div>
      <div className="ligne-code-couleur">
        <span className="apercu-couleur" style={apercuCouleur(courante)} />
        <label>
          Code
          <input
            value={code}
            maxLength={7}
            spellCheck={false}
            onChange={(e) => {
              const v = e.target.value.trim();
              setCode(v);
              const c = (v.startsWith("#") ? v : `#${v}`).toLowerCase();
              if (/^#[0-9a-f]{6}$/.test(c)) {
                setTsv(hexVersTsv(c));
                choisir(c, true);
              }
            }}
          />
        </label>
        {pipette && (
          <button
            type="button"
            className="secondaire bouton-icone"
            title="Pipette : prendre une couleur sur l'écran"
            aria-label="Pipette : prendre une couleur sur l'écran"
            onClick={async () => {
              try {
                const { sRGBHex } = await new (window as unknown as { EyeDropper: new () => { open: () => Promise<{ sRGBHex: string }> } }).EyeDropper().open();
                if (/^#[0-9a-f]{6}$/i.test(sRGBHex)) prendre(sRGBHex.toLowerCase());
              } catch {
                // Pipette abandonnée (Échap).
              }
            }}
          >
            <Icone nom="pipette" taille={16} />
          </button>
        )}
      </div>
      <div className="couleurs-recentes">
        <span>Récentes</span>
        <div>
          {recentes.map((c) => (
            <button
              key={c}
              type="button"
              className={c === courante ? "pastille-recente actif" : "pastille-recente"}
              style={apercuCouleur(c)}
              title={c}
              aria-label={`Couleur ${c}`}
              onClick={() => prendre(c)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

/** Hauteur du sélecteur, marge comprise (pixels). */
const HAUTEUR_SELECTEUR = 350;

/** Pastille de couleur qui ouvre le sélecteur. */
export function BoutonCouleur(props: { couleur: string; aide: string; surChoix: (c: string, fini: boolean) => void; petit?: boolean }) {
  const [ouvert, setOuvert] = useState<{ left: number; top: number } | null>(null);
  return (
    <span className="choix-couleur">
      <button
        type="button"
        className={[ouvert ? "bouton-couleur actif" : "bouton-couleur", props.petit ? "petit" : ""].join(" ")}
        title={props.aide}
        aria-label={props.aide}
        aria-expanded={ouvert !== null}
        onClick={(e) => {
          if (ouvert) return setOuvert(null);
          // Sous la pastille, sans sortir de la fenêtre (le sélecteur fait 16 rem de large) ; s'il n'y
          // a pas la place dessous, à côté d'elle, remonté juste ce qu'il faut.
          const r = e.currentTarget.getBoundingClientRect();
          if (r.bottom + 6 + HAUTEUR_SELECTEUR > window.innerHeight) {
            return setOuvert({
              left: Math.max(8, Math.min(r.right + 8, window.innerWidth - 272)),
              top: Math.max(8, Math.min(r.top, window.innerHeight - HAUTEUR_SELECTEUR)),
            });
          }
          setOuvert({ left: Math.max(8, Math.min(r.left, window.innerWidth - 272)), top: r.bottom + 6 });
        }}
      >
        <span className="pastille-couleur-dessin" style={apercuCouleur(props.couleur)} />
        {!props.petit && <Icone nom="chevron" taille={12} />}
      </button>
      {ouvert && <SelecteurCouleur couleur={props.couleur} surChoix={props.surChoix} surFermer={() => setOuvert(null)} position={ouvert} />}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Barre du crayon

const OUTILS: [ModeDessin, "crayon" | "selection" | "gomme", string][] = [
  ["tracer", "crayon", "Tracer : dessiner à main levée"],
  ["selection", "selection", "Sélectionner : clic sur un trait (Maj pour en ajouter), ou cadre dans le vide ; glisser pour déplacer, Alt + glisser pour copier"],
  ["gomme", "gomme", "Gomme : cliquer sur un trait pour l'effacer"],
];

/** Ligne 3 de la barre de la scène : outil, couleur, épaisseur, annuler, tout effacer (MJ). */
export function BarreDessin(props: {
  sceneId: string;
  estMj: boolean;
  moiId: number;
  traits: TraitDessin[];
  reglages: ReglagesDessin;
  surReglages: (r: ReglagesDessin) => void;
  surErreur: (e: string | null) => void;
}) {
  const { reglages: r, surReglages } = props;
  const repondre = (x: Reponse) => props.surErreur(x.ok ? null : x.erreur);
  const mesTraits = props.traits.some((t) => t.auteurId === props.moiId);
  return (
    <div className="barre barre-options barre-dessin">
      <span className="segments" role="group" aria-label="Outil de dessin">
        {OUTILS.map(([id, icone, aide]) => (
          <button
            key={id}
            type="button"
            title={aide}
            aria-label={aide}
            aria-pressed={r.mode === id}
            className={r.mode === id ? "segment actif" : "segment"}
            onClick={() => surReglages({ ...r, mode: id })}
          >
            <Icone nom={icone} />
          </button>
        ))}
      </span>
      <span className="separateur-barre" />
      <BoutonCouleur couleur={r.couleur} aide="Couleur du trait" surChoix={(c) => surReglages({ ...r, couleur: c })} />
      <span className="segments" role="group" aria-label="Épaisseur">
        {EPAISSEURS_DESSIN.map((e, i) => (
          <button
            key={e.id}
            type="button"
            title={`Trait ${e.nom.toLowerCase()}`}
            aria-label={`Trait ${e.nom.toLowerCase()}`}
            aria-pressed={r.epaisseur === e.id}
            className={r.epaisseur === e.id ? "segment petit actif" : "segment petit"}
            onClick={() => surReglages({ ...r, epaisseur: e.id, mode: "tracer" })}
          >
            <span className="apercu-epaisseur" style={{ ...apercuCouleur(r.couleur), height: 2 + i * 2.5 }} />
          </button>
        ))}
      </span>
      <span className="separateur-barre" />
      {/* Toujours affichés (grisés s'il n'y a rien à effacer) : le bandeau garde sa taille. */}
      <button
        type="button"
        className="bouton-icone sans-cadre"
        disabled={!mesTraits}
        title="Effacer mon dernier trait (Ctrl + Z, souris sur la scène)"
        aria-label="Effacer mon dernier trait"
        onClick={() => annulerTrait(props.sceneId, repondre)}
      >
        <Icone nom="annuler" />
      </button>
      {props.estMj && (
        <BoutonConfirmer
          variante="secondaire"
          classe="bouton-icone sans-cadre danger-discret"
          desactive={props.traits.length === 0}
          confirmation="Tout effacer ?"
          aide="Effacer tous les dessins de cette scène (deux clics)"
          surConfirmer={() => socket.emit("mj:dessin:toutEffacer", { sceneId: props.sceneId }, repondre)}
        >
          <Icone nom="corbeille" />
        </BoutonConfirmer>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sélection de traits (commune à la carte et à l'illustration ; coordonnées en pixels de l'image)

export interface Point {
  x: number;
  y: number;
}

export interface Boite {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** Cadre qui entoure des traits (épaisseur comprise), ou null. */
export function boiteDesTraits(traits: TraitDessin[]): Boite | null {
  let b: Boite | null = null;
  for (const t of traits) {
    const m = t.epaisseur / 2;
    for (let i = 0; i < t.points.length; i += 2) {
      const x = t.points[i];
      const y = t.points[i + 1];
      b = b
        ? { x1: Math.min(b.x1, x - m), y1: Math.min(b.y1, y - m), x2: Math.max(b.x2, x + m), y2: Math.max(b.y2, y + m) }
        : { x1: x - m, y1: y - m, x2: x + m, y2: y + m };
    }
  }
  return b;
}

const normaliser = (b: Boite): Boite => ({ x1: Math.min(b.x1, b.x2), y1: Math.min(b.y1, b.y2), x2: Math.max(b.x1, b.x2), y2: Math.max(b.y1, b.y2) });

/** Un trait touche le cadre si l'un de ses points y est (les points sont serrés). */
function toucheCadre(t: TraitDessin, b: Boite): boolean {
  for (let i = 0; i < t.points.length; i += 2) {
    const x = t.points[i];
    const y = t.points[i + 1];
    if (x >= b.x1 && x <= b.x2 && y >= b.y1 && y <= b.y2) return true;
  }
  return false;
}

/**
 * Outil Sélectionner : quels traits sont pris, cadre de sélection en cours, glissement (déplacer,
 * ou copier avec Alt). `pas` : décalage d'une copie faite par « Dupliquer » (une case sur la carte).
 * Raccourcis, souris sur la scène : Ctrl + D dupliquer, Suppr effacer, Échap tout lâcher.
 */
export function useSelectionDessin(p: {
  sceneId: string | null;
  traits: TraitDessin[];
  moi: { id: number; role: "mj" | "joueur" };
  actif: boolean;
  pas: number;
  survol: React.MutableRefObject<boolean>;
  repondre: (r: Reponse) => void;
}) {
  const [ids, setIds] = useState<string[]>([]);
  const [glisse, setGlisse] = useState<{ dx: number; dy: number; copie: boolean } | null>(null);
  const [cadre, setCadre] = useState<Boite | null>(null);
  const depart = useRef<{ point: Point; trait: string | null; maj: boolean } | null>(null);
  const enAttente = useRef(false);

  // Seuls comptent les traits qui existent encore et qu'on a le droit de modifier.
  const choisis = p.actif ? p.traits.filter((t) => ids.includes(t.id) && peutModifierTrait(t, p.moi)) : [];
  const idsChoisis = choisis.map((t) => t.id);

  useEffect(() => {
    if (!p.actif) {
      setIds([]);
      setCadre(null);
      depart.current = null;
    }
  }, [p.actif]);

  function presserTrait(t: TraitDessin, point: Point, maj: boolean, alt: boolean) {
    if (enAttente.current) return;
    if (maj) {
      setIds(idsChoisis.includes(t.id) ? idsChoisis.filter((x) => x !== t.id) : [...idsChoisis, t.id]);
      return;
    }
    if (!idsChoisis.includes(t.id)) setIds([t.id]);
    depart.current = { point, trait: t.id, maj: false };
    setGlisse({ dx: 0, dy: 0, copie: alt });
  }

  function presserVide(point: Point, maj: boolean) {
    if (enAttente.current) return;
    if (!maj) setIds([]);
    depart.current = { point, trait: null, maj };
    setCadre({ x1: point.x, y1: point.y, x2: point.x, y2: point.y });
  }

  function bouger(point: Point) {
    const d = depart.current;
    if (!d) return;
    if (cadre) setCadre({ ...cadre, x2: point.x, y2: point.y });
    else if (glisse) setGlisse({ ...glisse, dx: point.x - d.point.x, dy: point.y - d.point.y });
  }

  function relacher() {
    const d = depart.current;
    depart.current = null;
    if (cadre) {
      const b = normaliser(cadre);
      const pris = p.traits.filter((t) => peutModifierTrait(t, p.moi) && toucheCadre(t, b)).map((t) => t.id);
      setIds(d?.maj ? [...new Set([...idsChoisis, ...pris])] : pris);
      setCadre(null);
      return;
    }
    if (!glisse || !p.sceneId) return;
    const sansBouger = Math.abs(glisse.dx) < 0.5 && Math.abs(glisse.dy) < 0.5;
    if (sansBouger) {
      // Simple clic sur un trait d'une sélection : on ne garde que lui.
      if (d?.trait) setIds([d.trait]);
      setGlisse(null);
      return;
    }
    enAttente.current = true;
    const fin = (r: Reponse) => {
      enAttente.current = false;
      p.repondre(r);
      if (r.ok && r.ids) setIds(r.ids);
      setGlisse(null);
    };
    socket.emit(glisse.copie ? "dessin:dupliquer" : "dessin:deplacer", { sceneId: p.sceneId, ids: idsChoisis, dx: glisse.dx, dy: glisse.dy }, fin);
  }

  /** Geste interrompu (deuxième doigt posé) : rien n'est déplacé ni sélectionné. */
  function abandonner() {
    depart.current = null;
    setCadre(null);
    if (!enAttente.current) setGlisse(null);
  }

  function dupliquer() {
    if (!p.sceneId || idsChoisis.length === 0 || enAttente.current) return;
    enAttente.current = true;
    socket.emit("dessin:dupliquer", { sceneId: p.sceneId, ids: idsChoisis, dx: p.pas, dy: p.pas }, (r: Reponse) => {
      enAttente.current = false;
      p.repondre(r);
      if (r.ok && r.ids) setIds(r.ids);
    });
  }

  function effacer() {
    if (!p.sceneId || idsChoisis.length === 0) return;
    socket.emit("dessin:effacer", { sceneId: p.sceneId, ids: idsChoisis }, (r: Reponse) => {
      p.repondre(r);
      if (r.ok) setIds([]);
    });
  }

  function recolorer(couleur: string) {
    if (!p.sceneId || idsChoisis.length === 0) return;
    socket.emit("dessin:couleur", { sceneId: p.sceneId, ids: idsChoisis, couleur }, p.repondre);
  }

  // Raccourcis clavier, souris sur la scène.
  const actions = useRef({ dupliquer, effacer, vider: () => setIds([]) });
  actions.current = { dupliquer, effacer, vider: () => setIds([]) };
  useEffect(() => {
    if (!p.actif) return;
    const surTouche = (e: KeyboardEvent) => {
      const cible = e.target as HTMLElement | null;
      if (cible && (cible.tagName === "INPUT" || cible.tagName === "TEXTAREA" || cible.isContentEditable)) return;
      if (!p.survol.current) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") {
        e.preventDefault();
        actions.current.dupliquer();
      } else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        actions.current.effacer();
      } else if (e.key === "Escape") {
        actions.current.vider();
      }
    };
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, [p.actif, p.survol]);

  const boite = boiteDesTraits(choisis);
  return {
    ids: idsChoisis,
    /** Décalage d'affichage d'un trait (sélection qu'on glisse, hors copie). */
    decalage: (t: TraitDessin): Point | null => (glisse && !glisse.copie && idsChoisis.includes(t.id) ? { x: glisse.dx, y: glisse.dy } : null),
    /** Aperçu des copies pendant un Alt + glisser. */
    fantomes: glisse?.copie && (glisse.dx !== 0 || glisse.dy !== 0) ? choisis.map((t) => ({ trait: t, dx: glisse.dx, dy: glisse.dy })) : [],
    /** Cadre autour de la sélection (déplacée avec elle), pour l'afficher. */
    boite: boite && glisse && !glisse.copie ? { x1: boite.x1 + glisse.dx, y1: boite.y1 + glisse.dy, x2: boite.x2 + glisse.dx, y2: boite.y2 + glisse.dy } : boite,
    cadre: cadre && normaliser(cadre),
    /** Un clic est en cours (glissement ou cadre) : la scène doit suivre la souris. */
    suit: () => depart.current !== null,
    couleur: choisis[0]?.couleur ?? COULEURS_DESSIN[0].id,
    glisse: glisse !== null && (glisse.dx !== 0 || glisse.dy !== 0),
    presserTrait,
    presserVide,
    bouger,
    relacher,
    abandonner,
    dupliquer,
    effacer,
    recolorer,
  };
}

export type SelectionDessin = ReturnType<typeof useSelectionDessin>;

/** Petite barre posée au-dessus de la sélection : dupliquer, couleur, effacer. Position en pixels de la zone. */
export function ActionsSelection(props: { selection: SelectionDessin; x: number; y: number }) {
  const s = props.selection;
  if (s.ids.length === 0 || s.glisse || s.cadre) return null;
  const n = s.ids.length;
  return (
    <div className="actions-selection" style={{ left: Math.max(4, props.x), top: Math.max(4, props.y - 42) }} onPointerDown={(e) => e.stopPropagation()}>
      <button type="button" className="segment avec-texte" title="Dupliquer (Ctrl + D)" onClick={s.dupliquer}>
        <Icone nom="dupliquer" taille={16} />
        Dupliquer
      </button>
      <BoutonCouleur petit couleur={s.couleur} aide={n > 1 ? `Couleur des ${n} traits` : "Couleur du trait"} surChoix={(c, fini) => fini && s.recolorer(c)} />
      <button type="button" className="segment danger-discret" title="Effacer (Suppr)" aria-label="Effacer la sélection" onClick={s.effacer}>
        <Icone nom="corbeille" taille={16} />
      </button>
      {n > 1 && <span className="nombre-selection">{n} traits</span>}
    </div>
  );
}

/** Chemin SVG d'un trait (points en pixels de l'image). */
function cheminSvg(points: number[]): string {
  const p = points.length === 2 ? [...points, ...points] : points;
  let d = `M${p[0]} ${p[1]}`;
  for (let i = 2; i < p.length; i += 2) d += `L${p[i]} ${p[i + 1]}`;
  return d;
}

function RectangleSvg({ b, classe }: { b: Boite; classe: string }): ReactNode {
  return <rect x={b.x1} y={b.y1} width={b.x2 - b.x1} height={b.y2 - b.y1} className={classe} vectorEffect="non-scaling-stroke" />;
}

/**
 * Traits d'une illustration, en SVG posé exactement sur l'image (repère : pixels de l'image).
 * En mode Sélectionner ou Gomme, les traits qu'on peut modifier réagissent à la souris.
 */
export function TraitsIllustration(props: {
  traits: TraitDessin[];
  enCours: { points: number[]; couleur: string; epaisseur: number } | null;
  largeur: number;
  hauteur: number;
  rect: { left: number; top: number; width: number; height: number };
  mode: ModeDessin | null;
  moi: { id: number; role: "mj" | "joueur" };
  selection: SelectionDessin;
  surTraitPresse: (t: TraitDessin, e: React.PointerEvent) => void;
}) {
  const s = props.selection;
  const actifs = props.mode === "selection" || props.mode === "gomme";
  return (
    <svg
      className={actifs ? "calque-dessin actif" : "calque-dessin"}
      viewBox={`0 0 ${props.largeur} ${props.hauteur}`}
      preserveAspectRatio="none"
      style={{ left: props.rect.left, top: props.rect.top, width: props.rect.width, height: props.rect.height }}
    >
      {props.traits.map((t) => {
        const modifiable = actifs && peutModifierTrait(t, props.moi);
        const d = s.decalage(t);
        return (
          <path
            key={t.id}
            d={cheminSvg(t.points)}
            stroke={t.couleur}
            strokeWidth={t.epaisseur}
            transform={d ? `translate(${d.x} ${d.y})` : undefined}
            className={modifiable ? `trait-dessin ${props.mode}` : "trait-dessin"}
            onPointerDown={modifiable ? (e) => props.surTraitPresse(t, e) : undefined}
          />
        );
      })}
      {s.fantomes.map((f) => (
        <path key={`copie-${f.trait.id}`} d={cheminSvg(f.trait.points)} stroke={f.trait.couleur} strokeWidth={f.trait.epaisseur} transform={`translate(${f.dx} ${f.dy})`} className="trait-dessin fantome" />
      ))}
      {props.enCours && props.enCours.points.length >= 2 && (
        <path d={cheminSvg(props.enCours.points)} stroke={props.enCours.couleur} strokeWidth={props.enCours.epaisseur} className="trait-dessin" />
      )}
      {s.boite && <RectangleSvg b={s.boite} classe="boite-selection" />}
      {s.cadre && <RectangleSvg b={s.cadre} classe="cadre-selection" />}
    </svg>
  );
}
