// Éléments dessinés sur la carte (Konva) : grille, étiquettes, mesure, trace d'un déplacement,
// éclat d'un pion révélé, signal « Pointer du doigt », pion.

import { carreVisible, type Cadrage } from "../../shared/cadrage.ts";
import Konva from "konva";
import { useEffect, useRef, useState } from "react";
import { Circle, Group, Line, Rect, Shape, Text } from "react-konva";
import { rappelAffaibli } from "../../shared/affaibli.ts";
import { caseSous, coinCase, distanceCases, METRES_PAR_CASE, rappelsPion, type Case, type Grille, type Pion } from "../../shared/carte.ts";
import { decouperTrace, type EtapeTrace } from "../../shared/combat.ts";
import type { Reponse } from "../../shared/messages.ts";
import { peutModifierTrait, type TraitDessin } from "../../shared/dessin.ts";
import type { ModeDessin, SelectionDessin } from "./Dessin.tsx";
import { socket } from "./connexion.ts";
import {
  BLANC,
  ERREUR,
  ETIQUETTE_PION_MORT,
  FOND,
  FOND_CARTE,
  FOND_ETIQUETTE,
  GRILLE_CLAIRE,
  OMBRE_FORTE,
  OMBRE_LEGERE,
  OR,
  OR_CLAIR,
  OR_CLAIR_VOILE,
  OR_VOILE,
  PION_MORT,
  ROUGE_CLAIR,
  ROUGE_VIF,
  SIGNAL,
  TEXTE_PION_MORT,
  VIE_BASSE,
  VIE_FOND_OPAQUE,
  VIE_HAUTE,
  VIE_MOYENNE,
  VIE_TEMPORAIRE,
  TRACE_NEUTRE,
  VERT_SELECTION,
  VERT_SELECTION_VOILE,
} from "./couleurs.ts";

/** Charge une image pour Konva. */
export function useImageChargee(url: string | null): HTMLImageElement | null {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    setImage(null);
    if (!url) return;
    const img = new window.Image();
    img.onload = () => setImage(img);
    img.src = url;
    return () => {
      img.onload = null;
    };
  }, [url]);
  return image;
}

export function initiales(nom: string): string {
  const mots = nom.trim().split(/\s+/).filter(Boolean);
  if (mots.length === 0) return "?";
  if (mots.length === 1) return mots[0].slice(0, 2).toUpperCase();
  return (mots[0][0] + mots[1][0]).toUpperCase();
}

/** Texte clair ou sombre selon la couleur du pion. */
export function texteSur(couleur: string): string {
  const n = parseInt(couleur.slice(1), 16);
  const clarte = ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114;
  return clarte > 150 ? FOND : BLANC;
}

export function libelleDistance(cases: number): string {
  return `${cases * METRES_PAR_CASE} m`;
}

/** Lignes de la grille, dessinées d'un coup sur toute l'image. */
export function LignesGrille(props: { grille: Grille; l: number; h: number; echelle: number }) {
  const { grille, l, h, echelle } = props;
  return (
    <Shape
      listening={false}
      sceneFunc={(ctx) => {
        ctx.beginPath();
        for (let x = grille.decalageX; x <= l; x += grille.taille) {
          ctx.moveTo(x, 0);
          ctx.lineTo(x, h);
        }
        for (let y = grille.decalageY; y <= h; y += grille.taille) {
          ctx.moveTo(0, y);
          ctx.lineTo(l, y);
        }
        // Trait fin et constant quel que soit le zoom : sombre dessous, clair dessus.
        ctx.lineWidth = 2.5 / echelle;
        ctx.strokeStyle = OMBRE_LEGERE;
        ctx.stroke();
        ctx.lineWidth = 1 / echelle;
        ctx.strokeStyle = GRILLE_CLAIRE;
        ctx.stroke();
      }}
    />
  );
}

