// Bibliothèque d'objets du MJ : lecture d'un objet, d'un fichier, d'une arme ; contenu d'un coffre.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { effetArme, ErreurArticle, lireArticle, lireArticles, lireModeleArme, refDeCoffre, resumeArme } from "../shared/articles.ts";
import { estPiege, gainTresor, tresorDuDon } from "../shared/cartes.ts";
import type { ModeleArme } from "../shared/fiche.ts";
import { migrerBase } from "./migrations.ts";

describe("objets de la bibliothèque", () => {
  it("nom obligatoire, poids de 0 à 9, catégorie inconnue = divers", () => {
    assert.deepEqual(lireArticle({ nom: "  Fiole  bleue ", categorie: "bidule", poids: 0, image: "@jeu:potion", etiquettes: ["Marché", "marché"] }), {
      nom: "Fiole bleue",
      categorie: "divers",
      description: "",
      poids: 0,
      prix: "",
      image: "@jeu:potion",
      etiquettes: ["Marché"],
    });
    assert.throws(() => lireArticle({ nom: " " }), ErreurArticle);
    assert.throws(() => lireArticle({ nom: "A", poids: 10 }), ErreurArticle);
    assert.throws(() => lireArticle({ nom: "A", image: "../secret" }), ErreurArticle);
    assert.throws(() => lireArticle({ nom: "A", description: "x".repeat(1001) }), ErreurArticle);
  });

  it("fichier : liste ou { objets }, doublon refusé, l'erreur nomme l'objet", () => {
    assert.equal(lireArticles({ objets: [{ nom: "Corde" }] }).length, 1);
    assert.throws(() => lireArticles([]), /Aucun objet/);
    assert.throws(() => lireArticles([{ nom: "Clé" }, { nom: "cle" }]), /« cle ».*deux fois/);
    assert.throws(() => lireArticles([{ nom: "Clé", poids: "lourd" }]), /« Clé ».*Poids/);
  });

  it("arme de la liste : résumé, effet, contenu d'un coffre", () => {
    const a: ModeleArme = { ...lireModeleArme({ nom: "Lame", competence: "epees", degats: "2d8", portee: "2", solidite: 9, traits: "Tranchante", description: "Brille.", secrete: true }), id: "x" };
    assert.deepEqual([a.groupe, a.secrete, a.degats], ["Armes", true, "2D8"]);
    assert.equal(resumeArme(a), "Épées · à une main · dégâts 2D8 · portée 2 m · solidité 9");
    assert.match(effetArme(a), /Traits : Tranchante\n\nBrille\.$/);
    assert.deepEqual(gainTresor(tresorDuDon({ genre: "arme", arme: a })), { pieces: null, objet: "Lame" });
    // Une description qui parle d'esquive n'est pas un piège.
    assert.equal(estPiege(tresorDuDon({ genre: "arme", arme: { ...a, description: "Demande un jet d'ESQUIVE." } })), false);
    assert.deepEqual(refDeCoffre("arme:x"), { genre: "arme", id: "x" });
    assert.equal(refDeCoffre("12"), null, "une carte de trésor");
  });

  it("mise à jour d'une ancienne base : chaque arme reçoit un numéro, le reste est gardé", () => {
    const db = new DatabaseSync(":memory:");
    migrerBase(db);
    db.exec("DROP TABLE article; PRAGMA user_version = 40");
    db.prepare("INSERT INTO arme_modele (rang, donnees) VALUES (0, ?), (1, ?)").run('{"nom":"A"}', '{"nom":"B"}');
    migrerBase(db);
    const armes = (db.prepare("SELECT donnees FROM arme_modele ORDER BY rang").all() as { donnees: string }[]).map((l) => JSON.parse(l.donnees));
    assert.deepEqual(armes.map((a) => a.nom), ["A", "B"]);
    assert.match(armes[0].id, /^[0-9a-f]{16}$/);
    assert.notEqual(armes[0].id, armes[1].id);
  });
});
