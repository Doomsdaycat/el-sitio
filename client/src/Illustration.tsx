// Scène de type « Illustration » : image en grand, zoom et déplacement à la souris, brouillard
// au pinceau ; pour le MJ, les réglages de l'illustration.

import { lireVueRetenue, retenirVue } from "./vueScene.ts";
import { lireMolette } from "./molette.ts";
import { usePincement } from "./doigt.ts";
import { useEffect, useRef, useState } from "react";
import { BoutonConfirmer } from "./BoutonConfirmer.tsx";
import type { Reponse } from "../../shared/messages.ts";
import { PINCEAU_MAX, PINCEAU_MIN, TRAITS_PAR_ENVOI_MAX, type Brouillard, type TraitBrouillard } from "../../shared/brouillard.ts";
import { urlImage, type Scene as SceneDonnees } from "../../shared/scenes.ts";
import { Bascule } from "./Bascule.tsx";
import { BlocReglages, PanneauReglages } from "./ReglagesScene.tsx";
import { socket } from "./connexion.ts";
import { BROUILLARD, BROUILLARD_OPAQUE, BROUILLARD_TRANSPARENT } from "./couleurs.ts";
import type { TraitDessin } from "../../shared/dessin.ts";
import {
  ajouterPoint,
  ActionsSelection,
  annulerTrait,
  BarreDessin,
  effacerTrait,
  envoyerTrait,
  epaisseurTrait,
  TraitsIllustration,
  useReglagesDessin,
  useSelectionDessin,
} from "./Dessin.tsx";

const ZOOM_MIN = 1;
const ZOOM_MAX = 8;

interface Vue {
  /** Facteur de zoom (1 = image entière). */
  zoom: number;
  /** Décalage de l'image, en pixels. */
  x: number;
  y: number;
}

const VUE_ENTIERE: Vue = { zoom: 1, x: 0, y: 0 };

/**
 * Zoome vers un point du cadre (px, py) en gardant ce point sous la souris,
 * puis empêche l'image de sortir du cadre.
 */
function zoomerVers(vue: Vue, zoom: number, px: number, py: number, l: number, h: number): Vue {
  const z = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom));
  const x = px - ((px - vue.x) * z) / vue.zoom;
  const y = py - ((py - vue.y) * z) / vue.zoom;
  return borner({ zoom: z, x, y }, l, h);
}

function borner(vue: Vue, l: number, h: number): Vue {
  return {
    zoom: vue.zoom,
    x: Math.min(0, Math.max(l - l * vue.zoom, vue.x)),
    y: Math.min(0, Math.max(h - h * vue.zoom, vue.y)),
  };
}

/**
 * Grande image, avec zoom et déplacement personnels (chacun regarde où il veut)
 * et un bouton plein écran.
 */
/** Dessin du brouillard d'une illustration : limite de résolution du calque (plus léger). */
const BROUILLARD_RESOLUTION_MAX = 1600;
const COULEUR_BROUILLARD = BROUILLARD;