/** Étiquette lisible (fond sombre) posée sur la carte, à taille constante à l'écran. */
export function Etiquette(props: {
  x: number;
  y: number;
  texte: string;
  echelle: number;
  couleur?: string;
  /** Largeur maximale (en pixels de l'image) : au-delà, le texte est raccourci avec « … ». */
  largeurMax?: number;
}) {
  const taillePolice = 13 / props.echelle;
  const largeurTexte = (props.texte.length * 7.2 + 12) / props.echelle;
  const largeur = props.largeurMax !== undefined ? Math.min(largeurTexte, props.largeurMax) : largeurTexte;
  const hauteur = 20 / props.echelle;
  return (
    <Group x={props.x - largeur / 2} y={props.y} listening={false}>
      <Rect width={largeur} height={hauteur} fill={FOND_ETIQUETTE} cornerRadius={4 / props.echelle} />
      <Text
        width={largeur}
        height={hauteur}
        text={props.texte}
        fontSize={taillePolice}
        fill={props.couleur ?? BLANC}
        align="center"
        verticalAlign="middle"
        padding={3 / props.echelle}
        wrap="none"
        ellipsis
      />
    </Group>
  );
}

/** Mesure entre deux cases : trait de centre à centre et distance. */
export function Mesure(props: { de: Case; a: Case; grille: Grille; echelle: number; auteur?: string }) {
  const { de, a, grille, echelle } = props;
  const demi = grille.taille / 2;
  const p1 = coinCase(de, grille);
  const p2 = coinCase(a, grille);
  const cases = distanceCases(de, a);
  const texte = `${props.auteur ? props.auteur + " : " : ""}${cases} case${cases > 1 ? "s" : ""} · ${libelleDistance(cases)}`;
  return (
    <Group listening={false}>
      <Rect
        x={p2.x}
        y={p2.y}
        width={grille.taille}
        height={grille.taille}
        stroke={OR}
        strokeWidth={2 / echelle}
        fill={OR_VOILE}
      />
      <Line
        points={[p1.x + demi, p1.y + demi, p2.x + demi, p2.y + demi]}
        stroke={OR}
        strokeWidth={3 / echelle}
        dash={[10 / echelle, 6 / echelle]}
      />
      <Etiquette x={p2.x + demi} y={p2.y + grille.taille + 4 / echelle} texte={texte} echelle={echelle} couleur={OR_CLAIR} />
    </Group>
  );
}

