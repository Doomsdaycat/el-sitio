// Tests de l'horloge du jour. Lancer : npm run tester

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  avancerHorloge,
  ErreurHorloge,
  libelleIntervalle,
  momentDe,
  nouvelIntervalle,
  PERIODES_PAR_JOUR,
  plageIntervalle,
  texteHeure,
} from "../shared/horloge.ts";

describe("horloge du jour", () => {
  it("commence le jour 1 au Matin, à 6 h 00", () => {
    const m = momentDe(0);
    assert.equal(m.jour, 1);
    assert.equal(m.nomIntervalle, "Matin");
    assert.equal(texteHeure(m), "6 h 00");
  });

  it("donne l'heure, l'intervalle et le jour", () => {
    const soir = momentDe(54); // 6 h + 54 × 15 min = 19 h 30
    assert.equal(texteHeure(soir), "19 h 30");
    assert.equal(soir.nomIntervalle, "Soir");
    assert.equal(soir.periode, 6);
    const nuit = momentDe(80); // 2 h 00 le lendemain, encore dans la nuit du jour 1
    assert.equal(texteHeure(nuit), "2 h 00");
    assert.equal(nuit.nomIntervalle, "Nuit");
    assert.equal(nuit.jour, 1);
    assert.equal(libelleIntervalle(momentDe(PERIODES_PAR_JOUR + 48)), "Soir du jour 2");
  });

  it("avance et recule d'une période ou d'un intervalle, jamais avant le début", () => {
    assert.equal(avancerHorloge(5, "periode"), 6);
    assert.equal(avancerHorloge(5, "intervalle"), 29);
    assert.equal(avancerHorloge(5, "periode", -1), 4);
    assert.equal(avancerHorloge(5, "intervalle", -1), 0);
    assert.equal(avancerHorloge(0, "periode", -1), 0);
  });

  it("va au Matin suivant", () => {
    assert.equal(avancerHorloge(88, "matin"), PERIODES_PAR_JOUR); // nuit du jour 1 → jour 2
    assert.equal(avancerHorloge(PERIODES_PAR_JOUR + 3, "matin"), 2 * PERIODES_PAR_JOUR);
    assert.throws(() => avancerHorloge(10, "matin", -1), ErreurHorloge);
  });

  it("refuse une action ou un sens inconnus", () => {
    assert.throws(() => avancerHorloge(0, "semaine" as never), ErreurHorloge);
    assert.throws(() => avancerHorloge(0, "periode", 2), ErreurHorloge);
  });

  it("repère l'entrée dans un nouvel intervalle, seulement en avançant", () => {
    assert.equal(nouvelIntervalle(23, 24), true);
    assert.equal(nouvelIntervalle(3, 4), false);
    assert.equal(nouvelIntervalle(24, 23), false);
  });

  it("donne les heures d'un intervalle", () => {
    assert.equal(plageIntervalle(0), "6 h – 12 h");
    assert.equal(plageIntervalle(3), "0 h – 6 h");
  });
});
