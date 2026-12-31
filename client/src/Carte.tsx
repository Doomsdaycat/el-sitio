// Scène immersive : image, grille, pions ; zoom, règle de mesure et pointeur.
// Dessinée avec Konva (canvas). Le serveur décide : un pion déplacé ne bouge vraiment
// que lorsque le serveur a accepté et renvoyé la nouvelle position.

import { lireVueRetenue, retenirVue } from "./vueScene.ts";
import Konva from "konva";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Group, Image as ImageKonva, Layer, Stage } from "react-konva";
import { caseSous, coinCase, TAILLE_CASE_MAX, TAILLE_CASE_MIN, type Case, type Grille, type Pion } from "../../shared/carte.ts";
import { carteCourante, deplacementDuRound, deplacementRestant, estSonTour, pionsDuCombattant } from "../../shared/combat.ts";
import { deplacement, estFeminin, psMax } from "../../shared/fiche.ts";
import { ETATS, nomEtat } from "../../shared/jets.ts";
import type { Reponse } from "../../shared/messages.ts";
import { casesDuRectangle, cleCase, CASES_PAR_ENVOI_MAX } from "../../shared/brouillard.ts";
import { urlImage, type Scene } from "../../shared/scenes.ts";
import { CADRAGE_NEUTRE, type Cadrage } from "../../shared/cadrage.ts";
import { socket } from "./connexion.ts";
import { ajouterPointeur, ouvrirFichePion, useEtat } from "./etat.ts";
import { PanneauFichePion } from "./FichePnjJeu.tsx";
import { joueurDe, nomPersonnage, useMiens } from "./noms.ts";

import { ApercuBrouillard, casesDeLImage, CoucheBrouillard } from "./CarteBrouillard.tsx";
import { couleurTrace, Eclat, LignesGrille, Mesure, PionCarte, Signal, Trace, TraitsCarte } from "./CarteDessins.tsx";
import {
  ajouterPoint,
  ActionsSelection,
  annulerTrait,
  BarreDessin,
  effacerTrait,
  envoyerTrait,
  epaisseurTrait,
  useReglagesDessin,
  useSelectionDessin,
} from "./Dessin.tsx";
import { Reglage, ReglagesMj } from "./ReglagesCarte.tsx";
import { Bascule } from "./Bascule.tsx";
import { BoutonConfirmer } from "./BoutonConfirmer.tsx";
import { CarteJeuVue } from "./CarteJeuVue.tsx";
import { CoucheDecors } from "./CarteDecors.tsx";
import { ObjetCarte } from "./CarteObjets.tsx";
import { ChoixDecor } from "./ChoixDecor.tsx";
import { casesDeLigne, infosDecor, REGLES_DECOR, type IdDecor } from "../../shared/decors.ts";
import { ICONE_MYSTERE, ICONES_OBJETS, texteIcone, type GenreObjet, type ObjetGrille } from "../../shared/objets.ts";
import { IconeObjet } from "./iconesObjets.tsx";
import { ChoixObjetLibre, EditeurObjetLibre, type ObjetLibre } from "./ObjetLibre.tsx";
import { ChoixContenuCoffre, resumeContenu, useTitresCoffre, type Contenu } from "./ContenuCoffre.tsx";
import { useImageScene, type ImageScene } from "./imageScene.ts";
import { basculerPleinEcran, usePleinEcran } from "./pleinEcran.ts";
import { lireMolette } from "./molette.ts";
import { usePincement } from "./doigt.ts";

/** Espace insécable devant « ; » et « : », pour qu'ils ne passent pas seuls à la ligne. */
const ponctuer = (t: string) => t.replace(/ ([;:])/g, "\u00a0$1");

type Outil = "deplacer" | "regle" | "pointeur" | "dessin" | "brouillard" | "grille" | "objets" | "decors";

/** Geste sur la carte : souris, ou doigt (tablette). */
type GesteCarte = Konva.KonvaEventObject<MouseEvent | TouchEvent>;
/** Bouton gauche de la souris, ou doigt. */
const boutonPrincipal = (e: MouseEvent | TouchEvent) => !("button" in e) || e.button === 0;
/** Distance (px) avant qu'un appui devienne un glissement : un doigt tremble plus qu'une souris. */
const GLISSE_SOURIS = 3;
const GLISSE_DOIGT = 8;

const ZOOM_MAX = 8;
const ZOOM_MIN = 0.5;

/**
 * Taille d'un élément HTML, mise à jour quand elle change.
 * L'élément peut apparaître plus tard (quand une carte est choisie) : on le suit dès qu'il existe.
 */
function useTaille(el: HTMLDivElement | null): { l: number; h: number } {
  const [taille, setTaille] = useState({ l: 0, h: 0 });
  useEffect(() => {
    if (!el) return;
    const mesurer = () => setTaille({ l: el.clientWidth, h: el.clientHeight });
    mesurer();
    const obs = new ResizeObserver(mesurer);
    obs.observe(el);
    return () => obs.disconnect();
  }, [el]);
  return taille;
}

interface Vue {
  x: number;
  y: number;
  /** Zoom par rapport à « carte entière » (1). */
  zoom: number;
}

