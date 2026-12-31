// Gestion › Objets (MJ) : la bibliothèque d'objets (potions, parchemins, outils…) et la liste
// d'armes, en deux sous-onglets. Communes à toutes les parties. L'onglet central « Objets » sert
// pendant la partie : chercher, présenter aux joueurs, donner à un personnage.

import { useEffect, useMemo, useRef, useState } from "react";
import {
  articleVide,
  CATEGORIES_ARTICLES,
  cleNomObjet,
  textePoids,
  PRIX_MAX,
  type Article,
  type CategorieArticle,
  type SaisieArticle,
} from "../../shared/articles.ts";
import { DESCRIPTION_OBJET_MAX, POIDS_MAX, TEXTE_COURT_MAX } from "../../shared/fiche.ts";
import type { Reponse } from "../../shared/messages.ts";
import { toutesEtiquettes } from "../../shared/pnj.ts";
import { BoutonConfirmer } from "./BoutonConfirmer.tsx";
import { Chevron } from "./Chevron.tsx";
import { socket } from "./connexion.ts";
import { avecEtiquettes, FiltresEtiquettes, SaisieEtiquettes } from "./Etiquettes.tsx";
import { choisirSousOngletObjets, editerArticle, useEtat } from "./etat.ts";
import { GestionArmes } from "./GestionArmes.tsx";
import { ChoixImageArticle, emojiArticle, ImageArticle } from "./ImageArticle.tsx";
import { ZoneTexte } from "./ZoneTexte.tsx";

export function GestionObjets() {
  const sousOnglet = useEtat("sousOngletObjets");
  const articles = useEtat("articles");
  const armes = useEtat("armes");
  const bouton = (id: typeof sousOnglet, nom: string, n: number) => (
    <button type="button" role="tab" aria-selected={sousOnglet === id} className={sousOnglet === id ? "onglet actif" : "onglet"} onClick={() => choisirSousOngletObjets(id)}>
      {nom} <span className="discret petit">{n}</span>
    </button>
  );
  return (
    <>
      <div className="onglets sous-onglets" role="tablist">
        {bouton("article", "Objets", articles.length)}
        {bouton("arme", "Armes", armes.length)}
      </div>
      {sousOnglet === "article" ? <GestionArticles /> : <GestionArmes />}
    </>
  );
}

/**
 * Éditeur fermé sans « Annuler » (Gestion fermée, autre ligne ouverte) : ce qui était en cours est
 * enregistré. `envoyer` est rappelé une fois, au démontage, seulement si `modifie` vaut vrai.
 */
export function useGarderEnQuittant(envoyer: () => void) {
  const suivi = useRef({ envoyer, modifie: false });
  suivi.current.envoyer = envoyer;
  useEffect(
    () => () => {
      if (suivi.current.modifie) suivi.current.envoyer();
    },
    [],
  );
  return suivi.current;
}

/** Amène la ligne ouverte (`data-objet`) dans la vue. */
export function useMontrerLigne(id: string | null) {
  const racine = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (id === null) return;
    const image = requestAnimationFrame(() => racine.current?.querySelector(`[data-objet="${id}"]`)?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
    return () => cancelAnimationFrame(image);
  }, [id]);
  return racine;
}

/** Bouton d'import d'un fichier JSON. */
export function BoutonImport({ children, surFichier }: { children: string; surFichier: (contenu: string) => void }) {
  const fichier = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className="secondaire" onClick={() => fichier.current?.click()}>
        📥 {children}
      </button>
      <input
        ref={fichier}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void f.text().then(surFichier);
        }}
      />
    </>
  );
}

