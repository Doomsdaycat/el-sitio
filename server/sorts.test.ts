// Tests des sorts. Lancer : npm run tester

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { appliquerModification, ficheVide, preparerSort, sortsPreparesMax, type Fiche } from "../shared/fiche.ts";
import { coutSort, ecolePourSort, ErreurSort, formuleSort, lireModeleSort, lireModelesSorts, type ModeleSort } from "../shared/sorts.ts";
import { tableProposee } from "../shared/tables.ts";

const eclair: ModeleSort = {
  nom: "Éclair", ecole: "animisme", rang: 1, prerequis: "geste", temps: "action", portee: "30 m", duree: "instantanée",
  puissance: true, effet: "degats", formule: "2D6", parNiveau: "1D6", texte: "",
};
const pichenette: ModeleSort = { ...eclair, nom: "Pichenette", ecole: "universel", rang: 0, puissance: false, effet: null, formule: null, parNiveau: null };

let n = 0;
const id = () => `s${++n}`;

function mage(extra: Partial<Fiche> = {}): Fiche {
  const f = { ...ficheVide(1), ecoles: [{ id: "e1", nom: "Animisme", niveau: 12 }], ...extra };
  return appliquerModification(appliquerModification(f, { champ: "ajouterSort", sort: eclair }, id), { champ: "ajouterSort", sort: pichenette }, id);
}

describe("sorts", () => {
  it("coût en PV : 2 par niveau de puissance, 1 pour un tour", () => {
    assert.equal(coutSort(eclair, 1), 2);
    assert.equal(coutSort(eclair, 3), 6);
    assert.equal(coutSort({ ...eclair, puissance: false }, 3), 2);
    assert.equal(coutSort(pichenette, 1), 1);
  });

  it("dés de l'effet selon le niveau", () => {
    assert.equal(formuleSort(eclair, 1), "2D6");
    assert.equal(formuleSort(eclair, 3), "4D6");
    assert.equal(formuleSort({ formule: "2D6", parNiveau: "D4" }, 2), "2D6+1D4");
    assert.equal(formuleSort({ formule: null, parNiveau: null }, 2), null);
  });

  it("vérifie un sort importé (école par nom, formule)", () => {
    assert.equal(lireModeleSort({ ...eclair, ecole: "Élémentalisme" }).ecole, "elementalisme");
    assert.throws(() => lireModeleSort({ ...eclair, ecole: "nécromancie" }), ErreurSort);
    assert.throws(() => lireModeleSort({ ...eclair, formule: "beaucoup" }), ErreurSort);
    assert.throws(() => lireModelesSorts([eclair, eclair]), ErreurSort);
    assert.equal(lireModeleSort(pichenette).puissance, false);
  });

  it("école utilisée : celle du sort, la meilleure pour la magie universelle", () => {
    const ecoles = [{ id: "a", nom: "Animiste", niveau: 9 }, { id: "m", nom: "Mentalisme", niveau: 14 }];
    assert.equal(ecolePourSort(ecoles, "animisme")?.id, "a");
    assert.equal(ecolePourSort(ecoles, "universel")?.id, "m");
    assert.equal(ecolePourSort(ecoles, "elementalisme"), null);
  });

  it("préparés : au plus la chance de base de l'INT, les tours toujours", () => {
    const f = mage();
    assert.equal(sortsPreparesMax(f), 5);
    assert.equal(f.sorts.find((s) => s.nom === "Éclair")!.prepare, true);
    assert.throws(() => appliquerModification(f, { champ: "preparerSort", id: f.sorts[1].id, prepare: false }), /toujours préparé/);
    const sansInt = mage({ caracs: { ...ficheVide(1).caracs, INT: 3 } });
    assert.equal(sortsPreparesMax(sansInt), 3);
  });

  it("lancer : école, coût, refus sans PV ou sans école", () => {
    const f = mage();
    const s = f.sorts.find((x) => x.nom === "Éclair")!;
    const p = preparerSort(f, s.id, 2);
    assert.equal(p.valeur, 12);
    assert.equal(p.duJet.pv, 4);
    assert.equal(p.duJet.formule, "3D6");
    assert.equal(p.libelle, "Sort : Éclair (niveau 2)");
    assert.throws(() => preparerSort({ ...f, pvActuels: 3 }, s.id, 2), ErreurSort);
    assert.throws(() => preparerSort({ ...f, ecoles: [] }, s.id, 1), ErreurSort);
    assert.throws(() => preparerSort(f, s.id, 4), ErreurSort);
    const tour = f.sorts.find((x) => x.nom === "Pichenette")!;
    assert.equal(preparerSort({ ...f, ecoles: [] }, tour.id, 1).duJet.pv, 1, "un tour se lance sans école");
  });

  it("sorts réordonnables", () => {
    const f = mage();
    const ids = f.sorts.map((x) => x.id).reverse();
    assert.deepEqual(appliquerModification(f, { champ: "ordreSorts", ids }).sorts.map((x) => x.nom), ["Pichenette", "Éclair"]);
  });

  it("armure métallique signalée ; Démon sur un sort : incident magique", () => {
    const f = mage({ protections: [{ id: "p", genre: "armure", nom: "Cotte", matiere: "mailles", indice: 4, fleaux: [], portee: true }] });
    assert.equal(preparerSort(f, f.sorts[0].id, 1).duJet.metal, true);
    assert.equal(tableProposee({ libelle: "Sort : Éclair", reussi: false, demon: true, sort: {} }), "incident-magique");
  });
});
