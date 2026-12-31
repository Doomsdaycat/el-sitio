// Bibliothèque d'objets du MJ (Gestion › Objets, onglet « Objets ») : potions, parchemins, outils…
// communs à toutes les parties, envoyés au MJ seul. Le MJ les présente aux joueurs, les donne à un
// personnage (l'inventaire en reçoit une copie) ou les met dans un coffre de la carte. Les armes de
// la liste (server/armes.ts) se présentent et se donnent de la même façon. Règles : shared/articles.ts.

import { randomBytes } from "node:crypto";
import type { Reponse } from "../shared/messages.ts";
import {
  ARTICLES_MAX,
  cleNomObjet,
  effetArme,
  ErreurArticle,
  lireArticle,
  lireArticles,
  type Article,
  type RefArticle,
  type SaisieArticle,
} from "../shared/articles.ts";
import type { DonTresor } from "../shared/cartes.ts";
import { appliquerModification, ErreurFiche, TEXTE_COURT_MAX, type Fiche } from "../shared/fiche.ts";
import { PHRASE_PRESENTATION_MAX } from "../shared/jets.ts";
import { lireArmesModeles, verifierImageObjet } from "./armes.ts";
import { base } from "./base.ts";
import { ErreurJet } from "./des.ts";
import { diffuserFiche } from "./fiches-socket.ts";
import { enregistrerFiche, lireFiche } from "./fiches.ts";
import { lireDestinataires, presenter } from "./jets-socket.ts";
import { salleMj } from "./salles.ts";
import { nettoyerTexte, proteger as protegerAction, type Io, type SocketBrumeland } from "./socket.ts";

const nouvelId = () => randomBytes(8).toString("hex");

export function listerArticles(): Article[] {
  const lignes = base.prepare("SELECT id, donnees FROM article").all() as { id: string; donnees: string }[];
  return lignes.map((l) => ({ ...(JSON.parse(l.donnees) as SaisieArticle), id: l.id })).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
}

function lireUn(id: unknown): Article | undefined {
  return typeof id === "string" ? listerArticles().find((a) => a.id === id) : undefined;
}

function ecrire(id: string, article: SaisieArticle): void {
  base
    .prepare("INSERT INTO article (id, donnees) VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET donnees = excluded.donnees")
    .run(id, JSON.stringify(article));
}

export function envoyerArticles(socket: SocketBrumeland): void {
  if (socket.data.participant.role === "mj") socket.emit("articles", listerArticles());
}

function diffuser(io: Io): void {
  const articles = listerArticles();
  for (const { id } of base.prepare("SELECT id FROM partie").all() as { id: number }[]) io.to(salleMj(id)).emit("articles", articles);
}

/** Noms des objets et des armes de la bibliothèque qui montrent cette image. */
export function objetsUtilisant(imageId: string): string[] {
  return [...listerArticles(), ...lireArmesModeles()].filter((o) => o.image === imageId).map((o) => o.nom);
}

/** Objet ou arme de la bibliothèque, copié tel qu'il est (coffre, don), ou null s'il n'existe plus. */
export function lireDon(ref: Partial<RefArticle> | null | undefined): DonTresor | null {
  if (ref?.genre === "arme") {
    const arme = lireArmesModeles().find((a) => a.id === ref.id);
    return arme ? { genre: "arme", arme } : null;
  }
  const article = ref?.genre === "article" ? lireUn(ref.id) : undefined;
  return article ? { genre: "article", article } : null;
}

/** La fiche avec cet objet (inventaire, ou objets minuscules) ou cette arme en plus. */
export function ajouterDon(fiche: Fiche, don: DonTresor): Fiche {
  if (don.genre === "arme") return appliquerModification(fiche, { champ: "arme", arme: { ...don.arme, id: undefined } });
  const { nom, poids, description } = don.article;
  return appliquerModification(fiche, { champ: "ajouterObjet", nom, poids: Math.max(1, poids), minuscule: poids === 0, description });
}

