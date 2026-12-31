// Icônes du jeu (MJ) : dépôt du dossier dans Gestion › Cartes, et choix d'une icône pour un objet
// libre de la grille. Elles illustrent les trésors ; les icônes de l'interface restent les nôtres.

import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cleIcone, DOS_INITIATIVE, iconeJeuDe, ICONES_JEU, urlIconeJeu } from "../../shared/icones.ts";
import type { Reponse } from "../../shared/messages.ts";
import { BoutonConfirmer } from "./BoutonConfirmer.tsx";
import { jeton, socket } from "./connexion.ts";
import { useEtat } from "./etat.ts";
import { IconeJeu } from "./iconesObjets.tsx";
import { useMenuFlottant } from "./menuFlottant.ts";

async function deposer(cle: string, fichier: File): Promise<Reponse> {
  try {
    const r = await fetch("/api/icones", {
      method: "POST",
      headers: { "X-Brumeland-Jeton": jeton ?? "", "X-Nom-Fichier": cle },
      body: fichier,
    });
    return (await r.json()) as Reponse;
  } catch {
    return { ok: false, erreur: "Envoi interrompu : vérifie la connexion." };
  }
}

export function GestionIcones() {
  const icones = useEtat("icones");
  const dossier = useRef<HTMLInputElement>(null);
  const [avance, setAvance] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  const presentes = ICONES_JEU.filter((i) => icones[i.cle]);

  async function envoyer(liste: File[]) {
    // Un même nom peut servir dans plusieurs dossiers : celle du dossier « icons » d'abord, puis la
    // plus lourde (la plus nette).
    const rang = (f: File | undefined) => (f ? f.size + (/(^|\/)icons\//i.test(f.webkitRelativePath) ? 1e9 : 0) : 0);
    const retenues = new Map<string, File>();
    for (const f of liste) {
      const cle = /\.(webp|png|jpe?g|gif)$/i.test(f.name) ? cleIcone(f.name) : null;
      if (cle && rang(f) > rang(retenues.get(cle))) retenues.set(cle, f);
    }
    if (retenues.size === 0) return setMessage({ ok: false, texte: "Aucune icône connue dans ce dossier : choisis le dossier « assets » ou « icons »." });
    setMessage(null);
    const erreurs: string[] = [];
    let fait = 0;
    for (const [cle, f] of retenues) {
      setAvance(`${++fait} / ${retenues.size}`);
      const r = await deposer(cle, f);
      if (!r.ok) erreurs.push(`${f.name} : ${r.erreur}`);
    }
    setAvance(null);
    const n = retenues.size - erreurs.length;
    setMessage({
      ok: erreurs.length === 0,
      texte: `${n} icône${n > 1 ? "s" : ""} déposée${n > 1 ? "s" : ""}.${erreurs.length > 0 ? ` En échec : ${erreurs.slice(0, 3).join(" ; ")}` : ""}`,
    });
  }

  return (
    <section className="groupe-tables">
      <h3>
        Icônes du jeu {presentes.length > 0 && <span className="discret petit">({presentes.length})</span>}
      </h3>
      <p className="discret petit">
        Elles illustrent les trésors (journal et cartes) et peuvent servir d'image à un objet libre de la carte. Choisis le
        dossier « assets » : l'outil y prend les icônes qu'il connaît et le dos des cartes d'initiative.
      </p>
      <div className="import-tables">
        <button type="button" className="secondaire" disabled={avance !== null} onClick={() => dossier.current?.click()}>
          📁 Choisir le dossier d'icônes
        </button>
        <input
          ref={(el) => {
            dossier.current = el;
            // Attribut inconnu de React : choisir un dossier, sous-dossiers compris.
            el?.setAttribute("webkitdirectory", "");
          }}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            const liste = [...(e.target.files ?? [])];
            e.target.value = "";
            void envoyer(liste);
          }}
        />
        {Object.keys(icones).length > 0 && (
          <BoutonConfirmer
            variante="lien"
            confirmation="Confirmer : retirer"
            surConfirmer={() => socket.emit("mj:viderIcones", {}, (r: Reponse) => setMessage(r.ok ? null : { ok: false, texte: r.erreur }))}
          >
            Retirer les icônes
          </BoutonConfirmer>
        )}
        {avance && (
          <span className="discret" role="status">
            Dépôt : {avance}…
          </span>
        )}
        {message && <span className={message.ok ? "discret" : "erreur"}>{message.texte}</span>}
      </div>
      {Object.keys(icones).length > 0 && (
        <div className="grille-icones">
          {icones[DOS_INITIATIVE] && <img src={urlIconeJeu(DOS_INITIATIVE, icones[DOS_INITIATIVE])} alt="Dos des cartes d'initiative" title="Dos des cartes d'initiative" loading="lazy" />}
          {presentes.map((i) => (
            <img key={i.cle} src={urlIconeJeu(i.cle, icones[i.cle])} alt={i.nom} title={i.nom} loading="lazy" />
          ))}
        </div>
      )}
    </section>
  );
}

/** Bouton qui ouvre le choix d'une icône du jeu (rien si aucune n'est déposée). */
export function ChoixIconeJeu(props: { valeur: string; choisir: (icone: string) => void }) {
  const icones = useEtat("icones");
  const { position, ouvert, bouton, menu, basculer, fermer } = useMenuFlottant(340, 300);

  const presentes = ICONES_JEU.filter((i) => icones[i.cle]);
  if (presentes.length === 0) return null;
  const choisie = iconeJeuDe(props.valeur);

  return (
    <>
      <button
        ref={bouton}
        type="button"
        className={ouvert || choisie ? "secondaire choix-icone actif" : "secondaire choix-icone"}
        title="Choisir une icône du jeu à la place de l'emoji"
        aria-label="Icônes du jeu"
        aria-haspopup="dialog"
        aria-expanded={ouvert}
        onClick={basculer}
      >
        {choisie && <IconeJeu cle={choisie} />}▾
      </button>
      {position &&
        createPortal(
          <div ref={menu} className="menu-icones defile" style={position} role="dialog" aria-label="Icônes du jeu">
            {presentes.map((i) => (
              <button
                key={i.cle}
                type="button"
                className={i.cle === choisie ? "actif" : undefined}
                title={i.nom}
                aria-label={i.nom}
                onClick={() => {
                  fermer();
                  props.choisir(`@jeu:${i.cle}`);
                }}
              >
                <img src={urlIconeJeu(i.cle, icones[i.cle])} alt="" />
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
