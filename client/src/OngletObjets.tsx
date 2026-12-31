// Onglet « Objets » de la zone centrale (MJ seul) : tous les objets et toutes les armes de la
// bibliothèque (Gestion › Objets), dans une seule liste à chercher et à filtrer. Un clic ouvre
// l'objet : le présenter aux joueurs (tous ou choisis, avec son effet ou non), ou le donner à un
// personnage, dont l'inventaire ou les armes en reçoivent une copie.

import { useMemo, useState } from "react";
import { CATEGORIES_ARTICLES, cleNomObjet, effetArme, textePoids, type Article, type RefArticle } from "../../shared/articles.ts";
import type { ModeleArme } from "../../shared/fiche.ts";
import { PHRASE_PRESENTATION_MAX } from "../../shared/jets.ts";
import type { Reponse } from "../../shared/messages.ts";
import { Bascule } from "./Bascule.tsx";
import { socket } from "./connexion.ts";
import { ChoixDestinataires } from "./Destinataires.tsx";
import { avecEtiquettes, FiltresEtiquettes } from "./Etiquettes.tsx";
import { editerArticle, ouvrirGestion, useEtat } from "./etat.ts";
import { emojiArticle, ImageArticle } from "./ImageArticle.tsx";
import { nomPersonnage } from "./noms.ts";

/** Une ligne de la liste : objet ou arme, avec ce qu'il faut pour chercher et afficher. */
interface Ligne {
  ref: RefArticle;
  cle: string;
  nom: string;
  image: string | null;
  emoji: string;
  famille: string;
  details: string;
  /** Une ligne courte, dans la liste. */
  court: string;
  prix: string;
  etiquettes: string[];
  secrete: boolean;
  /** Ce que lisent les joueurs quand l'effet est montré. */
  effet: string;
  recherche: string;
}

const ARMES = "armes";

const ligneArticle = (a: Article): Ligne => ({
  ref: { genre: "article", id: a.id },
  cle: `article:${a.id}`,
  nom: a.nom,
  image: a.image,
  emoji: emojiArticle(a),
  famille: a.categorie,
  details: `${CATEGORIES_ARTICLES.find((c) => c.id === a.categorie)?.nom} · ${textePoids(a.poids)}`,
  court: CATEGORIES_ARTICLES.find((c) => c.id === a.categorie)?.nom ?? "",
  prix: a.prix,
  etiquettes: a.etiquettes,
  secrete: false,
  effet: a.description,
  recherche: cleNomObjet(`${a.nom} ${a.etiquettes.join(" ")} ${a.description}`),
});

const ligneArme = (a: ModeleArme): Ligne => ({
  ref: { genre: "arme", id: a.id },
  cle: `arme:${a.id}`,
  nom: a.nom,
  image: a.image,
  emoji: "⚔️",
  famille: ARMES,
  details: `Arme · ${a.groupe}`,
  court: `Arme · ${a.degats}`,
  prix: a.prix,
  etiquettes: a.etiquettes,
  secrete: a.secrete,
  effet: effetArme(a),
  recherche: cleNomObjet(`${a.nom} ${a.etiquettes.join(" ")} ${a.traits} ${a.groupe} ${a.description ?? ""}`),
});

export function OngletObjets() {
  const articles = useEtat("articles");
  const armes = useEtat("armes");
  const [choisi, setChoisi] = useState<string | null>(null);
  const [recherche, setRecherche] = useState("");
  const [famille, setFamille] = useState("");
  const [filtres, setFiltres] = useState<string[]>([]);

  const lignes = useMemo(
    () => [...articles.map(ligneArticle), ...armes.map(ligneArme)].sort((a, b) => a.nom.localeCompare(b.nom, "fr")),
    [articles, armes],
  );
  const r = cleNomObjet(recherche);
  const deLaFamille = lignes.filter((l) => famille === "" || l.famille === famille);
  const visibles = deLaFamille.filter((l) => avecEtiquettes(l, filtres) && (r === "" || l.recherche.includes(r)));
  const courant = visibles.find((l) => l.cle === choisi) ?? visibles[0];

  if (lignes.length === 0) {
    return (
      <div className="onglet-pnj vide">
        <p className="discret">
          Aucun objet pour l'instant. Crée tes potions, parchemins, objets magiques et armes, ou importe une liste, dans{" "}
          <button type="button" className="lien" onClick={() => ouvrirGestion("objets")}>
            Gestion › Objets
          </button>
          : ils apparaîtront ici, prêts à être présentés aux joueurs ou donnés à un personnage.
        </p>
      </div>
    );
  }

  return (
    <div className="onglet-pnj onglet-objets">
      <nav className="liste-pnj-partie defile" aria-label="Objets et armes">
        <input type="search" value={recherche} placeholder="Chercher (nom, effet, étiquette)…" aria-label="Chercher un objet" onChange={(e) => setRecherche(e.target.value)} />
        <select value={famille} aria-label="Catégorie" onChange={(e) => setFamille(e.target.value)}>
          <option value="">Tout ({lignes.length})</option>
          {CATEGORIES_ARTICLES.map((c) => {
            const n = articles.filter((a) => a.categorie === c.id).length;
            return n > 0 ? (
              <option key={c.id} value={c.id}>
                {c.icone} {c.pluriel} ({n})
              </option>
            ) : null;
          })}
          {armes.length > 0 && <option value={ARMES}>⚔️ Armes ({armes.length})</option>}
        </select>
        <FiltresEtiquettes fiches={deLaFamille} quoi="les objets" actifs={filtres} changer={setFiltres} limite={5} />
        {visibles.map((l) => (
          <button
            key={l.cle}
            type="button"
            className={l.cle === courant?.cle ? "entree-pnj-partie actif" : "entree-pnj-partie"}
            aria-current={l.cle === courant?.cle}
            onClick={() => setChoisi(l.cle)}
          >
            <ImageArticle image={l.image} defaut={l.emoji} classe="vignette-article petite" />
            <span className="texte-entree-pnj">
              <span className="nom-pnj">{l.nom}</span>
              <span className="discret petit">{l.court}</span>
            </span>
          </button>
        ))}
        {visibles.length === 0 && <p className="discret petit">Aucun objet ne correspond.</p>}
      </nav>
      {courant && <DetailObjet key={courant.cle} ligne={courant} />}
    </div>
  );
}

