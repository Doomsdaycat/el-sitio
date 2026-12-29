// Tests des règles de combat. Lancer : npm run tester

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ajouterCombattants,
  attendre,
  carteCourante,
  cartesGardees,
  cartesDe,
  cartesPourAttendre,
  choisirCarteSurprise,
  combatVide,
  decouperTrace,
  deplacementRestant,
  ErreurCombat,
  garderCarte,
  jetDuCombat,
  reagir,
  retirerPion,
  retournerCarte,
  surpriseEnAttente,
  tirerInitiative,
  vueCombatJoueurs,
  type Combat,
  type Combattant,
} from "../shared/combat.ts";

/** Pas de mélange : les cartes sortent dans l'ordre 1, 2, 3… (hasard(n) = n − 1). */
const sansMelange = (n: number) => n - 1;
const hasardReel = (n: number) => Math.floor(Math.random() * n);

function combattant(id: string, extra: Partial<Combattant> = {}): Combattant {
  return { id, type: "pj", joueurId: null, pionId: null, nom: id, nbCartes: 1, ps: null, surprise: false, ...extra };
}

function avec(...liste: Combattant[]): Combat {
  return { ...combatVide(), combattants: liste };
}

describe("Tirer l'initiative", () => {
  it("chacun reçoit des cartes différentes entre 1 et 10", () => {
    for (let essai = 0; essai < 50; essai++) {
      const c = tirerInitiative(avec(combattant("a"), combattant("b"), combattant("m", { nbCartes: 3 })), hasardReel);
      const valeurs = c.cartes.map((x) => x.valeur);
      assert.equal(new Set(valeurs).size, 5);
      assert.ok(valeurs.every((v) => v >= 1 && v <= 10));
      assert.equal(cartesDe(c, "m").length, 3);
    }
  });

  it("round 1, phase round, déplacements remis à zéro pour les PJ", () => {
    const c = tirerInitiative(avec(combattant("a"), combattant("g", { type: "pnj" })), sansMelange);
    assert.equal(c.round, 1);
    assert.equal(c.phase, "round");
    assert.deepEqual(c.mouvements, { a: { parcouru: 0, course: false, reaction: false } });
  });

  it("plus de 10 cartes : refusé avec un conseil", () => {
    assert.throws(() => tirerInitiative(avec(combattant("m", { nbCartes: 5 }), combattant("n", { nbCartes: 5 }), combattant("a")), sansMelange), /regroupe/);
  });

  it("un mort ne tire pas de carte, et ne compte pas dans les 10", () => {
    const c = avec(combattant("a"), combattant("mort", { nbCartes: 5 }), combattant("n", { nbCartes: 5 }));
    const t = tirerInitiative(c, sansMelange, {}, new Set(["mort"]));
    assert.equal(t.cartes.length, 6);
    assert.equal(cartesDe(t, "mort").length, 0);
    assert.equal(t.combattants.length, 3, "il reste dans le combat");
    assert.throws(() => tirerInitiative(avec(combattant("a")), sansMelange, {}, new Set(["a"])), /état de combattre/);
  });

  it("un renfort attend le prochain round", () => {
    const enCours = tirerInitiative(avec(combattant("a")), sansMelange);
    const avecRenfort = ajouterCombattants(enCours, [combattant("r", { type: "pnj", pionId: "pr" })]);
    assert.equal(cartesDe(avecRenfort, "r").length, 0);
    assert.equal(carteCourante(avecRenfort)!.combattantId, "a");
    assert.equal(vueCombatJoueurs(avecRenfort, new Set())!.combattants.length, 2);
    assert.equal(vueCombatJoueurs(avecRenfort, new Set(["pr"]))!.combattants.length, 1, "un renfort caché n'est pas annoncé");
    const suivant = tirerInitiative(retournerCarte(avecRenfort, 1), sansMelange);
    assert.equal(cartesDe(suivant, "r").length, 1);
    assert.ok(suivant.combattants.every((x) => !x.renfort));
    assert.ok(!ajouterCombattants(combatVide(), [combattant("p")]).combattants[0].renfort, "en préparation, rien à attendre");
  });

  it("retirer un pion d'un groupe : les autres gardent la carte", () => {
    const c = tirerInitiative(avec(combattant("a"), combattant("g", { type: "pnj", pionId: "p1", pionIds: ["p1", "p2", "p3"] })), sansMelange);
    const nommer = (l: string[]) => `${l.length}`;
    const deux = retirerPion(c, "p1", nommer);
    assert.deepEqual([deux.combattants[1].pionId, deux.combattants[1].pionIds, deux.combattants[1].nom], ["p2", ["p2", "p3"], "2"]);
    const un = retirerPion(deux, "p2", nommer);
    assert.deepEqual([un.combattants[1].pionId, un.combattants[1].pionIds], ["p3", undefined]);
    const zero = retirerPion(un, "p3", nommer);
    assert.deepEqual([zero.combattants.length, zero.cartes.length], [1, 1]);
    assert.throws(() => retirerPion(zero, "p3", nommer), ErreurCombat);
  });

  it("aucun participant : refusé", () => {
    assert.throws(() => tirerInitiative(combatVide(), sansMelange), ErreurCombat);
  });

  it("c'est au plus petit numéro de jouer", () => {
    const c = tirerInitiative(avec(combattant("a"), combattant("b")), sansMelange);
    const premiere = carteCourante(c)!;
    assert.equal(premiere.valeur, Math.min(...c.cartes.map((x) => x.valeur)));
    const ensuite = carteCourante(retournerCarte(c, premiere.valeur))!;
    assert.ok(ensuite.valeur > premiere.valeur);
    assert.equal(carteCourante(retournerCarte(retournerCarte(c, premiere.valeur), ensuite.valeur)), null);
  });
});

