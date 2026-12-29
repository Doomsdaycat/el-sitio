// Gestion › Images : dépôt d'un dossier entier (les plans du jeu de base, par exemple). On choisit
// les images à garder, une étiquette commune et la taille des cases ; ce qui est déjà dans la
// bibliothèque est ignoré.

import { useRef, useState } from "react";
import { GRILLE_PAR_DEFAUT, TAILLE_CASE_MAX, TAILLE_CASE_MIN } from "../../shared/carte.ts";
import type { Reponse } from "../../shared/messages.ts";
import { IMAGE_TAILLE_MAX } from "../../shared/scenes.ts";
import { Bascule } from "./Bascule.tsx";
import { mega, deposer } from "./Bibliotheque.tsx";
import { socket } from "./connexion.ts";
import { SaisieEtiquettes } from "./Etiquettes.tsx";
import { useEtat } from "./etat.ts";

const estImage = (f: File) => /\.(webp|png|jpe?g|gif)$/i.test(f.name);
const nomCourt = (f: File) => f.name.replace(/\.[^.]+$/, "");
/** Miniature (« château-thumb ») d'une image présente en grand dans le même dossier : inutile. */
function sansMiniatures(liste: File[]): File[] {
  const noms = new Set(liste.map((f) => nomCourt(f).toLowerCase()));
  return liste.filter((f) => {
    const original = nomCourt(f).toLowerCase().replace(/[-_ ]thumb(nail)?$/, "");
    return original === nomCourt(f).toLowerCase() || !noms.has(original);
  });
}
const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

