// Gestion › Objets › Armes (MJ) : la liste d'armes, importée d'un fichier JSON et complétée à la
// main. Elle reste dans la base du serveur, jamais dans le dépôt ; elle préremplit le formulaire
// d'arme de la fiche (« 📖 Choisir dans la liste »), sauf les armes secrètes, que seul le MJ voit.

import { useMemo, useState } from "react";
import { cleNomObjet, PRIX_MAX, resumeArme } from "../../shared/articles.ts";
import { TEXTE_COURT_MAX, type ModeleArme } from "../../shared/fiche.ts";
import type { Reponse } from "../../shared/messages.ts";
import { toutesEtiquettes } from "../../shared/pnj.ts";
import { Bascule } from "./Bascule.tsx";
import { BoutonConfirmer } from "./BoutonConfirmer.tsx";
import { Chevron } from "./Chevron.tsx";
import { socket } from "./connexion.ts";
import { avecEtiquettes, FiltresEtiquettes, SaisieEtiquettes } from "./Etiquettes.tsx";
import { editerArticle, useEtat } from "./etat.ts";
import { armeVide, FormulaireArme, groupesArmes, type BrouillonArme } from "./FormulaireArme.tsx";
import { BoutonImport, useGarderEnQuittant, useMontrerLigne } from "./GestionObjets.tsx";
import { ChoixImageArticle, ImageArticle } from "./ImageArticle.tsx";

/** Ce que la liste ajoute à une arme : rangement, prix, image, secret. */
type Plus = Pick<ModeleArme, "groupe" | "prix" | "image" | "etiquettes" | "secrete">;

