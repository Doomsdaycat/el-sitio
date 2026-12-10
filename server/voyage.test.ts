import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  changerReglages,
  duJour,
  formuleRations,
  lireEtatVoyage,
  marcher,
  modsCamp,
  modsEclaireur,
  modsFroid,
  modsGlaner,
  VOYAGE_VIDE,
} from "../shared/voyage.ts";

const JOUR = 96; // périodes de 15 min dans un jour

describe("voyage", () => {
  it("marche : 15 km à pied, 30 à cheval, doublés par un raccourci ; trois intervalles au plus par jour", () => {
    let e = { ...VOYAGE_VIDE };
    const a = marcher(e, 0, false);
    assert.deepEqual([a.km, a.forcee, a.etat.kmJour, a.etat.intervallesJour], [15, false, 15, 1]);
    e = a.etat;
    const b = marcher({ ...e, mode: "cheval" }, 24, true);
    assert.deepEqual([b.km, b.forcee, b.etat.kmJour], [60, false, 75]);
    const c = marcher(b.etat, 48, false);
    assert.equal(c.forcee, true, "le troisième intervalle est une marche forcée");
    assert.throws(() => marcher(c.etat, 72, false), /Trois intervalles/);
    const demain = marcher(c.etat, JOUR, false);
    assert.deepEqual([demain.etat.jour, demain.etat.intervallesJour, demain.etat.kmJour, demain.etat.kmTotal], [2, 1, 30, 135]);
  });
  it("le compte du jour repart à zéro quand l'horloge change de jour", () => {
    const e = { ...VOYAGE_VIDE, kmJour: 30, intervallesJour: 2, kmTotal: 30 };
    assert.equal(duJour(e, 10), e);
    assert.deepEqual([duJour(e, JOUR * 2).jour, duJour(e, JOUR * 2).kmJour, duJour(e, JOUR * 2).kmTotal], [3, 0, 30]);
  });
  it("faveurs et fléaux : éclaireur, camp, froid, glaner", () => {
    assert.deepEqual(modsEclaireur({ ...VOYAGE_VIDE, sansCarte: true, longueVue: true, terrainDifficile: true }), {
      faveurs: 1,
      fleaux: ["sans carte", "terrain difficile"],
    });
    const nu = { present: true, couverture: false, fourrure: false };
    assert.deepEqual(modsCamp(nu, true), { faveurs: 1, fleaux: ["sans fourrure"] });
    assert.deepEqual(modsCamp({ ...nu, fourrure: true }, false), { faveurs: 0, fleaux: [] });
    assert.deepEqual(modsFroid(nu), { faveurs: 0, fleaux: ["sans couverture"] });
    assert.deepEqual(modsFroid({ ...nu, couverture: true }), { faveurs: 0, fleaux: [] });
    assert.deepEqual(modsFroid({ ...nu, fourrure: true }), { faveurs: 1, fleaux: [] });
    assert.deepEqual(modsGlaner("hiver"), { faveurs: 0, fleaux: ["hiver"] });
    assert.deepEqual(modsGlaner("automne"), { faveurs: 1, fleaux: [] });
    assert.deepEqual([formuleRations("pecher", false), formuleRations("pecher", true), formuleRations("glaner", false), formuleRations("chasser", false)], ["1D4", "1D6", "1D3", null]);
  });
  it("réglages : valeurs inconnues corrigées, compte du jour protégé", () => {
    const lu = lireEtatVoyage({ mode: "avion", tente: "chateau", equipement: { "3": { fourrure: true }, x: {} }, kmJour: -4 });
    assert.deepEqual([lu.mode, lu.tente, lu.kmJour, Object.keys(lu.equipement)], ["pied", "aucune", 0, ["3"]]);
    assert.equal(lu.equipement["3"].present, true);
    const avant = { ...VOYAGE_VIDE, kmJour: 30, kmTotal: 90 };
    const apres = changerReglages(avant, { kmJour: 0, mode: "cheval" });
    assert.deepEqual([apres.kmJour, apres.mode, apres.kmTotal], [30, "cheval", 90]);
    assert.equal(changerReglages(avant, { remettreTotal: true }).kmTotal, 0);
  });
});
