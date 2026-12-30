import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { lireAffaiblissement, unDeDeMoins } from "../shared/affaibli.ts";

describe("PNJ affaibli", () => {
  it("un dé de moins, ou un dé plus petit s'il n'y en a qu'un", () => {
    assert.equal(unDeDeMoins("2D8+1"), "1D8+1");
    assert.equal(unDeDeMoins("3D6"), "2D6");
    assert.equal(unDeDeMoins("1D8"), "1D6");
    assert.equal(unDeDeMoins("D4+2"), "1D3+2");
    assert.equal(unDeDeMoins("1D3"), "1D3");
  });
  it("valeur inconnue : dégâts normaux", () => {
    assert.equal(lireAffaiblissement("moitie"), "moitie");
    assert.equal(lireAffaiblissement("x"), null);
  });
});
