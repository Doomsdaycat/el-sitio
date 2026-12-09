// Cadrage des avatars (fiches) et des portraits (PNJ) : rangé avec l'image (colonne cadrage).
// Tout le monde reçoit la liste (quelques nombres par image) pour dessiner médaillons et pions.
// Un avatar se recadre par le joueur de la fiche ou le MJ ; un portrait, par le MJ seul.

import { ErreurCadrage, lireCadrage, type Cadrage } from "../shared/cadrage.ts";
import type { Reponse } from "../shared/messages.ts";
import { base } from "./base.ts";
import { peutGererFiche } from "./fiches-socket.ts";
import { GENRE_AVATAR, GENRE_PORTRAIT } from "./images.ts";
import { proteger, type Io, type SocketBrumeland } from "./socket.ts";

export function lireCadrages(): Record<string, Cadrage> {
  const lignes = base.prepare("SELECT id, cadrage FROM image WHERE cadrage IS NOT NULL").all() as { id: string; cadrage: string }[];
  return Object.fromEntries(lignes.map((l) => [l.id, JSON.parse(l.cadrage) as Cadrage]));
}

export function envoyerCadrages(socket: SocketBrumeland): void {
  socket.emit("cadrages", lireCadrages());
}

export function brancherCadrages(io: Io, socket: SocketBrumeland, partieId: number): void {
  socket.on(
    "image:cadrer",
    proteger(
      socket,
      (d: { id: string; cadrage: Cadrage }): Reponse => {
        const moi = socket.data.participant;
        const image = base.prepare("SELECT avatar FROM image WHERE id = ?").get(String(d?.id ?? "")) as { avatar: number } | undefined;
        if (!image || (image.avatar !== GENRE_AVATAR && image.avatar !== GENRE_PORTRAIT)) throw new ErreurCadrage("Cette image n'existe plus.");
        if (image.avatar === GENRE_PORTRAIT && moi.role !== "mj") throw new ErreurCadrage("Seul le MJ recadre un portrait de PNJ.");
        if (image.avatar === GENRE_AVATAR) {
          // L'avatar d'une fiche de cette partie que je peux gérer.
          const fiches = base
            .prepare("SELECT joueur_id AS joueurId FROM personnage WHERE partie_id = ? AND json_extract(donnees, '$.avatar') = ?")
            .all(partieId, String(d.id)) as { joueurId: number }[];
          if (!fiches.some((f) => peutGererFiche(moi, f.joueurId))) throw new ErreurCadrage("Tu ne peux recadrer que l'avatar de ton personnage.");
        }
        const cadrage = lireCadrage(d.cadrage);
        base.prepare("UPDATE image SET cadrage = ? WHERE id = ?").run(JSON.stringify(cadrage), String(d.id));
        // Commun à toutes les parties (une image peut servir à plusieurs).
        io.emit("cadrages", lireCadrages());
        return { ok: true };
      },
      { attendues: [ErreurCadrage] },
    ),
  );
}
