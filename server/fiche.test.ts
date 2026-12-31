// Tests des fiches de personnage. Lancer : npm run tester

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  fleauxEquipement,
  appliquerModification,
  bonusDegats,
  chanceDeBase,
  deplacement,
  lireModelesArmes,
  ErreurFiche,
  appliquerJetMort,
  cleProgression,
  encombrement,
  forceArme,
  indiceArmure,
  rangesAuSac,
  objetsDuTexte,
  minusculesDuTexte,
  cocherProgression,
  valeurBourse,
  ficheVide,
  ficheVueParAutres,
  ONGLETS_FICHE,
  sauverLaVie,
  possede,
  niveauCompetence,
  preparerJetFiche,
  psMax,
  pvMax,
  type Arme,
  type Fiche,
  type ModificationFiche,
  peutSeLancer,
  porteeEnMetres,
  preparerJetFiche as preparerPourLancer,
} from "../shared/fiche.ts";
import { formuleDegats } from "../shared/jets.ts";

const modifier = (f: Fiche, ...mods: ModificationFiche[]) =>
  mods.reduce((acc, m) => appliquerModification(acc, m, () => "e1"), f);

describe("Valeurs calculées (livre, chapitre 2)", () => {
  it("PS max = CON, PV max = VOL", () => {
    const f = modifier(ficheVide(1), { champ: "carac", carac: "CON", valeur: 14 }, { champ: "carac", carac: "VOL", valeur: 8 });
    assert.equal(psMax(f), 14);
    assert.equal(pvMax(f), 8);
  });

  it("chance de base : 3, 4, 5, 6, 7 selon la caractéristique", () => {
    assert.deepEqual([1, 5, 6, 8, 9, 12, 13, 15, 16, 18].map(chanceDeBase), [3, 3, 4, 4, 5, 5, 6, 6, 7, 7]);
  });

  it("déplacement : famille puis AGI", () => {
    const avec = (famille: string, agi: number) =>
      deplacement(modifier(ficheVide(1), { champ: "famille", valeur: famille }, { champ: "carac", carac: "AGI", valeur: agi }));
    assert.equal(avec("humain", 10), 10);
    assert.equal(avec("humain", 6), 6);
    assert.equal(avec("nain", 8), 6);
    assert.equal(avec("lupin", 14), 14);
    assert.equal(avec("grenouille", 10), 10);
    assert.equal(avec("orc", 14), 12);
    assert.equal(avec("lezard:f", 10), 10);
    // Saisi à la main : remplace le calcul ; vide revient au calcul.
    const fixe = modifier(ficheVide(1), { champ: "famille", valeur: "humain" }, { champ: "deplacement", valeur: 14 });
    assert.equal(deplacement(fixe), 14);
    assert.equal(deplacement(modifier(fixe, { champ: "deplacement", valeur: null })), 10);
    assert.equal(avec("elfe", 16), 14);
    assert.equal(deplacement(ficheVide(1)), null);
    // Au féminin (« Naine ») : même famille, même déplacement ; pas de féminin pour un mot qui ne change pas.
    assert.equal(avec("nain:f", 8), 6);
    assert.throws(() => modifier(ficheVide(1), { champ: "famille", valeur: "elfe:f" }), ErreurFiche);
  });

  it("bonus aux dégâts : rien jusqu'à 12, 1D4 de 13 à 16, 1D6 dès 17", () => {
    assert.deepEqual([12, 13, 16, 17, 18].map(bonusDegats), [null, "1D4", "1D4", "1D6", "1D6"]);
  });

  it("compétence sans niveau : chance de base de sa caractéristique", () => {
    const f = modifier(ficheVide(1), { champ: "carac", carac: "AGI", valeur: 16 });
    assert.deepEqual(niveauCompetence(f, "discretion"), { niveau: 7, base: true });
    const g = modifier(f, { champ: "competence", id: "discretion", valeur: 14 });
    assert.deepEqual(niveauCompetence(g, "discretion"), { niveau: 14, base: false });
    const h = modifier(g, { champ: "competence", id: "discretion", valeur: null });
    assert.deepEqual(niveauCompetence(h, "discretion"), { niveau: 7, base: true });
  });
});

