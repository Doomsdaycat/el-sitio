import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cadrageBorne, carreVisible, CADRAGE_NEUTRE, ErreurCadrage, lireCadrage } from "../shared/cadrage.ts";

describe("cadrage des avatars et portraits", () => {
  it("sans cadrage : le plus grand carré, au centre", () => {
    assert.deepEqual(carreVisible(CADRAGE_NEUTRE, 400, 200), { cote: 200, gauche: 100, haut: 0 });
    assert.deepEqual(carreVisible(CADRAGE_NEUTRE, 300, 600), { cote: 300, gauche: 0, haut: 150 });
  });
  it("zoom et centre ; le carré ne sort jamais de l'image", () => {
    assert.deepEqual(carreVisible({ zoom: 2, x: 0.25, y: 0.5 }, 400, 200), { cote: 100, gauche: 50, haut: 50 });
    // Centre trop près du bord : ramené.
    assert.deepEqual(carreVisible({ zoom: 2, x: 0, y: 1 }, 400, 200), { cote: 100, gauche: 0, haut: 100 });
    assert.deepEqual(cadrageBorne({ zoom: 1, x: 0, y: 0.5 }, 400, 200), { zoom: 1, x: 0.25, y: 0.5 });
  });
  it("valeurs reçues vérifiées et bornées", () => {
    assert.deepEqual(lireCadrage({ zoom: 9, x: -1, y: 0.5 }), { zoom: 5, x: 0, y: 0.5 });
    assert.throws(() => lireCadrage({ zoom: "2", x: 0.5, y: 0.5 }), ErreurCadrage);
    assert.throws(() => lireCadrage({ zoom: Number.NaN, x: 0.5, y: 0.5 }), ErreurCadrage);
  });
});