/** Couleur de la trace d'un pion : la sienne pour un personnage joueur, gris clair pour un PNJ ou un pion sombre. */
export function couleurTrace(p: Pion): string {
  if (p.type === "pnj") return TRACE_NEUTRE;
  const r = parseInt(p.couleur.slice(1, 3), 16);
  const g = parseInt(p.couleur.slice(3, 5), 16);
  const b = parseInt(p.couleur.slice(5, 7), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b < 90 ? TRACE_NEUTRE : p.couleur;
}

/**
 * Trace du chemin d'un pion pendant le round, dans la couleur du pion : pâle et fine au départ
 * (marqué d'un rond creux), pleine en arrivant au pion ; en rouge, la partie au-delà du
 * déplacement autorisé.
 */
export function Trace(props: {
  points: EtapeTrace[];
  taille: number;
  grille: Grille;
  echelle: number;
  actif: boolean;
  /** Couleur de la trace (couleurTrace). */
  couleur: string;
  /** Déplacement autorisé du round, en mètres (null : pas de limite). */
  limite: number | null;
}) {
  const { points, taille, grille, echelle, actif, limite, couleur } = props;
  if (points.length < 2) return null;
  const demi = (taille * grille.taille) / 2;
  // Centre d'une case (les coordonnées peuvent tomber entre deux cases, à la limite).
  const centre = (c: { col: number; lig: number }) => ({
    x: grille.decalageX + c.col * grille.taille + demi,
    y: grille.decalageY + c.lig * grille.taille + demi,
  });
  const { morceaux, metres, depassement } = decouperTrace(points, limite);

  // Petits bouts d'une demi-case au plus, pour que la trace s'affirme peu à peu vers le pion.
  const segments = morceaux.map((m) => ({ a: centre(m.de), b: centre(m.a), depasse: m.depasse }));
  const longueur = segments.reduce((n, s) => n + Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y), 0) || 1;
  const bouts: { x1: number; y1: number; x2: number; y2: number; t: number; depasse: boolean }[] = [];
  let parcouru = 0;
  for (const s of segments) {
    const l = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
    const n = Math.max(1, Math.ceil(l / (grille.taille / 2)));
    for (let k = 0; k < n; k++) {
      const u1 = k / n;
      const u2 = (k + 1) / n;
      bouts.push({
        x1: s.a.x + (s.b.x - s.a.x) * u1,
        y1: s.a.y + (s.b.y - s.a.y) * u1,
        x2: s.a.x + (s.b.x - s.a.x) * u2,
        y2: s.a.y + (s.b.y - s.a.y) * u2,
        t: (parcouru + l * ((u1 + u2) / 2)) / longueur,
        depasse: s.depasse,
      });
    }
    parcouru += l;
  }
  const epaisseur = (t: number, depasse: boolean) => (depasse ? 5 : 2 + 2.5 * t) / echelle;
  const opacite = (t: number, depasse: boolean) => (depasse ? 1 : 0.3 + 0.7 * t);
  const etapes = points.slice(1, -1).map(centre);
  const depart = centre(points[0]);

  return (
    <Group listening={false} opacity={actif ? 1 : 0.85}>
      {bouts.map((b, i) => (
        <Line key={`o${i}`} points={[b.x1, b.y1, b.x2, b.y2]} stroke={OMBRE_FORTE} strokeWidth={epaisseur(b.t, b.depasse) + 3 / echelle} opacity={opacite(b.t, b.depasse) * 0.7} lineCap="butt" />
      ))}
      {bouts.map((b, i) => (
        <Line key={`c${i}`} points={[b.x1, b.y1, b.x2, b.y2]} stroke={b.depasse ? ROUGE_VIF : couleur} strokeWidth={epaisseur(b.t, b.depasse)} opacity={opacite(b.t, b.depasse)} lineCap="butt" />
      ))}
      {etapes.map((p, i) => (
        <Circle key={i} x={p.x} y={p.y} radius={3 / echelle} fill={couleur} stroke={FOND} strokeWidth={1 / echelle} />
      ))}
      {/* Départ du mouvement : rond creux. */}
      <Circle x={depart.x} y={depart.y} radius={7 / echelle} stroke={OMBRE_FORTE} strokeWidth={4.5 / echelle} />
      <Circle x={depart.x} y={depart.y} radius={7 / echelle} stroke={couleur} strokeWidth={2.5 / echelle} />
      <Etiquette
        x={depart.x}
        y={depart.y + 10 / echelle}
        texte={depassement > 0 ? `${metres} m parcourus (${depassement} m de trop)` : `${metres} m parcourus`}
        echelle={echelle}
        couleur={depassement > 0 ? ROUGE_VIF : couleur}
      />
    </Group>
  );
}