export function GestionArmes() {
  const armes = useEtat("armes");
  const edite = useEtat("articleEdite");
  const ouvert = edite?.genre === "arme" ? edite.id : null;
  const [nouvelle, setNouvelle] = useState(false);
  const [recherche, setRecherche] = useState("");
  const [filtres, setFiltres] = useState<string[]>([]);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  const racine = useMontrerLigne(ouvert);
  const r = cleNomObjet(recherche);
  const visibles = useMemo(
    () =>
      armes.filter(
        (a) =>
          a.id === ouvert ||
          (avecEtiquettes(a, filtres) && (r === "" || cleNomObjet(`${a.nom} ${a.etiquettes.join(" ")} ${a.traits} ${a.description ?? ""}`).includes(r))),
      ),
    [armes, filtres, r, ouvert],
  );

  const importer = (contenu: string) =>
    socket.emit("mj:importerArmes", { contenu }, (rep: Reponse) => {
      const n = rep.ok ? (rep.ids?.length ?? 0) : 0;
      setMessage(rep.ok ? { ok: true, texte: `${n} arme${n > 1 ? "s" : ""} importée${n > 1 ? "s" : ""}.` } : { ok: false, texte: rep.erreur });
    });

  return (
    <div className="gestion-pnj" ref={racine}>
      <p className="discret petit">
        Communes à toutes les parties. Dans une fiche, « ＋ Ajouter une arme » propose cette liste, joueurs compris, sauf les armes secrètes. Un
        import met à jour les armes du même nom et ajoute les autres.
      </p>
      <div className="barre-pnj">
        <button
          type="button"
          className="secondaire"
          onClick={() => {
            editerArticle(null);
            setNouvelle(true);
          }}
        >
          ＋ Nouvelle arme
        </button>
        <BoutonImport surFichier={importer}>Importer une liste d'armes</BoutonImport>
        {armes.length > 0 && (
          <BoutonConfirmer
            variante="lien"
            confirmation="Confirmer : supprimer toutes les armes"
            aide="Supprime toute la liste, armes créées à la main comprises"
            surConfirmer={() => socket.emit("mj:viderArmes", {}, (rep: Reponse) => setMessage(rep.ok ? null : { ok: false, texte: rep.erreur }))}
          >
            Vider la liste
          </BoutonConfirmer>
        )}
      </div>
      {message && <p className={message.ok ? "discret petit" : "erreur"}>{message.texte}</p>}

      {nouvelle && (
        <div className="encadre accent">
          <EditeurArme
            id={null}
            depart={armeVide()}
            plus={{ groupe: "", prix: "", image: null, etiquettes: [], secrete: false }}
            surFin={() => setNouvelle(false)}
          />
        </div>
      )}

      {armes.length > 6 && (
        <input
          className="recherche-pnj"
          type="search"
          value={recherche}
          placeholder="Chercher une arme (nom, étiquette, trait)…"
          aria-label="Chercher une arme"
          onChange={(e) => setRecherche(e.target.value)}
        />
      )}
      <FiltresEtiquettes fiches={armes} quoi="les armes" actifs={filtres} changer={setFiltres} />
      {armes.length === 0 && !nouvelle && <p className="discret">Aucune arme pour l'instant.</p>}
      {armes.length > 0 && visibles.length === 0 && <p className="discret">Aucune arme ne correspond.</p>}

      {groupesArmes(visibles).map((g) => (
        <section key={g.groupe} className="groupe-pnj">
          <h3>
            {g.groupe} <span className="discret petit">{g.armes.length}</span>
          </h3>
          <ul className="liste-pnj">
            {g.armes.map((a) => (
              <li key={a.id} data-objet={a.id} className={ouvert === a.id ? "ouvert" : undefined}>
                <button
                  type="button"
                  className="ligne-pnj"
                  aria-expanded={ouvert === a.id}
                  onClick={() => editerArticle(ouvert === a.id ? null : { genre: "arme", id: a.id })}
                >
                  <Chevron ouvert={ouvert === a.id} />
                  <ImageArticle image={a.image} defaut="⚔️" classe="vignette-article petite" />
                  <span className="nom-pnj">{a.nom}</span>
                  {a.secrete && <span className="etiquette attente">secrète</span>}
                  {a.etiquettes.map((e) => (
                    <span key={e} className="etiquette">
                      {e}
                    </span>
                  ))}
                  <span className="discret petit">{resumeArme(a)}</span>
                </button>
                {ouvert === a.id && <EditeurArme id={a.id} depart={a} plus={a} surFin={() => editerArticle(null)} />}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Formulaire d'une arme de la liste : celui de la fiche, plus ce qui la range et la présente. */
function EditeurArme(props: { id: string | null; depart: BrouillonArme; plus: Plus; surFin: () => void }) {
  const { id } = props;
  const armes = useEtat("armes");
  const [arme, setArme] = useState(props.depart);
  const [plus, setPlus] = useState<Plus>({
    groupe: props.plus.groupe,
    prix: props.plus.prix,
    image: props.plus.image,
    etiquettes: props.plus.etiquettes,
    secrete: props.plus.secrete,
  });
  const [erreur, setErreur] = useState<string | null>(null);
  const envoyer = (a: BrouillonArme, fait: (r: Reponse) => void) => {
    const { id: _id, ...reste } = a;
    socket.emit("mj:arme:enregistrer", { id, arme: { ...reste, ...plus } }, fait);
  };
  const suivi = useGarderEnQuittant(() => {
    if (id !== null && arme.nom.trim() !== "" && arme.degats.trim() !== "") envoyer(arme, () => undefined);
  });
  const majPlus = (c: Partial<Plus>) => {
    setPlus((x) => ({ ...x, ...c }));
    suivi.modifie = true;
    setErreur(null);
  };
  const finir = () => {
    suivi.modifie = false;
    props.surFin();
  };
  return (
    <div className="editeur-pnj">
      <FormulaireArme
        sansListe
        depart={props.depart}
        surChangement={(a) => {
          setArme(a);
          suivi.modifie = true;
          setErreur(null);
        }}
        surEnregistrer={(a) => envoyer(a, (r) => (r.ok ? finir() : setErreur(r.erreur)))}
        surAnnuler={finir}
      >
        <label className="champ-fiche groupe-arme">
          <span>Groupe</span>
          <input value={plus.groupe} list="groupes-armes" maxLength={TEXTE_COURT_MAX} placeholder="Armes" onChange={(e) => majPlus({ groupe: e.target.value })} />
          <datalist id="groupes-armes">
            {groupesArmes(armes).map((g) => (
              <option key={g.groupe} value={g.groupe} />
            ))}
          </datalist>
        </label>
        <label className="champ-fiche">
          <span>Prix</span>
          <input value={plus.prix} maxLength={PRIX_MAX} placeholder="ex. : 5 PO" onChange={(e) => majPlus({ prix: e.target.value })} />
        </label>
        <div className="champ-fiche large">
          <span>Image</span>
          <ChoixImageArticle valeur={plus.image} defaut="⚔️" changer={(image) => majPlus({ image })} surErreur={setErreur} />
        </div>
        <div className="champ-fiche large">
          <span>Étiquettes</span>
          <SaisieEtiquettes valeur={plus.etiquettes} changer={(etiquettes) => majPlus({ etiquettes })} proposees={toutesEtiquettes(armes)} liste="etiquettes-armes" exemple="magique, trésor…" />
        </div>
        <div className="champ-fiche large secret-arme">
          <Bascule petit actif={plus.secrete} aide="Une arme secrète n'est pas dans la liste que les joueurs voient dans leur fiche" surChangement={(secrete) => majPlus({ secrete })}>
            Secrète (cachée aux joueurs)
          </Bascule>
          {id !== null && (
            <BoutonConfirmer
              variante="lien"
              confirmation="Confirmer : supprimer"
              aide="Retire l'arme de la liste ; les personnages qui l'ont la gardent"
              surConfirmer={() => {
                suivi.modifie = false;
                socket.emit("mj:arme:supprimer", { id }, (r: Reponse) => (r.ok ? finir() : setErreur(r.erreur)));
              }}
            >
              Supprimer
            </BoutonConfirmer>
          )}
        </div>
        {erreur && <p className="erreur champ-fiche large">{erreur}</p>}
      </FormulaireArme>
    </div>
  );
}
