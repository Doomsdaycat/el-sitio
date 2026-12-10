import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { erreurPresentation, lireTextePresentation, TEXTE_AVEC_IMAGE_MAX } from "../shared/presentations.ts";

describe("présentations préparées", () => {
  it("garde les lignes du texte, resserre les espaces et les lignes vides", () => {
    assert.equal(lireTextePresentation("  Cher ami,\r\n\r\n  à   minuit.\n\n\n\n\nX  "), "Cher ami,\n\nà minuit.\n\n\nX");
    assert.equal(lireTextePresentation(42), "");
  });

  it("limite le texte d'accompagnement d'une image, pas un texte seul", () => {
    const long = "a".repeat(TEXTE_AVEC_IMAGE_MAX + 1);
    assert.equal(erreurPresentation({ titre: "", image: null, texte: long }), null);
    assert.match(erreurPresentation({ titre: "", image: "img", texte: long }) ?? "", /limité à 300/);
    assert.equal(erreurPresentation({ titre: "", image: "img", texte: "a".repeat(TEXTE_AVEC_IMAGE_MAX) }), null);
    assert.ok(erreurPresentation({ titre: "", image: null, texte: "" }));
    assert.equal(erreurPresentation({ titre: "Titre seul", image: null, texte: "" }), null);
  });
});
