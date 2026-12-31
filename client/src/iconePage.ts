// Icône de l'onglet du navigateur : un dragon pour les joueurs, un troll pour le MJ, pour ne pas
// confondre les deux onglets. En local (localhost), elle est grisée : on voit d'un coup d'œil que
// ce n'est pas la partie en ligne.

import type { Role } from "../../shared/messages.ts";

const ICONES: Record<Role, string> = { joueur: "🐉", mj: "🧌" };

const EN_LOCAL = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);

export function poserIconePage(role: Role): void {
  const lien = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!lien) return;
  const gris = EN_LOCAL ? " style='filter:grayscale(1)'" : "";
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text x='50' y='78' text-anchor='middle' font-size='78'${gris}>${ICONES[role]}</text></svg>`;
  lien.href = `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