function DetailObjet({ ligne: l }: { ligne: Ligne }) {
  return (
    <article className="fiche-pnj-partie defile" aria-label={l.nom}>
      <header className="entete-fiche-pnj-partie">
        <div className="titre-fiche-pnj">
          <h3>{l.nom}</h3>
          <span className="discret petit">{[l.details, l.prix].filter(Boolean).join(" · ")}</span>
          {(l.etiquettes.length > 0 || l.secrete) && (
            <span className="etiquettes-pnj">
              {l.secrete && (
                <span className="etiquette attente" title="Absente de la liste d'armes que voient les joueurs">
                  secrète
                </span>
              )}
              {l.etiquettes.map((e) => (
                <span key={e} className="etiquette">
                  {e}
                </span>
              ))}
            </span>
          )}
        </div>
        <button
          type="button"
          className="lien a-droite"
          onClick={() => {
            editerArticle(l.ref);
            ouvrirGestion("objets");
          }}
        >
          ✏️ Modifier
        </button>
      </header>
      <div className="detail-objet">
        <ImageArticle image={l.image} version="portrait" classe="image-objet" alt={l.nom} />
        {l.effet ? <p className="texte-description">{l.effet}</p> : <p className="discret">Pas de description.</p>}
        <PresenterObjet refObjet={l.ref} avecEffet={l.effet !== ""} />
        <DonnerObjet refObjet={l.ref} nom={l.nom} />
      </div>
    </article>
  );
}

function PresenterObjet({ refObjet, avecEffet }: { refObjet: RefArticle; avecEffet: boolean }) {
  const [ouvert, setOuvert] = useState(false);
  const [phrase, setPhrase] = useState("");
  const [effet, setEffet] = useState(false);
  const [destinataires, setDestinataires] = useState<number[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  if (!ouvert) {
    return (
      <button type="button" className="bouton-presenter" title="Montrer son image et son nom aux joueurs (tous, ou ceux que tu choisis)" onClick={() => setOuvert(true)}>
        🎭 Présenter aux joueurs
      </button>
    );
  }
  return (
    <form
      className="presenter-pnj encadre"
      onSubmit={(e) => {
        e.preventDefault();
        socket.emit("mj:article:presenter", { ...refObjet, phrase, effet, destinataires }, (r: Reponse) => {
          setErreur(r.ok ? null : r.erreur);
          if (r.ok) setOuvert(false);
        });
      }}
    >
      <input
        autoFocus
        value={phrase}
        maxLength={PHRASE_PRESENTATION_MAX}
        placeholder="Phrase d'accroche (facultatif)"
        aria-label="Phrase d'accroche"
        onChange={(e) => setPhrase(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && setOuvert(false)}
      />
      {avecEffet && (
        <div>
          <Bascule petit actif={effet} surChangement={setEffet} aide="Éteint : les joueurs voient seulement le nom, l'image et la phrase">
            Montrer aussi la description et l'effet
          </Bascule>
        </div>
      )}
      <ChoixDestinataires choisis={destinataires} surChangement={setDestinataires} />
      <div className="boutons-presenter">
        <button type="submit">🎭 Présenter</button>
        <button type="button" className="lien" onClick={() => setOuvert(false)}>
          Annuler
        </button>
      </div>
      {erreur && <p className="erreur">{erreur}</p>}
    </form>
  );
}

function DonnerObjet({ refObjet, nom }: { refObjet: RefArticle; nom: string }) {
  const fiches = useEtat("fiches") ?? [];
  const [joueurId, setJoueurId] = useState<number | "">("");
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  if (fiches.length === 0) return null;
  const donner = () => {
    if (joueurId === "") return;
    socket.emit("mj:article:donner", { ...refObjet, joueurId }, (r: Reponse) =>
      setMessage(r.ok ? { ok: true, texte: `Donné à ${nomPersonnage(fiches, joueurId, "son personnage")}.` } : { ok: false, texte: r.erreur }),
    );
  };
  return (
    <div className="donner-objet">
      <select
        value={joueurId}
        aria-label={`Personnage qui reçoit ${nom}`}
        onChange={(e) => {
          setJoueurId(e.target.value === "" ? "" : Number(e.target.value));
          setMessage(null);
        }}
      >
        <option value="">Donner à…</option>
        {fiches.map((f) => (
          <option key={f.joueurId} value={f.joueurId}>
            {f.nomPersonnage || "Personnage sans nom"}
          </option>
        ))}
      </select>
      <button
        type="button"
        className="secondaire"
        disabled={joueurId === ""}
        title={refObjet.genre === "arme" ? "Ajoute une copie à ses armes, déjà remplie" : "Ajoute une copie à son inventaire, avec sa description"}
        onClick={donner}
      >
        🎒 Donner
      </button>
      {message && (
        <span className={message.ok ? "discret petit" : "erreur"} role="status">
          {message.texte}
        </span>
      )}
    </div>
  );
}