describe("Modifications", () => {
  it("baisser la CON ramène les PS actuels au nouveau maximum", () => {
    const f = modifier(ficheVide(1), { champ: "carac", carac: "CON", valeur: 6 });
    assert.equal(f.psActuels, 6);
  });

  it("PS entre 0 et le maximum", () => {
    assert.equal(modifier(ficheVide(1), { champ: "ps", valeur: 0 }).psActuels, 0);
    assert.throws(() => modifier(ficheVide(1), { champ: "ps", valeur: 11 }), ErreurFiche);
    assert.throws(() => modifier(ficheVide(1), { champ: "pv", valeur: -1 }), ErreurFiche);
  });

  it("caractéristique de 1 à 18", () => {
    assert.throws(() => modifier(ficheVide(1), { champ: "carac", carac: "FOR", valeur: 19 }), ErreurFiche);
    assert.throws(() => modifier(ficheVide(1), { champ: "carac", carac: "FOR", valeur: 0 }), ErreurFiche);
    assert.throws(() => modifier(ficheVide(1), { champ: "carac", carac: "XYZ" as "FOR", valeur: 10 }), ErreurFiche);
  });

  it("états : cocher, décocher, ordre du livre, pas de doublon", () => {
    const f = modifier(
      ficheVide(1),
      { champ: "etat", etat: "effraye", actif: true },
      { champ: "etat", etat: "epuise", actif: true },
      { champ: "etat", etat: "epuise", actif: true },
    );
    assert.deepEqual(f.etats, ["epuise", "effraye"]);
    assert.deepEqual(modifier(f, { champ: "etat", etat: "epuise", actif: false }).etats, ["effraye"]);
  });

  it("famille, âge et textes refusent les valeurs inconnues ou trop longues", () => {
    assert.throws(() => modifier(ficheVide(1), { champ: "famille", valeur: "orque" }), ErreurFiche);
    assert.throws(() => modifier(ficheVide(1), { champ: "age", valeur: "Ancien" }), ErreurFiche);
    assert.throws(() => modifier(ficheVide(1), { champ: "texte", id: "notes", valeur: "x".repeat(5001) }), ErreurFiche);
    // Apparence et histoire : plus de place que les notes.
    assert.equal(modifier(ficheVide(1), { champ: "texte", id: "histoire", valeur: "x".repeat(15000) }).textes.histoire.length, 15000);
    assert.throws(() => modifier(ficheVide(1), { champ: "texte", id: "histoire", valeur: "x".repeat(20001) }), ErreurFiche);
    assert.throws(() => modifier(ficheVide(1), { champ: "nomPersonnage", valeur: "x".repeat(61) }), ErreurFiche);
  });

  it("nom nettoyé des espaces superflus", () => {
    assert.equal(modifier(ficheVide(1), { champ: "nomPersonnage", valeur: "  Brann   le  Rouge " }).nomPersonnage, "Brann le Rouge");
  });

  it("écoles de magie : ajouter, modifier, retirer", () => {
    let f = modifier(ficheVide(1), { champ: "ajouterEcole", nom: "Élémentalisme", niveau: 12 });
    assert.deepEqual(f.ecoles, [{ id: "e1", nom: "Élémentalisme", niveau: 12 }]);
    f = modifier(f, { champ: "ecole", id: "e1", nom: "Animisme", niveau: 10 });
    assert.equal(f.ecoles[0].nom, "Animisme");
    assert.throws(() => modifier(f, { champ: "ajouterEcole", nom: "  ", niveau: 5 }), ErreurFiche);
    assert.deepEqual(modifier(f, { champ: "retirerEcole", id: "e1" }).ecoles, []);
  });

  it("la fiche d'origine n'est jamais modifiée", () => {
    const f = ficheVide(1);
    modifier(f, { champ: "carac", carac: "FOR", valeur: 15 });
    assert.equal(f.caracs.FOR, 10);
  });

  it("modification inconnue refusée", () => {
    assert.throws(() => modifier(ficheVide(1), { champ: "pirate" } as unknown as ModificationFiche), ErreurFiche);
  });
});

describe("Jets depuis la fiche", () => {
  it("compétence : libellé, niveau, et fléau de l'état lié", () => {
    const f = modifier(
      ficheVide(1),
      { champ: "competence", id: "discretion", valeur: 13 },
      { champ: "etat", etat: "etourdi", actif: true },
    );
    assert.deepEqual(preparerJetFiche(f, { type: "competence", id: "discretion" }), {
      libelle: "Discrétion",
      valeur: 13,
      etat: "etourdi",
      equipement: [],
    });
    assert.equal(preparerJetFiche(f, { type: "competence", id: "perception" }).etat, null);
  });

  it("caractéristique : valeur de la carac", () => {
    const f = modifier(ficheVide(1), { champ: "carac", carac: "FOR", valeur: 15 }, { champ: "etat", etat: "epuise", actif: true });
    assert.deepEqual(preparerJetFiche(f, { type: "carac", carac: "FOR" }), { libelle: "Force (FOR)", valeur: 15, etat: "epuise", equipement: [] });
  });

  it("école de magie : son niveau, fléau si Furieux (INT)", () => {
    const f = modifier(ficheVide(1), { champ: "ajouterEcole", nom: "Mentalisme", niveau: 11 }, { champ: "etat", etat: "furieux", actif: true });
    assert.deepEqual(preparerJetFiche(f, { type: "ecole", id: "e1" }), { libelle: "Mentalisme", valeur: 11, etat: "furieux", equipement: [] });
  });
});

describe("Capacités héroïques suivies par l'outil", () => {
  it("cocher puis décocher Vétéran", () => {
    const f = modifier(ficheVide(1), { champ: "heroique", id: "veteran", actif: true });
    assert.equal(possede(f, "veteran"), true);
    assert.equal(possede(modifier(f, { champ: "heroique", id: "veteran", actif: false }), "veteran"), false);
  });

  it("capacité inconnue : refusée", () => {
    assert.throws(() => modifier(ficheVide(1), { champ: "heroique", id: "inconnue" as "veteran", actif: true }), ErreurFiche);
  });
});