/** Révélation d'un pion caché : anneau doré qui s'agrandit et étincelles qui jaillissent. */
export function Eclat(props: { x: number; y: number; rayon: number }) {
  const { x, y, rayon } = props;
  const anneau = useRef<Konva.Circle>(null);
  const anneau2 = useRef<Konva.Circle>(null);
  const etincelles = useRef<(Konva.Circle | null)[]>([]);
  const NB = 12;
  useEffect(() => {
    // Toute l'animation tient en 1 seconde.
    anneau.current?.to({ radius: rayon * 3, opacity: 0, strokeWidth: 1, duration: 1, easing: Konva.Easings.EaseOut });
    anneau2.current?.to({ radius: rayon * 2.2, opacity: 0, duration: 0.75, easing: Konva.Easings.EaseOut });
    etincelles.current.forEach((e, i) => {
      if (!e) return;
      const angle = (i / NB) * Math.PI * 2;
      const portee = rayon * (2.2 + (i % 3) * 0.4);
      e.to({
        x: x + Math.cos(angle) * portee,
        y: y + Math.sin(angle) * portee,
        opacity: 0,
        radius: rayon * 0.04,
        duration: 0.8 + (i % 4) * 0.06,
        easing: Konva.Easings.EaseOut,
      });
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Group listening={false}>
      <Circle ref={anneau} x={x} y={y} radius={rayon} stroke={OR_CLAIR} strokeWidth={rayon * 0.18} opacity={0.95} shadowColor={OR_CLAIR} shadowBlur={20} />
      <Circle ref={anneau2} x={x} y={y} radius={rayon * 0.6} fill={OR_CLAIR_VOILE} opacity={0.9} />
      {Array.from({ length: NB }, (_, i) => (
        <Circle
          key={i}
          ref={(n) => {
            etincelles.current[i] = n;
          }}
          x={x}
          y={y}
          radius={rayon * 0.11}
          fill={i % 2 === 0 ? OR_CLAIR : BLANC}
          shadowColor={OR_CLAIR}
          shadowBlur={8}
        />
      ))}
    </Group>
  );
}

/** Couleur du signal « Pointer du doigt » : le vert mousse de l'interface, plus clair et plus vif pour se voir sur la carte. */
export const COULEUR_SIGNAL = SIGNAL;

/** Signal animé qui s'agrandit et s'efface. */
export function Signal(props: { x: number; y: number; auteur: string; echelle: number }) {
  const cercle = useRef<Konva.Circle>(null);
  useEffect(() => {
    cercle.current?.to({ radius: 60 / props.echelle, opacity: 0, duration: 1.6 });
  }, [props.echelle]);
  return (
    <Group listening={false}>
      <Circle x={props.x} y={props.y} radius={8 / props.echelle} fill={COULEUR_SIGNAL} stroke={FOND} strokeWidth={1.5 / props.echelle} />
      <Circle
        ref={cercle}
        x={props.x}
        y={props.y}
        radius={10 / props.echelle}
        stroke={COULEUR_SIGNAL}
        strokeWidth={4 / props.echelle}
        opacity={1}
      />
      <Etiquette x={props.x} y={props.y + 12 / props.echelle} texte={props.auteur} echelle={props.echelle} />
    </Group>
  );
}

export function PionCarte(props: {
  pion: Pion;
  nom: string;
  /** Adresse de l'image du pion (avatar d'un PJ, image d'un PNJ), ou rien : pastille de couleur. */
  image: string | null;
  /** Cadrage de l'image dans le disque (zoom et centre). */
  cadrage: Cadrage;
  /** Points de santé (barre sous le pion), s'ils sont connus de celui qui regarde. */
  vie: { actuels: number; max: number; temporaires?: number } | null;
  /** États du personnage (Épuisé, Malade…), montrés au survol. */
  etats: string[];
  /** Personnage au féminin : marqueurs accordés (« Affamée »). */
  feminin: boolean;
  grille: Grille;
  echelle: number;
  deplacable: boolean;
  /** Déplacement maximal du personnage (en mètres), si connu. */
  deplacementMax: number | null;
  /** En combat, pour son propre pion : déplacement restant et total du round (en mètres). */
  limiteRound: { restant: number; total: number } | null;
  /** C'est au tour de ce pion dans le combat. */
  actif: boolean;
  /** Le MJ vient de révéler ce pion : il apparaît en grossissant. */
  revele: boolean;
  /** La souris est sur ce pion : son nom complet s'affiche (et il passe au premier plan). */
  survole: boolean;
  surSurvol: (survole: boolean) => void;
  surErreur: (e: string | null) => void;
  /** Vrai quand le glissement est abandonné (deuxième doigt posé) : le pion revient à sa case. */
  abandon: React.RefObject<boolean>;
  /** MJ : un clic (sans glisser) sur un pion de PNJ ouvre sa fiche. */
  surClic?: () => void;
}) {
  const { pion, nom, grille, echelle, deplacable, deplacementMax, limiteRound, actif, revele, surErreur } = props;
  const contenu = useRef<Konva.Group>(null);
  useEffect(() => {
    const g = contenu.current;
    if (!revele || !g) return;
    g.scale({ x: 0.15, y: 0.15 });
    g.to({ scaleX: 1, scaleY: 1, duration: 0.6, easing: Konva.Easings.BackEaseOut });
  }, [revele]);
  const [glisse, setGlisse] = useState<Case | null>(null);
  const cote = pion.taille * grille.taille;
  const coin = coinCase(pion, grille);
  const depart: Case = { col: pion.col, lig: pion.lig };

  /** Case visée : celle du coin haut-gauche, d'après la position actuelle du pion. */
  function caseVisee(node: Konva.Node): Case {
    const c = caseSous(node.x() + grille.taille / 2, node.y() + grille.taille / 2, grille);
    return { col: Math.max(0, c.col), lig: Math.max(0, c.lig) };
  }

  const distance = glisse ? distanceCases(depart, glisse) : 0;
  const metres = distance * METRES_PAR_CASE;
  // En combat, la limite est ce qui reste du round ; sinon, le déplacement de la fiche.
  const trop = limiteRound ? metres > limiteRound.restant : deplacementMax !== null && metres > deplacementMax;
  const texteGlisse = limiteRound
    ? `${nom} · ${metres} m (reste ${Math.max(0, limiteRound.restant - metres)} m / ${limiteRound.total} m)`
    : `${nom} · ${metres} m${deplacementMax !== null ? ` / ${deplacementMax} m` : ""}`;
  const visee = glisse ? coinCase(glisse, grille) : null;
  const mort = pion.etat === "mort";
  const aTerre = pion.etat === "a-terre";
  // Mention ajoutée au nom : (caché), mort, à terre.
  const mentions = [pion.cache ? "caché" : null, mort ? "mort" : null, aTerre ? "à terre" : null].filter(Boolean);
  const nomAffiche = mentions.length > 0 ? `${nom} (${mentions.join(", ")})` : nom;
  const r = cote * 0.42;
  // Barre de vie : sous le disque, à cheval sur son bord bas.
  const vie = props.vie && props.vie.max > 0 ? Math.max(0, Math.min(1, props.vie.actuels / props.vie.max)) : null;
  const temporaires = props.vie?.temporaires ?? 0;
  const echelleVie = props.vie ? Math.max(props.vie.max, props.vie.actuels + temporaires) : 1;
  const barre = { l: r * 1.6, h: Math.max(3 / echelle, cote * 0.09) };
  const contourBarre = Math.max(0.8 / echelle, cote * 0.012);
  const couleurVie = vie === null ? VIE_HAUTE : vie > 0.5 ? VIE_HAUTE : vie > 0.25 ? VIE_MOYENNE : VIE_BASSE;
  // Au survol : PS et états sur une seconde étiquette, sous le nom.
  const marqueurs = rappelsPion(pion, props.feminin);
  // Info-bulle au survol, sous le nom : les PS sur une ligne, puis les états (trois par ligne),
  // puis les statuts libres et les marqueurs (trois par ligne).
  const parTrois = (liste: string[]) =>
    Array.from({ length: Math.ceil(liste.length / 3) }, (_, i) => liste.slice(i * 3, i * 3 + 3).join(" · "));
  const lignesDetail: { texte: string; couleur?: string }[] = [
    ...(props.vie ? [{ texte: `PS ${props.vie.actuels} / ${props.vie.max}${temporaires > 0 ? ` · +${temporaires} temporaires` : ""}` }] : []),
    ...(pion.affaibli ? [{ texte: `Affaibli : ${rappelAffaibli(pion.affaibli)}` }] : []),
    ...parTrois(props.etats).map((texte) => ({ texte, couleur: VIE_MOYENNE })),
    ...parTrois(marqueurs.map((m) => `${m.icone} ${m.nom}`)).map((texte) => ({ texte })),
  ];
  // Icônes des marqueurs en haut à gauche du pion (trois au plus, puis « +N »).
  const icones = marqueurs.length > 3 ? `${marqueurs.slice(0, 3).map((m) => m.icone).join("")}+${marqueurs.length - 3}` : marqueurs.map((m) => m.icone).join("");
  // Image découpée en rond : le carré choisi au cadrage remplit le disque (comme le médaillon).
  const portrait = useImageChargee(props.image);
  const remplissage = portrait
    ? (() => {
        const { cote: coteVisible, gauche, haut } = carreVisible(props.cadrage, portrait.width, portrait.height);
        const echellePortrait = (2 * r) / coteVisible;
        return {
          fillPatternImage: portrait,
          fillPatternRepeat: "no-repeat",
          fillPatternScale: { x: echellePortrait, y: echellePortrait },
          fillPatternOffset: { x: gauche + coteVisible / 2, y: haut + coteVisible / 2 },
        };
      })()
    : { fill: mort ? PION_MORT : pion.couleur };
  const contour = {
    x: cote / 2,
    y: cote / 2,
    radius: r,
    stroke: aTerre ? ERREUR : pion.type === "pj" ? OR_CLAIR : FOND,
    strokeWidth: Math.max(2, cote * (aTerre ? 0.08 : 0.05)),
    dash: pion.cache || aTerre ? [cote * 0.12, cote * 0.08] : undefined,
  };
  const ombre = { shadowColor: "black", shadowBlur: 6, shadowOpacity: 0.5 };

  return (
    <>
      {visee && (
        <Rect
          x={visee.x}
          y={visee.y}
          width={cote}
          height={cote}
          stroke={trop ? ERREUR : OR}
          strokeWidth={2 / echelle}
          dash={[8 / echelle, 5 / echelle]}
          listening={false}
        />
      )}
      <Group
        x={coin.x}
        y={coin.y}
        // Pion caché : le MJ le voit en transparence (les joueurs ne le reçoivent pas du tout).
        opacity={pion.cache ? 0.45 : 1}
        draggable={deplacable}
        onMouseEnter={(e) => {
          const stage = e.target.getStage();
          if (stage && deplacable) stage.container().style.cursor = "grab";
          props.surSurvol(true);
        }}
        onMouseLeave={(e) => {
          const stage = e.target.getStage();
          if (stage) stage.container().style.cursor = "";
          props.surSurvol(false);
        }}
        onClick={(e) => {
          if (!props.surClic || e.evt.button !== 0) return;
          e.cancelBubble = true;
          props.surClic();
        }}
        // Au doigt : toucher un pion montre son étiquette (comme le survol), et l'ouvre pour le MJ.
        onTap={(e) => {
          props.surSurvol(true);
          if (!props.surClic) return;
          e.cancelBubble = true;
          props.surClic();
        }}
        onDragStart={(e) => {
          e.cancelBubble = true;
          setGlisse(caseVisee(e.target));
        }}
        onDragMove={(e) => {
          e.cancelBubble = true;
          setGlisse(caseVisee(e.target));
        }}
        onDragEnd={(e) => {
          e.cancelBubble = true;
          const node = e.target;
          const cible = caseVisee(node);
          setGlisse(null);
          if (props.abandon.current) {
            node.position(coinCase(pion, grille));
            return;
          }
          // On pose le pion sur la case visée en attendant la confirmation du serveur.
          const p = coinCase(cible, grille);
          node.position(p);
          socket.emit("carte:deplacerPion", { id: pion.id, ...cible }, (r: Reponse) => {
            if (!r.ok) {
              node.position(coinCase(pion, grille));
              surErreur(r.erreur);
            } else {
              surErreur(null);
            }
          });
        }}
      >
        {/* Contenu du pion, centré : permet l'effet d'apparition (il « grossit » depuis son centre). */}
        <Group ref={contenu} x={cote / 2} y={cote / 2} offsetX={cote / 2} offsetY={cote / 2}>
        {actif && (
          // Tour en cours dans le combat : halo doré autour du pion.
          <Circle
            x={cote / 2}
            y={cote / 2}
            radius={r * 1.22}
            stroke={OR_CLAIR}
            strokeWidth={Math.max(3, cote * 0.07)}
            shadowColor={OR_CLAIR}
            shadowBlur={18}
            shadowOpacity={0.9}
            listening={false}
          />
        )}
        {/* Fond uni sous l'image : une image transparente ne laisse pas voir la carte. Il porte l'ombre. */}
        {portrait && <Circle {...contour} {...ombre} fill={props.cadrage.fond ?? FOND_CARTE} listening={false} />}
        {/* Mort : pion grisé (une image reçoit un voile gris par-dessus). */}
        <Circle {...contour} {...(portrait ? {} : ombre)} {...remplissage} />
        {portrait && mort && <Circle x={cote / 2} y={cote / 2} radius={r} fill={PION_MORT} opacity={0.6} listening={false} />}
        {!portrait && (
        <Text
          width={cote}
          height={cote}
          text={initiales(nom)}
          fontSize={cote * 0.34}
          fontStyle="bold"
          fill={mort ? TEXTE_PION_MORT : texteSur(pion.couleur)}
          align="center"
          verticalAlign="middle"
          // À terre : les initiales sont couchées.
          rotation={aTerre ? 90 : 0}
          x={aTerre ? cote : 0}
          listening={false}
        />
        )}
        {vie !== null && (
          <Group x={cote / 2 - barre.l / 2} y={cote / 2 + r - barre.h * 0.6} listening={false}>
            {/* Double contour (noir dehors, blanc dedans) : la barre se détache sur tous les fonds. */}
            <Rect
              x={-contourBarre * 2}
              y={-contourBarre * 2}
              width={barre.l + contourBarre * 4}
              height={barre.h + contourBarre * 4}
              fill="black"
              cornerRadius={barre.h / 2 + contourBarre * 2}
            />
            <Rect
              x={-contourBarre}
              y={-contourBarre}
              width={barre.l + contourBarre * 2}
              height={barre.h + contourBarre * 2}
              fill={BLANC}
              cornerRadius={barre.h / 2 + contourBarre}
            />
            <Rect width={barre.l} height={barre.h} fill={VIE_FOND_OPAQUE} cornerRadius={barre.h / 2} />
            {/* PS temporaires : dessous, ils dépassent au bout des PS. */}
            {temporaires > 0 && <Rect width={barre.l * ((props.vie!.actuels + temporaires) / echelleVie)} height={barre.h} fill={VIE_TEMPORAIRE} cornerRadius={barre.h / 2} />}
            {vie > 0 && <Rect width={barre.l * (props.vie!.actuels / echelleVie)} height={barre.h} fill={couleurVie} cornerRadius={barre.h / 2} />}
          </Group>
        )}
        {icones !== "" && (
          <Group x={cote / 2 - r * 1.1} y={cote / 2 - r * 1.25} listening={false}>
            <Rect
              width={(Math.min(3, marqueurs.length) + (marqueurs.length > 3 ? 1 : 0)) * cote * 0.28 + cote * (marqueurs.length > 3 ? 0.14 : 0.07)}
              height={cote * 0.32}
              fill={FOND_ETIQUETTE}
              cornerRadius={cote * 0.09}
            />
            <Text x={cote * 0.035} y={cote * 0.035} text={icones} fontSize={cote * 0.235} fill={BLANC} wrap="none" />
          </Group>
        )}
        {mort && (
          // Grande croix rouge sur un pion mort.
          <Line
            points={[cote / 2 - r * 0.7, cote / 2 - r * 0.7, cote / 2 + r * 0.7, cote / 2 + r * 0.7, cote / 2, cote / 2, cote / 2 + r * 0.7, cote / 2 - r * 0.7, cote / 2 - r * 0.7, cote / 2 + r * 0.7]}
            stroke={ERREUR}
            strokeWidth={Math.max(3, cote * 0.09)}
            lineCap="round"
            lineJoin="round"
            listening={false}
          />
        )}
        </Group>
      </Group>
      {/* Nom limité à la largeur du pion (pas de chevauchement entre voisins) ; complet au survol
          ou en glissant. Pion trop petit à l'écran : seulement les initiales, sauf au survol. */}
      {(glisse || props.survole || cote * echelle >= 36) && (
        <Etiquette
          x={(visee ?? coin).x + cote / 2}
          y={(visee ?? coin).y + cote + 2 / echelle}
          texte={glisse ? texteGlisse : nomAffiche}
          echelle={echelle}
          couleur={(glisse && trop) || aTerre ? ROUGE_CLAIR : mort ? ETIQUETTE_PION_MORT : undefined}
          largeurMax={glisse || props.survole ? undefined : cote}
        />
      )}
      {props.survole &&
        !glisse &&
        lignesDetail.map((l, i) => (
          <Etiquette
            key={i}
            x={coin.x + cote / 2}
            y={coin.y + cote + (24 + i * 21) / echelle}
            texte={l.texte}
            echelle={echelle}
            couleur={l.couleur}
          />
        ))}
    </>
  );
}


/**
 * Dessins à main levée sur la carte (en pixels de l'image), sous le brouillard et les pions.
 * En mode Sélectionner ou Gomme, les traits qu'on peut modifier réagissent à la souris.
 */
export function TraitsCarte(props: {
  traits: TraitDessin[];
  enCours: { points: number[]; couleur: string; epaisseur: number } | null;
  echelle: number;
  mode: ModeDessin | null;
  moi: { id: number; role: "mj" | "joueur" };
  selection: SelectionDessin;
  /** Clic sur un trait en mode Sélectionner (Maj, Alt). */
  surPresser: (t: TraitDessin, maj: boolean, alt: boolean) => void;
  surEffacer: (t: TraitDessin) => void;
}) {
  const s = props.selection;
  const actifs = props.mode === "selection" || props.mode === "gomme";
  const ligne = (points: number[]) => (points.length === 2 ? [...points, ...points] : points);
  const trait = 1.5 / props.echelle;
  return (
    <>
      {props.traits.map((t) => {
        const modifiable = actifs && peutModifierTrait(t, props.moi);
        const d = s.decalage(t);
        return (
          <Line
            key={t.id}
            points={ligne(t.points)}
            stroke={t.couleur}
            strokeWidth={t.epaisseur}
            lineCap="round"
            lineJoin="round"
            x={d?.x ?? 0}
            y={d?.y ?? 0}
            listening={modifiable}
            hitStrokeWidth={Math.max(t.epaisseur, 14 / props.echelle)}
            onMouseEnter={(e) => {
              const c = e.target.getStage()?.container();
              if (c && modifiable) c.style.cursor = props.mode === "gomme" ? "not-allowed" : "move";
            }}
            onMouseLeave={(e) => {
              const c = e.target.getStage()?.container();
              if (c) c.style.cursor = "";
            }}
            onMouseDown={(e) => {
              if (props.mode !== "selection" || !modifiable || e.evt.button !== 0) return;
              e.cancelBubble = true;
              props.surPresser(t, e.evt.shiftKey, e.evt.altKey);
            }}
            onTouchStart={(e) => {
              if (props.mode !== "selection" || !modifiable) return;
              e.cancelBubble = true;
              props.surPresser(t, false, false);
            }}
            onClick={(e) => {
              if (props.mode !== "gomme" || !modifiable) return;
              e.cancelBubble = true;
              props.surEffacer(t);
            }}
            onTap={(e) => {
              if (props.mode !== "gomme" || !modifiable) return;
              e.cancelBubble = true;
              props.surEffacer(t);
            }}
          />
        );
      })}
      {s.fantomes.map((f) => (
        <Line
          key={`copie-${f.trait.id}`}
          points={ligne(f.trait.points)}
          stroke={f.trait.couleur}
          strokeWidth={f.trait.epaisseur}
          lineCap="round"
          lineJoin="round"
          x={f.dx}
          y={f.dy}
          opacity={0.6}
          listening={false}
        />
      ))}
      {props.enCours && props.enCours.points.length >= 2 && (
        <Line
          points={ligne(props.enCours.points)}
          stroke={props.enCours.couleur}
          strokeWidth={props.enCours.epaisseur}
          lineCap="round"
          lineJoin="round"
          listening={false}
        />
      )}
      {s.boite && (
        <Rect
          x={s.boite.x1}
          y={s.boite.y1}
          width={s.boite.x2 - s.boite.x1}
          height={s.boite.y2 - s.boite.y1}
          stroke={VERT_SELECTION}
          strokeWidth={trait}
          dash={[6 / props.echelle, 5 / props.echelle]}
          listening={false}
        />
      )}
      {s.cadre && (
        <Rect
          x={s.cadre.x1}
          y={s.cadre.y1}
          width={s.cadre.x2 - s.cadre.x1}
          height={s.cadre.y2 - s.cadre.y1}
          stroke={VERT_SELECTION}
          strokeWidth={trait}
          fill={VERT_SELECTION_VOILE}
          listening={false}
        />
      )}
    </>
  );
}
