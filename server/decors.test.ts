import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { casesDeLigne, decorsPourJoueurs, DECORS_VIDES, lireCaseDecor, lireDecors, lireIdDecor, peindreDecors } from "../shared/decors.ts";

describe("décors du champ de bataille", () => {
  it("poser, remplacer, gommer", () => {
    let d = peindreDecors(DECORS_VIDES, [{ col: 1, lig: 1 }, { col: 2, lig: 1 }], "mur");
    d = peindreDecors(d, [{ col: 2, lig: 1 }], "arbre", true);
    assert.deepEqual(d, { cases: { "1,1": "mur", "2,1": "arbre" }, caches: ["2,1"] });
    // Reposer sans « caché » le montre ; gommer enlève aussi la mention.
    assert.deepEqual(peindreDecors(d, [{ col: 2, lig: 1 }], "arbre").caches, []);
    assert.deepEqual(peindreDecors(d, [{ col: 2, lig: 1 }], null), { cases: { "1,1": "mur" }, caches: [] });
    assert.deepEqual(DECORS_VIDES, { cases: {}, caches: [] });
  });

  it("joueurs : ni les décors cachés, ni ceux du brouillard", () => {
    const d = { cases: { "0,0": "mur", "1,0": "arbre", "2,0": "buisson" } as const, caches: ["1,0"] };
    assert.deepEqual(decorsPourJoueurs(d, { actif: false, reveles: [] }), { cases: { "0,0": "mur", "2,0": "buisson" }, caches: [] });
    assert.deepEqual(decorsPourJoueurs(d, { actif: true, reveles: ["0,0", "1,0"] }), { cases: { "0,0": "mur" }, caches: [] });
  });

  it("données abîmées ignorées", () => {
    assert.deepEqual(lireDecors(null), DECORS_VIDES);
    assert.deepEqual(lireDecors({ cases: { "1,2": "mur", x: "mur", "3,3": "volcan" }, caches: ["1,2", "9,9"] }), { cases: { "1,2": "mur" }, caches: ["1,2"] });
    assert.equal(lireIdDecor("volcan"), undefined);
    assert.equal(lireIdDecor(null), null);
    assert.equal(lireCaseDecor({ col: 1.5, lig: 0 }), null);
    assert.deepEqual(lireCaseDecor({ col: -1, lig: 0 }), { col: -1, lig: 0 });
  });

  it("geste rapide : chaque case touche la précédente par un côté", () => {
    for (const [dc, dl] of [[5, 2], [-3, 7], [4, 4], [0, -3], [0, 0]]) {
      const l = casesDeLigne({ col: 1, lig: 1 }, { col: 1 + dc, lig: 1 + dl });
      assert.equal(l.length, Math.abs(dc) + Math.abs(dl) + 1);
      assert.deepEqual(l.at(-1), { col: 1 + dc, lig: 1 + dl });
      for (let i = 1; i < l.length; i++) assert.equal(Math.abs(l[i].col - l[i - 1].col) + Math.abs(l[i].lig - l[i - 1].lig), 1);
    }
  });
});
