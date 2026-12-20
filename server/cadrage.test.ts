import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cadrageBorne, carreVisible, CADRAGE_NEUTRE, ErreurCadrage, fenetreBornee, fenetreVisible, lireCadrage } from "../shared/cadrage.ts";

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
    assert.deepEqual(lireCadrage({ zoom: 1, x: 0.5, y: 0.5, fond: "#39DE06" }), { zoom: 1, x: 0.5, y: 0.5, fond: "#39de06" });
    assert.equal(cadrageBorne({ zoom: 1, x: 0, y: 0.5, fond: "#39de06" }, 400, 200).fond, "#39de06");
    for (const fond of ["red", "#12", 3, "#39de06;x"]) assert.throws(() => lireCadrage({ zoom: 1, x: 0.5, y: 0.5, fond }), ErreurCadrage);
    assert.throws(() => lireCadrage({ zoom: "2", x: 0.5, y: 0.5 }), ErreurCadrage);
    assert.throws(() => lireCadrage({ zoom: Number.NaN, x: 0.5, y: 0.5 }), ErreurCadrage);
  });
});

describe("cadrage d'une image de présentation (même forme que l'image)", () => {
  it("zoom 2 : la moitié de l'image, jamais hors de l'image", () => {
    assert.deepEqual(fenetreVisible(CADRAGE_NEUTRE), { fraction: 1, gauche: 0, haut: 0 });
    assert.deepEqual(fenetreVisible({ zoom: 2, x: 0.5, y: 0.5 }), { fraction: 0.5, gauche: 0.25, haut: 0.25 });
    assert.deepEqual(fenetreVisible({ zoom: 2, x: 1, y: 0 }), { fraction: 0.5, gauche: 0.5, haut: 0 });
    assert.deepEqual(fenetreBornee({ zoom: 2, x: 0.9, y: 0.1 }), { zoom: 2, x: 0.75, y: 0.25 });
  });
});
