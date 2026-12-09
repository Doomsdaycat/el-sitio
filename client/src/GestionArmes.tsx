// Onglet « Armes » de Gestion (MJ) : la liste d'armes du livre, importée d'un fichier JSON.
// Elle reste dans la base du serveur, jamais dans le dépôt ; elle préremplit le formulaire
// d'arme de la fiche (« 📖 Choisir dans la liste »), pour le MJ comme pour les joueurs.

import { useRef, useState } from "react";
import { COMPETENCES, type ModeleArme } from "../../shared/fiche.ts";
import type { Reponse } from "../../shared/messages.ts";
import { BoutonConfirmer } from "./BoutonConfirmer.tsx";
import { socket } from "./connexion.ts";
import { useEtat } from "./etat.ts";

/** Groupes de la liste, dans l'ordre où ils arrivent. */
export function groupesArmes(armes: ModeleArme[]): { groupe: string; armes: ModeleArme[] }[] {
  const groupes: { groupe: string; armes: ModeleArme[] }[] = [];
  for (const a of armes) {
    const g = groupes.find((x) => x.groupe === a.groupe);
    if (g) g.armes.push(a);
    else groupes.push({ groupe: a.groupe, armes: [a] });
  }
  return groupes;
}

export function GestionArmes() {
  const armes = useEtat("armes");
  const fichier = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);

  async function importer(f: File) {
    const contenu = await f.text();
    socket.emit("mj:importerArmes", { contenu }, (r: Reponse) => {
      if (r.ok) {
        const n = r.ids?.length ?? 0;
        setMessage({ ok: true, texte: `${n} arme${n > 1 ? "s" : ""} importée${n > 1 ? "s" : ""}.` });
      } else setMessage({ ok: false, texte: r.erreur });
    });
  }

  return (
    <div className="gestion-tables">
      <p className="discret petit">
        Commune à toutes les parties. Dans une fiche, « ＋ Ajouter une arme » propose cette liste : choisir une arme remplit
        le formulaire (compétence, prise, dégâts, portée, solidité, FOR requise, traits), qu'on peut encore retoucher.
        Importer un fichier remplace toute la liste.
      </p>
      <div className="import-tables">
        <button type="button" className="secondaire" onClick={() => fichier.current?.click()}>
          📥 Importer une liste d'armes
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
        {armes.length > 0 && (
          <BoutonConfirmer
            variante="lien"
            confirmation="Confirmer : vider la liste"
            surConfirmer={() => socket.emit("mj:viderArmes", {}, (r: Reponse) => setMessage(r.ok ? null : { ok: false, texte: r.erreur }))}
          >
            Vider la liste
          </BoutonConfirmer>
        )}
        {message && <span className={message.ok ? "discret" : "erreur"}>{message.texte}</span>}
      </div>
      {armes.length === 0 ? (
        <p className="discret">Aucune arme pour l'instant.</p>
      ) : (
        groupesArmes(armes).map((g) => (
          <section key={g.groupe} className="groupe-tables">
            <h3>{g.groupe}</h3>
            <div className="defile liste-armes-modeles">
              <table>
                <thead>
                  <tr>
                    <th>Arme</th>
                    <th>Compétence</th>
                    <th>Prise</th>
                    <th>FOR</th>
                    <th>Portée</th>
                    <th>Dégâts</th>
                    <th>Solidité</th>
                    <th>Traits</th>
                  </tr>
                </thead>
                <tbody>
                  {g.armes.map((a) => (
                    <tr key={a.nom}>
                      <td>{a.nom}</td>
                      <td>{COMPETENCES.find((c) => c.id === a.competence)?.nom}</td>
                      <td>{a.mains}M</td>
                      <td>{a.forRequise ?? "—"}</td>
                      <td>{a.portee || "—"}</td>
                      <td>
                        {a.degats}
                        {a.sansBonus && <span className="discret" title="Pas de bonus aux dégâts"> *</span>}
                      </td>
                      <td>{a.solidite ?? "—"}</td>
                      <td className="discret">{a.traits}</td>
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