describe("Jets contre la mort", () => {
  const aTerre = () => modifier(ficheVide(1), { champ: "carac", carac: "CON", valeur: 12 }, { champ: "ps", valeur: 0 });
  const jet = (reussi: boolean, extra: Partial<{ dragon: boolean; demon: boolean }> = {}) => ({ reussi, dragon: false, demon: false, ...extra });

  it("trois réussites : 1D6 PS rendus, compteurs remis à zéro", () => {
    let f = aTerre();
    f = appliquerJetMort(f, jet(true), () => 4).fiche;
    f = appliquerJetMort(f, jet(true), () => 4).fiche;
    const { fiche, issue } = appliquerJetMort(f, jet(true), () => 4);
    assert.equal(issue.issue, "sauve");
    assert.equal(issue.psRendus, 4);
    assert.equal(fiche.psActuels, 4);
    assert.deepEqual(fiche.jetsMort, { reussites: 0, echecs: 0 });
  });

  it("trois échecs : le personnage meurt ; un Démon compte pour deux", () => {
    let f = appliquerJetMort(aTerre(), jet(false), () => 1).fiche;
    const { fiche, issue } = appliquerJetMort(f, jet(false, { demon: true }), () => 1);
    assert.equal(issue.issue, "mort");
    assert.equal(fiche.decede, true);
    assert.throws(() => appliquerJetMort(fiche, jet(true), () => 1), ErreurFiche);
  });

  it("un Dragon compte pour deux réussites", () => {
    const f = appliquerJetMort(aTerre(), jet(true, { dragon: true }), () => 2).fiche;
    assert.deepEqual(f.jetsMort, { reussites: 2, echecs: 0 });
  });

  it("dégâts reçus à 0 PS : un échec ; PS qui remontent : tout est remis à zéro", () => {
    const f = modifier(aTerre(), { champ: "mortDegats" }, { champ: "mortDegats" });
    assert.deepEqual(f.jetsMort, { reussites: 0, echecs: 2 });
    const soigne = modifier(f, { champ: "ps", valeur: 3 });
    assert.deepEqual(soigne.jetsMort, { reussites: 0, echecs: 0 });
  });

  it("sauvé par des Soins : 1D6 PS, plus de jets", () => {
    const f = modifier(aTerre(), { champ: "mortDegats" });
    const { fiche, psRendus } = sauverLaVie(f, () => 5);
    assert.equal(psRendus, 5);
    assert.equal(fiche.psActuels, 5);
    assert.deepEqual(fiche.jetsMort, { reussites: 0, echecs: 0 });
  });

  it("pas de jet contre la mort au-dessus de 0 PS", () => {
    assert.throws(() => appliquerJetMort(ficheVide(1), jet(true), () => 1), ErreurFiche);
  });
});

describe("Fiche F1 : maximums, bourse, apparence, progression", () => {
  it("maximum de PS et de PV fixé à la main, puis rendu à la CON et à la VOL", () => {
    let f = modifier(ficheVide(1), { champ: "psMax", valeur: 14 }, { champ: "ps", valeur: 14 });
    assert.equal(psMax(f), 14);
    assert.equal(f.psActuels, 14);
    f = modifier(f, { champ: "psMax", valeur: null });
    assert.equal(psMax(f), 10);
    assert.equal(f.psActuels, 10, "les PS actuels redescendent au nouveau maximum");
    f = modifier(f, { champ: "pvMax", valeur: 6 });
    assert.equal(pvMax(f), 6);
    assert.equal(f.pvActuels, 6);
    assert.throws(() => modifier(f, { champ: "psMax", valeur: 0 }), ErreurFiche);
  });

  it("bourse : pièces entières, valeur totale en cuivre", () => {
    const f = modifier(ficheVide(1), { champ: "bourse", piece: "or", valeur: 2 }, { champ: "bourse", piece: "argent", valeur: 13 }, { champ: "bourse", piece: "cuivre", valeur: 10 });
    assert.equal(valeurBourse(f.bourse), 340);
    assert.throws(() => modifier(f, { champ: "bourse", piece: "argent", valeur: -1 }), ErreurFiche);
    assert.throws(() => modifier(f, { champ: "bourse", piece: "platine" as "or", valeur: 1 }), ErreurFiche);
  });

  it("apparence et faiblesse : une phrase, espaces nettoyés", () => {
    const f = modifier(ficheVide(1), { champ: "apparence", valeur: "  Une   cicatrice  " }, { champ: "faiblesse", valeur: "Peur du noir" });
    assert.equal(f.apparence, "Une cicatrice");
    assert.equal(f.faiblesse, "Peur du noir");
    assert.throws(() => modifier(f, { champ: "apparence", valeur: "x".repeat(201) }), ErreurFiche);
  });

  it("progression : cocher, décocher, et l'école retirée perd son marqueur", () => {
    let f = modifier(ficheVide(1), { champ: "ajouterEcole", nom: "Animisme", niveau: 10 });
    f = modifier(f, { champ: "progression", id: "discretion", actif: true }, { champ: "progression", id: "e1", actif: true });
    assert.deepEqual(f.progression, ["discretion", "e1"]);
    f = modifier(f, { champ: "progression", id: "discretion", actif: false }, { champ: "retirerEcole", id: "e1" });
    assert.deepEqual(f.progression, []);
    assert.throws(() => modifier(f, { champ: "progression", id: "inconnue", actif: true }), ErreurFiche);
  });

  it("le libellé d'un jet retrouve sa compétence (casse et accents ignorés)", () => {
    const f = modifier(ficheVide(1), { champ: "ajouterEcole", nom: "Élémentalisme", niveau: 10 });
    assert.equal(cleProgression(f, "Discrétion"), "discretion");
    assert.equal(cleProgression(f, "  chasse et PECHE "), "chasse-peche");
    assert.equal(cleProgression(f, "elementalisme"), "e1");
    assert.equal(cleProgression(f, "Force (FOR)"), null, "un jet de caractéristique ne compte pas");
    assert.equal(cleProgression(f, null), null);
    const cochee = cocherProgression(f, "discretion");
    assert.deepEqual(cocherProgression(cochee, "discretion").progression, ["discretion"]);
  });
});

