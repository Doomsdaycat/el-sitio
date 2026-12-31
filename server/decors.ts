// Décors du champ de bataille : le MJ les pose et les gomme case par case (voir shared/decors.ts).

import type { Case } from "../shared/carte.ts";
import { CASES_PAR_ENVOI_MAX } from "../shared/brouillard.ts";
import { DECORS_MAX, DECORS_VIDES, lireCaseDecor, lireIdDecor, peindreDecors, type Decors } from "../shared/decors.ts";
import type { MessagesClient } from "../shared/messages.ts";
import type { Scene } from "../shared/scenes.ts";
import { base } from "./base.ts";
import { diffuserScenes, lireScene } from "./scenes.ts";
import { proteger as protegerAction, type Io, type SocketBrumeland } from "./socket.ts";

export class ErreurDecor extends Error {}

export function brancherDecors(io: Io, socket: SocketBrumeland, partieId: number): void {
  const proteger = <D>(action: (demande: D) => { ok: true }) => protegerAction(socket, action, { mj: true, attendues: [ErreurDecor] });

  function scene(sceneId: unknown): Scene {
    const s = typeof sceneId === "string" ? lireScene(partieId, sceneId) : undefined;
    if (!s) throw new ErreurDecor("Cette scène n'existe plus.");
    if (s.type !== "immersive") throw new ErreurDecor("Seulement sur une scène immersive.");
    return s;
  }
  function ecrire(sceneId: string, decors: Decors): void {
    base.prepare("UPDATE scene SET decors = ? WHERE id = ?").run(JSON.stringify(decors), sceneId);
    diffuserScenes(io, partieId);
  }

  socket.on(
    "mj:decor:peindre",
    proteger((d: Parameters<MessagesClient["mj:decor:peindre"]>[0]) => {
      const s = scene(d?.sceneId);
      const decor = lireIdDecor(d.decor);
      if (decor === undefined) throw new ErreurDecor("Décor inconnu.");
      if (!Array.isArray(d.cases) || d.cases.length > CASES_PAR_ENVOI_MAX) throw new ErreurDecor("Trop de cases d'un coup.");
      const cases = d.cases.map(lireCaseDecor).filter((c): c is Case => c !== null);
      const apres = peindreDecors(s.decors, cases, decor, d.cache === true);
      if (Object.keys(apres.cases).length > DECORS_MAX) throw new ErreurDecor(`${DECORS_MAX} cases de décor au plus sur une carte.`);
      ecrire(s.id, apres);
      return { ok: true };
    }),
  );

  socket.on(
    "mj:decor:vider",
    proteger((d: Parameters<MessagesClient["mj:decor:vider"]>[0]) => {
      ecrire(scene(d?.sceneId).id, DECORS_VIDES);
      return { ok: true };
    }),
  );
}
