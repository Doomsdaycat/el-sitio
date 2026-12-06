// Tests des tables aléatoires. Lancer : npm run tester
// Les textes sont inventés : le texte du livre ne va pas dans le dépôt.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ecrireTable, ErreurTable, ligneDuDe, lireTable, tableProposee } from "../shared/tables.ts";

describe("Tables aléatoires : lecture du texte saisi", () => {
  it("lit les numéros, les plages, les titres et les lignes de suite", () => {
    const lignes = lireTable(
      ["1 Glissade : tu tombes.", "2-3 Rien du tout", "4 – 5 : **Frisson.** Tu trembles", "un long moment.", "6. Panique : tu fuis."].join("\n"),
      6,
    );
    assert.deepEqual(lignes, [
      { min: 1, max: 1, titre: "Glissade", texte: "tu tombes." },
      { min: 2, max: 3, titre: "", texte: "Rien du tout" },
      { min: 4, max: 5, titre: "Frisson", texte: "Tu trembles un long moment." },
      { min: 6, max: 6, titre: "Panique", texte: "tu fuis." },
    ]);
    assert.equal(ligneDuDe(lignes, 3)?.texte, "Rien du tout");
    assert.deepEqual(lireTable(ecrireTable(lignes), 6), lignes, "le texte réécrit se relit pareil");
  });

  it("refuse un résultat manquant, en double ou hors du dé", () => {
    assert.throws(() => lireTable("1 a\n2 b\n4 d\n5 e\n6 f", 6), /manque le résultat 3/);
    assert.throws(() => lireTable("1-3 a\n3-6 b", 6), /3 apparaît deux fois/);
    assert.throws(() => lireTable("1-7 a", 6), ErreurTable);
    assert.throws(() => lireTable("sans numéro", 6), /numéro/);
  });

  it("une table vide est permise (pas encore remplie)", () => {
    assert.deepEqual(lireTable("  \n", 8), []);
  });
});

describe("Tables aléatoires : table proposée sous un jet", () => {
  const attaque = (competence: string) => ({ action: "attaque" as const, competence });
  it("Démon sur une attaque : incident en mêlée ou à distance selon l'arme", () => {
    assert.equal(tableProposee({ libelle: "Attaque : Épée", reussi: false, demon: true, arme: attaque("epees") }), "incident-melee");
    assert.equal(tableProposee({ libelle: "Attaque : Arc", reussi: false, demon: true, arme: attaque("arcs") }), "incident-distance");
    assert.equal(tableProposee({ libelle: "Attaque : Épée", reussi: false, demon: false, arme: attaque("epees") }), null);
    assert.equal(tableProposee({ libelle: "Parade : Épée", reussi: false, demon: true, arme: { action: "parade", competence: "epees" } }), null);
  });

  it("jet de VOL raté : terreur ; jamais de blessure grave proposée", () => {
    assert.equal(tableProposee({ libelle: "Volonté (VOL)", reussi: false, demon: false }), "terreur");
    assert.equal(tableProposee({ libelle: "VOL contre la peur", reussi: false, demon: false }), "terreur");
    assert.equal(tableProposee({ libelle: "Volonté (VOL)", reussi: true, demon: false }), null);
    assert.equal(tableProposee({ libelle: "Constitution (CON)", reussi: false, demon: false }), null);
    assert.equal(tableProposee({ libelle: "Vol à la tire", reussi: false, demon: false }), null, "« Vol » n'est pas la VOL");
  });
});