describe("Fiche F2 : inventaire et encombrement (livre, chapitre 2)", () => {
  it("limite : moitié de la FOR arrondie au-dessus, +2 avec un sac à dos", () => {
    let f = modifier(ficheVide(1), { champ: "carac", carac: "FOR", valeur: 13 });
    assert.equal(encombrement(f).limite, 7);
    f = modifier(f, { champ: "sacADos", actif: true });
    assert.equal(encombrement(f).limite, 9);
  });

  it("les objets comptent selon leur poids, les pièces par centaine", () => {
    let f = modifier(
      ficheVide(1),
      { champ: "ajouterObjet", nom: "Corde", poids: 1 },
      { champ: "ajouterObjet", nom: "Tente", poids: 3 },
      { champ: "bourse", piece: "argent", valeur: 150 },
      { champ: "bourse", piece: "cuivre", valeur: 60 },
    );
    assert.deepEqual(encombrement(f), { porte: 6, limite: 5, pieces: 2, auSac: 0, rations: 0, surcharge: true });
    // Quatre rations comptent pour un objet (arrondi au-dessus).
    assert.equal(encombrement(modifier(f, { champ: "rations", valeur: 5 })).rations, 2);
    assert.equal(encombrement(modifier(f, { champ: "rations", valeur: 4 })).porte, 7);
    // Ici chaque objet reçoit l'id « e1 » : on retire la tente par son vrai id, qu'on change d'abord.
    f = { ...f, inventaire: f.inventaire.map((o, i) => ({ ...o, id: `o${i}` })) };
    f = modifier(f, { champ: "retirerObjet", id: "o1" });
    assert.equal(encombrement(f).porte, 3);
    assert.equal(encombrement(f).surcharge, false);
  });

  it("objet : nom obligatoire, poids de 1 à 9, renommage", () => {
    let f = modifier(ficheVide(1), { champ: "ajouterObjet", nom: " Torche ", poids: 1 });
    assert.deepEqual(f.inventaire, [{ id: "e1", nom: "Torche", poids: 1 }]);
    f = modifier(f, { champ: "objet", id: "e1", nom: "Lanterne", poids: 2 });
    assert.deepEqual(f.inventaire, [{ id: "e1", nom: "Lanterne", poids: 2 }]);
    assert.throws(() => modifier(f, { champ: "ajouterObjet", nom: "  ", poids: 1 }), ErreurFiche);
    assert.throws(() => modifier(f, { champ: "ajouterObjet", nom: "Enclume", poids: 10 }), ErreurFiche);
    assert.throws(() => modifier(f, { champ: "objet", id: "x", nom: "A", poids: 1 }), ErreurFiche);
  });

  it("objets minuscules : une liste à part, hors encombrement, avec une description", () => {
    let f = modifier(ficheVide(1), { champ: "ajouterObjet", nom: "Bague", poids: 5, minuscule: true, description: " Tiède au toucher " });
    assert.deepEqual(f.minuscules, [{ id: "e1", nom: "Bague", poids: 0, description: "Tiède au toucher" }]);
    assert.equal(encombrement(f).porte, 0);
    // Renommer garde la description ; une description vide la retire ; le poids reste à 0.
    f = modifier(f, { champ: "objet", id: "e1", nom: "Anneau", poids: 3 });
    assert.deepEqual(f.minuscules, [{ id: "e1", nom: "Anneau", poids: 0, description: "Tiède au toucher" }]);
    f = modifier(f, { champ: "objet", id: "e1", nom: "Anneau", poids: 0, description: "" });
    assert.deepEqual(f.minuscules, [{ id: "e1", nom: "Anneau", poids: 0 }]);
    assert.deepEqual(modifier(f, { champ: "retirerObjet", id: "e1" }).minuscules, []);
    assert.throws(() => modifier(f, { champ: "objet", id: "e1", nom: "A", poids: 0, description: "x".repeat(1001) }), ErreurFiche);
  });

  it("ancien texte des objets minuscules : une ligne = un objet, rien n'est perdu", () => {
    assert.deepEqual(minusculesDuTexte("- Clé, dé pipé\n\nSouvenir : la bague de sa mère"), [
      { id: "m1", nom: "Clé, dé pipé", poids: 0 },
      { id: "m2", nom: "Souvenir : la bague de sa mère", poids: 0 },
    ]);
    const longue = "Une cape rouge doublée de laine, cousue par la grand-mère du héros avant son départ";
    const [cape] = minusculesDuTexte(longue);
    assert.ok(cape.nom.length <= 60);
    assert.equal(cape.description, longue);
    const beaucoup = minusculesDuTexte(Array.from({ length: 45 }, (_, i) => `Objet ${i + 1}`).join("\n"));
    assert.equal(beaucoup.length, 40);
    assert.equal(beaucoup[39].description, "Objet 40\nObjet 41\nObjet 42\nObjet 43\nObjet 44\nObjet 45");
  });

  it("un ancien inventaire en texte devient une liste d'objets", () => {
    assert.deepEqual(objetsDuTexte("- Corde\n\n  • Rations x4  \nTorche"), [
      { id: "t1", nom: "Corde", poids: 1 },
      { id: "t2", nom: "Rations x4", poids: 1 },
      { id: "t3", nom: "Torche", poids: 1 },
    ]);
  });
});

