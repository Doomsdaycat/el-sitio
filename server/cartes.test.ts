// Règles des cartes du jeu (shared/cartes.ts), sur des cartes inventées pour le test.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ErreurCarte, estPiege, gainTresor, lireCartes, lireValeur, tirerTresor, valeurDeLigne } from "../shared/cartes.ts";

const fichier = [
  { genre: "fortune", titre: "Seau", texte: "Lancez le seau.\nLa cible tombe." },
  { genre: "tresor", titre: "Pièces", valeur: "2D6×5 PO" },
  { genre: "tresor", titre: "Caillou", de: "1D3", lignes: ["Gris", "Bleu : 4 PA", "Rouge : 9 PO"] },
  { genre: "tresor", titre: "Épine", texte: "Faites un jet d'ESQUIVE ou subissez 1D4 dégâts." },
];

describe("Cartes du jeu", () => {
  it("lit un fichier et refuse ce qui ne va pas", () => {
    const cartes = lireCartes(fichier);
    assert.equal(cartes.length, 4);
    assert.deepEqual(cartes[2], { id: "3", genre: "tresor", titre: "Caillou", texte: "", valeur: null, de: "1D3", lignes: ["Gris", "Bleu : 4 PA", "Rouge : 9 PO"] });
    assert.throws(() => lireCartes({}), ErreurCarte);
    assert.throws(() => lireCartes([{ genre: "autre", titre: "X" }]), /genre/);
    assert.throws(() => lireCartes([{ genre: "tresor", titre: "X", valeur: "beaucoup" }]), /valeur/);
    assert.throws(() => lireCartes([{ genre: "tresor", titre: "X", de: "1D6", lignes: ["a"] }]), /une ligne par face/);
    assert.throws(() => lireCartes([{ genre: "fortune", titre: "X" }]), /texte/);
  });

  it("lit les valeurs en pièces", () => {
    assert.deepEqual(lireValeur("2D6×5 PO"), { nombre: 2, faces: 6, fois: 5, piece: "PO" });
    assert.deepEqual(lireValeur("1D6 pc"), { nombre: 1, faces: 6, fois: 1, piece: "PC" });
    assert.equal(lireValeur("2D6"), null);
    assert.deepEqual(valeurDeLigne("Rouge : 9 PO"), { montant: 9, piece: "PO" });
    assert.equal(valeurDeLigne("Gris"), null);
  });

  it("tire un trésor : carte, dés, et ce que reçoit le personnage", () => {
    const cartes = lireCartes(fichier);
    // Tirages imposés : 1re carte de trésor (Pièces), puis 3 et 4 aux D6.
    let suite = [1, 3, 4];
    let r = tirerTresor(cartes, () => suite.shift()!)!;
    assert.deepEqual(r.pieces, { des: [3, 4], faces: 6, fois: 5, total: 35, piece: "PO" });
    assert.deepEqual(gainTresor(r), { pieces: { montant: 35, piece: "PO" }, objet: "" });
    // 2e carte (Caillou), 2 au D3.
    suite = [2, 2];
    r = tirerTresor(cartes, () => suite.shift()!)!;
    assert.deepEqual(r.sousTable, { faces: 3, de: 2, ligne: "Bleu : 4 PA" });
    assert.deepEqual(gainTresor(r), { pieces: null, objet: "Caillou : Bleu (4 PA)" });
    // 3e carte : un piège, pas de dés.
    r = tirerTresor(cartes, () => 3)!;
    assert.equal(r.titre, "Épine");
    assert.equal(estPiege(r), true);
    assert.equal(tirerTresor(cartes.filter((c) => c.genre === "fortune"), () => 1), null);
  });
});

describe("Objets de la grille", () => {
  it("lit la liste, cache les objets aux joueurs, ne leur donne que le nom, et lit les dégâts d'une carte", async () => {
    const { degatsDeCarte, lireObjets, objetInvisible, objetPourJoueurs } = await import("../shared/objets.ts");
    const objets = lireObjets([
      { id: "a", genre: "coffre", col: 2, lig: 2, titre: "Coffre", texte: "" },
      { id: "b", genre: "fortune", col: 3, lig: 2, titre: "Seau", texte: "x", cache: true },
      { id: "c", genre: "autre", col: 1, lig: 1 },
      "abîmé",
    ]);
    assert.deepEqual(objets.map((o) => o.id), ["a", "b"]);
    const sansBrouillard = { actif: false, reveles: [] };
    assert.equal(objetInvisible(objets[1], sansBrouillard), true);
    assert.equal(objetInvisible(objets[0], { actif: true, reveles: [] }), true, "dans le brouillard");
    assert.equal(objets[0].icone, "@coffre", "icône du genre par défaut");
    assert.equal(objetPourJoueurs(objets[1]).texte, "", "les règles restent au MJ");
    assert.equal(objetPourJoueurs(objets[1]).titre, "Seau");
    const mystere = objetPourJoueurs({ ...objets[0], mystere: true });
    assert.deepEqual([mystere.genre, mystere.titre, mystere.icone], ["fortune", "???", "@mystere"]);
    assert.equal(degatsDeCarte("L'attaque inflige 2D6 points de dégâts de feu."), "2D6");
    assert.equal(degatsDeCarte("Tombe au sol."), null);
  });
});

describe("Contenu écrit d'un coffre", () => {
  it("des pièces seules vont à la bourse, le reste à l'inventaire", async () => {
    const { contenuEcrit, gainTresor } = await import("../shared/cartes.ts");
    assert.deepEqual(gainTresor(contenuEcrit("12 po")).pieces, { montant: 12, piece: "PO" });
    assert.deepEqual(gainTresor(contenuEcrit("12 PO, une clé rouillée")), { pieces: null, objet: "12 PO, une clé rouillée" });
  });
});
