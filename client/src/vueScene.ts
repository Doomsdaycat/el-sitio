// Vue d'une scène (zoom et position) retenue par le navigateur, scène par scène : elle revient
// telle quelle quand on recharge la page. Rien n'est envoyé au serveur (chacun a sa vue).

/** Vue enregistrée : zoom, et deux nombres de position propres à chaque type de scène. */
export interface VueRetenue {
  zoom: number;
  a: number;
  b: number;
}

const cle = (sceneId: string) => `brumeland.vue.${sceneId}`;

export function lireVueRetenue(sceneId: string): VueRetenue | null {
  try {
    const v = JSON.parse(localStorage.getItem(cle(sceneId)) ?? "null") as VueRetenue | null;
    return v && [v.zoom, v.a, v.b].every((n) => typeof n === "number" && Number.isFinite(n)) && v.zoom > 0 ? v : null;
  } catch {
    return null;
  }
}

export function retenirVue(sceneId: string, v: VueRetenue): void {
  try {
    localStorage.setItem(cle(sceneId), JSON.stringify(v));
  } catch {
    // navigateur sans stockage : la vue repart de l'image entière au rechargement
  }
}
