// Image d'une scène : l'écran charge une version allégée, mais la grille, les pions, les dessins et
// le brouillard restent placés en pixels de l'image d'origine.

import { useEffect, useState } from "react";
import { urlImage, type DimensionsImage, type VersionImage } from "../../shared/scenes.ts";

/** Petit PC (4 Go de mémoire ou moins, ou deux cœurs) : version plus légère encore. */
const appareil = navigator as Navigator & { deviceMemory?: number };
const PETIT_PC = (appareil.deviceMemory ?? 8) <= 4 || (appareil.hardwareConcurrency ?? 8) <= 2;
const VERSION_SCENE: VersionImage = PETIT_PC ? "ecran" : "grande";

export interface ImageScene {
  id: string;
  element: HTMLImageElement;
  url: string;
  /** Taille de l'image d'origine, en pixels. */
  width: number;
  height: number;
}

function charger(url: string): Promise<HTMLImageElement> {
  return new Promise((ok, echec) => {
    const img = new window.Image();
    img.onload = () => ok(img);
    img.onerror = () => echec(new Error("Image illisible"));
    img.src = url;
  });
}

async function lireDimensions(id: string): Promise<DimensionsImage | null> {
  try {
    const reponse = await fetch(`${urlImage(id)}/dimensions`);
    return reponse.ok ? ((await reponse.json()) as DimensionsImage) : null;
  } catch {
    return null;
  }
}

/** Charge l'image d'une scène ; null tant qu'elle n'est pas prête. */
export function useImageScene(id: string): ImageScene | null {
  const [image, setImage] = useState<ImageScene | null>(null);
  useEffect(() => {
    let abandon = false;
    const preparer = async () => {
      const url = urlImage(id, VERSION_SCENE);
      const [allegee, taille] = await Promise.all([charger(url).catch(() => null), lireDimensions(id)]);
      if (abandon) return;
      if (allegee && taille) {
        setImage({ id, element: allegee, url, width: taille.largeur, height: taille.hauteur });
        return;
      }
      // Taille d'origine inconnue : l'original lui-même la donne.
      const element = await charger(urlImage(id));
      if (!abandon) setImage({ id, element, url: urlImage(id), width: element.naturalWidth, height: element.naturalHeight });
    };
    preparer().catch(() => undefined);
    return () => {
      abandon = true;
    };
  }, [id]);
  return image?.id === id ? image : null;
}
