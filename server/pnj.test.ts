// Tests des fiches de PNJ et des groupes de suppôts en combat. Lancer : npm run tester
// Les textes sont inventés : le texte du livre ne va pas dans le dépôt.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { combatVide, grouperSuppots, separerGroupe, tirerInitiative, vueCombatJoueurs, type Combat, type Combattant } from "../shared/combat.ts";
import { ajouterEtiquette, attaqueMonstre, casesDuPnj, ErreurPnj, ficheDuPion, fichePnjVide, lireEtiquettes, lireFichePnj, toutesEtiquettes } from "../shared/pnj.ts";
import { lireTable } from "../shared/tables.ts";

describe("Fiche de PNJ : vérification", () => {
  it("un protagoniste (PNJ neutre ou allié) garde ses PV comme un champion", () => {
    const f = lireFichePnj({ ...fichePnjVide("protagoniste", "Ermite"), pv: 12 });
    assert.equal(f.categorie, "protagoniste");
    assert.equal(f.pv, 12);
    assert.equal(lireFichePnj({ ...fichePnjVide("suppot", "Garde"), pv: 12 }).pv, null);
  });

  it("garde ce qui sert à sa catégorie", () => {
    const suppot = lireFichePnj({
      ...fichePnjVide("suppot", "  Garde  "),
      ps: "12",
      pv: 8,
      bonusDegats: "D4",
      competences: [{ nom: "Épées", niveau: 12 }],
      armes: [{ nom: "Épée large", niveau: "12", degats: "2d6", portee: "", traits: "" }],
      attaques: "1 Morsure : aïe",
    });
    assert.equal(suppot.nom, "Garde");
    assert.equal(suppot.ps, 12);
    assert.equal(suppot.pv, null, "pas de PV pour un suppôt");
    assert.deepEqual(suppot.attaques, [], "pas d'attaques monstrueuses pour un suppôt");
    assert.equal(suppot.armes[0].degats, "2D6");
    assert.equal(suppot.bonusDegats, "D4");

    const monstre = lireFichePnj({
      ...fichePnjVide("monstre", "Bête"),
      ferocite: 2,
      taille: "enorme",
      bonusDegats: "D6",
      armes: [{ nom: "Épée", niveau: 10, degats: "1D8", portee: "", traits: "" }],
      attaques: ["1-2 Coup de queue : tu voles.", "3 Morsure : ça pique.", "4 Souffle : il fait chaud.", "5 Cri : tu as peur.", "6 Piétinement : ouille."].join("\n"),
    });
    assert.equal(monstre.ferocite, 2);
    assert.equal(monstre.bonusDegats, "", "un monstre n'a pas de bonus aux dégâts");
    assert.deepEqual(monstre.armes, []);
    assert.equal(monstre.attaques.length, 5);
    assert.equal(casesDuPnj(monstre), 4);
  });

  it("refuse ce qui n'est pas valable, en nommant le PNJ", () => {
    assert.throws(() => lireFichePnj({ ...fichePnjVide("suppot", "") }), /nom/);
    assert.throws(() => lireFichePnj({ ...fichePnjVide("suppot", "Orc"), ps: 0 }), /Orc : PS/);
    assert.throws(
      () => lireFichePnj({ ...fichePnjVide("suppot", "Orc"), armes: [{ nom: "Hache", niveau: 10, degats: "beaucoup" }] }),
      (e: Error) => e instanceof ErreurPnj && /Orc : Dégâts/.test(e.message),
    );
    assert.throws(() => lireFichePnj({ ...fichePnjVide("monstre", "Ver"), attaques: "1 A : a\n2 B : b" }), /Ver : Attaques : Il manque le résultat 3/);
    assert.throws(() => lireFichePnj({ ...fichePnjVide("monstre", "Ver"), ferocite: 9 }), /Férocité/);
  });
});

describe("Étiquettes des fiches", () => {
  it("nettoie, dédoublonne sans tenir compte de la casse, limite", () => {
    assert.deepEqual(lireEtiquettes(["  Modèle ", "campagne   Brume", "modèle", ""]), ["Modèle", "campagne Brume"]);
    assert.deepEqual(lireEtiquettes("en jeu, vivant,"), ["en jeu", "vivant"]);
    assert.deepEqual(lireEtiquettes(undefined), []);
    assert.throws(() => lireEtiquettes(["x".repeat(30)]), /24 caractères/);
    assert.throws(() => lireEtiquettes(Array.from({ length: 9 }, (_, i) => `e${i}`)), /8 étiquettes/);
    assert.deepEqual(lireFichePnj({ ...fichePnjVide("suppot", "Orc"), etiquettes: ["modèle"] }).etiquettes, ["modèle"]);
  });
  it("fiche propre d'un pion : nom du pion, étiquette « en jeu »", () => {
    const modele = lireFichePnj({ ...fichePnjVide("suppot", "Gobelin"), etiquettes: ["modèle"] });
    assert.deepEqual([ficheDuPion(modele, "Grick").nom, ficheDuPion(modele, "Grick").etiquettes], ["Grick", ["en jeu"]], "la copie perd « modèle »");
    assert.deepEqual(ficheDuPion({ ...modele, etiquettes: ["Modele", "orc"] }, "Grick").etiquettes, ["orc", "en jeu"]);
    assert.equal(ficheDuPion(modele, "gobelin").nom, "gobelin (en jeu)");
    const plein = { ...modele, etiquettes: ["a", "b", "c", "d", "e", "f", "g", "h"] };
    assert.deepEqual(ficheDuPion(plein, "Grick").etiquettes, ["a", "b", "c", "d", "e", "f", "g", "en jeu"]);
    assert.deepEqual(ajouterEtiquette(["Modèle"], "modele"), ["Modèle"]);
    assert.deepEqual(ficheDuPion({ ...modele, etiquettes: ["En jeu"] }, "Grick").etiquettes, ["En jeu"]);
  });
  it("liste les étiquettes de la bibliothèque une fois chacune", () => {
    assert.deepEqual(toutesEtiquettes([{ etiquettes: ["vivant", "Modèle"] }, { etiquettes: ["modèle", "brume"] }]), ["brume", "Modèle", "vivant"]);
  });
});

