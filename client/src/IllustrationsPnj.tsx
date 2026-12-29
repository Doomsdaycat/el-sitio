// Gestion › PNJ › Illustrations (MJ) : la table qui dit à quel PNJ va quelle image, puis le dossier
// d'images déposé d'un coup. L'ordre n'a pas d'importance : une fiche sans portrait prend son image
// dès que la table et l'image sont là ; un portrait choisi à la main n'est jamais remplacé.

import { useRef, useState } from "react";
import type { Reponse } from "../../shared/messages.ts";
import { cleIllustration } from "../../shared/pnj.ts";
import { socket } from "./connexion.ts";
import { useEtat } from "./etat.ts";
import { deposerPortrait } from "./GestionPnj.tsx";

/** Fichiers d'image d'un dossier (les autres, comme les « Zone.Identifier » de Windows, sont ignorés). */
const estImage = (f: File) => /\.(webp|png|jpe?g|gif)$/i.test(f.name);

export function IllustrationsPnj() {
  const pnj = useEtat("pnj");
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  const [choisies, setChoisies] = useState<File[] | null>(null);
  const [avance, setAvance] = useState<{ fait: number; total: number } | null>(null);
  const table = useRef<HTMLInputElement>(null);
  const dossier = useRef<HTMLInputElement>(null);

  const liees = pnj.filter((f) => f.illustration);
  const sansImage = liees.filter((f) => f.image === null);
  const attendues = new Set(liees.map((f) => cleIllustration(f.illustration!)));
  const pourFiches = choisies?.filter((f) => attendues.has(cleIllustration(f.name))) ?? [];

  async function importerTable(f: File) {
    const contenu = await f.text();
    socket.emit("mj:pnj:illustrations", { contenu }, (r: Reponse) => {
      const n = r.ok ? (r.ids?.length ?? 0) : 0;
      setMessage(r.ok ? { ok: true, texte: `Table importée : ${n} fiche${n > 1 ? "s" : ""} reliée${n > 1 ? "s" : ""} à une illustration.` } : { ok: false, texte: r.erreur });
    });
  }

  async function deposer(fichiers: File[]) {
    setChoisies(null);
    setMessage(null);
    const erreurs: string[] = [];
    for (const [i, f] of fichiers.entries()) {
      setAvance({ fait: i, total: fichiers.length });
      const r = await deposerPortrait(f, true);
      if (!r.ok) erreurs.push(`${f.name} : ${r.erreur}`);
    }
    setAvance(null);
    const n = fichiers.length - erreurs.length;
    const suite = erreurs.length > 0 ? ` ${erreurs.length} en échec (${erreurs.slice(0, 3).join(" ; ")}${erreurs.length > 3 ? "…" : ""})` : "";
    setMessage({ ok: erreurs.length === 0, texte: `${n} image${n > 1 ? "s" : ""} déposée${n > 1 ? "s" : ""}.${suite}` });
  }

  return (
    <div className="encadre accent illustrations-pnj">
      <p className="discret petit">
        La table dit à quel PNJ va quelle image ; le dossier apporte les images. Chaque fiche sans portrait prend la sienne. Un
        portrait que tu as choisi n'est jamais remplacé.
      </p>
      <div className="barre-pnj">
        <button type="button" className="secondaire" disabled={avance !== null} onClick={() => table.current?.click()}>
          1. 📄 Importer la table{liees.length > 0 && " ✓"}
        </button>
        <button type="button" className={sansImage.length > 0 ? undefined : "secondaire"} disabled={avance !== null} onClick={() => dossier.current?.click()}>
          2. 📁 Choisir le dossier d'images
        </button>
        <input
          ref={table}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void importerTable(f);
          }}
        />
        <input
          ref={(el) => {
            dossier.current = el;
            // Attribut inconnu de React : choisir un dossier entier, sous-dossiers compris.
            el?.setAttribute("webkitdirectory", "");
          }}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            const images = [...(e.target.files ?? [])].filter(estImage);
            e.target.value = "";
            setChoisies(images.length > 0 ? images : null);
            setMessage(images.length > 0 ? null : { ok: false, texte: "Aucune image dans ce dossier." });
          }}
        />
      </div>

      {sansImage.length > 0 && !choisies && !avance && (
        <p className="petit">
          Table prête. Il reste à choisir le dossier qui contient les images : la fenêtre de Windows n'y montre que les dossiers (il
          peut paraître vide), valide quand même.
        </p>
      )}
      {choisies && (
        <div className="barre-pnj">
          <span>
            {choisies.length} image{choisies.length > 1 ? "s" : ""} dans ce dossier. Déposer :
          </span>
          {pourFiches.length > 0 && (
            <button type="button" onClick={() => void deposer(pourFiches)}>
              Celles de mes fiches ({pourFiches.length})
            </button>
          )}
          <button type="button" className="secondaire" onClick={() => void deposer(choisies)}>
            Toutes ({choisies.length})
          </button>
          <button type="button" className="lien" onClick={() => setChoisies(null)}>
            Annuler
          </button>
        </div>
      )}
      {avance && (
        <p className="discret petit" role="status">
          Dépôt en cours : {avance.fait} / {avance.total}… Garde cette fenêtre ouverte.
        </p>
      )}
      {message && <p className={message.ok ? "discret petit" : "erreur"}>{message.texte}</p>}
      {liees.length > 0 && (
        <p className="discret petit">
          {liees.length} fiche{liees.length > 1 ? "s" : ""} reliée{liees.length > 1 ? "s" : ""}
          {sansImage.length === 0
            ? ", toutes avec leur portrait."
            : ` ; en attente de leur image : ${sansImage
                .slice(0, 12)
                .map((f) => `${f.nom} (${f.illustration})`)
                .join(", ")}${sansImage.length > 12 ? ` et ${sansImage.length - 12} autres` : ""}.`}
        </p>
      )}
    </div>
  );
}
