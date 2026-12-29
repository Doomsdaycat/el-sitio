// Plein écran de la scène. C'est la page entière qui passe en plein écran, la scène recouvrant le
// reste : un élément seul en plein écran cacherait tout ce qui s'affiche au centre (dés,
// présentations, infobulles, menus).

import { useSyncExternalStore } from "react";

function sAbonner(f: () => void): () => void {
  document.addEventListener("fullscreenchange", f);
  return () => document.removeEventListener("fullscreenchange", f);
}

/** Vrai quand la page est en plein écran (sortie par le bouton ou la touche Échap). */
export function usePleinEcran(): boolean {
  return useSyncExternalStore(sAbonner, () => document.fullscreenElement !== null);
}

export function basculerPleinEcran(): void {
  const demande = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  demande.catch(() => undefined);
}
