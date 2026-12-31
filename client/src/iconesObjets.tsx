// Icônes dessinées des objets de la grille, quand aucun emoji ne convient : coffre en bois cerclé
// de fer, tas de terre, caillou gris, point d'interrogation bleu clair (objet mystère). Petites
// images SVG (32 × 32) : sur la carte (Konva) et dans l'interface (<img>). Les autres objets
// gardent leur emoji. Une icône dessinée s'écrit « @nom » (shared/objets.ts).

import { iconeJeuDe, urlIconeJeu } from "../../shared/icones.ts";
import { ICONES_OBJETS } from "../../shared/objets.ts";
import { useImageChargee } from "./CarteDessins.tsx";
import { useEtat } from "./etat.ts";

const SVG: Record<string, string> = {
  coffre: `<path d="M4 14 Q4 6 16 6 Q28 6 28 14 Z" fill="#8b5a2b" stroke="#3b2412" stroke-width="1.2"/>
<path d="M6.5 11 Q16 7.6 25.5 11" stroke="#6b4220" stroke-width="1" fill="none"/>
<rect x="4" y="14" width="24" height="13" rx="1" fill="#a0692f" stroke="#3b2412" stroke-width="1.2"/>
<line x1="4.6" y1="20.5" x2="27.4" y2="20.5" stroke="#6b4220" stroke-width="1"/>
<path d="M7 9.6 Q8.4 8.4 10 7.8 L10 27 L7 27 Z" fill="#6d6f73" stroke="#2a2a2a" stroke-width="0.6"/>
<path d="M22 7.8 Q23.6 8.4 25 9.6 L25 27 L22 27 Z" fill="#6d6f73" stroke="#2a2a2a" stroke-width="0.6"/>
<rect x="4" y="12.8" width="24" height="2.4" fill="#6d6f73" stroke="#2a2a2a" stroke-width="0.6"/>
<rect x="13.5" y="12" width="5" height="6.2" rx="1" fill="#e0b84a" stroke="#6b4a10" stroke-width="0.8"/>
<circle cx="16" cy="14.6" r="0.9" fill="#3b2412"/><rect x="15.6" y="14.8" width="0.8" height="2" fill="#3b2412"/>`,
  terre: `<circle cx="9" cy="10" r="1" fill="#c8b08a" opacity="0.6"/><circle cx="22" cy="8" r="1.2" fill="#c8b08a" opacity="0.5"/>
<circle cx="16" cy="6" r="0.8" fill="#c8b08a" opacity="0.6"/><circle cx="26" cy="12" r="0.7" fill="#c8b08a" opacity="0.5"/>
<path d="M3 26 Q5.5 17 11.5 15.5 Q15.5 9.5 21 13.5 Q27 15 29 26 Z" fill="#7a5230" stroke="#3e2914" stroke-width="1.2"/>
<path d="M8 22 Q11.5 18.5 15.5 19" stroke="#9c7148" fill="none" stroke-width="1.2" stroke-linecap="round"/>
<path d="M18 16.5 Q21 15.5 23.5 17.5" stroke="#9c7148" fill="none" stroke-width="1.1" stroke-linecap="round"/>
<circle cx="20" cy="22" r="1.1" fill="#5c3d20"/><circle cx="12" cy="24" r="0.9" fill="#5c3d20"/><circle cx="24" cy="23.5" r="0.8" fill="#a88660"/>`,
  caillou: `<path d="M5 22 Q4 14 11 11 Q17 7 23 11 Q29 14 27 22 Q24 27 15 27 Q7 27 5 22 Z" fill="#8d9096" stroke="#3d3f44" stroke-width="1.2"/>
<path d="M9.5 14.5 Q13 11.5 17 11.4" stroke="#c4c7cc" stroke-width="1.6" fill="none" stroke-linecap="round"/>
<path d="M18 18.5 L21 20.5 L20 23.5" stroke="#5c5f65" fill="none" stroke-width="1" stroke-linejoin="round"/>
<circle cx="11.5" cy="21" r="1" fill="#6e7177"/><circle cx="23" cy="15.5" r="0.7" fill="#a9acb1"/>`,
  mystere: `<text x="16" y="26" font-size="27" font-family="Georgia, 'Times New Roman', serif" font-weight="bold" text-anchor="middle"
fill="#8fd3ff" stroke="#1d3a4d" stroke-width="1.4" paint-order="stroke">?</text>`,
};

const estDessinee = (icone: string) => icone.startsWith("@") && icone.slice(1) in SVG;

/** Adresse de l'image d'une icône dessinée (« @coffre »), ou null pour un emoji. */
function urlDessin(icone: string): string | null {
  if (!estDessinee(icone)) return null;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="64" height="64">${SVG[icone.slice(1)]}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Image d'une icône : celle du jeu si le MJ l'a choisie (« @jeu:potion »), sinon la
 * nôtre ; `encadree` : l'image du jeu a son propre cadre et remplit toute la tuile.
 */
function useIcone(icone: string): { url: string | null; encadree: boolean } {
  const icones = useEtat("icones");
  const cle = iconeJeuDe(icone);
  if (cle && icones[cle]) return { url: urlIconeJeu(cle, icones[cle]), encadree: true };
  return { url: urlDessin(icone), encadree: false };
}

/** Emoji à écrire quand il n'y a pas d'image (icône du jeu retirée : 📍). */
export const emojiDe = (icone: string) => (icone.startsWith("@jeu:") ? ICONES_OBJETS.libre : icone);

/** Image chargée d'une icône, pour Konva (null pour un emoji ou en chargement). */
export function useImageIcone(icone: string) {
  const { url, encadree } = useIcone(icone);
  return { image: useImageChargee(url), dessinee: url !== null, encadree };
}

/** Icône dans l'interface : l'image à la taille du texte, sinon l'emoji. */
export function IconeObjet({ icone }: { icone: string }) {
  const { url } = useIcone(icone);
  return url ? <img className="icone-objet" src={url} alt="" aria-hidden="true" /> : <span aria-hidden="true">{emojiDe(icone)}</span>;
}

/** Icône du jeu à la taille du texte (choix d'un objet libre). */
export function IconeJeu({ cle }: { cle: string }) {
  const icones = useEtat("icones");
  return icones[cle] ? (
    <span className="icone-jeu" aria-hidden="true">
      <img src={urlIconeJeu(cle, icones[cle])} alt="" />
    </span>
  ) : null;
}

/** Image du jeu en illustration d'une carte (trésor), avec son cadre ; rien si elle n'est pas déposée. */
export function IllustrationJeu({ cle }: { cle: string | null }) {
  const icones = useEtat("icones");
  return cle && icones[cle] ? <img className="illustration-jeu" src={urlIconeJeu(cle, icones[cle])} alt="" /> : null;
}