describe("Surprise", () => {
  it("les attaquants qui surprennent gardent la carte choisie, les autres tirent le reste", () => {
    let c: Combat = { ...avec(combattant("a", { surprise: true }), combattant("b")), phase: "surprise" };
    assert.equal(surpriseEnAttente(c).length, 1);
    c = choisirCarteSurprise(c, "a", 1);
    assert.equal(surpriseEnAttente(c).length, 0);
    for (let essai = 0; essai < 20; essai++) {
      const t = tirerInitiative(c, hasardReel, c.choixSurprise);
      assert.equal(cartesDe(t, "a")[0].valeur, 1);
      assert.notEqual(cartesDe(t, "b")[0].valeur, 1);
    }
  });

  it("carte déjà prise, ou participant qui ne surprend pas : refusé", () => {
    let c: Combat = { ...avec(combattant("a", { surprise: true }), combattant("b", { surprise: true }), combattant("z")), phase: "surprise" };
    c = choisirCarteSurprise(c, "a", 3);
    assert.throws(() => choisirCarteSurprise(c, "b", 3), /déjà prise/);
    assert.throws(() => choisirCarteSurprise(c, "z", 4), ErreurCombat);
  });
});

describe("Attendre (règle optionnelle)", () => {
  /** a = 1, b = 2, c = 3, d = 4 */
  const base = () => tirerInitiative(avec(combattant("a"), combattant("b"), combattant("c"), combattant("d")), sansMelange);

  it("échanger avec une carte plus tardive : l'autre joue maintenant", () => {
    const c = attendre(base(), 3);
    assert.equal(cartesDe(c, "a")[0].valeur, 3);
    assert.equal(cartesDe(c, "c")[0].valeur, 1);
    assert.equal(carteCourante(c)!.combattantId, "c");
  });

  it("pas avec une carte déjà jouée, ni déjà obtenue en attendant", () => {
    let c = attendre(base(), 3); // a prend la 3, c joue en 1
    c = retournerCarte(c, 1); // c a joué ; tour de b (2)
    assert.deepEqual(cartesPourAttendre(c).map((x) => x.valeur), [4]); // pas la 3 (attendue)
    assert.throws(() => attendre(c, 3), ErreurCombat);
    assert.throws(() => attendre(c, 1), ErreurCombat);
  });
});

describe("Réaction et déplacement", () => {
  it("réagir retourne la carte et coupe le déplacement du round", () => {
    let c = tirerInitiative(avec(combattant("a"), combattant("b")), sansMelange);
    c = reagir(c, "b");
    assert.equal(cartesDe(c, "b")[0].jouee, true);
    assert.equal(deplacementRestant(c.mouvements.b, 10), 0);
    assert.throws(() => reagir(c, "b"), /déjà utilisée/);
  });

  it("déplacement restant : parcouru, puis course (×2)", () => {
    assert.equal(deplacementRestant({ parcouru: 4, course: false, reaction: false }, 10), 6);
    assert.equal(deplacementRestant({ parcouru: 14, course: true, reaction: false }, 10), 6);
    assert.equal(deplacementRestant({ parcouru: 12, course: false, reaction: false }, 10), 0);
    assert.equal(deplacementRestant(undefined, 10), null);
  });
});

describe("Ce que voient les joueurs", () => {
  it("ni les PS des PNJ, ni le nom d'un PNJ dont le pion est caché", () => {
    const c = avec(
      combattant("g", { type: "pnj", nom: "Gobelin", ps: { actuels: 3, max: 7 }, pionId: "p1" }),
      combattant("chef", { type: "pnj", nom: "Chef bandit", pionId: "p2" }),
    );
    const vue = vueCombatJoueurs(c, new Set(["p2"]))!;
    assert.equal(vue.combattants[0].ps, null);
    assert.equal(vue.combattants[0].nom, "Gobelin");
    assert.equal(vue.combattants[1].nom, "???");
  });
});

