import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cleIcone, iconeTresor, illustrationTresor } from "../shared/icones.ts";
import { contenuEcrit } from "../shared/cartes.ts";
import { lireIconeLibre } from "../shared/objets.ts";

describe("icônes du jeu", () => {
  it("reconnaît les fichiers, sans dossier ni extension", () => {
    assert.equal(cleIcone("icons/gear/Potion.webp"), "potion");
    assert.equal(cleIcone("dwarf.webp"), null);
  });
  it("trésor du journal : contenu écrit d'un coffre, coffre à défaut", () => {
    assert.equal(illustrationTresor(contenuEcrit("60 PO")), "gold-chest");
    assert.equal(illustrationTresor(contenuEcrit("Une potion de soin")), "potion");
    assert.equal(illustrationTresor(contenuEcrit("Une lettre cachetée")), "copper-chest");
  });
  it("trésor : pièces selon le montant, objet tiré, titre", () => {
    assert.equal(iconeTresor({ titre: "Pièces d'or", valeur: "1D6 PO" }), "gold-1");
    assert.equal(iconeTresor({ titre: "Pièces d'or", valeur: "2D6×10 PO" }), "gold-chest");
    assert.equal(iconeTresor({ titre: "Pièces d'argent", valeur: "1D6 PA", pieces: { total: 200, piece: "PA" } }), "silver-chest");
    assert.equal(iconeTresor({ titre: "Anneau en argent" }), "ring-silver");
    assert.equal(iconeTresor({ titre: "Arme à distance", objet: "Arc long" }), "bow");
    assert.equal(iconeTresor({ titre: "Arme à distance", objet: "Arbalète lourde" }), null);
    assert.equal(iconeTresor({ titre: "Bouteille", objet: "Boisson" }), "potion");
  });
  it("objet libre : icône du jeu connue, sinon un emoji", () => {
    assert.equal(lireIconeLibre("@jeu:potion"), "@jeu:potion");
    assert.equal(lireIconeLibre("@jeu:inconnue"), "📍");
    assert.equal(lireIconeLibre("🗿 et"), "🗿");
  });
});