export function DossierImages(props: { etiquettesConnues: string[] }) {
  const images = useEtat("images");
  const [fichiers, setFichiers] = useState<File[]>([]);
  const [miniatures, setMiniatures] = useState(0);
  const [retires, setRetires] = useState<Set<File>>(new Set());
  const [etiquettes, setEtiquettes] = useState<string[]>([]);
  const [cases, setCases] = useState("");
  const [avance, setAvance] = useState<{ fait: number; total: number; nom: string } | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  const dossier = useRef<HTMLInputElement>(null);

  // Même taille à l'octet près : la même image, même si elle a été renommée depuis.
  const tailles = new Set((images ?? []).map((i) => i.taille));
  const nouvelles = fichiers.filter((f) => !tailles.has(f.size) && f.size <= IMAGE_TAILLE_MAX);
  const deja = fichiers.filter((f) => tailles.has(f.size));
  const lourdes = fichiers.filter((f) => f.size > IMAGE_TAILLE_MAX);
  const choisies = nouvelles.filter((f) => !retires.has(f));
  const taille = Number(cases.replace(",", "."));
  const casesValides = cases.trim() === "" || (taille >= TAILLE_CASE_MIN && taille <= TAILLE_CASE_MAX);

  function choisir(liste: FileList | null) {
    const toutes = [...(liste ?? [])].filter(estImage);
    const trouvees = sansMiniatures(toutes).sort((a, b) => a.name.localeCompare(b.name, "fr", { numeric: true }));
    setFichiers(trouvees);
    setMiniatures(toutes.length - trouvees.length);
    setRetires(new Set());
    setMessage(trouvees.length > 0 ? null : { ok: false, texte: "Aucune image dans ce dossier." });
  }

  async function envoyer() {
    const lot = choisies;
    const erreurs: string[] = [];
    setFichiers([]);
    setMessage(null);
    for (const [i, f] of lot.entries()) {
      setAvance({ fait: i, total: lot.length, nom: nomCourt(f) });
      const r = await deposer(f, () => {});
      if (!r.ok || !r.id) {
        erreurs.push(`${f.name} : ${r.ok ? "réponse inattendue" : r.erreur}`);
        continue;
      }
      const id = r.id;
      const regler = (envoi: (rep: (x: Reponse) => void) => void) =>
        new Promise<void>((fini) =>
          envoi((x) => {
            if (!x.ok) erreurs.push(`${f.name} (déposée) : ${x.erreur}`);
            fini();
          }),
        );
      if (etiquettes.length > 0) await regler((rep) => socket.emit("mj:image:etiquettes", { id, etiquettes }, rep));
      if (cases.trim() !== "") await regler((rep) => socket.emit("mj:grille", { imageId: id, grille: { ...GRILLE_PAR_DEFAUT, taille } }, rep));
    }
    setAvance(null);
    setMessage(
      erreurs.length === 0
        ? { ok: true, texte: `${pluriel(lot.length, "image")} : dépôt terminé.` }
        : { ok: false, texte: `Dépôt terminé, avec ${pluriel(erreurs.length, "problème")} : ${erreurs.slice(0, 3).join(" ; ")}${erreurs.length > 3 ? "…" : ""}` },
    );
  }

  return (
    <>
      <p className="depot-dossier">
        <button type="button" className="secondaire" disabled={avance !== null} onClick={() => dossier.current?.click()}>
          📁 Choisir un dossier entier
        </button>
      </p>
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
          choisir(e.target.files);
          e.target.value = "";
        }}
      />
      {fichiers.length > 0 && (
        <div className="encadre accent dossier-images">
          {nouvelles.length > 0 && (
            <>
              <p>Images à déposer (clique pour en écarter) :</p>
              <div className="choix-dossier">
                {nouvelles.map((f) => (
                  <Bascule
                    key={f.webkitRelativePath || f.name}
                    petit
                    actif={!retires.has(f)}
                    aide={mega(f.size)}
                    surChangement={(garde) =>
                      setRetires((r) => {
                        const s = new Set(r);
                        if (garde) s.delete(f);
                        else s.add(f);
                        return s;
                      })
                    }
                  >
                    {nomCourt(f)}
                  </Bascule>
                ))}
              </div>
              <div>
                <span className="discret petit">Étiquettes pour toutes</span>
                <SaisieEtiquettes
                  valeur={etiquettes}
                  changer={setEtiquettes}
                  proposees={props.etiquettesConnues}
                  liste="etiquettes-dossier"
                  exemple="jeu de base, plan…"
                />
              </div>
              <label className="cases-dossier">
                <span className="discret petit">Taille des cases, en pixels (facultatif)</span>
                <input inputMode="decimal" value={cases} placeholder="ex. 100" onChange={(e) => setCases(e.target.value)} />
              </label>
              {!casesValides && (
                <p className="erreur">
                  Taille d'une case : de {TAILLE_CASE_MIN} à {TAILLE_CASE_MAX} pixels.
                </p>
              )}
            </>
          )}
          {miniatures > 0 && (
            <p className="discret petit">
              {pluriel(miniatures, "miniature")} (« thumb ») écartée{miniatures > 1 ? "s" : ""} : l'image en grand est dans le dossier.
            </p>
          )}
          {deja.length > 0 && (
            <p className="discret petit">
              Déjà dans la bibliothèque, ignorée{deja.length > 1 ? "s" : ""} : {deja.map(nomCourt).join(", ")}.
            </p>
          )}
          {lourdes.length > 0 && (
            <p className="erreur">
              Trop lourde{lourdes.length > 1 ? "s" : ""} ({mega(IMAGE_TAILLE_MAX)} au plus) : {lourdes.map(nomCourt).join(", ")}.
            </p>
          )}
          <div className="actions-dossier">
            {nouvelles.length > 0 && (
              <button type="button" disabled={choisies.length === 0 || !casesValides} onClick={() => void envoyer()}>
                Déposer {pluriel(choisies.length, "image")}
              </button>
            )}
            <button type="button" className="lien" onClick={() => setFichiers([])}>
              Annuler
            </button>
          </div>
        </div>
      )}
      {avance && (
        <div className="envoi" role="status">
          <span>
            {avance.fait + 1} / {avance.total} · {avance.nom}
          </span>
          <progress max={avance.total} value={avance.fait} />
          <span className="discret petit">garde cette fenêtre ouverte</span>
        </div>
      )}
      {message && <p className={message.ok ? "discret petit" : "erreur"}>{message.texte}</p>}
    </>
  );
}
