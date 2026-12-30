// Tests des repos. Lancer : npm run tester

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ficheVide, type Fiche } from "../shared/fiche.ts";
import { ErreurRepos, prendreRepos } from "../shared/repos.ts";

/** D6 qui donne toujours la même valeur. */
const de = (v: number) => () => v;

function blesse(extra: Partial<Fiche> = {}): Fiche {
  return { ...ficheVide(1), psActuels: 3, pvActuels: 2, etats: ["epuise", "effraye"], ...extra };
}

describe("repos", () => {
  it("round de repos : 1D6 PV, pas de PS, une fois par intervalle", () => {
    const { fiche, resultat } = prendreRepos(blesse(), "round", {}, 4, de(5), false);
    assert.equal(fiche.pvActuels, 7);
    assert.equal(fiche.psActuels, 3);
    assert.equal(resultat.ps, null);
    assert.deepEqual(resultat.pv, { des: [5], avant: 2, apres: 7 });
    assert.throws(() => prendreRepos(fiche, "round", {}, 4, de(5), false), ErreurRepos);
    assert.equal(prendreRepos(fiche, "round", {}, 5, de(1), false).fiche.pvActuels, 8, "intervalle suivant : de nouveau permis");
    const mj = prendreRepos(fiche, "round", {}, 4, de(1), true);
    assert.equal(mj.resultat.horsLimite, true, "le MJ passe outre");
  });

  it("jamais au-delà du maximum", () => {
    const { fiche } = prendreRepos(blesse({ pvActuels: 9 }), "round", {}, 0, de(6), false);
    assert.equal(fiche.pvActuels, 10);
  });

  it("période de repos : 1D6 PS, 2D6 si soigné, 1D6 PV, un état", () => {
    const seul = prendreRepos(blesse(), "periode", { etats: ["epuise"] }, 0, de(2), false);
    assert.equal(seul.fiche.psActuels, 5);
    assert.equal(seul.fiche.pvActuels, 4);
    assert.deepEqual(seul.fiche.etats, ["effraye"]);
    const soigne = prendreRepos(blesse(), "periode", { soigne: true }, 0, de(2), false);
    assert.equal(soigne.fiche.psActuels, 7);
    assert.deepEqual(soigne.resultat.ps?.des, [2, 2]);
    assert.throws(() => prendreRepos(blesse(), "periode", { etats: ["epuise", "effraye"] }, 0, de(2), false), ErreurRepos);
    assert.throws(() => prendreRepos(blesse(), "periode", { etats: ["malade"] }, 0, de(2), false), ErreurRepos);
    assert.throws(() => prendreRepos(seul.fiche, "periode", {}, 0, de(2), false), ErreurRepos, "une fois par intervalle");
  });

  it("méditation de l'elfe : +1D6 PS, +1D6 PV, un état de plus", () => {
    const elfe = blesse({ famille: "elfe" });
    const { fiche } = prendreRepos(elfe, "periode", { meditation: true, etats: ["epuise", "effraye"] }, 0, de(1), false);
    assert.equal(fiche.psActuels, 5);
    assert.equal(fiche.pvActuels, 4);
    assert.deepEqual(fiche.etats, []);
    assert.throws(() => prendreRepos(blesse({ famille: "humain" }), "periode", { meditation: true }, 0, de(1), false), ErreurRepos);
  });

  it("intervalle de repos : tout revient", () => {
    const { fiche } = prendreRepos(blesse(), "intervalle", {}, 0, de(1), false);
    assert.equal(fiche.psActuels, 10);
    assert.equal(fiche.pvActuels, 10);
    assert.deepEqual(fiche.etats, []);
  });

  it("pas de repos à 0 PS ni pour un mort", () => {
    assert.throws(() => prendreRepos(blesse({ psActuels: 0 }), "periode", {}, 0, de(1), false), ErreurRepos);
    assert.throws(() => prendreRepos(blesse({ decede: true }), "intervalle", {}, 0, de(1), true), ErreurRepos);
  });
});

describe("repos et PS temporaires", () => {
  it("gardés après une période, terminés par un intervalle", () => {
    const f = blesse({ psTemporaires: 4 });
    assert.equal(prendreRepos(f, "periode", {}, 0, de(2), false).fiche.psTemporaires, 4);
    const r = prendreRepos(f, "intervalle", {}, 0, de(2), false);
    assert.equal(r.fiche.psTemporaires, 0);
    assert.equal(r.resultat.temporaires, 4);
  });
});