describe("Fiche F3 : armes et armures", () => {
  const dague = { nom: "Dague", competence: "couteaux" as const, degats: "1d8", portee: "FOR", solidite: 9, forRequise: null, mains: 1 as const, traits: "discrète", sansBonus: false };

  it("ajouter une arme : formule de dégâts vérifiée, 3 au plus à portée de main", () => {
    let f = ficheVide(1);
    let n = 0;
    const ajouter = (fiche: Fiche, nom: string) =>
      appliquerModification(fiche, { champ: "arme", arme: { ...dague, nom } }, () => `a${++n}`);
    f = ajouter(ajouter(ajouter(ajouter(f, "A"), "B"), "C"), "D");
    assert.equal(f.armes[0].degats, "1D8");
    assert.deepEqual(f.armes.map((a) => a.enMain), [true, true, true, false], "la 4e arme va au sac");
    assert.equal(encombrement(f).auSac, 1);
    assert.throws(() => appliquerModification(f, { champ: "armeEnMain", id: "a4", actif: true }), /3 armes/);
    f = appliquerModification(f, { champ: "armeEnMain", id: "a1", actif: false });
    f = appliquerModification(f, { champ: "armeEnMain", id: "a4", actif: true });
    assert.equal(f.armes.filter((a) => a.enMain).length, 3);
    assert.throws(() => appliquerModification(f, { champ: "arme", arme: { ...dague, degats: "beaucoup" } }), ErreurFiche);
    assert.throws(() => appliquerModification(f, { champ: "arme", arme: { ...dague, competence: "discretion" as "couteaux" } }), ErreurFiche);
    f = appliquerModification(f, { champ: "arme", arme: { ...dague, id: "a2", nom: "Dague de maître" } });
    assert.equal(f.armes[1].nom, "Dague de maître");
    assert.equal(f.armes[1].mains, 1, "sans précision, une arme est à une main");
    f = appliquerModification(f, { champ: "arme", arme: { ...dague, id: "a2", nom: "Dague de maître", mains: 2 } });
    assert.equal(f.armes[1].mains, 2);
    f = appliquerModification(f, { champ: "retirerArme", id: "a2" });
    assert.equal(f.armes.length, 3);
  });

  it("FOR requise : fléau en dessous, inutilisable sous la moitié", () => {
    const f = modifier(ficheVide(1), { champ: "carac", carac: "FOR", valeur: 7 });
    const arme = { ...dague, id: "x", enMain: true };
    assert.equal(forceArme(f, { ...arme, forRequise: 7 }), "ok");
    assert.equal(forceArme(f, { ...arme, forRequise: 13 }), "fleau");
    assert.equal(forceArme(f, { ...arme, forRequise: 16 }), "inutilisable");
    assert.equal(forceArme(f, arme), "ok");
  });

  it("armure et heaume : indice total, fléaux sur les jets de la fiche tant qu'ils sont portés", () => {
    let n = 0;
    const ajouter = (f: Fiche, protection: Extract<ModificationFiche, { champ: "protection" }>["protection"]) =>
      appliquerModification(f, { champ: "protection", protection }, () => `p${++n}`);
    let f = ajouter(ficheVide(1), { genre: "armure", nom: "Cuir clouté", matiere: "cuir", indice: 2, fleaux: ["discretion"] });
    f = ajouter(f, { genre: "heaume", nom: "Grand heaume", matiere: "cuir", indice: 2, fleaux: ["intuition", "attaques-distance"] });
    assert.equal(f.protections[1].matiere, null, "pas de matière pour un heaume");
    assert.equal(indiceArmure(f), 4);
    assert.deepEqual(preparerJetFiche(f, { type: "competence", id: "discretion" }).equipement, ["Cuir clouté"]);
    assert.deepEqual(preparerJetFiche(f, { type: "competence", id: "arcs" }).equipement, ["Grand heaume"]);
    assert.deepEqual(preparerJetFiche(f, { type: "competence", id: "epees" }).equipement, []);
    f = modifier(f, { champ: "protectionPortee", id: "p2", actif: false });
    assert.equal(indiceArmure(f), 2);
    assert.deepEqual(preparerJetFiche(f, { type: "competence", id: "arcs" }).equipement, []);
    assert.equal(encombrement(f).auSac, 1, "un heaume qu'on ne porte pas compte dans l'inventaire");
    assert.deepEqual(rangesAuSac(f), ["Grand heaume"]);
    assert.throws(() => ajouter(f, { genre: "armure", nom: "X", matiere: null, indice: 1, fleaux: ["vol"] }), ErreurFiche);
    assert.throws(() => ajouter(f, { genre: "armure", nom: "", matiere: null, indice: 1, fleaux: [] }), ErreurFiche);
  });

  it("nage : un fléau d'office en cotte de mailles ou en plates portées, un seul", () => {
    const avec = (matiere: "cuir" | "mailles" | "plates", fleaux: string[] = []) =>
      appliquerModification(ficheVide(1), { champ: "protection", protection: { genre: "armure", nom: "Armure", matiere, indice: 1, fleaux } }, () => "p1");
    assert.deepEqual(fleauxEquipement(avec("cuir"), "natation"), []);
    assert.deepEqual(fleauxEquipement(avec("mailles"), "natation"), ["Armure"]);
    assert.deepEqual(fleauxEquipement(avec("plates", ["natation"]), "natation"), ["Armure"]);
    assert.deepEqual(fleauxEquipement(avec("mailles"), "acrobatie"), []);
    const rangee = avec("mailles");
    rangee.protections[0].portee = false;
    assert.deepEqual(fleauxEquipement(rangee, "natation"), []);
  });

  it("une seule armure portée : une nouvelle va au sac, la porter range l'autre", () => {
    let n = 0;
    const ajouter = (f: Fiche, protection: Extract<ModificationFiche, { champ: "protection" }>["protection"]) =>
      appliquerModification(f, { champ: "protection", protection }, () => `p${++n}`);
    let f = ajouter(ficheVide(1), { genre: "armure", nom: "Cotte de mailles", matiere: "mailles", indice: 3, fleaux: [] });
    f = ajouter(f, { genre: "armure", nom: "Armure de cuir", matiere: "cuir", indice: 1, fleaux: [] });
    assert.deepEqual(f.protections.map((p) => p.portee), [true, false], "la deuxième armure part au sac");
    assert.equal(indiceArmure(f), 3);
    f = modifier(f, { champ: "protectionPortee", id: "p2", actif: true });
    assert.deepEqual(f.protections.map((p) => p.portee), [false, true], "porter le cuir range la cotte de mailles");
    assert.equal(indiceArmure(f), 1);
    f = modifier(f, { champ: "retirerProtection", id: "p1" });
    assert.deepEqual(f.protections.map((p) => p.nom), ["Armure de cuir"]);
  });
});

