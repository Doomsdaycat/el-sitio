import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ficheVide, niveauCompetence, preparerJetFiche, type Arme } from "../shared/fiche.ts";
import { formuleDegats, peutLancerDegats, type EntreeJournal, type ResultatCompetence } from "../shared/jets.ts";
import { effetsAttaque, issueManoeuvre, lireModificateurs, manoeuvresPossibles, unDeDePlus } from "../shared/manoeuvres.ts";

const arme = (x: Partial<Arme>): Arme => ({
  id: "e", nom: "Épée large", competence: "epees", degats: "2D6", portee: "2", solidite: 15,
  forRequise: null, mains: 1, traits: "", sansBonus: false, enMain: true, ...x,
});
const sans = { manoeuvre: null, cibleATerre: false, surprise: false };

describe("attaques spéciales", () => {
  it("possibles au corps à corps seulement ; point faible avec une arme perforante", () => {
    assert.deepEqual(manoeuvresPossibles({ traits: "Tranchante" }, false), ["renverser", "desarmer", "agripper"]);
    assert.deepEqual(manoeuvresPossibles({ traits: "Discrète, perforante" }, false), ["point-faible", "renverser", "desarmer", "agripper"]);
    assert.deepEqual(manoeuvresPossibles({ traits: "Perforante" }, true), []);
  });

  it("faveurs, fléaux et dégâts selon la manœuvre et la situation", () => {
    assert.deepEqual(effetsAttaque({ ...sans, manoeuvre: "point-faible" }, { degats: "1D8" }), { faveurs: 0, fleaux: ["Point faible"], degats: "1D8", supplement: null });
    assert.equal(effetsAttaque({ ...sans, manoeuvre: "renverser" }, { degats: "2D6", traits: "Renversement, tranchante" }).faveurs, 1);
    assert.equal(effetsAttaque({ ...sans, manoeuvre: "renverser" }, { degats: "2D6", traits: "Tranchante" }).faveurs, 0);
    assert.deepEqual(effetsAttaque({ ...sans, cibleATerre: true }, { degats: "2D6" }), { faveurs: 1, fleaux: [], degats: "2D6", supplement: "1D6" });
    assert.deepEqual(effetsAttaque({ ...sans, surprise: true }, { degats: "1D8", traits: "Discrète" }), { faveurs: 1, fleaux: [], degats: "2D8", supplement: null });
    // Sans dégâts (renverser) : pas de 1D6 pour une cible à terre, mais la faveur reste.
    assert.deepEqual(effetsAttaque({ manoeuvre: "renverser", cibleATerre: true, surprise: false }, { degats: "2D6" }), { faveurs: 1, fleaux: [], degats: "2D6", supplement: null });
    assert.equal(unDeDePlus("D8"), "2D8");
    assert.equal(formuleDegats({ degats: "2D6", bonus: "1D4", supplement: "1D6" }), "2D6+1D4+1D6");
    assert.equal(formuleDegats({ degats: "2D6", bonus: "1D4", supplement: "1D6" }, true), "4D6+1D4+1D6");
  });

  it("modificateurs inconnus ignorés", () => {
    assert.deepEqual(lireModificateurs({ manoeuvre: "voler", cibleATerre: "oui" }), sans);
  });

  it("depuis la fiche : libellé, faveur, agripper en Bagarre, manœuvre refusée à distance", () => {
    const f = ficheVide(1);
    f.armes = [arme({ traits: "Renversement" }), arme({ id: "arc", nom: "Arc", competence: "arcs", degats: "1D12", traits: "Perforante" })];
    const renverser = preparerJetFiche(f, { type: "attaque", armeId: "e", manoeuvre: "renverser", surprise: true });
    assert.equal(renverser.libelle, "Renverser : Épée large");
    assert.equal(renverser.faveurs, 2);
    assert.deepEqual([renverser.arme?.manoeuvre, renverser.arme?.surprise], ["renverser", true]);
    const agripper = preparerJetFiche(f, { type: "attaque", armeId: "e", manoeuvre: "agripper" });
    assert.deepEqual([agripper.libelle, agripper.valeur, agripper.arme?.competence], ["Agripper (Bagarre)", niveauCompetence(f, "bagarre").niveau, "bagarre"]);
    assert.throws(() => preparerJetFiche(f, { type: "attaque", armeId: "arc", manoeuvre: "renverser" }), /impossible/);
    assert.throws(() => preparerJetFiche(f, { type: "attaque", armeId: "e", manoeuvre: "point-faible" }), /impossible/);
  });

  it("une manœuvre en opposition ne propose pas de dégâts", () => {
    const r = (manoeuvre: "renverser" | "point-faible"): EntreeJournal =>
      ({
        resultat: { type: "competence", reussi: true, dragon: false, arme: { action: "attaque", nom: "Hache", competence: "haches", degats: "2D6", bonus: null, degatsLances: false, manoeuvre } } as ResultatCompetence,
      }) as EntreeJournal;
    assert.equal(peutLancerDegats(r("renverser")), false);
    assert.equal(peutLancerDegats(r("point-faible")), true);
  });

  it("phrase de l'issue", () => {
    assert.equal(issueManoeuvre("renverser", true, "Klopak", "le garde"), "Klopak renverse le garde : à terre.");
    assert.equal(issueManoeuvre("agripper", false, "Klopak", "le garde"), "Klopak rate sa prise et tombe à terre.");
  });
});
