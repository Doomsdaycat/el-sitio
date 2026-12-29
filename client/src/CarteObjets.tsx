// Objets de la grille (scène immersive) : armes de fortune, coffres et objets libres. Une petite tuile sur sa
// case ; survol = la carte (posée par Carte.tsx au-dessus de la scène) ; le MJ les glisse
// (outil Déplacer) et un clic ouvre leurs actions.

import Konva from "konva";
import { Group, Image as ImageKonva, Rect, Text } from "react-konva";
import { caseSous, coinCase, type Grille } from "../../shared/carte.ts";
import { ICONE_MYSTERE, type ObjetGrille } from "../../shared/objets.ts";
import { emojiDe, useImageIcone } from "./iconesObjets.tsx";
import { FOND, OBJET_COFFRE_BORD, OBJET_COFFRE_FOND, OBJET_FORTUNE_BORD, OBJET_FORTUNE_FOND, OBJET_LIBRE_BORD, OBJET_LIBRE_FOND } from "./couleurs.ts";

export function ObjetCarte(props: {
  objet: ObjetGrille;
  grille: Grille;
  estMj: boolean;
  deplacable: boolean;
  surDeplacer: (col: number, lig: number) => void;
  surSurvol: (oui: boolean, node: Konva.Node) => void;
  surClic?: () => void;
  /** Un pion est sur sa case : petite pastille dans le coin, au-dessus du pion. */
  pastille: boolean;
  /** Zoom de la carte (la pastille garde une taille lisible à l'écran). */
  echelle: number;
  /** Vrai quand le glissement est abandonné (deuxième doigt posé) : l'objet revient à sa case. */
  abandon: React.RefObject<boolean>;
}) {
  const { objet, grille } = props;
  const t = grille.taille;
  // Pastille : un peu moins de la moitié de la case, jamais plus petite que 20 px à l'écran.
  const taille = props.pastille ? Math.min(0.85, Math.max(0.48, 20 / props.echelle / t)) : 1;
  const place = (c: { col: number; lig: number }) => {
    const p = coinCase(c, grille);
    return props.pastille ? { x: p.x + t * (1.06 - taille), y: p.y - t * 0.06 } : p;
  };
  const coin = place(objet);
  const marge = t * 0.14;
  const cote = t - marge * 2;
  // Icône dessinée (coffre, terre, caillou, « ? ») ou emoji.
  const { image: dessin, dessinee, encadree } = useImageIcone(objet.icone);
  const { image: dessinMystere } = useImageIcone(ICONE_MYSTERE);
  // L'image du jeu a son cadre : elle remplit la tuile.
  const retrait = encadree ? 0 : cote * 0.12;
  return (
    <Group
      x={coin.x}
      y={coin.y}
      scaleX={taille}
      scaleY={taille}
      opacity={objet.cache ? 0.45 : 1}
      draggable={props.deplacable}
      onDragEnd={(e) => {
        const n = e.target;
        if (props.abandon.current) {
          n.position(coin);
          return;
        }
        const c = caseSous(n.x() + (t * taille) / 2, n.y() + (t * taille) / 2, grille);
        const col = Math.max(0, c.col);
        const lig = Math.max(0, c.lig);
        // Recalé tout de suite ; la position définitive vient du serveur.
        n.position(place({ col, lig }));
        if (col !== objet.col || lig !== objet.lig) props.surDeplacer(col, lig);
      }}
      onMouseEnter={(e) => {
        props.surSurvol(true, e.currentTarget);
        const stage = e.target.getStage();
        if (stage && props.surClic) stage.container().style.cursor = "pointer";
      }}
      onMouseLeave={(e) => {
        props.surSurvol(false, e.currentTarget);
        const stage = e.target.getStage();
        if (stage) stage.container().style.cursor = "";
      }}
      onClick={(e) => {
        if (!props.surClic || e.evt.button !== 0) return;
        e.cancelBubble = true;
        props.surClic();
      }}
      // Au doigt : toucher un objet montre sa carte (comme le survol), et l'ouvre pour le MJ.
      onTap={(e) => {
        props.surSurvol(true, e.currentTarget);
        if (!props.surClic) return;
        e.cancelBubble = true;
        props.surClic();
      }}
    >
      <Rect
        x={marge}
        y={marge}
        width={cote}
        height={cote}
        cornerRadius={cote * 0.2}
        fill={objet.genre === "coffre" ? OBJET_COFFRE_FOND : objet.genre === "libre" ? OBJET_LIBRE_FOND : OBJET_FORTUNE_FOND}
        stroke={objet.genre === "coffre" ? OBJET_COFFRE_BORD : objet.genre === "libre" ? OBJET_LIBRE_BORD : OBJET_FORTUNE_BORD}
        strokeWidth={Math.max(1, t * 0.05)}
        dash={objet.cache ? [t * 0.08, t * 0.06] : undefined}
        shadowColor={FOND}
        shadowBlur={t * 0.12}
        shadowOpacity={0.6}
      />
      {dessinee ? (
        dessin && <ImageKonva image={dessin} x={marge + retrait} y={marge + retrait} width={cote - retrait * 2} height={cote - retrait * 2} cornerRadius={encadree ? cote * 0.12 : 0} listening={false} />
      ) : (
        <Text
          x={marge}
          y={marge}
          width={cote}
          height={cote}
          text={emojiDe(objet.icone)}
          fontSize={cote * 0.62}
          align="center"
          verticalAlign="middle"
          listening={false}
        />
      )}
      {props.estMj && objet.mystere && dessinMystere && (
        // Pour le MJ : un petit « ? » bleu en coin rappelle que les joueurs ne voient pas l'objet.
        <ImageKonva image={dessinMystere} x={t * 0.62} y={-t * 0.04} width={t * 0.42} height={t * 0.42} listening={false} />
      )}
    </Group>
  );
}
