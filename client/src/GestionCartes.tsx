// Onglet « Cartes » de Gestion (MJ) : les cartes du jeu (armes de fortune, trésors), importées
// d'un fichier JSON. Elles restent dans la base du serveur, jamais dans le dépôt. Les trésors se
// tirent au hasard depuis « Lancer les dés » › Table ; les armes de fortune se posent sur la grille.

import { useRef, useState } from "react";
import { GENRES_CARTES } from "../../shared/cartes.ts";
import type { Reponse } from "../../shared/messages.ts";
import { BoutonConfirmer } from "./BoutonConfirmer.tsx";
import { CarteJeuVue } from "./CarteJeuVue.tsx";
import { socket } from "./connexion.ts";
import { GestionIcones } from "./IconesJeu.tsx";
import { useEtat } from "./etat.ts";

export function GestionCartes() {
  const cartes = useEtat("cartes");
  const fichier = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);

  async function importer(f: File) {
    const contenu = await f.text();
    socket.emit("mj:importerCartes", { contenu }, (r: Reponse) => {
      if (r.ok) {
        const n = r.ids?.length ?? 0;
        setMessage({ ok: true, texte: `${n} carte${n > 1 ? "s" : ""} importée${n > 1 ? "s" : ""}.` });
      } else setMessage({ ok: false, texte: r.erreur });
    });
  }

  return (
    <div className="gestion-tables">
      <p className="discret petit">
        Communes à toutes les parties. Trésor au hasard : « Lancer les dés » › Table › « 💰 Trésor ». Importer un fichier
        remplace toutes les cartes.
      </p>
      <div className="import-tables">
        <button type="button" className="secondaire" onClick={() => fichier.current?.click()}>
          📥 Importer des cartes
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
        {cartes.length > 0 && (
          <BoutonConfirmer
            variante="lien"
            confirmation="Confirmer : vider les cartes"
            surConfirmer={() => socket.emit("mj:viderCartes", {}, (r: Reponse) => setMessage(r.ok ? null : { ok: false, texte: r.erreur }))}
          >
            Vider les cartes
          </BoutonConfirmer>
        )}
        {message && <span className={message.ok ? "discret" : "erreur"}>{message.texte}</span>}
      </div>
      <GestionIcones />
      {cartes.length === 0 ? (
        <p className="discret">Aucune carte pour l'instant.</p>
      ) : (
        GENRES_CARTES.map((g) => {
          const liste = cartes.filter((c) => c.genre === g.id);
          if (liste.length === 0) return null;
          return (
            <section key={g.id} className="groupe-tables">
              <h3>
                {g.nom} <span className="discret petit">({liste.length})</span>
              </h3>
              <ul className="liste-cartes">
                {liste.map((c) => (
                  <li key={c.id}>
                    <CarteJeuVue carte={c} />
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      )}
    </div>
  );
}