describe("Attaques monstrueuses : jamais deux fois de suite la même", () => {
  const table = lireTable(["1 Un : a", "2 Deux : b", "3-4 Trois : c", "5 Cinq : d", "6 Six : e"].join("\n"), 6);
  it("prend la ligne du dé, ou la suivante si c'est la même que la précédente", () => {
    assert.deepEqual(attaqueMonstre(table, 2, null), { ligne: table[1], repetee: false });
    assert.deepEqual(attaqueMonstre(table, 2, 5), { ligne: table[1], repetee: false });
    assert.deepEqual(attaqueMonstre(table, 2, 2), { ligne: table[2], repetee: true });
    // Une plage compte comme une seule attaque.
    assert.deepEqual(attaqueMonstre(table, 4, 3), { ligne: table[3], repetee: true });
  });
  it("le 6 devient le 1", () => {
    assert.deepEqual(attaqueMonstre(table, 6, 6), { ligne: table[0], repetee: true });
  });
});

describe("Combat : suppôts groupés sur une carte, ou chacun la sienne", () => {
  const pnj = (id: string, pionId: string, pnjId: string | null): Combattant => ({
    id,
    type: "pnj",
    joueurId: null,
    pionId,
    nom: pionId,
    nbCartes: 1,
    ps: null,
    surprise: false,
    pnjId,
  });
  const depart: Combat = {
    ...combatVide(),
    combattants: [
      { id: "pj", type: "pj", joueurId: 1, pionId: null, nom: "", nbCartes: 1, ps: null, surprise: false },
      pnj("a", "g1", "gobelin"),
      pnj("b", "g2", "gobelin"),
      pnj("c", "o1", "orc"),
      pnj("d", "g3", "gobelin"),
    ],
  };

  it("groupe les suppôts d'une même fiche, puis les sépare", () => {
    const groupe = grouperSuppots(depart, "gobelin", "Gobelin ×3");
    assert.equal(groupe.combattants.length, 3);
    const g = groupe.combattants.find((x) => x.id === "a")!;
    assert.deepEqual(g.pionIds, ["g1", "g2", "g3"]);
    assert.equal(g.nom, "Gobelin ×3");
    assert.equal(g.nbCartes, 1);
    // Une seule carte pour tout le groupe.
    const tire = tirerInitiative(groupe, () => 0);
    assert.equal(tire.cartes.length, 3);

    let n = 0;
    const separe = separerGroupe(groupe, "a", (p) => `Gobelin ${p}`, () => `nouveau${++n}`);
    assert.deepEqual(
      separe.combattants.map((x) => [x.id, x.pionId, x.nom]),
      [
        ["pj", null, ""],
        ["a", "g1", "Gobelin g1"],
        ["nouveau1", "g2", "Gobelin g2"],
        ["nouveau2", "g3", "Gobelin g3"],
        ["c", "o1", "o1"],
      ],
    );
    assert.equal(separe.combattants[1].pionIds, undefined);
  });

  it("seulement entre deux tirages", () => {
    const enCours = tirerInitiative(depart, () => 0);
    assert.throws(() => grouperSuppots(enCours, "gobelin", "G"), /avant un tirage/);
    const fini = { ...enCours, cartes: enCours.cartes.map((c) => ({ ...c, jouee: true })) };
    assert.equal(grouperSuppots(fini, "gobelin", "G").combattants.length, 3);
    assert.throws(() => grouperSuppots(depart, "orc", "O"), /au moins deux/);
  });

  it("les joueurs ne voient ni les pions cachés du groupe ni la fiche", () => {
    const groupe = grouperSuppots(depart, "gobelin", "Gobelin ×3");
    const vue = vueCombatJoueurs(groupe, new Set(["g1", "o1"]))!;
    const g = vue.combattants.find((x) => x.id === "a")!;
    assert.deepEqual(g.pionIds, ["g2", "g3"]);
    assert.equal(g.pionId, "g2");
    assert.equal(g.pnjId, null);
    assert.equal(g.nom, "Gobelin ×3");
    const orc = vue.combattants.find((x) => x.id === "c")!;
    assert.equal(orc.nom, "???");
    const tousCaches = vueCombatJoueurs(groupe, new Set(["g1", "g2", "g3"]))!;
    assert.equal(tousCaches.combattants.find((x) => x.id === "a")!.nom, "???");
  });
});