export function brancherArticles(io: Io, socket: SocketBrumeland, partieId: number): void {
  const proteger = <D>(action: (demande: D) => Reponse) =>
    protegerAction(socket, action, { mj: true, attendues: [ErreurArticle, ErreurFiche, ErreurJet] });

  const verifierPlace = (n: number) => {
    const { total } = base.prepare("SELECT COUNT(*) AS total FROM article").get() as { total: number };
    if (total + n > ARTICLES_MAX) throw new ErreurArticle(`${ARTICLES_MAX} objets au plus.`);
  };

  socket.on(
    "mj:article:enregistrer",
    proteger((d: { id?: string | null; article: unknown }) => {
      const article = lireArticle(d?.article);
      article.image = verifierImageObjet(article.image);
      let id = typeof d?.id === "string" ? d.id : null;
      if (id !== null && !lireUn(id)) throw new ErreurArticle("Cet objet n'est plus dans la liste.");
      if (id === null) {
        verifierPlace(1);
        id = nouvelId();
      }
      ecrire(id, article);
      diffuser(io);
      return { ok: true, id };
    }),
  );

  socket.on(
    "mj:article:dupliquer",
    proteger((d: { id: string }) => {
      const source = lireUn(d?.id);
      if (!source) throw new ErreurArticle("Cet objet n'est plus dans la liste.");
      verifierPlace(1);
      const { id: _id, ...reste } = source;
      const id = nouvelId();
      const suffixe = " (copie)";
      ecrire(id, { ...reste, nom: `${reste.nom.slice(0, TEXTE_COURT_MAX - suffixe.length)}${suffixe}` });
      diffuser(io);
      return { ok: true, id };
    }),
  );

  // Les personnages qui l'ont reçu gardent leur copie.
  socket.on(
    "mj:article:supprimer",
    proteger((d: { id: string }) => {
      if (!lireUn(d?.id)) throw new ErreurArticle("Cet objet n'est plus dans la liste.");
      base.prepare("DELETE FROM article WHERE id = ?").run(d.id);
      diffuser(io);
      return { ok: true };
    }),
  );

  // Importer met à jour les objets du même nom et ajoute les autres ; image et étiquettes gardées si le fichier n'en a pas.
  socket.on(
    "mj:article:importer",
    proteger((d: { contenu: string }) => {
      if (typeof d?.contenu !== "string" || d.contenu.length > ARTICLES_MAX * 2000) throw new ErreurArticle("Fichier illisible ou trop gros.");
      let donnees: unknown;
      try {
        donnees = JSON.parse(d.contenu);
      } catch {
        throw new ErreurArticle("Ce fichier n'est pas une liste d'objets (JSON attendu).");
      }
      const lus = lireArticles(donnees);
      const presents = new Map(listerArticles().map((a) => [cleNomObjet(a.nom), a]));
      verifierPlace(lus.filter((a) => !presents.has(cleNomObjet(a.nom))).length);
      const ids: string[] = [];
      base.exec("BEGIN");
      try {
        for (const lu of lus) {
          const avant = presents.get(cleNomObjet(lu.nom));
          const id = avant?.id ?? nouvelId();
          ecrire(id, {
            ...lu,
            image: verifierImageObjet(lu.image) ?? avant?.image ?? null,
            etiquettes: lu.etiquettes.length > 0 ? lu.etiquettes : (avant?.etiquettes ?? []),
          });
          ids.push(id);
        }
        base.exec("COMMIT");
      } catch (e) {
        base.exec("ROLLBACK");
        throw e;
      }
      diffuser(io);
      return { ok: true, ids };
    }),
  );

  // Présenter : nom, image et phrase d'accroche ; l'effet seulement si le MJ le demande.
  socket.on(
    "mj:article:presenter",
    proteger((d: RefArticle & { phrase?: string; effet?: boolean; destinataires?: number[] | null }) => {
      const don = lireDon(d);
      if (!don) throw new ErreurArticle("Cet objet n'est plus dans la liste.");
      const objet = don.genre === "arme" ? don.arme : don.article;
      const effet = don.genre === "arme" ? effetArme(don.arme) : don.article.description;
      const phrase = nettoyerTexte(d.phrase).slice(0, PHRASE_PRESENTATION_MAX) || null;
      presenter(
        io,
        partieId,
        socket.data.participant,
        `présente « ${objet.nom} »`,
        { objet: true, nom: objet.nom, image: objet.image, phrase, texte: d.effet === true ? effet || null : null },
        lireDestinataires(partieId, d.destinataires),
      );
      return { ok: true };
    }),
  );

  socket.on(
    "mj:article:donner",
    proteger((d: RefArticle & { joueurId: number }) => {
      const don = lireDon(d);
      if (!don) throw new ErreurArticle("Cet objet n'est plus dans la liste.");
      const joueurId = Number(d.joueurId);
      const fiche = Number.isInteger(joueurId) ? lireFiche(partieId, joueurId) : undefined;
      if (!fiche) throw new ErreurArticle("Ce personnage n'existe plus.");
      const apres = ajouterDon(fiche, don);
      enregistrerFiche(partieId, apres);
      diffuserFiche(io, partieId, apres);
      return { ok: true };
    }),
  );
}