export function Carte(props: {
  scene: Scene;
  moiId: number;
  estMj: boolean;
  /** Boutons propres au MJ (montrer, préparation…), affichés dans la barre d'outils. */
  bandeau?: React.ReactNode;
  /** MJ : menu des scènes, à la place du nom de la scène. */
  entete?: React.ReactNode;
}) {
  const { scene, moiId, estMj } = props;
  const fiches = useEtat("fiches");
  const cadrages = useEtat("cadrages");
  const presents = useEtat("presents");
  const personnages = useEtat("personnages");
  const miens = useMiens(moiId);
  const estAMoi = (p: Pion) => p.joueurId !== null && miens.includes(p.joueurId);
  const reglesDistantes = useEtat("reglesDistantes");
  const pointeurs = useEtat("pointeurs");
  const reglagesOuverts = useEtat("reglagesOuverts");
  // Fiche d'un pion de PNJ ouverte à droite de la carte (à la place des réglages).
  const pionFiche = useEtat("pionFiche");
  const toutesScenes = useEtat("scenes");
  const ficheOuverte = estMj && pionFiche !== null && !!toutesScenes?.some((s) => s.pions.some((p) => p.id === pionFiche));
  const revelations = useEtat("revelations");
  const annulables = useEtat("annulables");

  const cadre = useRef<HTMLDivElement>(null);
  // Zone de dessin : suivie par « état » (et non par simple référence) pour la mesurer dès qu'elle existe.
  const [zone, setZone] = useState<HTMLDivElement | null>(null);
  const { l, h } = useTaille(zone);
  const image = useImageScene(scene.image.id);
  const [outil, setOutil] = useState<Outil>("deplacer");
  const [vue, setVue] = useState<Vue>({ x: 0, y: 0, zoom: 1 });
  const [maRegle, setMaRegle] = useState<{ de: Case; a: Case } | null>(null);
  // Outil brouillard (MJ) : révéler ou recouvrir, par rectangle ou au pinceau.
  const [brouillardReveler, setBrouillardReveler] = useState(true);
  const [brouillardPinceau, setBrouillardPinceau] = useState(false);
  const [saisie, setSaisie] = useState<{ debut: Case; fin: Case; peintes: Map<string, Case> } | null>(null);
  // Brouillard désactivé (ou autre scène sans brouillard) : on revient à l'outil Déplacer.
  useEffect(() => {
    if (outil === "brouillard" && (!estMj || !scene.brouillard.actif)) setOutil("deplacer");
  }, [outil, estMj, scene.brouillard.actif]);
  const [erreur, setErreur] = useState<string | null>(null);
  const pleinEcran = usePleinEcran();
  const colonneRepliee = useEtat("colonneRepliee");
  // Objets de la grille : ce que le MJ pose (outil Objets), objet survolé (sa carte) et objet
  // dont le MJ a ouvert les actions.
  const cartesJeu = useEtat("cartes");
  const fortunes = cartesJeu.filter((c) => c.genre === "fortune");
  const [genrePose, setGenrePose] = useState<GenreObjet>("fortune");
  // Décors : celui qu'on pose, ou la gomme ; au pinceau ou par rectangle ; cachés aux joueurs ou non.
  const [decorPose, setDecorPose] = useState<IdDecor>("arbre");
  const [decorGomme, setDecorGomme] = useState(false);
  const [decorPinceau, setDecorPinceau] = useState(true);
  const [decorCache, setDecorCache] = useState(false);
  const poseDecor = estMj && outil === "decors";
  /** Case décorée sous le pointeur (son nom et son effet s'affichent). */
  const [caseSurvolee, setCaseSurvolee] = useState<Case | null>(null);
  const [librePose, setLibrePose] = useState<ObjetLibre>({ icone: "", titre: "", texte: "" });
  const [fortunePosee, setFortunePosee] = useState("");
  const [mysterePose, setMysterePose] = useState(false);
  const [contenuPose, setContenuPose] = useState<Contenu>({ tresorId: null, contenu: "" });
  const titresCoffre = useTitresCoffre();
  const [objetSurvole, setObjetSurvole] = useState<string | null>(null);
  const [objetOuvert, setObjetOuvert] = useState<string | null>(null);
  useEffect(() => {
    if (objetOuvert && !scene.objets.some((o) => o.id === objetOuvert)) setObjetOuvert(null);
  }, [objetOuvert, scene.objets]);
  function poserObjet(c: Case) {
    const carteId = genrePose === "fortune" ? fortunePosee || null : null;
    const contenu = genrePose === "coffre" ? contenuPose : genrePose === "libre" ? librePose : {};
    socket.emit("mj:objet:poser", { sceneId: scene.id, genre: genrePose, carteId, ...contenu, col: c.col, lig: c.lig, mystere: mysterePose }, (r: Reponse) =>
      setErreur(r.ok ? null : r.erreur),
    );
  }
  function actionObjet(evenement: "mj:objet:utiliser" | "mj:objet:retirer", id: string) {
    socket.emit(evenement, { sceneId: scene.id, id }, (r: Reponse) => {
      setErreur(r.ok ? null : r.erreur);
      if (r.ok) setObjetOuvert(null);
    });
  }
  // Outil dessin (tout le monde) : réglages du crayon et trait en cours.
  const [reglagesDessin, setReglagesDessin] = useReglagesDessin();
  const [traitEnCours, setTraitEnCours] = useState<number[] | null>(null);
  const outilRef = useRef<Outil>(outil);
  outilRef.current = outil;
  const survolCarte = useRef(false);
  const stage = useRef<Konva.Stage>(null);

  /** Annule mon dernier déplacement de pion (le serveur sait lequel). */
  function annulerDeplacement() {
    socket.emit("carte:annulerDeplacement", {}, (r: Reponse) => setErreur(r.ok ? null : r.erreur));
  }

  // Ctrl + Z quand la souris est sur la carte (et pas dans un champ de saisie) : annuler.
  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z" || e.shiftKey) return;
      const cible = e.target as HTMLElement | null;
      if (cible && (cible.tagName === "INPUT" || cible.tagName === "TEXTAREA" || cible.isContentEditable)) return;
      if (!survolCarte.current) return;
      e.preventDefault();
      // Outil Dessin : Ctrl + Z efface mon dernier trait ; sinon, annule mon dernier déplacement.
      if (outilRef.current === "dessin") annulerTrait(scene.id, (r) => setErreur(r.ok ? null : r.erreur));
      else annulerDeplacement();
    };
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const dernierEnvoiRegle = useRef(0);

  // Échelle « carte entière » : l'image tient dans le cadre.
  const ajuste = image && l > 0 && h > 0 ? Math.min(l / image.width, h / image.height) : 1;
  const echelle = ajuste * vue.zoom;

  /** Revient à la carte entière, centrée. */
  function ajuster() {
    if (!image) return;
    setVue({ zoom: 1, x: (l - image.width * ajuste) / 2, y: (h - image.height * ajuste) / 2 });
  }

  // Nouvelle carte (ou image chargée) : on montre la carte entière. Cadre redimensionné (fiche
  // d'un pion ouverte à côté, plein écran, fenêtre) : on garde le zoom et le même centre. Cadre
  // caché (réglages en pleine page) : rien ne bouge, la vue revient telle quelle.
  const tailleVue = useRef<{ image: ImageScene; l: number; h: number; ajuste: number } | null>(null);
  // Vue retenue par le navigateur pour cette scène (zoom et centre en pixels de l'image) : on n'écrit
  // qu'une fois la vue de la scène posée, pour ne pas écraser celle qu'on va reprendre.
  const vuePosee = useRef(false);
  const dispositionVue = useRef({ pleinEcran, colonneRepliee });
  const remplirJusqua = useRef(0);
  useEffect(() => {
    if (!image || l === 0 || h === 0) return;
    const avant = tailleVue.current;
    tailleVue.current = { image, l, h, ajuste };
    if (!avant || avant.image !== image) {
      vuePosee.current = true;
      const retenue = lireVueRetenue(scene.id);
      if (!retenue) return ajuster();
      const zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, retenue.zoom));
      const nouvelle = ajuste * zoom;
      return setVue({ zoom, x: l / 2 - retenue.a * nouvelle, y: h / 2 - retenue.b * nouvelle });
    }
    if (avant.l === l && avant.h === h) return;
    // Plein écran ou colonne de droite (repliée, rouverte) avec la carte vue en entier : elle
    // remplit le nouveau cadre. Le cadre peut changer deux fois de suite (la barre d'outils passe à
    // la ligne) : on la remplit encore pendant un court instant.
    const bascule = dispositionVue.current.pleinEcran !== pleinEcran || dispositionVue.current.colonneRepliee !== colonneRepliee;
    dispositionVue.current = { pleinEcran, colonneRepliee };
    if (bascule) remplirJusqua.current = Math.abs(vue.zoom - 1) < 0.001 ? performance.now() + 500 : 0;
    if (performance.now() < remplirJusqua.current) return ajuster();
    setVue((v) => {
      const ancienne = avant.ajuste * v.zoom;
      const cx = (avant.l / 2 - v.x) / ancienne;
      const cy = (avant.h / 2 - v.y) / ancienne;
      const zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, ancienne / ajuste));
      const nouvelle = ajuste * zoom;
      return { zoom, x: l / 2 - cx * nouvelle, y: h / 2 - cy * nouvelle };
    });
  }, [image, l, h]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!vuePosee.current || !image || l === 0 || h === 0) return;
    const e = ajuste * vue.zoom;
    retenirVue(scene.id, { zoom: vue.zoom, a: (l / 2 - vue.x) / e, b: (h / 2 - vue.y) / e });
  }, [vue]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Zoome vers un point de l'écran (px, py dans le cadre). */
  function zoomerVers(facteur: number, px: number, py: number) {
    setVue((v) => {
      const zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, v.zoom * facteur));
      const ancienne = ajuste * v.zoom;
      const nouvelle = ajuste * zoom;
      return { zoom, x: px - ((px - v.x) * nouvelle) / ancienne, y: py - ((py - v.y) * nouvelle) / ancienne };
    });
  }

  // Molette : elle zoome vers la souris ; trackpad : pincer zoome, glisser à deux doigts déplace.
  useEffect(() => {
    const el = zone;
    if (!el) return;
    const surMolette = (e: WheelEvent) => {
      e.preventDefault();
      const geste = lireMolette(e);
      if (geste.type === "deplacer") return setVue((v) => ({ ...v, x: v.x - geste.dx, y: v.y - geste.dy }));
      const r = el.getBoundingClientRect();
      zoomerVers(geste.facteur, e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener("wheel", surMolette, { passive: false });
    return () => el.removeEventListener("wheel", surMolette);
  }, [ajuste, zone]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Position de la souris en pixels de l'image. */
  function pointImage(stage: Konva.Stage | null): { x: number; y: number } | null {
    const p = stage?.getPointerPosition();
    if (!p) return null;
    return { x: (p.x - vue.x) / echelle, y: (p.y - vue.y) / echelle };
  }

  function envoyerRegle(mesure: { de: Case; a: Case } | null, forcer = false) {
    const maintenant = Date.now();
    if (!forcer && maintenant - dernierEnvoiRegle.current < 60) return;
    dernierEnvoiRegle.current = maintenant;
    socket.emit("carte:regle", { sceneId: scene.id, mesure });
  }

  const nomDuPion = (p: Pion) => {
    if (p.type === "pnj" || p.joueurId === null) return p.nom;
    const joueur = presents?.find((x) => x.id === joueurDe(personnages, p.joueurId))?.nom ?? "?";
    return nomPersonnage(fiches, p.joueurId, joueur);
  };
  // Image d'un pion : l'avatar de la fiche pour un personnage joueur, l'image choisie par le MJ pour un PNJ.
  const idImageDuPion = (p: Pion): string | null =>
    p.type === "pj" ? (fiches?.find((f) => f.joueurId === p.joueurId)?.avatar ?? null) : p.image;
  const imageDuPion = (p: Pion): string | null => {
    const id = idImageDuPion(p);
    return id ? urlImage(id, "portrait") : null;
  };
  // Cadrage de cette image dans le disque du pion (zoom et centre), ou le centre par défaut.
  const cadrageDuPion = (p: Pion): Cadrage => {
    const id = idImageDuPion(p);
    return (id && cadrages[id]) || CADRAGE_NEUTRE;
  };
  // Points de santé d'un pion : la fiche pour un personnage joueur (tout le monde la voit) ; le
  // combat pour un PNJ (PS suivis par le MJ, jamais envoyés aux joueurs : pas de barre chez eux).
  const vieDuPion = (p: Pion): { actuels: number; max: number; temporaires?: number } | null => {
    if (p.type === "pj") {
      const f = fiches?.find((x) => x.joueurId === p.joueurId);
      return f ? { actuels: f.psActuels, max: psMax(f), temporaires: f.psTemporaires } : null;
    }
    // PNJ de la bibliothèque : PS portés par le pion ; sinon, PS suivis dans le combat.
    return p.ps ?? combat?.combattants.find((x) => x.type === "pnj" && x.pionId === p.id)?.ps ?? null;
  };
  /** États d'un personnage joueur (fiche), montrés au survol de son pion. */
  const etatsDuPion = (p: Pion): string[] => {
    const f = p.type === "pj" ? fiches?.find((x) => x.joueurId === p.joueurId) : undefined;
    return f ? ETATS.filter((e) => f.etats.includes(e.id)).map((e) => nomEtat(e, estFeminin(f))) : [];
  };
  /** Personnage joueur au féminin (marqueurs accordés au survol de son pion). */
  const femininDuPion = (p: Pion): boolean => {
    const f = p.type === "pj" ? fiches?.find((x) => x.joueurId === p.joueurId) : undefined;
    return f ? estFeminin(f) : false;
  };
  const deplacementDuPion = (p: Pion) => {
    const fiche = p.joueurId !== null ? fiches?.find((f) => f.joueurId === p.joueurId) : undefined;
    return fiche ? deplacement(fiche) : null;
  };

  // Combat en cours dans cette scène : pion dont c'est le tour, et déplacement restant du round.
  const combat = useEtat("combat");
  const courante = combat ? carteCourante(combat) : null;
  const combattantActif = courante ? combat?.combattants.find((x) => x.id === courante.combattantId) : undefined;
  const pionActif = (p: Pion) =>
    !!combattantActif &&
    (combattantActif.type === "pj" ? p.joueurId === combattantActif.joueurId : pionsDuCombattant(combattantActif).includes(p.id));
  /** Déplacement autorisé du round pour le pion d'un personnage joueur (tout le monde voit le dépassement). */
  const limiteTrace = (p: Pion): number | null => {
    if (!combat || p.joueurId === null) return null;
    const x = combat.combattants.find((y) => y.type === "pj" && y.joueurId === p.joueurId);
    return deplacementDuRound(x ? combat.mouvements[x.id] : undefined, deplacementDuPion(p));
  };
  /**
   * Déplacement restant affiché en glissant : pour le joueur qui bouge son propre pion, ou pour
   * le MJ qui bouge le pion d'un joueur pendant son tour (il joue à sa place ; ça compte aussi).
   */
  const limiteRound = (p: Pion) => {
    if (!combat || combat.phase !== "round" || p.joueurId === null) return null;
    const concerne = estMj ? estSonTour(combat, p.joueurId) : estAMoi(p);
    if (!concerne) return null;
    const x = combat.combattants.find((y) => y.type === "pj" && y.joueurId === p.joueurId);
    const m = x ? combat.mouvements[x.id] : undefined;
    const dep = deplacementDuPion(p);
    const restant = deplacementRestant(m, dep);
    const total = deplacementDuRound(m, dep);
    return restant === null || total === null ? null : { restant, total };
  };

  // Les pions des personnages joueurs passent au-dessus des PNJ, le sien tout en haut.
  const [pionSurvole, setPionSurvole] = useState<string | null>(null);
  const pionsOrdonnes = useMemo(
    () =>
      [...scene.pions].sort(
        (a, b) =>
          Number(a.id === pionSurvole) - Number(b.id === pionSurvole) ||
          Number(b.etat === "mort") - Number(a.etat === "mort") ||
          Number(a.type === "pj") - Number(b.type === "pj") ||
          Number(estAMoi(a)) - Number(estAMoi(b)),
      ),
    [scene.pions, moiId, personnages, pionSurvole],
  );

  const grille = scene.grille;
  /** Outil Grille (MJ) : la grille est enregistrée avec l'image. */
  const changerGrille = (changement: Partial<Grille>) =>
    socket.emit("mj:grille", { imageId: scene.image.id, grille: { ...grille, ...changement } }, (r: Reponse) => setErreur(r.ok ? null : r.erreur));
  // Règles et pointeurs des autres : seulement ceux de la scène affichée ici.
  const reglesIci = reglesDistantes.filter((r) => r.sceneId === scene.id);
  const pointeursIci = pointeurs.filter((p) => p.sceneId === scene.id);
  const revelationsIci = revelations.filter((r) => r.sceneId === scene.id);

  /** Case au centre de la vue (pour poser un nouveau pion à un endroit visible). */
  const centreVue = (): Case => {
    const c = caseSous((l / 2 - vue.x) / echelle, (h / 2 - vue.y) / echelle, grille);
    return { col: Math.max(0, c.col), lig: Math.max(0, c.lig) };
  };

  const crayon = outil === "dessin" && reglagesDessin.mode === "tracer";
  const curseur = outil === "regle" || outil === "brouillard" || poseDecor || crayon ? "crosshair" : outil === "pointeur" ? "pointer" : "";
  const epaisseurDessin = image ? epaisseurTrait(reglagesDessin, image.width, image.height) : 1;
  const repondreDessin = (r: Reponse) => setErreur(r.ok ? null : r.erreur);
  const modeSelection = outil === "dessin" && reglagesDessin.mode === "selection";
  const selection = useSelectionDessin({
    sceneId: scene.id,
    traits: scene.dessins,
    moi: { id: moiId, role: estMj ? "mj" : "joueur" },
    actif: modeSelection,
    // « Dupliquer » : copie décalée d'une case.
    pas: grille.taille,
    survol: survolCarte,
    repondre: repondreDessin,
  });
  // Brouillard et décors se posent du même geste : au pinceau, ou par rectangle.
  const peint = outil === "brouillard" || poseDecor;
  const auPinceau = poseDecor ? decorPinceau : brouillardPinceau;
  const casesSaisies = saisie
    ? auPinceau
      ? [...saisie.peintes.values()]
      : casesDuRectangle(saisie.debut, saisie.fin)
    : [];

  /** Envoie au serveur les cases révélées ou recouvertes (en plusieurs fois si besoin). */
  function envoyerBrouillard(cases: Case[], reveler: boolean) {
    for (let i = 0; i < cases.length; i += CASES_PAR_ENVOI_MAX) {
      socket.emit(
        "mj:brouillard:modifier",
        { sceneId: scene.id, cases: cases.slice(i, i + CASES_PAR_ENVOI_MAX), reveler },
        (r: Reponse) => setErreur(r.ok ? null : r.erreur),
      );
    }
  }

  /** Pose le décor choisi (ou gomme) sur les cases peintes. */
  function envoyerDecors(cases: Case[]) {
    const decor = decorGomme ? null : decorPose;
    for (let i = 0; i < cases.length; i += CASES_PAR_ENVOI_MAX) {
      socket.emit("mj:decor:peindre", { sceneId: scene.id, cases: cases.slice(i, i + CASES_PAR_ENVOI_MAX), decor, cache: decorCache }, (r: Reponse) =>
        setErreur(r.ok ? null : r.erreur),
      );
    }
  }

  /** Décor sous le pointeur : retenu seulement quand la case change. */
  function survolerDecor(p: { x: number; y: number } | null) {
    const c = p && caseSous(p.x, p.y, grille);
    const decoree = c && scene.decors.cases[cleCase(c)] ? c : null;
    setCaseSurvolee((avant) => (avant?.col === decoree?.col && avant?.lig === decoree?.lig ? avant : decoree));
  }

  // Gestes sur la carte, communs à la souris et au doigt (tablette).
  const presser = (e: GesteCarte) => {
    if ("touches" in e.evt) {
      // Doigt : plus rien n'est « survolé » tant qu'on n'a pas touché un pion ou un objet.
      setPionSurvole(null);
      setObjetSurvole(null);
    }
    setCaseSurvolee(null);
    if (modeSelection) {
      const p = pointImage(e.target.getStage());
      if (p && boutonPrincipal(e.evt)) selection.presserVide(p, e.evt.shiftKey);
      return;
    }
    if (crayon) {
      const p = pointImage(e.target.getStage());
      if (p) setTraitEnCours([Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10]);
      return;
    }
    if (peint) {
      if (!boutonPrincipal(e.evt)) return;
      const p = pointImage(e.target.getStage());
      if (!p) return;
      const c = caseSous(p.x, p.y, grille);
      setSaisie({ debut: c, fin: c, peintes: new Map([[cleCase(c), c]]) });
      return;
    }
    if (outil !== "regle") return;
    const p = pointImage(e.target.getStage());
    if (!p) return;
    const c = caseSous(p.x, p.y, grille);
    setMaRegle({ de: c, a: c });
    envoyerRegle({ de: c, a: c }, true);
  };
  const bouger = (e: GesteCarte) => {
    if (selection.suit()) {
      const p = pointImage(e.target.getStage());
      if (p) selection.bouger(p);
      return;
    }
    if (crayon && traitEnCours) {
      const p = pointImage(e.target.getStage());
      // Un point tous les 3 pixels d'écran environ.
      if (p) setTraitEnCours((l) => (l ? ajouterPoint(l, p.x, p.y, 3 / echelle) : l));
      return;
    }
    if (peint && saisie) {
      const p = pointImage(e.target.getStage());
      if (!p) return;
      const c = caseSous(p.x, p.y, grille);
      if (c.col === saisie.fin.col && c.lig === saisie.fin.lig) return;
      const peintes = auPinceau ? new Map(saisie.peintes) : saisie.peintes;
      if (auPinceau) for (const x of poseDecor ? casesDeLigne(saisie.fin, c) : [c]) peintes.set(cleCase(x), x);
      setSaisie({ ...saisie, fin: c, peintes });
      return;
    }
    if (!maRegle && (outil === "deplacer" || outil === "regle") && "buttons" in e.evt && e.evt.buttons === 0) {
      survolerDecor(pointImage(e.target.getStage()));
    }
    if (outil !== "regle" || !maRegle) return;
    const p = pointImage(e.target.getStage());
    if (!p) return;
    const a = caseSous(p.x, p.y, grille);
    if (a.col === maRegle.a.col && a.lig === maRegle.a.lig) return;
    const mesure = { de: maRegle.de, a };
    setMaRegle(mesure);
    envoyerRegle(mesure);
  };
  const relacher = () => {
    if (selection.suit()) {
      selection.relacher();
      return;
    }
    if (traitEnCours) {
      envoyerTrait(scene.id, reglagesDessin, epaisseurDessin, traitEnCours, (r) => {
        repondreDessin(r);
        setTraitEnCours(null);
      });
      return;
    }
    if (peint && saisie) {
      if (poseDecor) envoyerDecors(casesSaisies);
      else envoyerBrouillard(casesSaisies, brouillardReveler);
      setSaisie(null);
      return;
    }
    if (outil !== "regle" || !maRegle) return;
    setMaRegle(null);
    envoyerRegle(null, true);
  };
  const quitter = () => {
    setCaseSurvolee(null);
    if (selection.suit()) selection.relacher();
    if (traitEnCours) {
      envoyerTrait(scene.id, reglagesDessin, epaisseurDessin, traitEnCours, (r) => {
        repondreDessin(r);
        setTraitEnCours(null);
      });
    }
    if (saisie) setSaisie(null);
    if (maRegle) {
      setMaRegle(null);
      envoyerRegle(null, true);
    }
  };
  const cliquer = (e: GesteCarte) => {
    if (outil === "objets" && boutonPrincipal(e.evt)) {
      const p = pointImage(e.target.getStage());
      if (p) poserObjet(caseSous(p.x, p.y, grille));
      return;
    }
    if (outil === "deplacer" && objetOuvert) setObjetOuvert(null);
    // Au doigt : toucher un décor montre son effet, comme le survol.
    if (outil === "deplacer" && !("button" in e.evt)) survolerDecor(pointImage(e.target.getStage()));
    if (outil !== "pointeur") return;
    const p = pointImage(e.target.getStage());
    if (!p) return;
    ajouterPointeur(scene.id, "Toi", p.x, p.y);
    socket.emit("carte:pointeur", { sceneId: scene.id, ...p });
  };

  /** Deuxième doigt posé : ce que le premier avait commencé est abandonné, rien n'est envoyé. */
  const abandonGlisse = useRef(false);
  function abandonner() {
    abandonGlisse.current = true;
    for (const n of stage.current?.find((x: Konva.Node) => x.isDragging()) ?? []) n.stopDrag();
    abandonGlisse.current = false;
    selection.abandonner();
    setTraitEnCours(null);
    setSaisie(null);
    if (maRegle) {
      setMaRegle(null);
      envoyerRegle(null, true);
    }
  }
  usePincement(zone, {
    surDebut: abandonner,
    surPincer: (facteur, x, y, dx, dy) => {
      setVue((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
      zoomerVers(facteur, x, y);
    },
  });

  /** Place d'une bulle à côté d'une case, sans sortir du cadre. */
  function placeBulle(c: Case): React.CSSProperties {
    const coin = coinCase(c, grille);
    const x = vue.x + (coin.x + grille.taille) * echelle + 8;
    const y = vue.y + coin.y * echelle;
    // Dans la moitié basse de la scène, la bulle remonte (son bas sur le bas de la case).
    const bas = vue.y + (coin.y + grille.taille) * echelle;
    const vertical = y > h / 2 ? { bottom: Math.max(4, h - bas) } : { top: Math.max(4, y) };
    return x + 300 > l ? { right: l - (vue.x + coin.x * echelle) + 8, ...vertical } : { left: x, ...vertical };
  }

  const sousUnPion = (o: ObjetGrille) =>
    scene.pions.some((p) => o.col >= p.col && o.col < p.col + p.taille && o.lig >= p.lig && o.lig < p.lig + p.taille);
  const dessinerObjet = (o: ObjetGrille) => (
    <ObjetCarte
      key={o.id}
      objet={o}
      grille={grille}
      echelle={echelle}
      pastille={sousUnPion(o)}
      estMj={estMj}
      deplacable={estMj && outil === "deplacer"}
      surDeplacer={(col, lig) =>
        socket.emit("mj:objet:deplacer", { sceneId: scene.id, id: o.id, col, lig }, (r: Reponse) => setErreur(r.ok ? null : r.erreur))
      }
      abandon={abandonGlisse}
      surSurvol={(oui) => setObjetSurvole((avant) => (oui ? o.id : avant === o.id ? null : avant))}
      surClic={estMj && outil === "deplacer" ? () => setObjetOuvert(o.id) : undefined}
    />
  );

  return (
    // Réglages ouverts : ils prennent toute la place de la scène (seule la barre du nom reste) ;
    // la fiche d'un pion, elle, s'ouvre à droite de la carte.
    <div className={!estMj ? "carte-combat" : ficheOuverte ? "carte-combat avec-reglages" : reglagesOuverts ? "carte-combat reglages-plein" : "carte-combat"}>
      <figure className={pleinEcran ? "carte-cadre plein" : "carte-cadre"} ref={cadre}>
        <div className="barres-scene">
          {/* Ligne 1 : la scène (nom, la montrer ou non) et le plein écran. */}
          <div className="barre barre-scene">
            {props.entete ?? <span className="scene-titre">{scene.nom}</span>}
            <span className="actions-scene">{props.bandeau}</span>
          </div>
          {/* Ligne 2 : les outils (et l'annulation, après Déplacer) à gauche ; la navigation (zoom, plein écran) sur sa propre ligne, à droite. */}
          <div className="barre barre-outils">
            <span className="groupe-outils" role="group" aria-label="Outil">
              {(
                [
                  ["deplacer", "🥾 Déplacer", "Glisser la carte ou un pion"],
                  ["regle", "📏 Règle", "Mesurer une distance (tout le monde la voit)"],
                  ["pointeur", "👉 Pointer du doigt", "Cliquer pour montrer un endroit à tous"],
                  ["dessin", "✏️ Dessin", "Dessiner sur la carte (tout le monde le voit)"],
                  ...(estMj && scene.brouillard.actif
                    ? ([["brouillard", "☁️ Brouillard", "Révéler ou recouvrir des zones de la carte"]] as const)
                    : []),
                  ...(estMj ? ([["objets", "🧰 Objets", "Poser sur la carte une arme de fortune, un coffre ou un objet libre"]] as const) : []),
                  ...(estMj ? ([["decors", "🌳 Décors", "Placer des arbres, des murs, une rivière, des plateformes… : clique sur une case, ou glisse sur plusieurs"]] as const) : []),
                  ...(estMj ? ([["grille", "📐 Grille", "Caler la grille sur celle dessinée sur l'image"]] as const) : []),
                ] as const
              ).map(([id, nom, aide]) => (
                <Fragment key={id}>
                  <button
                    type="button"
                    title={aide}
                    className={outil === id ? "outil actif" : "outil secondaire"}
                    onClick={() => setOutil(id)}
                  >
                    {nom}
                  </button>
                  {/* Annuler un déplacement : juste après l'outil Déplacer, seulement s'il y a quelque chose à annuler. */}
                  {id === "deplacer" && annulables > 0 && (
                    <button
                      type="button"
                      className="secondaire bouton-annuler"
                      title="Annuler mon dernier déplacement (Ctrl + Z, souris sur la carte)"
                      aria-label="Annuler mon dernier déplacement"
                      onClick={annulerDeplacement}
                    >
                      <span className="botte-barree">🥾</span>
                    </button>
                  )}
                </Fragment>
              ))}
            </span>
            <span className="navigation" role="group" aria-label="Navigation">
              <button type="button" className="secondaire" aria-label="Dézoomer" onClick={() => zoomerVers(1 / 1.5, l / 2, h / 2)}>
                −
              </button>
              <span className="zoom-valeur">{Math.round(vue.zoom * 100)} %</span>
              <button type="button" className="secondaire" aria-label="Zoomer" onClick={() => zoomerVers(1.5, l / 2, h / 2)}>
                +
              </button>
              <button type="button" className="secondaire" onClick={ajuster}>
                Ajuster
              </button>
              <button
                type="button"
                className="secondaire"
                onClick={basculerPleinEcran}
              >
                {pleinEcran ? "⛶ Quitter le plein écran" : "⛶ Plein écran"}
              </button>
            </span>
          </div>
          {/* Ligne 3 : réglages de l'outil Dessin ou Brouillard. */}
          {outil === "dessin" && (
            <BarreDessin
              sceneId={scene.id}
              estMj={estMj}
              moiId={moiId}
              traits={scene.dessins}
              reglages={reglagesDessin}
              surReglages={setReglagesDessin}
              surErreur={setErreur}
            />
          )}
          {outil === "objets" && (
            <div className="barre barre-options">
              <span className="nom-options">Poser :</span>
              <span className="groupe-outils" role="group" aria-label="Objet à poser">
                <button type="button" className={genrePose === "fortune" ? "outil actif" : "outil secondaire"} onClick={() => setGenrePose("fortune")}>
                  🪵 Arme de fortune
                </button>
                <button
                  type="button"
                  className={genrePose === "coffre" ? "outil actif" : "outil secondaire"}
                  title="Son contenu : un trésor au hasard, une carte choisie ou un texte écrit. Le MJ l'ouvre à la main."
                  onClick={() => setGenrePose("coffre")}
                >
                  <IconeObjet icone={ICONES_OBJETS.coffre} /> Coffre
                </button>
                <button
                  type="button"
                  className={genrePose === "libre" ? "outil actif" : "outil secondaire"}
                  title="Un objet sans action : son emoji, son nom et une description que tout le monde lit au survol."
                  onClick={() => setGenrePose("libre")}
                >
                  {ICONES_OBJETS.libre} Objet libre
                </button>
              </span>
              {/* Un seul choix, juste après les boutons : l'arme, le contenu du coffre… */}
              <span className="choix-objet">
                {genrePose === "fortune" ? (
                  <select value={fortunePosee} onChange={(e) => setFortunePosee(e.target.value)} aria-label="Arme de fortune à poser">
                    <option value="">🎲 Au hasard</option>
                    {fortunes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {texteIcone(c.icone || ICONES_OBJETS.fortune)}
                        {c.titre}
                      </option>
                    ))}
                  </select>
                ) : genrePose === "coffre" ? (
                  <ChoixContenuCoffre valeur={contenuPose} surChangement={setContenuPose} />
                ) : (
                  <ChoixObjetLibre valeur={librePose} surChangement={setLibrePose} />
                )}
              </span>
              <span className="a-droite-objets" />
              <Bascule petit actif={mysterePose} aide="Les joueurs voient un « ? » sans nom. Clique ensuite sur une case pour poser l'objet." surChangement={setMysterePose}>
                <IconeObjet icone={ICONE_MYSTERE} /> Mystère
              </Bascule>
              {fortunes.length === 0 && genrePose === "fortune" && <span className="discret petit">Aucune arme de fortune : Gestion › Cartes.</span>}
            </div>
          )}
          {outil === "decors" && (
            <div className="barre barre-options">
              <span className="nom-options">Décor :</span>
              <ChoixDecor
                decor={decorPose}
                gomme={decorGomme}
                nombre={Object.keys(scene.decors.cases).length}
                choisir={(d) => {
                  setDecorPose(d);
                  setDecorGomme(false);
                }}
                viderTout={() => socket.emit("mj:decor:vider", { sceneId: scene.id }, (r: Reponse) => setErreur(r.ok ? null : r.erreur))}
              />
              <button
                type="button"
                className={decorGomme ? "outil actif" : "outil secondaire"}
                aria-pressed={decorGomme}
                title="Enlever les décors des cases où l'on passe"
                onClick={() => setDecorGomme(!decorGomme)}
              >
                🧽 Gomme
              </button>
              <span className="groupe-outils" role="group" aria-label="Forme">
                <button type="button" className={decorPinceau ? "outil actif" : "outil secondaire"} title="Case par case : clique, ou glisse" aria-label="Case par case" onClick={() => setDecorPinceau(true)}>
                  🖌
                </button>
                <button type="button" className={!decorPinceau ? "outil actif" : "outil secondaire"} title="Remplir un rectangle" aria-label="Zone" onClick={() => setDecorPinceau(false)}>
                  ▭
                </button>
              </span>
              <Bascule petit actif={decorCache} aide="Les décors posés maintenant ne se voient que chez toi. Pour les montrer, repasse dessus sans « Caché »." surChangement={setDecorCache}>
                🙈 Caché
              </Bascule>
            </div>
          )}
          {outil === "grille" && (
            <div className="barre barre-options options-grille">
              <span
                className="nom-options"
                title={`La grille est liée à l'image « ${scene.image.nom} » : elle vaut pour toutes les scènes qui l'utilisent. 1 case = 2 m.`}
              >
                Grille :
              </span>
              <Reglage nom="Case (px)" valeur={grille.taille} pas={1} min={TAILLE_CASE_MIN} max={TAILLE_CASE_MAX} surChangement={(v) => changerGrille({ taille: v })} />
              <Reglage nom="Décalage ↔" valeur={grille.decalageX} pas={1} surChangement={(v) => changerGrille({ decalageX: v })} />
              <Reglage nom="Décalage ↕" valeur={grille.decalageY} pas={1} surChangement={(v) => changerGrille({ decalageY: v })} />
              <Bascule petit actif={grille.visible} aide="Montrer ou cacher les lignes de la grille (à tous)" surChangement={(visible) => changerGrille({ visible })}>
                # Visible
              </Bascule>
            </div>
          )}
          {outil === "brouillard" && (
            <div className="barre barre-options">
              <span className="nom-options">Brouillard :</span>
              <span className="groupe-outils" role="group" aria-label="Révéler ou recouvrir">
                <button type="button" className={brouillardReveler ? "outil actif" : "outil secondaire"} onClick={() => setBrouillardReveler(true)}>
                  Révéler
                </button>
                <button type="button" className={!brouillardReveler ? "outil actif" : "outil secondaire"} onClick={() => setBrouillardReveler(false)}>
                  Recouvrir
                </button>
              </span>
              <span className="groupe-outils" role="group" aria-label="Forme">
                <button type="button" className={!brouillardPinceau ? "outil actif" : "outil secondaire"} title="Tracer un rectangle" onClick={() => setBrouillardPinceau(false)}>
                  ▭ Zone
                </button>
                <button type="button" className={brouillardPinceau ? "outil actif" : "outil secondaire"} title="Peindre case par case" onClick={() => setBrouillardPinceau(true)}>
                  🖌 Case par case
                </button>
              </span>
            </div>
          )}
        </div>

        <div
          className="carte-zone"
          ref={setZone}
          style={{ cursor: curseur }}
          onMouseEnter={() => (survolCarte.current = true)}
          onMouseLeave={() => (survolCarte.current = false)}
          onPointerDownCapture={(e) => (Konva.dragDistance = e.pointerType === "touch" ? GLISSE_DOIGT : GLISSE_SOURIS)}
        >
          {l > 0 && h > 0 && (
            <Stage
              ref={stage}
              width={l}
              height={h}
              onMouseDown={presser}
              onMouseMove={bouger}
              onMouseUp={relacher}
              onMouseLeave={quitter}
              onClick={cliquer}
              onTouchStart={presser}
              onTouchMove={bouger}
              onTouchEnd={relacher}
              onTap={cliquer}
            >
              <Layer>
                <Group
                  x={vue.x}
                  y={vue.y}
                  scaleX={echelle}
                  scaleY={echelle}
                  draggable={outil === "deplacer"}
                  onDragMove={(e) => {
                    if (e.target === e.currentTarget) setVue((v) => ({ ...v, x: e.target.x(), y: e.target.y() }));
                  }}
                  onDragEnd={(e) => {
                    if (e.target === e.currentTarget) setVue((v) => ({ ...v, x: e.target.x(), y: e.target.y() }));
                  }}
                >
                  {image && <ImageKonva image={image.element} width={image.width} height={image.height} />}
                  {image && Object.keys(scene.decors.cases).length > 0 && <CoucheDecors decors={scene.decors} grille={grille} l={image.width} h={image.height} />}
                  {image && grille.visible && (
                    <LignesGrille grille={grille} l={image.width} h={image.height} echelle={echelle} />
                  )}
                  {/* Dessins : sous le brouillard (cachés aux joueurs comme la carte) et sous les pions. */}
                  <TraitsCarte
                    traits={scene.dessins}
                    enCours={traitEnCours && { points: traitEnCours, couleur: reglagesDessin.couleur, epaisseur: epaisseurDessin }}
                    echelle={echelle}
                    mode={outil === "dessin" ? reglagesDessin.mode : null}
                    moi={{ id: moiId, role: estMj ? "mj" : "joueur" }}
                    selection={selection}
                    surPresser={(t, maj, alt) => {
                      const p = pointImage(stage.current);
                      if (p) selection.presserTrait(t, p, maj, alt);
                    }}
                    surEffacer={(t) => effacerTrait(scene.id, t.id, repondreDessin)}
                  />
                  {image && scene.brouillard.actif && (
                    <CoucheBrouillard brouillard={scene.brouillard} grille={grille} l={image.width} h={image.height} estMj={estMj} />
                  )}
                  {saisie && casesSaisies.length > 0 && (
                    <ApercuBrouillard cases={casesSaisies} grille={grille} reveler={poseDecor ? !decorGomme : brouillardReveler} echelle={echelle} />
                  )}
                  {scene.objets.filter((o) => !sousUnPion(o)).map(dessinerObjet)}
                  {combat?.phase === "round" &&
                    scene.pions.map((p) =>
                      combat.traces[p.id] ? (
                        <Trace
                          key={`trace-${p.id}`}
                          points={combat.traces[p.id]}
                          taille={p.taille}
                          grille={grille}
                          echelle={echelle}
                          actif={pionActif(p)}
                          couleur={couleurTrace(p)}
                          limite={limiteTrace(p)}
                        />
                      ) : null,
                    )}
                  {pionsOrdonnes.map((p) => (
                    <PionCarte
                      key={p.id}
                      pion={p}
                      nom={nomDuPion(p)}
                      image={imageDuPion(p)}
                      cadrage={cadrageDuPion(p)}
                      vie={vieDuPion(p)}
                      etats={etatsDuPion(p)}
                      feminin={femininDuPion(p)}
                      grille={grille}
                      echelle={echelle}
                      deplacable={outil === "deplacer" && (estMj || estAMoi(p))}
                      deplacementMax={deplacementDuPion(p)}
                      limiteRound={limiteRound(p)}
                      actif={pionActif(p)}
                      revele={revelationsIci.some((r) => r.pionId === p.id)}
                      survole={pionSurvole === p.id}
                      surSurvol={(oui) => setPionSurvole((avant) => (oui ? p.id : avant === p.id ? null : avant))}
                      surClic={estMj && outil === "deplacer" ? () => ouvrirFichePion(p.id) : undefined}
                      surErreur={setErreur}
                      abandon={abandonGlisse}
                    />
                  ))}
                  {/* Objet dont la case est occupée : pastille au-dessus du pion, visible et cliquable. */}
                  {scene.objets.filter(sousUnPion).map(dessinerObjet)}
                  {reglesIci.map((r) => (
                    <Mesure key={r.auteurId} de={r.de} a={r.a} grille={grille} echelle={echelle} auteur={r.auteur} />
                  ))}
                  {maRegle && <Mesure de={maRegle.de} a={maRegle.a} grille={grille} echelle={echelle} />}
                  {revelationsIci.map((r) => {
                    const p = scene.pions.find((x) => x.id === r.pionId);
                    if (!p) return null;
                    const coin = coinCase(p, grille);
                    const demi = (p.taille * grille.taille) / 2;
                    return <Eclat key={r.cle} x={coin.x + demi} y={coin.y + demi} rayon={demi * 0.85} />;
                  })}
                  {pointeursIci.map((p) => (
                    <Signal key={p.cle} x={p.x} y={p.y} auteur={p.auteur} echelle={echelle} />
                  ))}
                </Group>
              </Layer>
            </Stage>
          )}
          {!image && <p className="chargement-scene discret">Chargement de la carte…</p>}
          {(() => {
            // Décor survolé : son nom et son effet, en petit, si aucun pion ni objet n'est survolé.
            const decor = caseSurvolee && !pionSurvole && !objetSurvole && !objetOuvert ? scene.decors.cases[cleCase(caseSurvolee)] : undefined;
            if (!caseSurvolee || !decor) return null;
            const d = infosDecor(decor);
            return (
              <div className="bulle-objet bulle-decor" key={cleCase(caseSurvolee)} style={placeBulle(caseSurvolee)}>
                <strong>{d.nom}</strong>
                <span>{ponctuer(d.effet)}</span>
                {REGLES_DECOR[decor]?.map((regle) => (
                  <span key={regle} className="discret">
                    {ponctuer(regle)}
                  </span>
                ))}
                {scene.decors.caches.includes(cleCase(caseSurvolee)) && <span className="discret">🙈 Caché aux joueurs</span>}
              </div>
            );
          })()}
          {(() => {
            // Carte de l'objet survolé, puis actions de l'objet ouvert (MJ), posées à côté de sa case.
            const montre = scene.objets.find((o) => o.id === (objetOuvert ?? objetSurvole));
            if (!montre || saisie) return null;
            return (
              <div className="bulle-objet" style={placeBulle(montre)}>
                {estMj && objetOuvert === montre.id && (
                  <div className="actions-objet">
                    {montre.genre !== "libre" && (
                      <button type="button" className="secondaire" onClick={() => actionObjet("mj:objet:utiliser", montre.id)}>
                        {montre.genre === "fortune" ? "⚔️ Utiliser" : "🔓 Ouvrir"}
                      </button>
                    )}
                    <button
                      type="button"
                      className={montre.cache ? "secondaire actif" : "secondaire"}
                      onClick={() =>
                        socket.emit("mj:objet:cacher", { sceneId: scene.id, id: montre.id, cache: !montre.cache }, (r: Reponse) =>
                          setErreur(r.ok ? null : r.erreur),
                        )
                      }
                    >
                      {montre.cache ? "👁️ Montrer" : "🙈 Cacher"}
                    </button>
                    <button
                      type="button"
                      className={montre.mystere ? "secondaire actif" : "secondaire"}
                      title="Les joueurs voient un « ? » sans nom"
                      onClick={() =>
                        socket.emit("mj:objet:mystere", { sceneId: scene.id, id: montre.id, mystere: !montre.mystere }, (r: Reponse) =>
                          setErreur(r.ok ? null : r.erreur),
                        )
                      }
                    >
                      <IconeObjet icone={ICONE_MYSTERE} /> {montre.mystere ? "Plus mystère" : "Mystère"}
                    </button>
                    <BoutonConfirmer variante="lien" confirmation="Retirer ?" surConfirmer={() => actionObjet("mj:objet:retirer", montre.id)}>
                      ✕ Retirer
                    </BoutonConfirmer>
                    <button type="button" className="lien fermer-objet" aria-label="Fermer" onClick={() => setObjetOuvert(null)}>
                      Fermer
                    </button>
                    {montre.genre === "libre" && (
                      <EditeurObjetLibre
                        valeur={{ icone: montre.icone, titre: montre.titre, texte: montre.texte }}
                        enregistrer={(v) =>
                          socket.emit("mj:objet:modifier", { sceneId: scene.id, id: montre.id, ...v }, (r: Reponse) => setErreur(r.ok ? null : r.erreur))
                        }
                      />
                    )}
                    {montre.genre === "coffre" && (
                      <div className="contenu-objet">
                        <ChoixContenuCoffre
                          aLaFin
                          valeur={{ tresorId: montre.tresor, contenu: montre.contenu }}
                          surChangement={(c) =>
                            socket.emit("mj:objet:contenu", { sceneId: scene.id, id: montre.id, ...c }, (r: Reponse) => setErreur(r.ok ? null : r.erreur))
                          }
                        />
                      </div>
                    )}
                  </div>
                )}
                {montre.genre === "libre" && (estMj || montre.texte) ? (
                  // Objet libre : son nom et sa description, pour tout le monde.
                  <div className="carte-jeu">
                    <header>
                      <h4>{montre.titre}</h4>
                    </header>
                    {montre.texte ? <p className="texte-objet-libre-lu">{montre.texte}</p> : <p className="petit discret">Pas de description.</p>}
                  </div>
                ) : !estMj ? (
                  <span className="nom-objet">
                    {montre.titre}
                  </span>
                ) : montre.genre === "fortune" ? (
                  <CarteJeuVue
                    carte={{ id: montre.id, genre: "fortune", titre: montre.titre, texte: montre.texte, valeur: null, de: null, lignes: [] }}
                  />
                ) : (
                  <div className="carte-jeu">
                    <header>
                      <h4>Coffre</h4>
                    </header>
                    <p className="petit">
                      <strong>Contenu :</strong> {resumeContenu({ tresorId: montre.tresor, contenu: montre.contenu }, titresCoffre)}
                    </p>
                    <p className="petit discret">Ouvre-le à la main (clic sur le coffre) : son contenu entre au journal, en secret.</p>
                  </div>
                )}
                {estMj && (montre.cache || montre.mystere) && (
                  <p className="nom-objet discret">
                    {montre.cache && "🙈 Caché aux joueurs"}
                    {montre.cache && montre.mystere && " · "}
                    {montre.mystere && (
                      <>
                        <IconeObjet icone={ICONE_MYSTERE} /> « ??? » pour les joueurs
                      </>
                    )}
                  </p>
                )}
              </div>
            );
          })()}
          {modeSelection && selection.boite && (
            <ActionsSelection selection={selection} x={vue.x + selection.boite.x1 * echelle} y={vue.y + selection.boite.y1 * echelle} />
          )}
        </div>
      </figure>
      {estMj && ficheOuverte && <PanneauFichePion key={pionFiche} />}
      {estMj && reglagesOuverts && !ficheOuverte && (
        <ReglagesMj
          scene={scene}
          centreVue={centreVue}
          nomDuPion={nomDuPion}
          nomDuJoueur={(joueurId) => nomPersonnage(fiches, joueurId, presents?.find((x) => x.id === joueurDe(personnages, joueurId))?.nom ?? "?")}
          toutesLesCases={() => (image ? casesDeLImage(image.width, image.height, grille) : [])}
          envoyerBrouillard={envoyerBrouillard}
          choisirOutilBrouillard={() => setOutil("brouillard")}
        />
      )}
      {erreur && <p className="erreur">{erreur}</p>}
    </div>
  );
}