describe("Fiche F4 : attaques et parades depuis la fiche", () => {
  const arme = (x: Partial<Arme>): Arme => ({
    id: "e", nom: "Épée large", competence: "epees", degats: "2D6", portee: "2", solidite: 15,
    forRequise: null, mains: 1, traits: "", sansBonus: false, enMain: true, ...x,
  });

  it("attaque : niveau de la compétence de l'arme, bonus de la bonne caractéristique", () => {
    const f = modifier(ficheVide(1), { champ: "carac", carac: "FOR", valeur: 14 }, { champ: "carac", carac: "AGI", valeur: 17 });
    f.armes = [arme({}), arme({ id: "b", nom: "Arbalète", competence: "arbaletes", degats: "2D8", sansBonus: true }), arme({ id: "c", nom: "Dague", competence: "couteaux", degats: "1D8" })];
    const epee = preparerJetFiche(f, { type: "attaque", armeId: "e" });
    assert.equal(epee.libelle, "Attaque : Épée large");
    assert.equal(epee.valeur, niveauCompetence(f, "epees").niveau);
    assert.deepEqual(epee.arme, { action: "attaque", nom: "Épée large", competence: "epees", degats: "2D6", bonus: "1D4", degatsLances: false });
    assert.equal(preparerJetFiche(f, { type: "attaque", armeId: "b" }).arme?.bonus, null, "pas de bonus pour une arbalète");
    assert.equal(preparerJetFiche(f, { type: "attaque", armeId: "c" }).arme?.bonus, "1D6", "couteaux : bonus d'AGI");
    assert.equal(preparerJetFiche(f, { type: "parade", armeId: "e" }).libelle, "Parade : Épée large");
    assert.throws(() => preparerJetFiche(f, { type: "attaque", armeId: "zz" }), ErreurFiche);
  });

  it("FOR requise et armure : fléaux ajoutés à l'attaque ; arme inutilisable refusée", () => {
    const f = modifier(
      ficheVide(1),
      { champ: "carac", carac: "FOR", valeur: 10 },
      { champ: "protection", protection: { genre: "heaume", nom: "Grand heaume", matiere: null, indice: 2, fleaux: ["attaques-distance"] } },
    );
    f.armes = [arme({ forRequise: 13 }), arme({ id: "arc", nom: "Arc long", competence: "arcs", degats: "1D12" }), arme({ id: "lourde", forRequise: 21 })];
    assert.deepEqual(preparerJetFiche(f, { type: "attaque", armeId: "e" }).equipement, ["FOR 13 requise"]);
    assert.deepEqual(preparerJetFiche(f, { type: "parade", armeId: "e" }).equipement, ["FOR 13 requise"]);
    assert.deepEqual(preparerJetFiche(f, { type: "attaque", armeId: "arc" }).equipement, ["Grand heaume"]);
    assert.throws(() => preparerJetFiche(f, { type: "attaque", armeId: "lourde" }), /inutilisable/);
  });

  it("dégâts : dés de l'arme + bonus, dés de l'arme doublés sur un coup critique", () => {
    assert.equal(formuleDegats({ degats: "2D6", bonus: "1D4" }), "2D6+1D4");
    assert.equal(formuleDegats({ degats: "2D6", bonus: "1D4" }, true), "4D6+1D4");
    assert.equal(formuleDegats({ degats: "1D8+1", bonus: null }, true), "2D8+1");
    assert.equal(formuleDegats({ degats: "1D12", bonus: null }), "1D12");
  });
  it("liste d'armes : compétence par son nom, champs vides, doublons et erreurs nommés", () => {
    const [a] = lireModelesArmes({
      armes: [{ nom: "Lame d'essai", groupe: "Essais", competence: "Épées", mains: 2, forRequise: "—", portee: 2, degats: "1d6+1", solidite: null, traits: "Tranchante" }],
    });
    assert.deepEqual(a, {
      nom: "Lame d'essai",
      groupe: "Essais",
      competence: "epees",
      mains: 2,
      forRequise: null,
      portee: "2",
      degats: "1D6+1",
      solidite: null,
      traits: "Tranchante",
      sansBonus: false,
    });
    assert.throws(() => lireModelesArmes([]), /Aucune arme/);
    assert.throws(() => lireModelesArmes([{ nom: "X", competence: "Jonglage", degats: "1D6" }]), /« X ».*compétence/);
    assert.throws(() => lireModelesArmes([{ nom: "X", competence: "arcs", degats: "1D6" }, { nom: "x", competence: "arcs", degats: "1D6" }]), /deux fois/);
  });
});

