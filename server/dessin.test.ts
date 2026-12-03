// Tests du dessin à main levée. Lancer : npm run tester

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ajouterTrait,
  deplacerTrait,
  dernierTraitDe,
  dupliquerTraits,
  lireIds,
  ErreurDessin,
  lireTrait,
  peutModifierTrait,
  TRAITS_DESSIN_MAX,
  type TraitDessin,
} from "../shared/dessin.ts";

const trait = (id: string, auteurId: number): TraitDessin => ({ id, auteurId, couleur: "#f3d58f", epaisseur: 4, points: [0, 0, 10, 10] });

describe("dessin sur les scènes", () => {
  it("un trait reçu est vérifié et arrondi", () => {
    assert.deepEqual(lireTrait({ couleur: "#ff6b5e", epaisseur: 3.333, points: [1.26, 2, 3, 4.04] }), {
      couleur: "#ff6b5e",
      epaisseur: 3.3,
      points: [1.3, 2, 3, 4],
    });
    // Couleur libre au format #rrggbb, ramenée en minuscules.
    assert.equal(lireTrait({ couleur: "#C2410C", epaisseur: 3, points: [0, 0] }).couleur, "#c2410c");
    assert.throws(() => lireTrait({ couleur: "rouge", epaisseur: 3, points: [0, 0] }), ErreurDessin);
    assert.throws(() => lireTrait({ couleur: "#12345", epaisseur: 3, points: [0, 0] }), ErreurDessin);
    assert.throws(() => lireTrait({ couleur: "#ff6b5e", epaisseur: 0, points: [0, 0] }), ErreurDessin);
    assert.throws(() => lireTrait({ couleur: "#ff6b5e", epaisseur: 3, points: [0, 0, 1] }), ErreurDessin);
    assert.throws(() => lireTrait({ couleur: "#ff6b5e", epaisseur: 3, points: [0, Number.NaN] }), ErreurDessin);
    assert.throws(() => lireTrait({ couleur: "#ff6b5e", epaisseur: 3, points: new Array(3000).fill(1) }), /trop long/);
  });

  it("limite de traits par scène", () => {
    const pleins = Array.from({ length: TRAITS_DESSIN_MAX }, (_, i) => trait(`t${i}`, 1));
    assert.throws(() => ajouterTrait(pleins, trait("x", 1)), ErreurDessin);
    assert.equal(ajouterTrait([], trait("x", 1)).length, 1);
  });

  it("chacun modifie ses traits, le MJ tous ; annuler vise mon dernier trait", () => {
    const t = trait("a", 5);
    assert.equal(peutModifierTrait(t, { id: 5, role: "joueur" }), true);
    assert.equal(peutModifierTrait(t, { id: 6, role: "joueur" }), false);
    assert.equal(peutModifierTrait(t, { id: 1, role: "mj" }), true);
    assert.equal(dernierTraitDe([trait("a", 5), trait("b", 6), trait("c", 5), trait("d", 6)], 5)?.id, "c");
    assert.equal(dernierTraitDe([trait("b", 6)], 5), undefined);
  });

  it("dupliquer : copies décalées, à celui qui duplique, dans la limite de la scène", () => {
    let n = 0;
    const r = dupliquerTraits([trait("a", 5), trait("b", 6)], ["a", "b"], 2, 3, 9, () => `n${++n}`);
    assert.equal(r.traits.length, 4);
    assert.deepEqual(r.copies.map((t) => [t.id, t.auteurId, t.points]), [
      ["n1", 9, [2, 3, 12, 13]],
      ["n2", 9, [2, 3, 12, 13]],
    ]);
    const pleins = Array.from({ length: TRAITS_DESSIN_MAX }, (_, i) => trait(`t${i}`, 1));
    assert.throws(() => dupliquerTraits(pleins, ["t0"], 1, 1, 1, () => "x"), /au plus/);
    assert.deepEqual(lireIds(["a", "a", "b"]), ["a", "b"]);
    assert.throws(() => lireIds([]), ErreurDessin);
    assert.throws(() => lireIds("a"), ErreurDessin);
  });

  it("déplacer un trait décale tous ses points", () => {
    assert.deepEqual(deplacerTrait(trait("a", 1), 5, -2.5).points, [5, -2.5, 15, 7.5]);
    assert.throws(() => deplacerTrait(trait("a", 1), Number.NaN, 0), ErreurDessin);
  });
});