function GestionArticles() {
  const articles = useEtat("articles");
  const edite = useEtat("articleEdite");
  const ouvert = edite?.genre === "article" ? edite.id : null;
  const [nouveau, setNouveau] = useState(false);
  const [recherche, setRecherche] = useState("");
  const [filtres, setFiltres] = useState<string[]>([]);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  const racine = useMontrerLigne(ouvert);
  const r = cleNomObjet(recherche);
  const visibles = useMemo(
    () =>
      articles.filter(
        (a) => a.id === ouvert || (avecEtiquettes(a, filtres) && (r === "" || cleNomObjet(`${a.nom} ${a.etiquettes.join(" ")} ${a.description}`).includes(r))),
      ),
    [articles, filtres, r, ouvert],
  );

  const importer = (contenu: string) =>
    socket.emit("mj:article:importer", { contenu }, (rep: Reponse) => {
      const n = rep.ok ? (rep.ids?.length ?? 0) : 0;
      setMessage(rep.ok ? { ok: true, texte: `${n} objet${n > 1 ? "s" : ""} importé${n > 1 ? "s" : ""}.` } : { ok: false, texte: rep.erreur });
    });

  return (
    <div className="gestion-pnj" ref={racine}>
      <p className="discret petit">
        Communs à toutes les parties, visibles de toi seul. Pendant la partie, l'onglet « Objets » les présente aux joueurs ou les donne à un
        personnage. Un import met à jour les objets du même nom et ajoute les autres.
      </p>
      <div className="barre-pnj">
        <button
          type="button"
          className="secondaire"
          onClick={() => {
            editerArticle(null);
            setNouveau(true);
          }}
        >
          ＋ Nouvel objet
        </button>
        <BoutonImport surFichier={importer}>Importer une liste d'objets</BoutonImport>
      </div>
      {message && <p className={message.ok ? "discret petit" : "erreur"}>{message.texte}</p>}

      {nouveau && (
        <div className="encadre accent">
          <EditeurArticle id={null} depart={articleVide()} surFin={() => setNouveau(false)} />
        </div>
      )}

      {articles.length > 6 && (
        <input
          className="recherche-pnj"
          type="search"
          value={recherche}
          placeholder="Chercher un objet (nom, étiquette, description)…"
          aria-label="Chercher un objet"
          onChange={(e) => setRecherche(e.target.value)}
        />
      )}
      <FiltresEtiquettes fiches={articles} quoi="les objets" actifs={filtres} changer={setFiltres} />
      {articles.length === 0 && !nouveau && <p className="discret">La liste est vide : crée un objet ou importe une liste.</p>}
      {articles.length > 0 && visibles.length === 0 && <p className="discret">Aucun objet ne correspond.</p>}

      {CATEGORIES_ARTICLES.map((c) => {
        const liste = visibles.filter((a) => a.categorie === c.id);
        if (liste.length === 0) return null;
        return (
          <section key={c.id} className="groupe-pnj">
            <h3>
              {c.pluriel} <span className="discret petit">{liste.length}</span>
            </h3>
            <ul className="liste-pnj">
              {liste.map((a) => (
                <li key={a.id} data-objet={a.id} className={ouvert === a.id ? "ouvert" : undefined}>
                  <button
                    type="button"
                    className="ligne-pnj"
                    aria-expanded={ouvert === a.id}
                    onClick={() => editerArticle(ouvert === a.id ? null : { genre: "article", id: a.id })}
                  >
                    <Chevron ouvert={ouvert === a.id} />
                    <ImageArticle image={a.image} defaut={emojiArticle(a)} classe="vignette-article petite" />
                    <span className="nom-pnj">{a.nom}</span>
                    {a.etiquettes.map((e) => (
                      <span key={e} className="etiquette">
                        {e}
                      </span>
                    ))}
                    <span className="discret petit">{[textePoids(a.poids), a.prix].filter(Boolean).join(" · ")}</span>
                  </button>
                  {ouvert === a.id && <EditeurArticle id={a.id} depart={saisieDe(a)} surFin={() => editerArticle(null)} />}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function saisieDe(a: Article): SaisieArticle {
  const { id: _id, ...reste } = a;
  return reste;
}

/** Formulaire d'un objet (nouveau : `id` null). */
function EditeurArticle({ id, depart, surFin }: { id: string | null; depart: SaisieArticle; surFin: () => void }) {
  const [b, setB] = useState(depart);
  const [erreur, setErreur] = useState<string | null>(null);
  const connues = toutesEtiquettes(useEtat("articles"));
  const suivi = useGarderEnQuittant(() => {
    if (id !== null && b.nom.trim() !== "") socket.emit("mj:article:enregistrer", { id, article: b }, () => undefined);
  });
  const maj = (c: Partial<SaisieArticle>) => {
    setB((x) => ({ ...x, ...c }));
    suivi.modifie = true;
    setErreur(null);
  };
  const finir = () => {
    suivi.modifie = false;
    surFin();
  };
  return (
    <form
      className="editeur-pnj"
      onSubmit={(e) => {
        e.preventDefault();
        socket.emit("mj:article:enregistrer", { id, article: b }, (r: Reponse) => (r.ok ? finir() : setErreur(r.erreur)));
      }}
    >
      <div className="grille-pnj">
        <label className="champ-pnj large">
          <span className="discret petit">Nom</span>
          <input value={b.nom} maxLength={TEXTE_COURT_MAX} autoFocus={id === null} onChange={(e) => maj({ nom: e.target.value })} />
        </label>
        <label className="champ-pnj">
          <span className="discret petit">Catégorie</span>
          <select value={b.categorie} onChange={(e) => maj({ categorie: e.target.value as CategorieArticle })}>
            {CATEGORIES_ARTICLES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.icone} {c.nom}
              </option>
            ))}
          </select>
        </label>
        <label className="champ-pnj">
          <span className="discret petit">Poids</span>
          <select value={b.poids} title="Un objet minuscule ne compte pas dans l'encombrement" onChange={(e) => maj({ poids: Number(e.target.value) })}>
            {Array.from({ length: POIDS_MAX + 1 }, (_, n) => (
              <option key={n} value={n}>
                {n === 0 ? "minuscule" : n === 1 ? "poids 1" : `lourd ${n}`}
              </option>
            ))}
          </select>
        </label>
        <label className="champ-pnj">
          <span className="discret petit">Prix</span>
          <input value={b.prix} maxLength={PRIX_MAX} placeholder="ex. : 5 PO" onChange={(e) => maj({ prix: e.target.value })} />
        </label>
        <label className="champ-pnj large">
          <span className="discret petit">Description et effet (recopiés dans l'inventaire quand tu donnes l'objet)</span>
          <ZoneTexte hauteur={88} value={b.description} maxLength={DESCRIPTION_OBJET_MAX} onChange={(e) => maj({ description: e.target.value })} />
        </label>
        <div className="champ-pnj large">
          <span className="discret petit">Image</span>
          <ChoixImageArticle valeur={b.image} defaut={emojiArticle(b)} changer={(image) => maj({ image })} surErreur={setErreur} />
        </div>
        <div className="champ-pnj large">
          <span className="discret petit">Étiquettes</span>
          <SaisieEtiquettes valeur={b.etiquettes} changer={(etiquettes) => maj({ etiquettes })} proposees={connues} liste="etiquettes-articles" exemple="trésor, campagne, marché…" />
        </div>
      </div>
      {erreur && <p className="erreur">{erreur}</p>}
      <div className="actions-pnj">
        {id !== null && (
          <>
            <button
              type="button"
              className="lien"
              onClick={() => socket.emit("mj:article:dupliquer", { id }, (r: Reponse) => (r.ok ? editerArticle(r.id ? { genre: "article", id: r.id } : null) : setErreur(r.erreur)))}
            >
              📑 Dupliquer
            </button>
            <BoutonConfirmer
              variante="lien"
              confirmation="Confirmer : supprimer"
              aide="Retire l'objet de la liste ; les personnages qui l'ont reçu le gardent"
              surConfirmer={() => {
                suivi.modifie = false;
                socket.emit("mj:article:supprimer", { id }, (r: Reponse) => (r.ok ? finir() : setErreur(r.erreur)));
              }}
            >
              Supprimer
            </BoutonConfirmer>
          </>
        )}
        <span className="a-droite" />
        <button type="button" className="lien" onClick={finir}>
          Annuler
        </button>
        <button type="submit" disabled={b.nom.trim() === ""}>
          Enregistrer
        </button>
      </div>
    </form>
  );
}