/** Dessine les coups de pinceau sur le calque du brouillard (en pixels de l'image × échelle). */
function dessinerBrouillard(ctx: CanvasRenderingContext2D, traits: TraitBrouillard[], echelle: number) {
  const { width, height } = ctx.canvas;
  ctx.globalCompositeOperation = "source-over";
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = COULEUR_BROUILLARD;
  ctx.fillRect(0, 0, width, height);
  for (const t of traits) {
    if ("tout" in t) {
      ctx.globalCompositeOperation = "source-over";
      if (t.reveler) ctx.clearRect(0, 0, width, height);
      else ctx.fillRect(0, 0, width, height);
      continue;
    }
    const x = t.x * echelle;
    const y = t.y * echelle;
    const r = t.r * echelle;
    // Pinceau rond aux bords doux, façon jeu de stratégie.
    const degrade = ctx.createRadialGradient(x, y, r * 0.55, x, y, r);
    degrade.addColorStop(0, BROUILLARD_OPAQUE);
    degrade.addColorStop(1, BROUILLARD_TRANSPARENT);
    ctx.globalCompositeOperation = t.reveler ? "destination-out" : "source-over";
    ctx.fillStyle = degrade;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = COULEUR_BROUILLARD;
}

/**
 * Grande image, avec zoom et déplacement personnels (chacun regarde où il veut), plein écran,
 * et brouillard de guerre au pinceau rond si le MJ l'a activé.
 */
export function Affichage(props: {
  id: string;
  titre: string;
  bandeau?: React.ReactNode;
  /** MJ : menu des scènes, à la place du nom de la scène. */
  entete?: React.ReactNode;
  /** Brouillard de l'illustration (avec la scène, pour que le MJ puisse peindre). */
  brouillard?: Brouillard;
  sceneId?: string;
  estMj?: boolean;
  /** Dessins à main levée de la scène, et qui regarde (pour savoir quels traits il peut modifier). */
  dessins?: TraitDessin[];
  moiId?: number;
}) {
  const { brouillard, sceneId, estMj = false, dessins = [], moiId = 0 } = props;
  const cadre = useRef<HTMLElement>(null);
  const zone = useRef<HTMLDivElement>(null);
  // Même zone, suivie par « état » pour y poser les gestes au doigt une fois affichée.
  const [zoneDoigt, setZoneDoigt] = useState<HTMLDivElement | null>(null);
  useEffect(() => setZoneDoigt(zone.current), []);
  /** Gomme au doigt : trait touché, effacé au lever du doigt (pas si un deuxième doigt se pose). */
  const aGommer = useRef<string | null>(null);
  const calque = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const [pleinEcran, setPleinEcran] = useState(false);
  const [vue, setVue] = useState<Vue>(VUE_ENTIERE);
  const glisse = useRef<{ x: number; y: number } | null>(null);
  const [tailleImage, setTailleImage] = useState<{ l: number; h: number } | null>(null);
  // L'image ne s'affiche qu'une fois chargée et, s'il y a du brouillard, une fois celui-ci dessiné.
  const [pret, setPret] = useState(false);
  const [tailleZone, setTailleZone] = useState<{ l: number; h: number }>({ l: 0, h: 0 });
  // Outil brouillard (MJ) : peindre pour révéler ou recouvrir, avec un pinceau rond.
  const brouillardActif = !!brouillard?.actif;
  const [outil, setOutil] = useState<"deplacer" | "brouillard" | "dessin">("deplacer");
  // Outil dessin (tout le monde) : trait en cours, trait qu'on glisse.
  const [reglagesDessin, setReglagesDessin] = useReglagesDessin();
  const [traitEnCours, setTraitEnCours] = useState<number[] | null>(null);
  const survol = useRef(false);
  const [reveler, setReveler] = useState(true);
  const [taillePinceau, setTaillePinceau] = useState(0.05);
  const [enCours, setEnCours] = useState<TraitBrouillard[]>([]);
  const peint = useRef(false);
  const [curseur, setCurseur] = useState<{ x: number; y: number } | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const outilBrouillard = estMj && brouillardActif && outil === "brouillard";

  // Suit l'entrée et la sortie du plein écran (bouton, ou touche Échap).
  useEffect(() => {
    const suivre = () => {
      setPleinEcran(document.fullscreenElement === cadre.current);
      setVue(VUE_ENTIERE); // la taille du cadre change : on repart de l'image entière
    };
    document.addEventListener("fullscreenchange", suivre);
    return () => document.removeEventListener("fullscreenchange", suivre);
  }, []);

  // Nouvelle image : on revient à l'image entière.
  // Une image déjà dans le cache du navigateur (page rechargée, changement de partie) peut être
  // chargée avant ce moment : son « onLoad » est alors déjà passé, on lit sa taille tout de suite.
  // Vue retenue par le navigateur pour cette scène (zoom et décalage en part du cadre), reprise
  // dès que le cadre est mesuré ; rien n'est écrit avant, pour ne pas l'écraser.
  const vueAReprendre = useRef(true);
  useEffect(() => {
    vueAReprendre.current = true;
    setVue(VUE_ENTIERE);
    setPret(false);
    const img = imageRef.current;
    setTailleImage(img?.complete && img.naturalWidth > 0 ? { l: img.naturalWidth, h: img.naturalHeight } : null);
  }, [props.id]);

  // Brouillard désactivé : on revient à l'outil Déplacer.
  useEffect(() => {
    if (!brouillardActif) setOutil((o) => (o === "brouillard" ? "deplacer" : o));
  }, [brouillardActif]);

  // Ctrl + Z, souris sur l'image, outil Dessin : efface mon dernier trait.
  const outilDessinActif = outil === "dessin" && !!sceneId;
  useEffect(() => {
    if (!outilDessinActif || !sceneId) return;
    const surTouche = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z" || e.shiftKey || !survol.current) return;
      const cible = e.target as HTMLElement | null;
      if (cible && (cible.tagName === "INPUT" || cible.tagName === "TEXTAREA" || cible.isContentEditable)) return;
      e.preventDefault();
      annulerTrait(sceneId, (r) => setErreur(r.ok ? null : r.erreur));
    };
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, [outilDessinActif, sceneId]);

  // Taille du cadre, pour placer le calque du brouillard exactement sur l'image.
  useEffect(() => {
    const el = zone.current;
    if (!el) return;
    const mesurer = () => setTailleZone({ l: el.clientWidth, h: el.clientHeight });
    mesurer();
    const obs = new ResizeObserver(mesurer);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!vueAReprendre.current || tailleZone.l === 0 || tailleZone.h === 0) return;
    vueAReprendre.current = false;
    const retenue = sceneId !== undefined ? lireVueRetenue(sceneId) : null;
    if (retenue) {
      const zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, retenue.zoom));
      setVue(borner({ zoom, x: retenue.a * tailleZone.l, y: retenue.b * tailleZone.h }, tailleZone.l, tailleZone.h));
    }
  }, [tailleZone, props.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (vueAReprendre.current || sceneId === undefined || tailleZone.l === 0 || tailleZone.h === 0) return;
    retenirVue(sceneId, { zoom: vue.zoom, a: vue.x / tailleZone.l, b: vue.y / tailleZone.h });
  }, [vue]); // eslint-disable-line react-hooks/exhaustive-deps

  // Molette : elle zoome vers la souris ; trackpad : pincer zoome, glisser à deux doigts déplace.
  // Écouteur manuel pour pouvoir bloquer le défilement par défaut du navigateur.
  useEffect(() => {
    const el = zone.current;
    if (!el) return;
    const surMolette = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const geste = lireMolette(e);
      if (geste.type === "deplacer") return setVue((v) => borner({ ...v, x: v.x - geste.dx, y: v.y - geste.dy }, r.width, r.height));
      setVue((v) => zoomerVers(v, v.zoom * geste.facteur, e.clientX - r.left, e.clientY - r.top, r.width, r.height));
    };
    el.addEventListener("wheel", surMolette, { passive: false });
    return () => el.removeEventListener("wheel", surMolette);
  }, []);

  /** Zoom par les boutons : vers le centre du cadre. */
  function zoomerAuCentre(facteur: number) {
    const r = zone.current?.getBoundingClientRect();
    if (!r) return;
    setVue((v) => zoomerVers(v, v.zoom * facteur, r.width / 2, r.height / 2, r.width, r.height));
  }

  // Rectangle où l'image est affichée dans le cadre (elle y tient entière, centrée).
  const ajuste = tailleImage && tailleZone.l > 0 ? Math.min(tailleZone.l / tailleImage.l, tailleZone.h / tailleImage.h) : 0;
  const rectImage = tailleImage
    ? {
        left: (tailleZone.l - tailleImage.l * ajuste) / 2,
        top: (tailleZone.h - tailleImage.h * ajuste) / 2,
        width: tailleImage.l * ajuste,
        height: tailleImage.h * ajuste,
      }
    : null;
  const echelleCalque = tailleImage ? Math.min(1, BROUILLARD_RESOLUTION_MAX / Math.max(tailleImage.l, tailleImage.h)) : 1;
  const rayonPinceau = tailleImage ? taillePinceau * Math.max(tailleImage.l, tailleImage.h) : 0;

  // Dessin du brouillard : coups enregistrés + coups en cours (aperçu immédiat pour le MJ).
  useEffect(() => {
    const c = calque.current;
    if (!c || !tailleImage || !brouillardActif) return;
    c.width = Math.round(tailleImage.l * echelleCalque);
    c.height = Math.round(tailleImage.h * echelleCalque);
    const ctx = c.getContext("2d");
    if (ctx) dessinerBrouillard(ctx, [...(brouillard?.traits ?? []), ...enCours], echelleCalque);
    setPret(true);
  }, [brouillard?.traits, enCours, tailleImage, brouillardActif, echelleCalque, rectImage !== null]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sans brouillard, l'image est prête dès qu'elle est chargée.
  useEffect(() => {
    if (tailleImage && !brouillardActif) setPret(true);
  }, [tailleImage, brouillardActif]);

  /** Position de la souris en pixels de l'image. */
  function pointImage(clientX: number, clientY: number): { x: number; y: number } | null {
    const r = zone.current?.getBoundingClientRect();
    if (!r || !rectImage || !ajuste) return null;
    const px = (clientX - r.left - vue.x) / vue.zoom;
    const py = (clientY - r.top - vue.y) / vue.zoom;
    return { x: (px - rectImage.left) / ajuste, y: (py - rectImage.top) / ajuste };
  }

  function ajouterCoup(clientX: number, clientY: number) {
    const p = pointImage(clientX, clientY);
    if (!p) return;
    setEnCours((l) => {
      const dernier = l.at(-1);
      // On ne garde qu'un coup tous les tiers de rayon : trait continu, sans surcharge.
      if (dernier && !("tout" in dernier) && Math.hypot(dernier.x - p.x, dernier.y - p.y) < rayonPinceau / 3) return l;
      return [...l, { x: p.x, y: p.y, r: rayonPinceau, reveler }];
    });
  }

  function terminerCoup() {
    if (!peint.current) return;
    peint.current = false;
    const coups = enCours;
    if (coups.length === 0 || !sceneId) return;
    for (let i = 0; i < coups.length; i += TRAITS_PAR_ENVOI_MAX) {
      const dernierLot = i + TRAITS_PAR_ENVOI_MAX >= coups.length;
      socket.emit("mj:brouillard:peindre", { sceneId, traits: coups.slice(i, i + TRAITS_PAR_ENVOI_MAX) }, (r: Reponse) => {
        setErreur(r.ok ? null : r.erreur);
        // La scène mise à jour arrive avant la réponse : on peut retirer l'aperçu.
        if (dernierLot) setEnCours([]);
      });
    }
  }

  const zoome = vue.zoom > 1.001;
  const crayon = outilDessinActif && reglagesDessin.mode === "tracer";
  const classesZone = ["scene-zone"];
  if (zoome && !outilBrouillard && !crayon) classesZone.push("zoomee");
  if (outilBrouillard) classesZone.push("pinceau");
  if (crayon) classesZone.push("crayon");
  const epaisseurDessin = tailleImage ? epaisseurTrait(reglagesDessin, tailleImage.l, tailleImage.h) : 1;
  const repondreDessin = (r: Reponse) => setErreur(r.ok ? null : r.erreur);
  const modeSelection = outilDessinActif && reglagesDessin.mode === "selection";
  const selection = useSelectionDessin({
    sceneId: sceneId ?? null,
    traits: dessins,
    moi: { id: moiId, role: estMj ? "mj" : "joueur" },
    actif: modeSelection,
    // « Dupliquer » : copie décalée de 2 % de l'image.
    pas: tailleImage ? Math.round(Math.max(tailleImage.l, tailleImage.h) * 0.02) : 20,
    survol,
    repondre: repondreDessin,
  });
  /** Point de l'image → position dans la zone (pour la barre de la sélection). */
  const versZone = (x: number, y: number) =>
    rectImage ? { x: vue.x + (rectImage.left + x * ajuste) * vue.zoom, y: vue.y + (rectImage.top + y * ajuste) * vue.zoom } : { x: 0, y: 0 };

  // Deux doigts : pincer zoome et déplace ; ce que le premier doigt avait commencé est abandonné.
  usePincement(zoneDoigt, {
    surDebut: () => {
      glisse.current = null;
      aGommer.current = null;
      setCurseur(null);
      setTraitEnCours(null);
      selection.abandonner();
      if (peint.current) {
        peint.current = false;
        setEnCours([]);
      }
    },
    surPincer: (facteur, x, y, dx, dy) => {
      if (tailleZone.l === 0) return;
      setVue((v) => zoomerVers(borner({ ...v, x: v.x + dx, y: v.y + dy }, tailleZone.l, tailleZone.h), v.zoom * facteur, x, y, tailleZone.l, tailleZone.h));
    },
  });

  /** Trait terminé : envoyé au serveur ; l'aperçu reste jusqu'au retour de la scène. */
  function finirTrait() {
    const points = traitEnCours;
    if (!points || !sceneId) return;
    if (points.length < 2) {
      setTraitEnCours(null);
      return;
    }
    envoyerTrait(sceneId, reglagesDessin, epaisseurDessin, points, (r) => {
      repondreDessin(r);
      setTraitEnCours(null);
    });
  }

  return (
    <figure className={pleinEcran ? "scene-affichage plein" : "scene-affichage"} ref={cadre}>
      <div className="barres-scene">
        {/* Ligne 1 : la scène (nom, la montrer ou non) et le plein écran. */}
        <div className="barre barre-scene">
          {props.entete ?? <span className="scene-titre">{props.titre}</span>}
          <span className="actions-scene">{props.bandeau}</span>
        </div>
        {/* Ligne 2 : les outils (MJ, si le brouillard est actif) ; la navigation (zoom, plein écran) sur sa propre ligne, à droite. */}
        <div className="barre barre-outils">
          {sceneId && (
            <span className="groupe-outils" role="group" aria-label="Outil">
              <button type="button" className={outil === "deplacer" ? "outil actif" : "outil secondaire"} onClick={() => setOutil("deplacer")}>
                ✋ Déplacer
              </button>
              <button
                type="button"
                title="Dessiner sur l'image (tout le monde le voit)"
                className={outil === "dessin" ? "outil actif" : "outil secondaire"}
                onClick={() => setOutil("dessin")}
              >
                ✏️ Dessin
              </button>
              {estMj && brouillardActif && (
                <button type="button" className={outil === "brouillard" ? "outil actif" : "outil secondaire"} onClick={() => setOutil("brouillard")}>
                  ☁️ Brouillard
                </button>
              )}
            </span>
          )}
          <span className="navigation" role="group" aria-label="Navigation">
            <button type="button" className="secondaire" aria-label="Dézoomer" disabled={!zoome} onClick={() => zoomerAuCentre(1 / 1.5)}>
              −
            </button>
            <span
              className="zoom-valeur"
              title="Molette : zoomer · glisser : se déplacer · double-clic : zoomer ici"
            >
              {Math.round(vue.zoom * 100)} %
            </span>
            <button type="button" className="secondaire" aria-label="Zoomer" disabled={vue.zoom >= ZOOM_MAX} onClick={() => zoomerAuCentre(1.5)}>
              +
            </button>
            <button type="button" className="secondaire" disabled={!zoome} onClick={() => setVue(VUE_ENTIERE)}>
              Ajuster
            </button>
            <button
              type="button"
              className="secondaire"
              onClick={() => {
                if (document.fullscreenElement) void document.exitFullscreen();
                else void cadre.current?.requestFullscreen();
              }}
            >
              {pleinEcran ? "⛶ Quitter le plein écran" : "⛶ Plein écran"}
            </button>
          </span>
        </div>
        {/* Ligne 3 : réglages de l'outil Dessin ou Brouillard. */}
        {outilDessinActif && sceneId && (
          <BarreDessin
            sceneId={sceneId}
            estMj={estMj}
            moiId={moiId}
            traits={dessins}
            reglages={reglagesDessin}
            surReglages={setReglagesDessin}
            surErreur={setErreur}
          />
        )}
        {outilBrouillard && (
          <div className="barre barre-options">
            <span className="nom-options">Brouillard :</span>
            <span className="groupe-outils" role="group" aria-label="Révéler ou recouvrir">
              <button type="button" className={reveler ? "outil actif" : "outil secondaire"} onClick={() => setReveler(true)}>
                Révéler
              </button>
              <button type="button" className={!reveler ? "outil actif" : "outil secondaire"} onClick={() => setReveler(false)}>
                Recouvrir
              </button>
            </span>
            <label className="taille-pinceau">
              <span>🖌 Taille</span>
              <input
                type="range"
                min={PINCEAU_MIN}
                max={PINCEAU_MAX}
                step={0.005}
                value={taillePinceau}
                onChange={(e) => setTaillePinceau(Number(e.target.value))}
              />
            </label>
          </div>
        )}
      </div>
      <div
        ref={zone}
        className={classesZone.join(" ")}
        onPointerEnter={() => (survol.current = true)}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          if (crayon) {
            const p = pointImage(e.clientX, e.clientY);
            if (!p) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            setTraitEnCours([Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10]);
            return;
          }
          if (modeSelection) {
            const p = pointImage(e.clientX, e.clientY);
            if (!p) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            selection.presserVide(p, e.shiftKey);
            return;
          }
          if (outilBrouillard) {
            e.currentTarget.setPointerCapture(e.pointerId);
            peint.current = true;
            ajouterCoup(e.clientX, e.clientY);
            return;
          }
          if (!zoome) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          glisse.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          if (crayon && traitEnCours) {
            const p = pointImage(e.clientX, e.clientY);
            // Un point tous les 3 pixels d'écran environ.
            if (p) setTraitEnCours((l) => (l ? ajouterPoint(l, p.x, p.y, 3 / (ajuste * vue.zoom || 1)) : l));
            return;
          }
          if (selection.suit()) {
            const p = pointImage(e.clientX, e.clientY);
            if (p) selection.bouger(p);
            return;
          }
          if (outilBrouillard) {
            const r = e.currentTarget.getBoundingClientRect();
            setCurseur({ x: e.clientX - r.left, y: e.clientY - r.top });
            if (peint.current) ajouterCoup(e.clientX, e.clientY);
            return;
          }
          const depart = glisse.current;
          if (!depart) return;
          const r = e.currentTarget.getBoundingClientRect();
          const dx = e.clientX - depart.x;
          const dy = e.clientY - depart.y;
          glisse.current = { x: e.clientX, y: e.clientY };
          setVue((v) => borner({ zoom: v.zoom, x: v.x + dx, y: v.y + dy }, r.width, r.height));
        }}
        onPointerUp={() => {
          glisse.current = null;
          if (aGommer.current && sceneId) effacerTrait(sceneId, aGommer.current, repondreDessin);
          aGommer.current = null;
          terminerCoup();
          finirTrait();
          selection.relacher();
        }}
        onPointerCancel={() => {
          glisse.current = null;
          terminerCoup();
          finirTrait();
          selection.relacher();
        }}
        onPointerLeave={() => {
          setCurseur(null);
          survol.current = false;
        }}
        onDoubleClick={(e) => {
          if (outilBrouillard || outilDessinActif) return;
          const r = e.currentTarget.getBoundingClientRect();
          setVue((v) => zoomerVers(v, v.zoom * 2, e.clientX - r.left, e.clientY - r.top, r.width, r.height));
        }}
      >
        <div
          className="scene-contenu"
          style={{
            transform: `translate(${vue.x}px, ${vue.y}px) scale(${vue.zoom})`,
            visibility: pret ? "visible" : "hidden",
          }}
        >
          <img
            ref={imageRef}
            src={urlImage(props.id)}
            alt={props.titre}
            draggable={false}
            onLoad={(e) => setTailleImage({ l: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
          />
          {tailleImage && rectImage && (dessins.length > 0 || traitEnCours) && (
            <TraitsIllustration
              traits={dessins}
              enCours={traitEnCours && { points: traitEnCours, couleur: reglagesDessin.couleur, epaisseur: epaisseurDessin }}
              largeur={tailleImage.l}
              hauteur={tailleImage.h}
              rect={rectImage}
              mode={outilDessinActif ? reglagesDessin.mode : null}
              moi={{ id: moiId, role: estMj ? "mj" : "joueur" }}
              selection={selection}
              surTraitPresse={(t, e) => {
                if (e.button !== 0 || !sceneId) return;
                e.stopPropagation();
                if (reglagesDessin.mode === "gomme") {
                  if (e.pointerType === "touch") {
                    aGommer.current = t.id;
                    return;
                  }
                  effacerTrait(sceneId, t.id, repondreDessin);
                  return;
                }
                const p = pointImage(e.clientX, e.clientY);
                if (!p) return;
                zone.current?.setPointerCapture(e.pointerId);
                selection.presserTrait(t, p, e.shiftKey, e.altKey);
              }}
            />
          )}
          {brouillardActif && rectImage && (
            <canvas
              ref={calque}
              className={estMj ? "calque-brouillard voile" : "calque-brouillard"}
              style={{ left: rectImage.left, top: rectImage.top, width: rectImage.width, height: rectImage.height }}
            />
          )}
        </div>
        {!pret && <p className="chargement-scene discret">Chargement…</p>}
        {modeSelection && selection.boite && <ActionsSelection selection={selection} {...versZone(selection.boite.x1, selection.boite.y1)} />}
        {outilBrouillard && curseur && (
          // Aperçu du pinceau sous la souris.
          <div
            className={reveler ? "curseur-pinceau" : "curseur-pinceau recouvrir"}
            style={{
              left: curseur.x,
              top: curseur.y,
              width: rayonPinceau * ajuste * vue.zoom * 2,
              height: rayonPinceau * ajuste * vue.zoom * 2,
            }}
          />
        )}
      </div>
      {erreur && <p className="erreur">{erreur}</p>}
    </figure>
  );
}

/** MJ : réglages d'une illustration (brouillard de guerre au pinceau), dans le panneau Réglages. */
export function PreparerIllustration(props: { scene: SceneDonnees }) {
  const { scene } = props;
  const [erreur, setErreur] = useState<string | null>(null);
  const repondre = (r: Reponse) => setErreur(r.ok ? null : r.erreur);
  return (
    <PanneauReglages scene={scene}>
      <BlocReglages titre="☁️ Brouillard de guerre">
        <Bascule
          actif={scene.brouillard.actif}
          aide="Les joueurs ne voient que ce que tu dévoiles au pinceau"
          surChangement={(actif) => socket.emit("mj:brouillard:activer", { sceneId: scene.id, actif }, repondre)}
        >
          ☁️ Brouillard sur cette illustration
        </Bascule>
        {scene.brouillard.actif && (
          <>
            <p className="discret petit">
              Les joueurs ne voient que ce que tu dévoiles (toi, tu vois l'image à travers un voile). Choisis
              l'outil <strong>Brouillard</strong> au-dessus de l'image, puis peins pour <strong>Révéler</strong> ou{" "}
              <strong>Recouvrir</strong> ; règle la taille du pinceau avec le curseur.
            </p>
            <div className="boutons-participants">
              <button
                type="button"
                className="secondaire"
                onClick={() => socket.emit("mj:brouillard:peindre", { sceneId: scene.id, traits: [{ tout: true, reveler: true }] }, repondre)}
              >
                Tout révéler
              </button>
              <BoutonConfirmer
                variante="secondaire"
                confirmation="Confirmer : tout recouvrir"
                surConfirmer={() => {
                  socket.emit("mj:brouillard:toutCacher", { sceneId: scene.id }, repondre);
                }}
              >
                Tout recouvrir
              </BoutonConfirmer>
            </div>
          </>
        )}
      </BlocReglages>
      {erreur && <p className="erreur">{erreur}</p>}
    </PanneauReglages>
  );
}

/** Envoie un fichier au serveur, avec la progression. */