describe("accord au féminin", () => {
  it("le féminin d'une famille ou d'une profession l'emporte", async () => {
    const { estFeminin, accorder } = await import("../shared/fiche.ts");
    assert.equal(estFeminin({ famille: "humain", profession: "Chevalier" }), false);
    assert.equal(estFeminin({ famille: "humain:f", profession: "Chevalier" }), true);
    assert.equal(estFeminin({ famille: "elfe", profession: "Vogueuse" }), true);
    assert.equal(estFeminin({ famille: "elfe", profession: "Mage" }), false);
    assert.equal(accorder({ famille: "nain:f", profession: "" }, "joué", "jouée"), "jouée");
    assert.equal(accorder(null, "joué", "jouée"), "joué");
  });
});

describe("contre-attaque", () => {
  it("une parade sur un Dragon donne une contre-attaque, une seule fois, par le joueur ou le MJ", async () => {
    const { peutLancerDegats, peutLancerDegatsPar } = await import("../shared/jets.ts");
    const arme = { action: "parade" as const, nom: "Épée", competence: "epees", degats: "2D6", bonus: null, degatsLances: false };
    const entree = (dragon: boolean, lances = false) =>
      ({
        id: 1, auteurId: 7, auteurNom: "Perrine", auteurRole: "joueur", creeLe: "", libelle: "Parade : Épée",
        pourId: null, pourNom: null, secret: false, revele: false, forceDe: null, etat: null, dejaForce: false,
        opposeA: null, ouverte: false,
        resultat: { type: "competence", reussi: true, dragon, demon: false, arme: { ...arme, degatsLances: lances } },
      }) as never;
    assert.equal(peutLancerDegats(entree(true)), true);
    assert.equal(peutLancerDegats(entree(false)), false, "une parade simple ne donne pas de dégâts");
    assert.equal(peutLancerDegats(entree(true, true)), false, "une seule contre-attaque");
    assert.equal(peutLancerDegatsPar(entree(true), { id: 7, role: "joueur" }), true);
    assert.equal(peutLancerDegatsPar(entree(true), { id: 8, role: "joueur" }), false);
    assert.equal(peutLancerDegatsPar(entree(true), { id: 1, role: "mj" }), true);
  });
  it("armes et protections réordonnables", () => {
    let n = 0;
    const id = () => `a${++n}`;
    const arme = (nom: string) => ({ champ: "arme" as const, arme: { nom, competence: "epees" as const, degats: "1D8", portee: "", solidite: null, forRequise: null, traits: "", sansBonus: false, mains: 1 as const } });
    let f = appliquerModification(ficheVide(1), arme("Épée"), id);
    f = appliquerModification(f, arme("Dague"), id);
    f = appliquerModification(f, arme("Arc"), id);
    const ids = f.armes.map((a) => a.id);
    const apres = appliquerModification(f, { champ: "ordreArmes", ids: [ids[2], ids[0], ids[1]] });
    assert.deepEqual(apres.armes.map((a) => a.nom), ["Arc", "Épée", "Dague"]);
    assert.throws(() => appliquerModification(f, { champ: "ordreArmes", ids: [ids[0], ids[1]] }), ErreurFiche);
    assert.throws(() => appliquerModification(f, { champ: "ordreArmes", ids: [ids[0], ids[0], ids[1]] }), ErreurFiche);
  });
});

