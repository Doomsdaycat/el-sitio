// Onglet « Sorts » de Gestion (MJ) : la liste des sorts du livre, importée d'un fichier JSON.
// Elle reste dans la base du serveur, jamais dans le dépôt ; on y choisit les sorts de la fiche
// (onglet « Capacités et sorts »), pour le MJ comme pour les joueurs.

import { useRef, useState } from "react";
import type { Reponse } from "../../shared/messages.ts";
import { ECOLES_MAGIE, type ModeleSort } from "../../shared/sorts.ts";
import { BoutonConfirmer } from "./BoutonConfirmer.tsx";
import { socket } from "./connexion.ts";
import { useEtat } from "./etat.ts";

/** Sorts rangés par école (dans l'ordre des écoles), tours de magie d'abord puis par rang. */
export function groupesSorts(sorts: ModeleSort[]): { ecole: string; nom: string; sorts: ModeleSort[] }[] {
  return ECOLES_MAGIE.map((e) => ({
    ecole: e.id,
    nom: e.nom,
    sorts: sorts.filter((s) => s.ecole === e.id).sort((a, b) => a.rang - b.rang || a.nom.localeCompare(b.nom)),
  })).filter((g) => g.sorts.length > 0);
}

/** « Tour », « Rang 1 »… */
export const rangSort = (s: Pick<ModeleSort, "rang">) => (s.rang === 0 ? "Tour" : `Rang ${s.rang}`);

export function GestionSorts() {
  const sorts = useEtat("sorts");
  const fichier = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);

  async function importer(f: File) {
    const contenu = await f.text();
    socket.emit("mj:importerSorts", { contenu }, (r: Reponse) => {
      if (r.ok) {
        const n = r.ids?.length ?? 0;
        setMessage({ ok: true, texte: `${n} sort${n > 1 ? "s" : ""} importé${n > 1 ? "s" : ""}.` });
      } else setMessage({ ok: false, texte: r.erreur });
    });
  }

  return (
    <div className="gestion-tables">
      <p className="discret petit">
        Commune à toutes les parties. Dans une fiche, l'onglet « Capacités et sorts » propose cette liste ; chaque fiche garde
        sa copie des sorts choisis. Importer un fichier remplace toute la liste (les fiches ne changent pas).
      </p>
      <div className="import-tables">
        <button type="button" className="secondaire" onClick={() => fichier.current?.click()}>
          📥 Importer une liste de sorts
        </button>
        <input
          ref={fichier}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void importer(f);
          }}
        />
        {sorts.length > 0 && (
          <BoutonConfirmer
            variante="lien"
            confirmation="Confirmer : vider la liste"
            surConfirmer={() => socket.emit("mj:viderSorts", {}, (r: Reponse) => setMessage(r.ok ? null : { ok: false, texte: r.erreur }))}
          >
            Vider la liste
          </BoutonConfirmer>
        )}
        {message && <span className={message.ok ? "discret" : "erreur"}>{message.texte}</span>}
      </div>
      {sorts.length === 0 ? (
        <p className="discret">Aucun sort pour l'instant.</p>
      ) : (
        groupesSorts(sorts).map((g) => (
          <section key={g.ecole} className="groupe-tables">
            <h3>{g.nom}</h3>
            <div className="defile liste-armes-modeles">
              <table>
                <thead>
                  <tr>
                    <th>Sort</th>
                    <th>Rang</th>
                    <th>Prérequis</th>
                    <th>Temps</th>
                    <th>Portée</th>
                    <th>Durée</th>
                    <th>Effet</th>
                  </tr>
                </thead>
                <tbody>
                  {g.sorts.map((s) => (
                    <tr key={s.nom} title={s.texte}>
                      <td>{s.nom}</td>
                      <td>{rangSort(s)}</td>
                      <td className="discret">{s.prerequis || "—"}</td>
                      <td>{s.temps || "—"}</td>
                      <td>{s.portee || "—"}</td>
                      <td>{s.duree || "—"}</td>
                      <td>
                        {s.formule ? `${s.effet === "soins" ? "Soins" : "Dégâts"} ${s.formule}${s.parNiveau ? ` (+${s.parNiveau}/niv.)` : ""}` : "—"}
                        {s.puissance && <span className="discret" title="Niveau de puissance 1 à 3"> ⚡</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))
      )}
    </div>
  );
}
