import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { aererTexte, erreurPresentation, lireTextePresentation, sansMarkdown, TEXTE_AVEC_IMAGE_MAX } from "../shared/presentations.ts";

describe("présentations préparées", () => {
  it("garde les lignes du texte, resserre les espaces et les lignes vides", () => {
    assert.equal(lireTextePresentation("  Cher ami,\r\n\r\n  à   minuit.\n\n\n\n\nX  "), "Cher ami,\n\nà minuit.\n\n\nX");
    assert.equal(lireTextePresentation(42), "");
    assert.equal(lireTextePresentation("- a\n  - b   c\n   d"), "- a\n  - b c\nd", "le retrait d'une sous-liste est gardé");
    assert.equal(aererTexte("a\n\nb\n\n\nc"), "a\n\nb\n\n\u00a0\n\nc");
    assert.equal(sansMarkdown("# Avis\n- **Prime** : *cent* 2 * 3 * 4\n---\n> [Signé](x) mot_a_mot"), "Avis\nPrime : cent 2 * 3 * 4\nSigné mot_a_mot");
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