describe("Trace au-delà du déplacement autorisé", () => {
  const p = (col: number, lig: number, parJoueur = true) => ({ col, lig, parJoueur });

  it("dans la limite : tout est normal", () => {
    const r = decouperTrace([{ col: 0, lig: 0 }, p(3, 0), p(5, 0)], 10);
    assert.equal(r.morceaux.every((m) => !m.depasse), true);
    assert.equal(r.metres, 10);
    assert.equal(r.depassement, 0);
  });

  it("le déplacement qui franchit la limite est coupé pile à la limite", () => {
    // 10 m = 5 cases ; on va à 3, puis à 7 : la limite tombe à la case 5.
    const r = decouperTrace([{ col: 0, lig: 0 }, p(3, 0), p(7, 0)], 10);
    assert.deepEqual(
      r.morceaux.map((m) => [m.de.col, m.a.col, m.depasse]),
      [[0, 3, false], [3, 5, false], [5, 7, true]],
    );
    assert.equal(r.depassement, 4);
  });

  it("au-delà : tout le déplacement suivant dépasse", () => {
    const r = decouperTrace([{ col: 0, lig: 0 }, p(5, 0), p(5, 2)], 10);
    assert.equal(r.morceaux[1].depasse, true);
    assert.equal(r.depassement, 4);
  });

  it("un déplacement fait par le MJ ne consomme rien et ne dépasse jamais", () => {
    const r = decouperTrace([{ col: 0, lig: 0 }, p(8, 0, false), p(12, 0)], 10);
    assert.equal(r.morceaux.every((m) => !m.depasse), true);
    assert.equal(r.metres, 24);
  });

  it("sans limite connue : rien ne dépasse", () => {
    assert.equal(decouperTrace([{ col: 0, lig: 0 }, p(20, 0)], null).morceaux[0].depasse, false);
  });
});

describe("Vétéran : garder sa carte", () => {
  const debut = (): Combat =>
    tirerInitiative({ ...combatVide(), combattants: [combattant("a"), combattant("b"), combattant("monstre", { type: "pnj", nbCartes: 2 })] }, sansMelange);

  it("la carte gardée reste la même au round suivant, les autres sont retirées", () => {
    const c = debut();
    const carteA = cartesDe(c, "a")[0].valeur;
    const garde = garderCarte(c, "a", true);
    assert.deepEqual(garde.gardes, ["a"]);
    for (let essai = 0; essai < 20; essai++) {
      const suivant = tirerInitiative(garde, hasardReel, cartesGardees(garde, garde.gardes ?? []));
      assert.equal(cartesDe(suivant, "a")[0].valeur, carteA);
      assert.equal(new Set(suivant.cartes.map((x) => x.valeur)).size, suivant.cartes.length, "deux fois la même carte");
      assert.deepEqual(suivant.gardes, [], "le choix ne vaut que pour un tirage");
    }
  });

  it("on peut changer d'avis avant le tirage", () => {
    const c = garderCarte(garderCarte(debut(), "a", true), "a", false);
    assert.deepEqual(c.gardes, []);
  });

  it("pas avec plusieurs cartes par round, ni hors d'un round", () => {
    assert.throws(() => garderCarte(debut(), "monstre", true), ErreurCombat);
    const preparation = { ...combatVide(), combattants: [combattant("a")] };
    assert.throws(() => garderCarte(preparation, "a", true), ErreurCombat);
  });
});

describe("jets du combat (dernier jet de l'onglet Combat)", () => {
  const participant = (x: Partial<Combattant>): Combattant => ({ id: "x", type: "pnj", joueurId: null, pionId: null, nom: "X", nbCartes: 1, ps: null, surprise: false, ...x });
  const c: Combat = { ...combatVide(), combattants: [participant({ id: "a", type: "pj", joueurId: 1 }), participant({ id: "b", pionId: "p1", pionIds: ["p1", "p2"] })] };
  it("les participants, les PNJ d'un groupe et le MJ sans pion", () => {
    assert.equal(jetDuCombat(c, { type: "competence", joueurId: 1, pionId: null }), true);
    assert.equal(jetDuCombat(c, { type: "competence", joueurId: null, pionId: "p2" }), true);
    assert.equal(jetDuCombat(c, { type: "libre", joueurId: null, pionId: null }), true);
  });
  it("ni un absent, ni un pion à l'écart, ni une présentation", () => {
    assert.equal(jetDuCombat(c, { type: "competence", joueurId: 2, pionId: null }), false);
    assert.equal(jetDuCombat(c, { type: "competence", joueurId: null, pionId: "p9" }), false);
    assert.equal(jetDuCombat(c, { type: "presentation", joueurId: null, pionId: null }), false);
  });
});