describe("Armes de jet", () => {
  it("portée égale à la FOR en mètres (×2 si le livre le dit) ; statut « lancée »", () => {
    const f = { ...ficheVide(1), caracs: { ...ficheVide(1).caracs, FOR: 14 } };
    assert.deepEqual(porteeEnMetres(f, "FOR"), { metres: 14, facteur: 1 });
    assert.deepEqual(porteeEnMetres(f, "FORx2"), { metres: 28, facteur: 2 });
    assert.deepEqual(porteeEnMetres(f, "FOR×2"), { metres: 28, facteur: 2 });
    assert.equal(porteeEnMetres(f, "30"), null);
    assert.equal(peutSeLancer({ portee: "", traits: "Discrète, peut se lancer" }), true);
    assert.equal(peutSeLancer({ portee: "2", traits: "Tranchante" }), false);
    let g = appliquerModification(f, { champ: "arme", arme: { nom: "Couteau", competence: "couteaux", degats: "1D8", portee: "FOR", solidite: 6, forRequise: null, traits: "", sansBonus: false } });
    const id = g.armes[0].id;
    g = appliquerModification(g, { champ: "armeLancee", id, actif: true });
    assert.equal(g.armes[0].lancee, true);
    assert.throws(() => preparerPourLancer(g, { type: "attaque", armeId: id }), /lancé/);
    g = appliquerModification(g, { champ: "armeLancee", id, actif: false });
    assert.equal(preparerPourLancer(g, { type: "attaque", armeId: id }).arme !== undefined, true);
    g = appliquerModification(g, { champ: "arme", arme: { nom: "Épée", competence: "epees", degats: "2D6", portee: "2", solidite: 9, forRequise: null, traits: "", sansBonus: false } });
    assert.throws(() => appliquerModification(g, { champ: "armeLancee", id: g.armes[1].id, actif: true }), ErreurFiche);
  });
});

describe("PS temporaires", () => {
  const avec = (n: number) => modifier(ficheVide(1), { champ: "psTemporaires", valeur: n });
  it("perdus en premier, puis les PS ; jamais soignés", () => {
    const f = avec(3);
    const a = modifier(f, { champ: "psTotal", valeur: 11 }); // 10 + 3, deux dégâts
    assert.deepEqual([a.psActuels, a.psTemporaires], [10, 1]);
    const b = modifier(a, { champ: "psTotal", valeur: 6 });
    assert.deepEqual([b.psActuels, b.psTemporaires], [6, 0]);
    const c = modifier(modifier(b, { champ: "psTemporaires", valeur: 4 }), { champ: "psTotal", valeur: 12 });
    assert.deepEqual([c.psActuels, c.psTemporaires], [8, 4]);
    assert.throws(() => modifier(c, { champ: "psTotal", valeur: 15 }));
  });
  it("non cumulables : le plus grand est gardé ; 0 les retire ; rien à 0 PS", () => {
    assert.throws(() => modifier(avec(5), { champ: "psTemporaires", valeur: 3 }));
    assert.equal(modifier(avec(5), { champ: "psTemporaires", valeur: 8 }).psTemporaires, 8);
    assert.equal(modifier(avec(5), { champ: "psTemporaires", valeur: 0 }).psTemporaires, 0);
    const mourant = modifier(avec(5), { champ: "psTotal", valeur: 0 });
    assert.deepEqual([mourant.psActuels, mourant.psTemporaires], [0, 0]);
    assert.throws(() => modifier(mourant, { champ: "psTemporaires", valeur: 2 }));
  });
});

describe("onglets cachés", () => {
  const pleine = modifier(
    ficheVide(1),
    { champ: "nomPersonnage", valeur: "Liane" },
    ...(["histoire", "notes", "capacites", "armes"] as const).map((id) => ({ champ: "texte" as const, id, valeur: "secret" })),
    { champ: "competence", id: "epees", valeur: 14 },
    { champ: "ajouterEcole", nom: "secret", niveau: 12 },
    { champ: "progression", id: "epees", actif: true },
    { champ: "heroique", id: "veteran", actif: true },
    { champ: "ajouterObjet", nom: "secret", poids: 1 },
    { champ: "ajouterObjet", nom: "secret", poids: 0, minuscule: true },
    { champ: "bourse", piece: "or", valeur: 7 },
    { champ: "rations", valeur: 3 },
    { champ: "sacADos", actif: true },
    { champ: "arme", arme: { nom: "secret", competence: "epees", degats: "2D6", portee: "2", solidite: 9, forRequise: null, traits: "", sansBonus: false } },
    { champ: "protection", protection: { genre: "armure", nom: "secret", matiere: null, indice: 1, fleaux: [] } },
  );
  it("rien de caché : la fiche entière", () => assert.equal(ficheVueParAutres(pleine), pleine));
  it("tout caché : il ne reste que l'en-tête, et la fiche d'origine est intacte", () => {
    const cachee = modifier(pleine, ...ONGLETS_FICHE.map((o) => ({ champ: "ongletCache" as const, onglet: o.id, actif: true })));
    const vue = ficheVueParAutres(cachee);
    assert.deepEqual(vue, { ...ficheVide(1), nomPersonnage: "Liane", ongletsCaches: cachee.ongletsCaches });
    assert.equal(cachee.textes.notes, "secret");
  });
  it("un seul onglet caché : les autres restent", () => {
    const vue = ficheVueParAutres(modifier(pleine, { champ: "ongletCache", onglet: "competences", actif: true }));
    assert.deepEqual([vue.competences, vue.ecoles, vue.progression], [{}, [], []]);
    assert.equal(vue.armes.length, 1);
    assert.equal(vue.textes.notes, "secret");
  });
  it("cacher deux fois ne compte qu'une fois, montrer remet tout ; onglet inconnu refusé", () => {
    const m = { champ: "ongletCache", onglet: "notes", actif: true } as const;
    assert.deepEqual(modifier(pleine, m, m).ongletsCaches, ["notes"]);
    assert.deepEqual(modifier(pleine, m, { ...m, actif: false }).ongletsCaches, []);
    assert.throws(() => modifier(pleine, { champ: "ongletCache", onglet: "tout" as "notes", actif: true }), ErreurFiche);
  });
});
