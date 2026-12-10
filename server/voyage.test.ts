import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  activerVoyage,
  aMangeAujourdhui,
  changerReglages,
  changerSuivi,
  endormir,
  faireLeTemps,
  manger,
  suiviDe,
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

  describe("V2 : mode voyage, faim, sommeil, lumières", () => {
    const groupe = [{ id: 1, nom: "Ylva" }, { id: 2, nom: "Bram" }];
    const INTERVALLE = 24;
    const jamaisUn = () => 2;

    it("coupé : ni faim ni sommeil ; activé : le groupe part rassasié et reposé", () => {
      const coupe = { ...VOYAGE_VIDE };
      const b = faireLeTemps(coupe, 0, 3 * JOUR, groupe, jamaisUn);
      assert.deepEqual([b.faim, b.sommeil, b.marqueurs], [[], [], []]);
      const e = activerVoyage({ ...coupe, suivi: { "1": { mange: 0, affame: true, veille: 9, dort: false } } }, true, 2 * JOUR);
      assert.equal(e.actif, true);
      assert.equal(e.jour, 3);
      assert.deepEqual(suiviDe(e, 1), { mange: 3, affame: false, veille: 0, dort: false });
      assert.equal(changerReglages(e, { actif: false }).actif, true, "le mode a son propre interrupteur");
    });

    it("faim : un jour sans manger = affamé, 1 dégât annoncé ; un repas lève la faim", () => {
      let e = activerVoyage({ ...VOYAGE_VIDE }, true, 0); // jour 1, 6 h
      e = manger(e, 2);
      // Jour 1 → jour 2 : tous ont « mangé » le jour 1 (départ rassasié).
      let b = faireLeTemps(e, 0, JOUR, groupe, jamaisUn);
      assert.deepEqual(b.faim, []);
      e = duJour(b.etat, JOUR);
      e = manger(e, 2); // Bram mange le jour 2, pas Ylva
      b = faireLeTemps(e, JOUR, 2 * JOUR + 4, groupe, jamaisUn);
      assert.deepEqual(b.faim, [{ joueurId: 1, nom: "Ylva", jours: [2] }]);
      assert.deepEqual(b.marqueurs, [{ joueurId: 1, marqueur: "affame", actif: true }]);
      e = duJour(b.etat, 2 * JOUR + 4);
      assert.equal(suiviDe(e, 1).affame, true);
      // Un jour de plus sans manger : encore 1 dégât, le marqueur est déjà posé.
      b = faireLeTemps(e, 2 * JOUR + 4, 3 * JOUR, groupe, jamaisUn);
      assert.deepEqual(b.faim.map((f) => f.jours), [[3], [3]]);
      assert.deepEqual(b.marqueurs, [{ joueurId: 2, marqueur: "affame", actif: true }]);
      e = manger(duJour(b.etat, 3 * JOUR), 1);
      assert.deepEqual([suiviDe(e, 1).affame, aMangeAujourdhui(e, 1), aMangeAujourdhui(e, 2)], [false, true, false]);
      // Décoché à la main : n'a pas mangé aujourd'hui.
      assert.equal(aMangeAujourdhui(changerSuivi(e, 1, { mange: false }), 1), false);
    });

    it("sommeil : au-delà de trois intervalles sans dormir, privé de sommeil et 1D6 PV par intervalle", () => {
      let e = activerVoyage({ ...VOYAGE_VIDE }, true, 0);
      e = endormir(e, [2]); // Bram dort pendant le premier intervalle
      const des = [4, 5, 6];
      const de = () => des.shift() ?? 1;
      let b = faireLeTemps(e, 0, 4 * INTERVALLE, groupe, de);
      assert.deepEqual(b.sommeil, [{ joueurId: 1, nom: "Ylva", veille: 4, des: [4] }]);
      assert.deepEqual(b.marqueurs, [{ joueurId: 1, marqueur: "sans-sommeil", actif: true }]);
      assert.deepEqual([suiviDe(b.etat, 2).veille, suiviDe(b.etat, 2).dort], [3, false]);
      // Ylva dort enfin : plus privée de sommeil à l'intervalle suivant.
      e = endormir(b.etat, [1]);
      b = faireLeTemps(e, 4 * INTERVALLE, 5 * INTERVALLE, groupe, de);
      assert.deepEqual(b.sommeil, [{ joueurId: 2, nom: "Bram", veille: 4, des: [5] }]);
      assert.deepEqual(b.reposes, [{ joueurId: 1, nom: "Ylva" }]);
      assert.deepEqual(b.marqueurs, [
        { joueurId: 1, marqueur: "sans-sommeil", actif: false },
        { joueurId: 2, marqueur: "sans-sommeil", actif: true },
      ]);
      assert.equal(suiviDe(b.etat, 1).veille, 0);
    });

    it("lumières : dé après chaque période, éteinte sur un 1 ; éteintes et absentes ne comptent pas", () => {
      const e = {
        ...VOYAGE_VIDE,
        lumieres: [
          { id: "a", sorte: "torche" as const, porteur: "Ylva", allumee: true },
          { id: "b", sorte: "lanterne" as const, porteur: "", allumee: true },
          { id: "c", sorte: "bougie" as const, porteur: "", allumee: false },
        ],
      };
      const lances: number[] = [];
      const suite = [3, 5, 1, 2];
      const b = faireLeTemps(e, 10, 12, [], (faces) => {
        lances.push(faces);
        return suite.shift() ?? 2;
      });
      assert.deepEqual(lances, [6, 6, 8], "torche : deux périodes ; lanterne éteinte au premier dé ; la bougie éteinte n'est pas lancée");
      assert.deepEqual(b.eteintes, [{ nom: "Lanterne", minutes: 15 }]);
      assert.deepEqual(
        b.etat.lumieres.map((l) => l.allumee),
        [true, false, false],
      );
      assert.deepEqual(faireLeTemps(e, 12, 10, [], () => 1).eteintes, [], "l'horloge qui recule ne lance rien");
      assert.equal(lireEtatVoyage({ lumieres: [{ id: "x", sorte: "soleil" }] }).lumieres.length, 0);
    });
  });
});
