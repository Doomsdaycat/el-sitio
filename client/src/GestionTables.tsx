// Onglet « Tables » de Gestion (MJ) : remplir les tables aléatoires, à la main ou par un fichier.
// Le texte vient du livre : il reste dans la base du serveur, jamais dans le dépôt.

import { Chevron } from "./Chevron.tsx";
import { ZoneTexte } from "./ZoneTexte.tsx";
import { useRef, useState } from "react";
import type { Reponse } from "../../shared/messages.ts";
import { ecrireTable, GROUPES_TABLES, type TableAleatoire } from "../../shared/tables.ts";
import { socket } from "./connexion.ts";
import { useEtat } from "./etat.ts";

function Table({ table }: { table: TableAleatoire }) {
  const [texte, setTexte] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const enregistre = ecrireTable(table.lignes);
  const affiche = texte ?? enregistre;

  function enregistrer() {
    socket.emit("mj:table", { cle: table.cle, texte: affiche }, (r: Reponse) => {
      if (r.ok) {
        setTexte(null);
        setErreur(null);
      } else {
        setErreur(r.erreur);
      }
    });
  }

  return (
    <details className="table-aleatoire">
      <summary>
        <Chevron />
        <strong>{table.nom}</strong> <span className="discret">· D{table.faces}</span>
        <span className={table.lignes.length > 0 ? "etiquette ok a-droite" : "etiquette attente a-droite"}>
          {table.lignes.length > 0 ? `${table.lignes.length} ligne${table.lignes.length > 1 ? "s" : ""}` : "vide"}
        </span>
      </summary>
      <ZoneTexte
        className="texte-table"
        hauteur={200}
        value={affiche}
        spellCheck={false}
        aria-label={`Texte de la table ${table.nom}`}
        placeholder={`1 Titre : effet\n2-3 Titre : effet\n…\n${table.faces} Titre : effet`}
        onChange={(e) => {
          setTexte(e.target.value);
          setErreur(null);
        }}
      />
      {erreur && <p className="erreur">{erreur}</p>}
      <div className="actions-table">
        <button type="button" className="lien" disabled={texte === null} onClick={() => (setTexte(null), setErreur(null))}>
          Annuler
        </button>
        <button type="button" disabled={texte === null || texte === enregistre} onClick={enregistrer}>
          Enregistrer
        </button>
      </div>
    </details>
  );
}

export function GestionTables() {
  const tables = useEtat("tables");
  const fichier = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);

  async function importer(f: File) {
    const contenu = await f.text();
    socket.emit("mj:importerTables", { contenu }, (r: Reponse) => {
      if (r.ok) {
        const n = r.ids?.length ?? 0;
        setMessage({ ok: true, texte: `${n} table${n > 1 ? "s" : ""} importée${n > 1 ? "s" : ""}.` });
      } else {
        setMessage({ ok: false, texte: r.erreur });
      }
    });
  }

  return (
    <div className="gestion-tables">
      <p className="discret petit">
        Communes à toutes les parties. Une ligne par résultat : son numéro (ou « 3-4 »), puis « Titre : effet ». Une ligne
        sans numéro continue l'effet de la précédente. Tu lances une table depuis « Lancer les dés », mode Table ; les joueurs
        ne lancent que la terreur ou un incident proposés sous leur jet, dans le journal.
      </p>
      <div className="import-tables">
        <button type="button" className="secondaire" onClick={() => fichier.current?.click()}>
          📥 Importer un fichier de tables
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
        {message && <span className={message.ok ? "discret" : "erreur"}>{message.texte}</span>}
      </div>
      {GROUPES_TABLES.map((g) => (
        <section key={g} className="groupe-tables">
          <h3>{g}</h3>
          {tables
            .filter((t) => t.groupe === g)
            .map((t) => (
              <Table key={t.cle} table={t} />
            ))}
        </section>
      ))}
    </div>
  );
}
