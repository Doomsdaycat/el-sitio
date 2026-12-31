// Plusieurs parties sur un même serveur : rien ne doit passer d'une partie à l'autre.
// Ce test lance un vrai serveur (port libre, base temporaire) avec deux parties.
// Lancer : npm run tester

import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, before, describe, it } from "node:test";
import { io as connecter, type Socket } from "socket.io-client";
import { DatabaseSync } from "node:sqlite";
import { unzipSync } from "fflate";
import type { Invitation, PartieMj } from "../shared/messages.ts";

const dossier = mkdtempSync(join(tmpdir(), "brumeland-parties-"));
process.env.BRUMELAND_BASE = join(dossier, "brumeland.db");

interface Jetons {
  mj1: string;
  joueur1: string;
  mj2: string;
  joueur2: string;
}

let serveur: ChildProcess;
let port = 0;
let jetons: Jetons;
const ouverts: Socket[] = [];

function portLibre(): Promise<number> {
  return new Promise((ok) => {
    const s = createServer().listen(0, () => {
      const p = (s.address() as { port: number }).port;
      s.close(() => ok(p));
    });
  });
}

/** Prépare deux parties, chacune avec son MJ et un joueur, directement dans la base. */
async function preparer(): Promise<Jetons> {
  const { base } = await import("./base.ts");
  const { creerInvitation, jetonMj, partiePrincipale } = await import("./partie.ts");
  const { nouveauJeton } = await import("./jetons.ts");
  const p1 = partiePrincipale();
  const { id: p2 } = base
    .prepare("INSERT INTO partie (nom, cree_le) VALUES ('Partie de test', ?) RETURNING id")
    .get(new Date().toISOString()) as { id: number };
  base
    .prepare("INSERT INTO participant (partie_id, role, jeton, nom, cree_le) VALUES (?, 'mj', ?, 'Meneur de jeu', ?)")
    .run(p2, nouveauJeton(), new Date().toISOString());
  const jetonJoueur = (partieId: number) => {
    const id = creerInvitation(partieId, null);
    return (base.prepare("SELECT jeton FROM participant WHERE id = ?").get(id) as { jeton: string }).jeton;
  };
  // Une image utilisée par une scène de la partie principale.
  base
    .prepare("INSERT INTO image (id, nom, fichier, type, taille, cree_le) VALUES (?, 'Carte', ?, 'image/png', 1, ?)")
    .run("a".repeat(32), `${"a".repeat(32)}.png`, new Date().toISOString());
  base
    .prepare("INSERT INTO scene (id, partie_id, nom, type, image_id, cree_le) VALUES ('s1', ?, 'Taverne', 'illustration', ?, ?)")
    .run(p1.id, "a".repeat(32), new Date().toISOString());
  const j: Jetons = { mj1: jetonMj(p1.id), joueur1: jetonJoueur(p1.id), mj2: jetonMj(p2), joueur2: jetonJoueur(p2) };
  base.close();
  return j;
}

function lancerServeur(): Promise<void> {
  return new Promise((ok, echec) => {
    serveur = spawn(process.execPath, ["--import", "tsx", "--disable-warning=ExperimentalWarning", "server/index.ts"], {
      cwd: resolve(import.meta.dirname, ".."),
      env: { ...process.env, PORT: String(port), NODE_ENV: "test" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let sortie = "";
    serveur.stdout!.on("data", (d) => {
      sortie += d;
      if (sortie.includes("démarré")) ok();
    });
    serveur.stderr!.on("data", (d) => (sortie += d));
    serveur.on("exit", (code) => echec(new Error(`Serveur arrêté (${code}) :\n${sortie}`)));
  });
}

/** Ouvre une connexion et note tout ce qu'elle reçoit. */
async function ouvrir(jeton: string) {
  const recu: { evenement: string; donnees: unknown }[] = [];
  const socket = connecter(`http://localhost:${port}`, { auth: { jeton }, reconnection: false, forceNew: true });
  ouverts.push(socket);
  socket.onAny((evenement, donnees) => recu.push({ evenement, donnees }));
  await new Promise<void>((ok, echec) => {
    socket.on("bienvenue", () => ok());
    socket.on("connect_error", echec);
  });
  return { socket, recu };
}

const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms));

function demander<R>(socket: Socket, evenement: string, donnees: unknown): Promise<R> {
  return new Promise((ok) => socket.emit(evenement, donnees, ok));
}

describe("plusieurs parties sur un même serveur", () => {
  before(async () => {
    port = await portLibre();
    jetons = await preparer();
    await lancerServeur();
  });

  after(() => {
    for (const s of ouverts) s.close();
    serveur?.removeAllListeners("exit");
    serveur?.kill();
    rmSync(dossier, { recursive: true, force: true });
  });

  it("chacun arrive dans sa partie et ne voit que ses présents", async () => {
    const mj1 = await ouvrir(jetons.mj1);
    const j2 = await ouvrir(jetons.joueur2);
    const bienvenue2 = j2.recu.find((r) => r.evenement === "bienvenue")!.donnees as { partie: { nom: string } };
    assert.equal(bienvenue2.partie.nom, "Partie de test");
    await demander(j2.socket, "joueur:choisirNom", { nom: "Prout" });
    await attendre(200);
    const presents = mj1.recu.filter((r) => r.evenement === "presents").at(-1)!.donnees as { nom: string | null }[];
    assert.ok(!presents.some((p) => p.nom === "Prout"), "un joueur de l'autre partie apparaît chez le MJ");
    assert.ok(!mj1.recu.some((r) => r.evenement === "fiche"), "une fiche de l'autre partie est arrivée");
  });

  it("un jet d'une partie n'arrive pas dans l'autre", async () => {
    const j1 = await ouvrir(jetons.joueur1);
    const mj2 = await ouvrir(jetons.mj2);
    const reponse = await demander<{ ok: boolean }>(mj2.socket, "jet:competence", {
      libelle: "Discrétion",
      valeur: 10,
      faveurs: 0,
      fleaux: 0,
      secret: false,
    });
    assert.equal(reponse.ok, true);
    await attendre(200);
    assert.ok(mj2.recu.some((r) => r.evenement === "journal:entree"));
    assert.ok(!j1.recu.some((r) => r.evenement === "journal:entree"), "le jet est arrivé dans l'autre partie");
  });

  it("horloge du jour : avancée par le MJ, propre à la partie, nouvel intervalle au journal", async () => {
    const mj1 = await ouvrir(jetons.mj1);
    const j1 = await ouvrir(jetons.joueur1);
    const mj2 = await ouvrir(jetons.mj2);
    const refus = await demander<{ ok: boolean }>(j1.socket, "mj:horloge", { action: "periode", sens: 1 });
    assert.equal(refus.ok, false, "un joueur ne fait pas passer le temps");
    assert.equal((await demander<{ ok: boolean }>(mj1.socket, "mj:horloge", { action: "periode", sens: 1 })).ok, true);
    await attendre(150);
    assert.deepEqual(j1.recu.filter((r) => r.evenement === "horloge").at(-1)!.donnees, { valeur: 1, meteo: "degage" });
    assert.ok(!j1.recu.some((r) => r.evenement === "journal:entree"), "une période seule n'entre pas au journal");
    await demander(mj1.socket, "mj:horloge", { action: "intervalle", sens: 1 });
    await attendre(150);
    assert.equal((j1.recu.filter((r) => r.evenement === "horloge").at(-1)!.donnees as { valeur: number }).valeur, 25);
    const entree = j1.recu.find((r) => r.evenement === "journal:entree")!.donnees as { libelle: string };
    assert.equal(entree.libelle, "Journée du jour 1");
    assert.ok(!mj2.recu.some((r) => r.evenement === "horloge" && (r.donnees as { valeur: number }).valeur !== 0), "l'horloge de l'autre partie a bougé");
    assert.equal((await demander<{ ok: boolean }>(j1.socket, "mj:meteo", { meteo: "pluvieux" })).ok, false);
    assert.equal((await demander<{ ok: boolean }>(mj1.socket, "mj:meteo", { meteo: "grele" })).ok, false);
    assert.equal((await demander<{ ok: boolean }>(mj1.socket, "mj:meteo", { meteo: "neigeux" })).ok, true);
    assert.equal((await demander<{ ok: boolean }>(mj1.socket, "mj:meteo", { meteo: "pluvieux" })).ok, true);
    await attendre(150);
    assert.equal((j1.recu.filter((r) => r.evenement === "horloge").at(-1)!.donnees as { meteo: string }).meteo, "pluvieux");
    await demander(mj1.socket, "mj:meteo", { meteo: "degage" });
    // Remise à zéro pour les autres tests.
    await demander(mj1.socket, "mj:horloge", { action: "intervalle", sens: -1 });
    await demander(mj1.socket, "mj:horloge", { action: "intervalle", sens: -1 });
  });

  it("la bibliothèque est commune, une image utilisée ailleurs ne se supprime pas", async () => {
    const mj2 = await ouvrir(jetons.mj2);
    const images = mj2.recu.find((r) => r.evenement === "images")!.donnees as { id: string; scenes: string[] }[];
    assert.equal(images.length, 1);
    assert.deepEqual(images[0].scenes, ["Taverne (partie « Brumeland »)"]);
    const reponse = await demander<{ ok: boolean; erreur?: string }>(mj2.socket, "mj:supprimerImage", { id: images[0].id });
    assert.equal(reponse.ok, false);
    assert.match(reponse.erreur ?? "", /Taverne/);
  });

  it("le menu des parties : la principale en tête, chacun voit laquelle est ouverte", async () => {
    const mj2 = await ouvrir(jetons.mj2);
    const parties = mj2.recu.findLast((r) => r.evenement === "parties")!.donnees as PartieMj[];
    assert.deepEqual(
      parties.map((p) => [p.nom, p.principale, p.actuelle]),
      [
        ["Brumeland", true, false],
        ["Partie de test", false, true],
      ],
    );
    assert.match(parties[0].lien, new RegExp(`/jeu/${jetons.mj1}$`));
    const j1 = await ouvrir(jetons.joueur1);
    assert.ok(!j1.recu.some((r) => r.evenement === "parties"), "un joueur reçoit la liste des parties");
  });

  it("un joueur ne peut ni créer ni supprimer de partie", async () => {
    const j1 = await ouvrir(jetons.joueur1);
    const creation = await demander<{ ok: boolean }>(j1.socket, "mj:creerPartie", { nom: "Pirate" });
    assert.equal(creation.ok, false);
    const suppression = await demander<{ ok: boolean }>(j1.socket, "mj:supprimerPartie", { id: 2 });
    assert.equal(suppression.ok, false);
  });

  it("créer, renommer, supprimer une partie", async () => {
    const mj1 = await ouvrir(jetons.mj1);
    assert.equal((await demander<{ ok: boolean }>(mj1.socket, "mj:creerPartie", { nom: "  " })).ok, false);
    const doublon = await demander<{ ok: boolean; erreur?: string }>(mj1.socket, "mj:creerPartie", { nom: "brumeland" });
    assert.equal(doublon.ok, false);
    const creation = await demander<{ ok: boolean; id?: string }>(mj1.socket, "mj:creerPartie", { nom: "Essai" });
    assert.equal(creation.ok, true);
    const parties = mj1.recu.findLast((r) => r.evenement === "parties")!.donnees as PartieMj[];
    const essai = parties.find((p) => p.nom === "Essai")!;
    assert.equal(String(essai.id), creation.id);

    // On entre dans la nouvelle partie par son lien MJ : elle est vide.
    const jetonEssai = new URL(essai.lien).pathname.split("/").at(-1)!;
    const mjEssai = await ouvrir(jetonEssai);
    assert.equal((mjEssai.recu.find((r) => r.evenement === "scenes")!.donnees as unknown[]).length, 0);
    assert.equal((mjEssai.recu.find((r) => r.evenement === "invitations")!.donnees as unknown[]).length, 0);

    // Renommer : ceux qui sont dans la partie voient le nouveau nom.
    const renommage = await demander<{ ok: boolean }>(mj1.socket, "mj:renommerPartie", { id: essai.id, nom: "Essai 2" });
    assert.equal(renommage.ok, true);
    await attendre(200);
    assert.ok(mjEssai.recu.some((r) => r.evenement === "partie:nom" && r.donnees === "Essai 2"));
    assert.ok(!mj1.recu.some((r) => r.evenement === "partie:nom"));

    // On ne supprime pas la partie qu'on a ouverte.
    const refus = await demander<{ ok: boolean }>(mjEssai.socket, "mj:supprimerPartie", { id: essai.id });
    assert.equal(refus.ok, false);

    // Suppression depuis une autre partie : sauvegarde d'abord, ceux qui y étaient en sortent.
    const suppression = await demander<{ ok: boolean }>(mj1.socket, "mj:supprimerPartie", { id: essai.id });
    assert.equal(suppression.ok, true);
    await attendre(200);
    assert.ok(mjEssai.recu.some((r) => r.evenement === "exclu"));
    assert.ok(readdirSync(join(dossier, "sauvegardes")).some((f) => f.endsWith("_avant-suppression.db")));
    const apres = mj1.recu.findLast((r) => r.evenement === "parties")!.donnees as PartieMj[];
    assert.ok(!apres.some((p) => p.id === essai.id));
    await assert.rejects(ouvrir(jetonEssai), /lien-inconnu/);
  });

  it("le MJ d'une partie ne voit pas les scènes de l'autre", async () => {
    const mj2 = await ouvrir(jetons.mj2);
    const scenes = mj2.recu.find((r) => r.evenement === "scenes")!.donnees as unknown[];
    assert.equal(scenes.length, 0);
    const mj1 = await ouvrir(jetons.mj1);
    assert.equal((mj1.recu.find((r) => r.evenement === "scenes")!.donnees as unknown[]).length, 1);
  });

  it("dupliquer : copie complète, avec de nouveaux liens", async () => {
    const mj2 = await ouvrir(jetons.mj2);
    const reponse = await demander<{ ok: boolean; id?: string }>(mj2.socket, "mj:dupliquerPartie", { id: 2 });
    assert.equal(reponse.ok, true);
    const parties = mj2.recu.findLast((r) => r.evenement === "parties")!.donnees as PartieMj[];
    const copie = parties.find((p) => String(p.id) === reponse.id)!;
    assert.equal(copie.nom, "Partie de test (copie)");
    assert.notEqual(copie.lien, parties.find((p) => p.id === 2)!.lien);

    const mjCopie = await ouvrir(new URL(copie.lien).pathname.split("/").at(-1)!);
    const invitations = mjCopie.recu.find((r) => r.evenement === "invitations")!.donnees as Invitation[];
    assert.deepEqual(invitations.map((i) => i.nom), ["Prout"]);
    assert.ok(!invitations[0].lien.endsWith(jetons.joueur2), "la copie garde le lien du joueur");
    assert.equal((mjCopie.recu.find((r) => r.evenement === "fiches")!.donnees as unknown[]).length, 1);
    assert.equal((mjCopie.recu.find((r) => r.evenement === "journal")!.donnees as unknown[]).length, 1);
    // L'original n'a pas bougé.
    const original = await ouvrir(jetons.mj2);
    assert.equal((original.recu.find((r) => r.evenement === "journal")!.donnees as unknown[]).length, 1);
  });

  it("exporter une partie seule, puis l'importer comme nouvelle partie", async () => {
    const reponse = await fetch(`http://localhost:${port}/api/export`, { headers: { "X-Brumeland-Jeton": jetons.mj1 } });
    assert.equal(reponse.status, 200);
    assert.match(reponse.headers.get("content-disposition") ?? "", /brumeland-brumeland-/);
    const zip = new Uint8Array(await reponse.arrayBuffer());
    const fichierBase = join(dossier, "export-lu.db");
    writeFileSync(fichierBase, unzipSync(zip)["brumeland.db"]);
    const lue = new DatabaseSync(fichierBase, { readOnly: true });
    const partiesExport = lue.prepare("SELECT nom FROM partie").all() as { nom: string }[];
    const mjExport = lue.prepare("SELECT jeton FROM participant WHERE role = 'mj'").all() as { jeton: string }[];
    const scenesExport = lue.prepare("SELECT nom FROM scene").all() as { nom: string }[];
    lue.close();
    assert.deepEqual(partiesExport.map((p) => p.nom), ["Brumeland"]);
    assert.deepEqual(mjExport.map((p) => p.jeton), [jetons.mj1], "l'export garde le lien MJ");
    assert.deepEqual(scenesExport.map((p) => p.nom), ["Taverne"]);

    // Un joueur ne peut pas importer.
    const refus = await fetch(`http://localhost:${port}/api/import`, {
      method: "POST",
      body: zip,
      headers: { "X-Brumeland-Jeton": jetons.joueur1 },
    });
    assert.equal(refus.status, 403);

    // Réimport sur le même serveur : partie ajoutée, liens changés (déjà utilisés ici).
    const imp = await fetch(`http://localhost:${port}/api/import`, {
      method: "POST",
      body: zip,
      headers: { "X-Brumeland-Jeton": jetons.mj2 },
    });
    const corps = (await imp.json()) as { ok: boolean; ajoutees: { nom: string; liensGardes: boolean }[] };
    assert.deepEqual(corps, { ok: true, ajoutees: [{ nom: "Brumeland (importée)", liensGardes: false }] });
    const mj1 = await ouvrir(jetons.mj1);
    const parties = mj1.recu.findLast((r) => r.evenement === "parties")!.donnees as PartieMj[];
    const importee = parties.find((p) => p.nom === "Brumeland (importée)")!;
    const mjImporte = await ouvrir(new URL(importee.lien).pathname.split("/").at(-1)!);
    const scenes = mjImporte.recu.find((r) => r.evenement === "scenes")!.donnees as { nom: string }[];
    assert.deepEqual(scenes.map((x) => x.nom), ["Taverne"]);
  });

  it("étiquettes des images de la bibliothèque", async () => {
    const mj = await ouvrir(jetons.mj1);
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(16)]);
    const depot = await fetch(`http://localhost:${port}/api/images`, {
      method: "POST",
      headers: { "X-Brumeland-Jeton": jetons.mj1, "X-Nom-Fichier": "foret.png" },
      body: png,
    });
    const { id } = (await depot.json()) as { id: string };
    const image = () => (mj.recu.filter((x) => x.evenement === "images").at(-1)!.donnees as { id: string; etiquettes: string[] }[]).find((i) => i.id === id)!;
    await attendre(100);
    assert.deepEqual(image().etiquettes, [], "aucune étiquette au dépôt");
    assert.deepEqual(await demander(mj.socket, "mj:image:etiquettes", { id, etiquettes: ["Forêt", "carte", "forêt", " "] }), { ok: true });
    await attendre(100);
    assert.deepEqual(image().etiquettes, ["Forêt", "carte"], "doublons et vides retirés");
    const trop = await demander<{ ok: boolean }>(mj.socket, "mj:image:etiquettes", { id, etiquettes: Array.from({ length: 9 }, (_, i) => `e${i}`) });
    assert.equal(trop.ok, false);
    assert.equal((await demander<{ ok: boolean }>(mj.socket, "mj:image:etiquettes", { id: "0".repeat(32), etiquettes: [] })).ok, false);
    const j1 = await ouvrir(jetons.joueur1);
    assert.deepEqual(await demander(j1.socket, "mj:image:etiquettes", { id, etiquettes: [] }), { ok: false, erreur: "Action réservée au Meneur de jeu." });
  });

  it("exporter tout le serveur", async () => {
    const reponse = await fetch(`http://localhost:${port}/api/export?tout=1`, { headers: { "X-Brumeland-Jeton": jetons.mj2 } });
    const zip = new Uint8Array(await reponse.arrayBuffer());
    const fichierBase = join(dossier, "export-tout.db");
    writeFileSync(fichierBase, unzipSync(zip)["brumeland.db"]);
    const lue = new DatabaseSync(fichierBase, { readOnly: true });
    const { n } = lue.prepare("SELECT count(*) AS n FROM partie").get() as { n: number };
    lue.close();
    assert.equal(n, 4);
  });
  it("protections communes : actions du MJ refusées aux joueurs, refus des règles expliqués", async () => {
    const j1 = await ouvrir(jetons.joueur1);
    const moi = (j1.recu.find((r) => r.evenement === "bienvenue")!.donnees as { moi: { id: number } }).moi.id;
    await demander(j1.socket, "joueur:choisirNom", { nom: "Testeur" });
    const refus = { ok: false, erreur: "Action réservée au Meneur de jeu." };
    // Une action réservée au MJ dans chaque module du serveur.
    assert.deepEqual(await demander(j1.socket, "mj:creerPartie", { nom: "Pirate" }), refus);
    assert.deepEqual(await demander(j1.socket, "mj:renommerImage", { id: "a".repeat(32), nom: "X" }), refus);
    assert.deepEqual(await demander(j1.socket, "mj:creerScene", { nom: "X", type: "illustration", imageId: "a".repeat(32) }), refus);
    assert.deepEqual(await demander(j1.socket, "mj:combat:commencer", {}), refus);
    // Erreurs des règles : leur message arrive tel quel.
    assert.deepEqual(await demander(j1.socket, "combat:reaction", { combattantId: "x" }), { ok: false, erreur: "Aucun combat en cours." });
    const r = await demander<{ ok: boolean; erreur?: string }>(j1.socket, "fiche:modifier", {
      joueurId: moi,
      modification: { champ: "carac", carac: "FOR", valeur: 99 },
    });
    assert.equal(r.ok, false);
    assert.notEqual(r.erreur, "Erreur inattendue sur le serveur.");
    // Annuler un décès : correction du MJ seulement.
    assert.deepEqual(
      await demander(j1.socket, "fiche:modifier", { joueurId: moi, modification: { champ: "mortRemiseAZero" } }),
      { ok: false, erreur: "Seul le Meneur de jeu peut annuler un décès." },
    );
    const mjDeces = await ouvrir(jetons.mj1);
    assert.deepEqual(await demander(mjDeces.socket, "fiche:modifier", { joueurId: moi, modification: { champ: "mortRemiseAZero" } }), { ok: true });
    // PS temporaires : donnés par le MJ seulement ; le joueur note ses dégâts, qui les entament.
    const temporaires = (s: typeof j1.socket, valeur: number) =>
      demander<{ ok: boolean }>(s, "fiche:modifier", { joueurId: moi, modification: { champ: "psTemporaires", valeur } });
    assert.equal((await temporaires(j1.socket, 3)).ok, false);
    assert.equal((await temporaires(mjDeces.socket, 3)).ok, true);
    assert.equal((await temporaires(j1.socket, 0)).ok, false);
    assert.equal((await temporaires(mjDeces.socket, 0)).ok, true);
    // Attaque depuis la fiche (F4) : dégâts lancés une seule fois, par le joueur concerné ou le MJ.
    const fiche = (m: unknown) => demander(j1.socket, "fiche:modifier", { joueurId: moi, modification: m });
    await fiche({ champ: "competence", id: "epees", valeur: 18 });
    await fiche({ champ: "arme", arme: { nom: "Épée", competence: "epees", degats: "2D6", portee: "2", solidite: 15, forRequise: null, traits: "", sansBonus: false } });
    const armeId = await new Promise<string>((ok) => {
      const chercher = () => {
        const f = j1.recu.filter((x) => x.evenement === "fiche").at(-1)?.donnees as { armes?: { id: string }[] } | undefined;
        if (f?.armes?.[0]) ok(f.armes[0].id);
        else setTimeout(chercher, 20);
      };
      chercher();
    });
    type Entree = { id: number; libelle: string; resultat: { reussi?: boolean; arme?: { degatsLances: boolean } } };
    let attaque: Entree | undefined;
    for (let essai = 0; essai < 30 && !attaque?.resultat.reussi; essai++) {
      const avant = j1.recu.length;
      assert.deepEqual(
        await demander(j1.socket, "jet:fiche", { joueurId: moi, cible: { type: "attaque", armeId }, faveurs: 0, fleaux: 0, secret: false }),
        { ok: true },
      );
      attaque = j1.recu.slice(avant).find((x) => x.evenement === "journal:entree")?.donnees as Entree;
    }
    assert.equal(attaque?.libelle, "Attaque : Épée");
    const degats = await demander<{ ok: boolean; erreur?: string }>(j1.socket, "jet:degats", { id: attaque!.id });
    assert.deepEqual(degats, { ok: true });
    await attendre(100);
    const entrees = j1.recu.filter((x) => x.evenement === "journal:entree").map((x) => x.donnees as Entree);
    assert.ok(entrees.some((e) => e.libelle === "Dégâts : Épée"));
    assert.equal(entrees.filter((e) => e.id === attaque!.id).at(-1)!.resultat.arme!.degatsLances, true);
    const encore = await demander<{ ok: boolean; erreur?: string }>(j1.socket, "jet:degats", { id: attaque!.id });
    assert.equal(encore.ok, false);
    assert.match(encore.erreur!, /déjà lancés/);
    // Lancer (attaque spéciale) : l'arme de jet est marquée « lancé », plus d'attaque avec elle.
    await fiche({ champ: "arme", arme: { nom: "Couteau", competence: "couteaux", degats: "1D8", portee: "FOR", solidite: 6, forRequise: null, traits: "", sansBonus: false } });
    await attendre(100);
    type ArmeVue = { id: string; nom: string; lancee?: boolean };
    const armesVues = () => (j1.recu.filter((x) => x.evenement === "fiche").at(-1)!.donnees as { armes: ArmeVue[] }).armes;
    const couteau = armesVues().find((a) => a.nom === "Couteau")!;
    const jetFiche = (cible: unknown) => demander<{ ok: boolean; erreur?: string }>(j1.socket, "jet:fiche", { joueurId: moi, cible, faveurs: 0, fleaux: 0, secret: false });
    assert.match((await jetFiche({ type: "attaque", armeId, manoeuvre: "lancer" })).erreur ?? "", /impossible/, "l'épée ne se lance pas");
    assert.deepEqual(await jetFiche({ type: "attaque", armeId: couteau.id, manoeuvre: "lancer" }), { ok: true });
    await attendre(100);
    const lance = j1.recu.filter((x) => x.evenement === "journal:entree").at(-1)!.donnees as { libelle: string; resultat: { arme?: { distance?: boolean } } };
    assert.equal(lance.libelle, "Lancer : Couteau");
    assert.equal(lance.resultat.arme?.distance, true);
    assert.equal(armesVues().find((a) => a.id === couteau.id)!.lancee, true);
    assert.match((await jetFiche({ type: "parade", armeId: couteau.id })).erreur ?? "", /lancé/);
    await fiche({ champ: "armeLancee", id: couteau.id, actif: false });
    await fiche({ champ: "retirerArme", id: couteau.id });
    // Avatar (F5) : le joueur le dépose pour sa fiche, pas pour une autre ; il n'entre pas dans la bibliothèque.
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(16)]);
    const envoyer = (id: number, jeton: string) =>
      fetch(`http://localhost:${port}/api/avatar/${id}`, { method: "POST", headers: { "X-Brumeland-Jeton": jeton }, body: png });
    assert.equal((await envoyer(moi + 1000, jetons.joueur1)).status, 403);
    const deposeAvatar = (await (await envoyer(moi, jetons.joueur1)).json()) as { ok: boolean; id: string };
    assert.equal(deposeAvatar.ok, true);
    await attendre(100);
    const avecAvatar = j1.recu.filter((x) => x.evenement === "fiche").at(-1)!.donnees as { avatar: string | null };
    assert.match(avecAvatar.avatar ?? "", /^[0-9a-f]{32}$/);
    assert.equal(deposeAvatar.id, avecAvatar.avatar);
    // Le joueur recadre son avatar ; le MJ d'une autre partie, non.
    assert.deepEqual(await demander(j1.socket, "image:cadrer", { id: deposeAvatar.id, cadrage: { zoom: 1.5, x: 0.5, y: 0.4 } }), { ok: true });
    const autreMj = await ouvrir(jetons.mj2);
    assert.equal((await demander<{ ok: boolean }>(autreMj.socket, "image:cadrer", { id: deposeAvatar.id, cadrage: { zoom: 1, x: 0.5, y: 0.5 } })).ok, false);
    assert.equal((await fetch(`http://localhost:${port}/api/images/${avecAvatar.avatar}`)).status, 200);
    const mj = await ouvrir(jetons.mj1);
    const biblio = mj.recu.find((x) => x.evenement === "images")!.donnees as { id: string }[];
    assert.ok(!biblio.some((i) => i.id === avecAvatar.avatar), "l'avatar est dans la bibliothèque");
    assert.deepEqual(await fiche({ champ: "retirerAvatar" }), { ok: true });
    assert.equal((await fetch(`http://localhost:${port}/api/images/${avecAvatar.avatar}`)).status, 404, "avatar retiré, image à la corbeille");
    // Dessin : un joueur ne dessine que sur la scène montrée ; il n'efface pas les traits du MJ.
    const ligne = { couleur: "#f3d58f", epaisseur: 4, points: [0, 0, 20, 20] };
    const refusDessin = await demander<{ ok: boolean; erreur?: string }>(j1.socket, "dessin:ajouter", { sceneId: "s1", trait: ligne });
    assert.equal(refusDessin.ok, false);
    assert.deepEqual(await demander(mj.socket, "dessin:ajouter", { sceneId: "s1", trait: ligne }), { ok: true });
    assert.deepEqual(await demander(mj.socket, "mj:montrerScene", { id: "s1" }), { ok: true });
    await attendre(100);
    const sceneJoueur = j1.recu.filter((x) => x.evenement === "scene").at(-1)!.donnees as { dessins: { id: string; auteurId: number }[] };
    assert.equal(sceneJoueur.dessins.length, 1);
    const idMj = sceneJoueur.dessins[0].id;
    const autre = await demander<{ ok: boolean; erreur?: string }>(j1.socket, "dessin:effacer", { sceneId: "s1", ids: [idMj] });
    assert.match(autre.erreur ?? "", /tes propres dessins/);
    const copieRefusee = await demander<{ ok: boolean; erreur?: string }>(j1.socket, "dessin:dupliquer", { sceneId: "s1", ids: [idMj], dx: 5, dy: 5 });
    assert.match(copieRefusee.erreur ?? "", /tes propres dessins/);
    // Couleur libre ; dupliquer, recolorer, déplacer et effacer une sélection.
    assert.deepEqual(await demander(j1.socket, "dessin:ajouter", { sceneId: "s1", trait: { ...ligne, couleur: "#C2410C" } }), { ok: true });
    await attendre(100);
    const avecMien = (j1.recu.filter((x) => x.evenement === "scene").at(-1)!.donnees as { dessins: { id: string; auteurId: number; couleur: string; points: number[] }[] }).dessins;
    const mien = avecMien.find((t) => t.id !== idMj)!;
    assert.equal(mien.couleur, "#c2410c");
    const copie = await demander<{ ok: boolean; ids?: string[] }>(j1.socket, "dessin:dupliquer", { sceneId: "s1", ids: [mien.id], dx: 10, dy: 0 });
    assert.equal(copie.ok, true);
    assert.equal(copie.ids?.length, 1);
    assert.deepEqual(await demander(j1.socket, "dessin:couleur", { sceneId: "s1", ids: [mien.id, copie.ids![0]], couleur: "#00ff00" }), { ok: true });
    assert.deepEqual(await demander(j1.socket, "dessin:deplacer", { sceneId: "s1", ids: [copie.ids![0]], dx: 0, dy: 5 }), { ok: true });
    await attendre(100);
    const apres = (j1.recu.filter((x) => x.evenement === "scene").at(-1)!.donnees as { dessins: { id: string; auteurId: number; couleur: string; points: number[] }[] }).dessins;
    const laCopie = apres.find((t) => t.id === copie.ids![0])!;
    assert.deepEqual(laCopie.points, [10, 5, 30, 25]);
    assert.equal(laCopie.couleur, "#00ff00");
    assert.equal(laCopie.auteurId, mien.auteurId);
    assert.deepEqual(await demander(j1.socket, "dessin:effacer", { sceneId: "s1", ids: [mien.id, laCopie.id] }), { ok: true });
    assert.deepEqual(await demander(j1.socket, "dessin:ajouter", { sceneId: "s1", trait: ligne }), { ok: true });
    assert.deepEqual(await demander(j1.socket, "dessin:annuler", { sceneId: "s1" }), { ok: true });
    assert.deepEqual(await demander(mj.socket, "mj:dessin:toutEffacer", { sceneId: "s1" }), { ok: true });
    await attendre(100);
    assert.equal((j1.recu.filter((x) => x.evenement === "scene").at(-1)!.donnees as { dessins: unknown[] }).dessins.length, 0);
    // Et une action permise passe.
    assert.deepEqual(
      await demander(j1.socket, "fiche:modifier", { joueurId: moi, modification: { champ: "carac", carac: "FOR", valeur: 12 } }),
      { ok: true },
    );
  });
  it("tables aléatoires : remplies et lancées par le MJ, proposées au joueur sous un jet de VOL raté", async () => {
    const mj = await ouvrir(jetons.mj1);
    const j1 = await ouvrir(jetons.joueur1);
    await demander(j1.socket, "joueur:choisirNom", { nom: "Testeur" });
    type R = { ok: boolean; erreur?: string; ids?: string[] };
    const terreur = Array.from({ length: 8 }, (_, i) => `${i + 1} Effet ${i + 1} : texte inventé ${i + 1}.`).join("\n");
    // Réservé au MJ ; une table vide ne se lance pas ; un fichier incomplet est refusé en entier.
    assert.deepEqual(await demander(j1.socket, "mj:table", { cle: "terreur", texte: terreur }), { ok: false, erreur: "Action réservée au Meneur de jeu." });
    assert.match((await demander<R>(mj.socket, "jet:table", { cle: "terreur" })).erreur ?? "", /pas encore remplie/);
    const incomplet = JSON.stringify([{ cle: "terreur", texte: terreur }, { cle: "incident-melee", texte: "1 a\n2 b" }]);
    assert.match((await demander<R>(mj.socket, "mj:importerTables", { contenu: incomplet })).erreur ?? "", /Incident en mêlée : Il manque le résultat 3/);
    const fichier = JSON.stringify({ tables: [{ cle: "terreur", texte: terreur }] });
    assert.deepEqual(await demander<R>(mj.socket, "mj:importerTables", { contenu: fichier }), { ok: true, ids: ["terreur"] });
    await attendre(100);
    const tables = j1.recu.filter((x) => x.evenement === "tables").at(-1)!.donnees as { cle: string; lignes: unknown[] }[];
    assert.equal(tables.find((t) => t.cle === "terreur")!.lignes.length, 8, "les joueurs reçoivent les tables");
    // Le mode Table est réservé au MJ ; le résultat arrive dans le journal de tous.
    type Entree = { id: number; libelle: string; resultat: { type: string; de?: number; titre?: string; reussi?: boolean; tableLancee?: string } };
    assert.match((await demander<R>(j1.socket, "jet:table", { cle: "terreur" })).erreur ?? "", /Seul le Meneur de jeu/);
    let avant = j1.recu.length;
    assert.deepEqual(await demander(mj.socket, "jet:table", { cle: "terreur" }), { ok: true });
    await attendre(100);
    const tirage = j1.recu.slice(avant).find((x) => x.evenement === "journal:entree")!.donnees as Entree;
    assert.equal(tirage.resultat.type, "table");
    assert.equal(tirage.resultat.titre, `Effet ${tirage.resultat.de}`);
    // Jet de VOL raté : la terreur se lance depuis ce jet, une seule fois ; pas une autre table.
    let rate: Entree | undefined;
    for (let essai = 0; essai < 30 && !rate; essai++) {
      avant = j1.recu.length;
      await demander(j1.socket, "jet:competence", { libelle: "Volonté (VOL)", valeur: 1, faveurs: 0, fleaux: 0, secret: false });
      await attendre(30);
      const e = j1.recu.slice(avant).find((x) => x.evenement === "journal:entree")?.donnees as Entree | undefined;
      if (e && e.resultat.reussi === false) rate = e;
    }
    assert.match((await demander<R>(j1.socket, "jet:table", { cle: "incident-melee", depuis: rate!.id })).erreur ?? "", /ne suit pas/);
    assert.deepEqual(await demander(j1.socket, "jet:table", { cle: "terreur", depuis: rate!.id }), { ok: true });
    await attendre(100);
    const marque = j1.recu.filter((x) => x.evenement === "journal:entree").map((x) => x.donnees as Entree).filter((e) => e.id === rate!.id).at(-1)!;
    assert.equal(marque.resultat.tableLancee, "terreur");
    assert.match((await demander<R>(j1.socket, "jet:table", { cle: "terreur", depuis: rate!.id })).erreur ?? "", /déjà lancée/);
    // Vider une table : texte vide.
    assert.deepEqual(await demander(mj.socket, "mj:table", { cle: "terreur", texte: "" }), { ok: true });
  });

  it("portrait d'un pion de PNJ : à part de la bibliothèque, réservé au MJ", async () => {
    const mj = await ouvrir(jetons.mj1);
    const j1 = await ouvrir(jetons.joueur1);
    const image = "a".repeat(32);
    assert.equal((await demander<{ ok: boolean }>(mj.socket, "mj:creerScene", { nom: "Crypte", type: "immersive", imageId: image })).ok, true);
    await attendre(100);
    const scenes = () => mj.recu.filter((x) => x.evenement === "scenes").at(-1)!.donnees as { id: string; nom: string; pions: { id: string; nom: string; image: string | null }[] }[];
    const crypte = scenes().find((x) => x.nom === "Crypte")!;
    assert.equal((await demander<{ ok: boolean }>(mj.socket, "mj:ajouterPion", { sceneId: crypte.id, nom: "Gobelin", couleur: "#d9645a", taille: 1, col: 0, lig: 0 })).ok, true);
    await attendre(100);
    const gobelin = scenes().find((x) => x.id === crypte.id)!.pions.find((p) => p.nom === "Gobelin")!;
    assert.equal(gobelin.image, null);
    // Une image de la bibliothèque des cartes n'est pas un portrait.
    const carte = await demander<{ ok: boolean; erreur?: string }>(mj.socket, "mj:modifierPion", { id: gobelin.id, image });
    assert.match(carte.erreur ?? "", /portrait/);
    // Dépôt d'un portrait depuis le pion : posé sur le pion, hors de la bibliothèque.
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(16)]);
    const deposer = (jeton: string) =>
      fetch(`http://localhost:${port}/api/portraits?pion=${gobelin.id}`, {
        method: "POST",
        headers: { "X-Brumeland-Jeton": jeton, "X-Nom-Fichier": "gobelin.png" },
        body: png,
      });
    assert.equal((await deposer(jetons.joueur1)).status, 403);
    const depot = (await (await deposer(jetons.mj1)).json()) as { ok: boolean; id: string };
    assert.equal(depot.ok, true);
    await attendre(100);
    assert.equal(scenes().find((x) => x.id === crypte.id)!.pions.find((p) => p.id === gobelin.id)!.image, depot.id);
    const portraits = mj.recu.filter((x) => x.evenement === "portraits").at(-1)!.donnees as { id: string; nom: string; pions: number }[];
    assert.deepEqual(portraits, [{ id: depot.id, nom: "gobelin", pions: 1 }]);
    // Cadrage du portrait : MJ seulement, envoyé à tous, borné.
    assert.equal((await demander<{ ok: boolean }>(j1.socket, "image:cadrer", { id: depot.id, cadrage: { zoom: 2, x: 0.3, y: 0.4 } })).ok, false);
    assert.deepEqual(await demander(mj.socket, "image:cadrer", { id: depot.id, cadrage: { zoom: 9, x: 0.3, y: 0.4, fond: "#39de06" } }), { ok: true });
    await attendre(100);
    const cadrages = j1.recu.filter((x) => x.evenement === "cadrages").at(-1)!.donnees as Record<string, unknown>;
    assert.deepEqual(cadrages[depot.id], { zoom: 5, x: 0.3, y: 0.4, fond: "#39de06" });
    assert.equal((await demander<{ ok: boolean }>(mj.socket, "image:cadrer", { id: image, cadrage: { zoom: 1, x: 0.5, y: 0.5 } })).ok, false);
    const biblio = mj.recu.filter((x) => x.evenement === "images").at(-1)!.donnees as { id: string }[];
    assert.ok(!biblio.some((i) => i.id === depot.id), "le portrait est dans la bibliothèque des cartes");
    const refusJoueur = await demander<{ ok: boolean }>(j1.socket, "mj:modifierPion", { id: gobelin.id, image: null });
    assert.equal(refusJoueur.ok, false);
    assert.deepEqual(await demander(mj.socket, "mj:modifierPion", { id: gobelin.id, image: null }), { ok: true });
    assert.deepEqual(await demander(mj.socket, "mj:modifierPion", { id: gobelin.id, image: depot.id }), { ok: true });
    // Marqueurs de situation : posés par le MJ, inconnus ignorés, refusés aux joueurs.
    assert.equal((await demander<{ ok: boolean }>(j1.socket, "mj:modifierPion", { id: gobelin.id, marqueurs: ["endormi"] })).ok, false);
    assert.deepEqual(await demander(mj.socket, "mj:modifierPion", { id: gobelin.id, marqueurs: ["endormi", "inconnu", "empoisonne", "endormi"] }), { ok: true });
    await attendre(100);
    const marques = (scenes().find((x) => x.id === crypte.id)!.pions.find((p) => p.id === gobelin.id) as unknown as { marqueurs: string[] }).marqueurs;
    assert.deepEqual(marques, ["empoisonne", "endormi"]);
    // Statuts libres : nettoyés, refusés aux joueurs, lus par tous.
    assert.equal((await demander<{ ok: boolean }>(j1.socket, "mj:modifierPion", { id: gobelin.id, statuts: [{ icone: "", texte: "perché" }] })).ok, false);
    assert.deepEqual(await demander(mj.socket, "mj:modifierPion", { id: gobelin.id, statuts: [{ icone: "", texte: "  perché " }, { icone: "🍺🍺", texte: "au bar" }] }), { ok: true });
    await attendre(100);
    assert.deepEqual((scenes().find((x) => x.id === crypte.id)!.pions.find((p) => p.id === gobelin.id) as unknown as { statuts: unknown }).statuts, [
      { icone: "📌", texte: "perché" },
      { icone: "🍺", texte: "au bar" },
    ]);
    // États du pion d'un personnage joueur, envoyés à tous pour sa fiche ; ceux d'un PNJ n'y sont pas.
    const pj = scenes().find((x) => x.id === crypte.id)!.pions.find((p) => (p as unknown as { joueurId: number | null }).joueurId !== null)!;
    const joueurId = (pj as unknown as { joueurId: number }).joueurId;
    const situations = () => j1.recu.filter((x) => x.evenement === "situations").at(-1)!.donnees as Record<number, { marqueurs: string[]; aTerre: boolean; statuts: unknown[] }>;
    assert.deepEqual(situations(), {});
    assert.deepEqual(await demander(mj.socket, "mj:modifierPion", { id: pj.id, marqueurs: ["agrippe"] }), { ok: true });
    await attendre(100);
    assert.deepEqual(Object.keys(situations()), [String(joueurId)]);
    assert.deepEqual(situations()[joueurId].marqueurs, ["agrippe"]);
    assert.deepEqual(await demander(mj.socket, "mj:modifierPion", { id: pj.id, marqueurs: [] }), { ok: true });
    await attendre(100);
    assert.deepEqual(situations(), {});
    // Supprimer le portrait : le pion reprend sa couleur.
    assert.deepEqual(await demander(mj.socket, "mj:supprimerImage", { id: depot.id }), { ok: true });
    await attendre(100);
    assert.equal(scenes().find((x) => x.id === crypte.id)!.pions.find((p) => p.id === gobelin.id)!.image, null);
  });
  it("icônes du jeu : dépôt par le MJ, envoyées à tous, retirées", async () => {
    const mj = await ouvrir(jetons.mj1);
    const j1 = await ouvrir(jetons.joueur1);
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(16)]);
    const deposer = async (jeton: string, nom: string, body: Buffer<ArrayBuffer> = png) =>
      (await fetch(`http://localhost:${port}/api/icones`, { method: "POST", headers: { "X-Brumeland-Jeton": jeton, "X-Nom-Fichier": nom }, body })).status;
    assert.equal(await deposer(jetons.joueur1, "potion.webp"), 403);
    assert.equal(await deposer(jetons.mj1, "inconnue.webp"), 400);
    assert.equal(await deposer(jetons.mj1, "potion.webp", Buffer.from("pas une image")), 400);
    assert.equal(await deposer(jetons.mj1, "potion.webp", Buffer.alloc(300 * 1024)), 413);
    assert.equal(await deposer(jetons.mj1, "potion.webp"), 200);
    await attendre(100);
    const recues = () => j1.recu.filter((x) => x.evenement === "icones").at(-1)!.donnees as Record<string, string>;
    const version = recues().potion;
    assert.match(version, /^[0-9a-f]{16}$/);
    // Déposée à nouveau, la même image garde son adresse.
    assert.equal(await deposer(jetons.mj1, "potion.webp"), 200);
    const lue = await fetch(`http://localhost:${port}/api/icones/potion?v=${version}`);
    assert.equal(lue.status, 200);
    assert.deepEqual(Buffer.from(await lue.arrayBuffer()), png);
    assert.equal((await fetch(`http://localhost:${port}/api/icones/potion`)).status, 404);
    assert.equal((await demander<{ ok: boolean }>(j1.socket, "mj:viderIcones", {})).ok, false);
    assert.equal((await demander<{ ok: boolean }>(mj.socket, "mj:viderIcones", {})).ok, true);
    await attendre(100);
    assert.deepEqual(recues(), {});
  });
  it("PNJ de la bibliothèque : fiche, pions numérotés, combat groupé, attaques, PS du pion", async () => {
    const mj = await ouvrir(jetons.mj1);
    const mj2 = await ouvrir(jetons.mj2);
    const j1 = await ouvrir(jetons.joueur1);
    type R = { ok: boolean; id?: string; ids?: string[]; erreur?: string };
    const garde = { nom: "Garde", categorie: "suppot", image: null, ps: 9, pv: null, armure: 1, deplacement: 10, bonusDegats: "D4", competences: [{ nom: "Esquive", niveau: 11 }], armes: [{ nom: "Lance", niveau: 12, degats: "2D8", portee: "", traits: "" }], capacites: "", ferocite: 1, taille: "normale", attaques: "", notes: "" };
    // Réservé au MJ ; la bibliothèque arrive au MJ de chaque partie, jamais aux joueurs.
    assert.equal((await demander<R>(j1.socket, "mj:pnj:enregistrer", { fiche: garde })).ok, false);
    const creee = await demander<R>(mj.socket, "mj:pnj:enregistrer", { fiche: garde });
    assert.equal(creee.ok, true);
    const bete = await demander<R>(mj.socket, "mj:pnj:importer", {
      contenu: JSON.stringify([{ ...garde, nom: "Bête", categorie: "monstre", ferocite: 2, taille: "grande", attaques: "1 Un : a\n2 Deux : b\n3 Trois : c\n4 Quatre : d\n5 Cinq : e\n6 Six : f" }]),
    });
    assert.equal(bete.ok, true);
    await attendre(100);
    const biblio = mj2.recu.filter((x) => x.evenement === "pnj").at(-1)!.donnees as { id: string; nom: string }[];
    assert.deepEqual(biblio.map((f) => f.nom), ["Bête", "Garde"]);
    assert.ok(!j1.recu.some((x) => x.evenement === "pnj"), "un joueur a reçu la bibliothèque");
    // Réimporter ne crée pas de doublon.
    assert.deepEqual((await demander<R>(mj.socket, "mj:pnj:importer", { contenu: JSON.stringify({ pnj: [{ ...garde, ps: 10 }] }) })).ids, [creee.id]);

    // Placer : trois gardes numérotés, une bête de 2 × 2 cases ; PS portés par le pion.
    assert.equal((await demander<R>(mj.socket, "mj:creerScene", { nom: "Corps de garde", type: "immersive", imageId: "a".repeat(32) })).ok, true);
    await attendre(100);
    type PionRecu = { id: string; nom: string; taille: number; pnjId: string | null; ps: { actuels: number; max: number } | null; etat: string };
    const scenes = () => mj.recu.filter((x) => x.evenement === "scenes").at(-1)!.donnees as { id: string; nom: string; pions: PionRecu[] }[];
    const scene = scenes().find((x) => x.nom === "Corps de garde")!;
    assert.deepEqual(await demander(mj.socket, "mj:pnj:placer", { sceneId: scene.id, pnjId: creee.id, nombre: 3, col: 2, lig: 2 }), { ok: true });
    assert.deepEqual(await demander(mj.socket, "mj:pnj:placer", { sceneId: scene.id, pnjId: bete.ids![0], nombre: 1, col: 8, lig: 2 }), { ok: true });
    await attendre(100);
    const pions = scenes().find((x) => x.id === scene.id)!.pions.filter((p) => p.pnjId);
    assert.deepEqual(pions.map((p) => [p.nom, p.taille, p.ps?.max]), [["Garde 1", 1, 10], ["Garde 2", 1, 10], ["Garde 3", 1, 10], ["Bête 1", 2, 9]]);
    // Nouveau portrait de la fiche (onglet PNJ) : ses pions le prennent, sauf celui qui a sa imagePropre image.
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(16)]);
    const deposerPortrait = async (nom: string) =>
      ((await (
        await fetch(`http://localhost:${port}/api/portraits`, {
          method: "POST",
          headers: { "X-Brumeland-Jeton": jetons.mj1, "X-Nom-Fichier": nom },
          body: png,
        })
      ).json()) as { id: string }).id;
    const imagePropre = await deposerPortrait("garde-3.png");
    const portraitGarde = await deposerPortrait("garde.png");
    // Comme l'écran : la fiche entière est renvoyée avec le seul changement.
    const ficheGarde = () => {
      const { id: _id, attaques: _a, ...f } = (mj.recu.filter((x) => x.evenement === "pnj").at(-1)!.donnees as ({ id: string; attaques: unknown } & Record<string, unknown>)[]).find((x) => x.id === creee.id)!;
      return { ...f, attaques: "" } as Record<string, unknown>;
    };
    const garde3 = pions.find((p) => p.nom === "Garde 3")!;
    assert.deepEqual(await demander(mj.socket, "mj:modifierPion", { id: garde3.id, image: imagePropre }), { ok: true });
    assert.deepEqual(await demander(mj.socket, "mj:pnj:enregistrer", { id: creee.id, fiche: { ...ficheGarde(), image: portraitGarde } }), { ok: true, id: creee.id });
    await attendre(100);
    const images = () => (scenes().find((x) => x.id === scene.id)!.pions as (PionRecu & { image: string | null })[]).filter((p) => p.pnjId === creee.id).map((p) => p.image);
    assert.deepEqual(images(), [portraitGarde, portraitGarde, imagePropre]);
    // Plus de portrait : les pions qui suivaient la fiche reviennent à leur couleur.
    assert.deepEqual(await demander(mj.socket, "mj:pnj:enregistrer", { id: creee.id, fiche: { ...ficheGarde(), image: null } }), { ok: true, id: creee.id });
    await attendre(100);
    assert.deepEqual(images(), [null, null, imagePropre]);
    // Table des illustrations : la fiche attend son image, la prend au dépôt (avec son cadrage), ses pions aussi.
    const illustrations = (liste: unknown) => demander<R>(mj.socket, "mj:pnj:illustrations", { contenu: JSON.stringify(liste) });
    assert.equal((await demander<R>(j1.socket, "mj:pnj:illustrations", { contenu: "[]" })).ok, false);
    assert.equal((await illustrations([{ nom: "Inconnu", illustration: "x" }])).ok, false);
    const table = [{ nom: "GARDE", illustration: "town_guard", cadrage: { zoom: 2, x: 0.5, y: 0.2 } }, { nom: "Inconnu", illustration: "x" }];
    assert.deepEqual((await illustrations(table)).ids, [creee.id]);
    const deposerLot = async (nom: string) =>
      ((await (
        await fetch(`http://localhost:${port}/api/portraits?lot=1`, { method: "POST", headers: { "X-Brumeland-Jeton": jetons.mj1, "X-Nom-Fichier": nom }, body: png })
      ).json()) as { id: string }).id;
    const illustration = await deposerLot("Town-Guard.png");
    assert.equal(await deposerLot("Town-Guard.png"), illustration, "la même image est rangée en double");
    await attendre(100);
    assert.equal(ficheGarde().image, illustration);
    assert.deepEqual(images(), [illustration, illustration, imagePropre]);
    const cadragesRecus = j1.recu.filter((x) => x.evenement === "cadrages").at(-1)!.donnees as Record<string, unknown>;
    assert.deepEqual(cadragesRecus[illustration], { zoom: 2, x: 0.5, y: 0.2 });
    // Un portrait choisi n'est pas remplacé ; retiré à la main, il ne revient pas tout seul.
    assert.deepEqual(await demander(mj.socket, "mj:pnj:enregistrer", { id: creee.id, fiche: { ...ficheGarde(), image: portraitGarde } }), { ok: true, id: creee.id });
    assert.equal((await illustrations(table)).ok, true);
    await attendre(100);
    assert.equal(ficheGarde().image, portraitGarde);
    assert.deepEqual(await demander(mj.socket, "mj:pnj:enregistrer", { id: creee.id, fiche: { ...ficheGarde(), image: null } }), { ok: true, id: creee.id });
    await attendre(100);
    assert.equal(ficheGarde().image, null);
    // La partie retient ses PNJ (onglet PNJ du MJ), dans l'ordre où ils sont arrivés ; les joueurs n'en savent rien.
    const pnjPartie = () => mj.recu.filter((x) => x.evenement === "pnj:partie").at(-1)!.donnees as string[];
    assert.deepEqual(pnjPartie(), [creee.id, bete.ids![0]]);
    assert.ok(!j1.recu.some((x) => x.evenement === "pnj:partie"));
    assert.equal((await demander<R>(j1.socket, "mj:pnj:oublier", { id: creee.id })).ok, false);
    assert.deepEqual(await demander(mj.socket, "mj:pnj:oublier", { id: bete.ids![0] }), { ok: true });
    await attendre(100);
    assert.deepEqual(pnjPartie(), [creee.id]);
    assert.deepEqual(await demander(mj.socket, "mj:pnj:placer", { sceneId: scene.id, pnjId: bete.ids![0], nombre: 1, col: 12, lig: 2 }), { ok: true });
    assert.deepEqual(await demander(mj.socket, "mj:retirerPion", { id: (await attendre(100), scenes()).find((x) => x.id === scene.id)!.pions.find((p) => p.nom === "Bête 2")!.id }), { ok: true });
    await attendre(100);
    assert.deepEqual(pnjPartie(), [creee.id, bete.ids![0]], "retirer un pion ne retire pas le PNJ de la liste");

    // Les joueurs ne reçoivent ni la fiche ni les PS des PNJ.
    assert.deepEqual(await demander(mj.socket, "mj:montrerScene", { id: scene.id }), { ok: true });
    await attendre(100);
    const vueJoueur = j1.recu.filter((x) => x.evenement === "scene").at(-1)!.donnees as { pions: PionRecu[] };
    assert.ok(vueJoueur.pions.filter((p) => p.nom.startsWith("Garde")).every((p) => p.ps === null && p.pnjId === null));

    // Combat : les gardes sur une carte, la bête tire autant de cartes que sa Férocité.
    await demander(mj.socket, "mj:combat:finir", {});
    assert.deepEqual(await demander(mj.socket, "mj:combat:commencer", {}), { ok: true });
    assert.deepEqual(await demander(mj.socket, "mj:combat:ajouterPionsScene", { grouper: true }), { ok: true });
    await attendre(100);
    type CombatRecu = { combattants: { id: string; nom: string; nbCartes: number; pionIds?: string[] }[] };
    const combat = () => mj.recu.filter((x) => x.evenement === "combat").at(-1)!.donnees as CombatRecu;
    const groupe = combat().combattants.find((x) => x.nom === "Garde ×3")!;
    assert.equal(groupe.pionIds?.length, 3);
    assert.equal(combat().combattants.find((x) => x.nom === "Bête 1")!.nbCartes, 2);
    assert.deepEqual(await demander(mj.socket, "mj:combat:separer", { id: groupe.id }), { ok: true });
    await attendre(100);
    assert.deepEqual(combat().combattants.filter((x) => x.nom.startsWith("Garde")).map((x) => x.nom), ["Garde 1", "Garde 2", "Garde 3"]);
    // Renommer un pion (MJ seul) : son nom change aussi dans l'ordre du combat.
    assert.equal((await demander<R>(j1.socket, "mj:modifierPion", { id: pions[1].id, nom: "Sergent" })).ok, false);
    assert.deepEqual(await demander(mj.socket, "mj:modifierPion", { id: pions[1].id, nom: "  Sergent  " }), { ok: true });
    await attendre(100);
    assert.equal(scenes().find((x) => x.id === scene.id)!.pions.find((p) => p.id === pions[1].id)!.nom, "Sergent");
    assert.ok(combat().combattants.some((x) => x.nom === "Sergent"));
    assert.equal((await demander<R>(mj.socket, "mj:modifierPion", { id: pions[1].id, nom: " " })).ok, false);
    // En plein round : un pion quitte le combat et y revient, les renforts suppôts se groupent entre eux.
    type Suivi = { combattants: { id: string; nom: string; renfort?: boolean; pionIds?: string[] }[]; cartes: { valeur: number; combattantId: string }[] };
    const suivi = () => mj.recu.filter((x) => x.evenement === "combat").at(-1)!.donnees as Suivi;
    const carteDe = (nom: string) => suivi().cartes.some((k) => k.combattantId === suivi().combattants.find((x) => x.nom === nom)?.id);
    assert.deepEqual(await demander(mj.socket, "mj:combat:tirer", {}), { ok: true });
    // Animation du tirage : le MJ seul retourne les cartes, chez tous.
    assert.equal((await demander<R>(j1.socket, "mj:tirage:retourner", { valeur: 1 })).ok, false);
    assert.equal((await demander<R>(mj.socket, "mj:tirage:retourner", { valeur: "x" })).ok, false);
    for (const valeur of [1, null]) assert.deepEqual(await demander(mj.socket, "mj:tirage:retourner", { valeur }), { ok: true });
    await attendre(50);
    assert.deepEqual(j1.recu.filter((x) => x.evenement === "tirage:retourner").map((x) => x.donnees), [{ valeur: 1 }, { valeur: null }]);
    assert.equal((await demander<R>(j1.socket, "mj:tirage:partir", {})).ok, false);
    assert.deepEqual(await demander(mj.socket, "mj:tirage:partir", {}), { ok: true });
    await attendre(50);
    assert.deepEqual(j1.recu.filter((x) => x.evenement === "tirage:partir").map((x) => x.donnees), [{ lecture: false }]);
    for (const i of [0, 1]) assert.deepEqual(await demander(mj.socket, "mj:combat:retirerPion", { id: pions[i].id }), { ok: true });
    assert.match((await demander<R>(mj.socket, "mj:combat:retirerPion", { id: pions[0].id })).erreur ?? "", /pas dans le combat/);
    assert.equal((await demander<R>(j1.socket, "mj:combat:ajouterPion", { id: pions[0].id })).ok, false);
    assert.deepEqual(await demander(mj.socket, "mj:combat:ajouterPionsScene", { grouper: true }), { ok: true });
    await attendre(100);
    assert.equal(suivi().combattants.find((x) => x.nom === "Garde ×2")?.renfort, true);
    assert.equal(carteDe("Garde ×2"), false);
    assert.deepEqual(await demander(mj.socket, "mj:combat:retirerPion", { id: pions[0].id }), { ok: true });
    assert.deepEqual(await demander(mj.socket, "mj:combat:ajouterPion", { id: pions[0].id }), { ok: true });
    assert.match((await demander<R>(mj.socket, "mj:combat:ajouterPion", { id: pions[0].id })).erreur ?? "", /déjà/);
    // Garde 3 meurt : plus de carte au round suivant ; les renforts en ont une. Relevé : il en retire une.
    assert.deepEqual(await demander(mj.socket, "mj:pion:ps", { id: pions[2].id, actuels: 0 }), { ok: true });
    const roundSuivant = async () => {
      await attendre(100);
      for (const k of suivi().cartes) await demander(mj.socket, "mj:combat:retourner", { valeur: k.valeur, jouee: true });
      assert.deepEqual(await demander(mj.socket, "mj:combat:tirer", {}), { ok: true });
      await attendre(100);
    };
    await roundSuivant();
    assert.deepEqual(["Garde 1", "Sergent", "Garde 3"].map(carteDe), [true, true, false]);
    assert.deepEqual(await demander(mj.socket, "mj:pion:ps", { id: pions[2].id, actuels: 10 }), { ok: true });
    await roundSuivant();
    assert.equal(carteDe("Garde 3"), true);
    for (const k of suivi().cartes) await demander(mj.socket, "mj:combat:retourner", { valeur: k.valeur, jouee: true });
    assert.deepEqual(await demander(mj.socket, "mj:combat:grouper", { pnjId: creee.id }), { ok: true });
    // Fiche propre : refusée pour un pion qui partage la carte d'un groupe.
    assert.match((await demander<R>(mj.socket, "mj:pnj:fichePropre", { pionId: pions[1].id })).erreur ?? "", /sépare/);
    await demander(mj.socket, "mj:combat:finir", {});

    // « Ce pion seulement » : copie au nom du pion, étiquetée « en jeu », rattachée au seul pion.
    assert.equal((await demander<R>(j1.socket, "mj:pnj:fichePropre", { pionId: pions[1].id })).ok, false);
    const propre = await demander<R>(mj.socket, "mj:pnj:fichePropre", { pionId: pions[1].id });
    assert.equal(propre.ok, true);
    await attendre(100);
    const biblioApres = mj.recu.filter((x) => x.evenement === "pnj").at(-1)!.donnees as { id: string; nom: string; etiquettes: string[]; ps: number }[];
    const copie = biblioApres.find((f) => f.id === propre.id)!;
    assert.deepEqual([copie.nom, copie.etiquettes, copie.ps], ["Sergent", ["en jeu"], 10]);
    // (Le garde a été réimporté plus haut : il porte « modèle », que la copie n'a pas.)
    assert.deepEqual(biblioApres.find((f) => f.id === creee.id)!.etiquettes, ["modèle"], "le modèle a changé");
    const apres = scenes().find((x) => x.id === scene.id)!.pions;
    assert.equal(apres.find((p) => p.id === pions[1].id)!.pnjId, propre.id);
    assert.equal(apres.find((p) => p.id === pions[0].id)!.pnjId, creee.id);
    assert.ok(pnjPartie().includes(propre.id!));

    // Présenter un PNJ : réservé au MJ ; fenêtre chez tous et ligne dans le journal.
    assert.equal((await demander<R>(j1.socket, "mj:presenter", { pionId: pions[1].id, phrase: "" })).ok, false);
    const avantPresentation = j1.recu.length;
    assert.deepEqual(await demander(mj.socket, "mj:presenter", { pionId: pions[1].id, phrase: "  Il vous   toise. " }), { ok: true });
    await attendre(100);
    const recuJoueur = j1.recu.slice(avantPresentation);
    const presentee = recuJoueur.find((x) => x.evenement === "presentation")?.donnees as { nom: string; phrase: string };
    assert.deepEqual([presentee.nom, presentee.phrase], ["Sergent", "Il vous toise."]);
    const ligne = recuJoueur.find((x) => x.evenement === "journal:entree")?.donnees as { libelle: string; resultat: { type: string } };
    assert.deepEqual([ligne.libelle, ligne.resultat.type], ["présente Sergent", "presentation"]);
    assert.deepEqual(await demander(mj.socket, "mj:presentation:fermer", {}), { ok: true });
    await attendre(50);
    assert.ok(j1.recu.slice(avantPresentation).some((x) => x.evenement === "presentation:fermer"));

    // À un seul joueur : l'autre ne reçoit ni la fenêtre, ni la ligne du journal, même en revenant.
    assert.deepEqual(await demander(mj.socket, "mj:creerInvitation", { etiquette: "présentation" }), { ok: true });
    await attendre(50);
    const invitation = (mj.recu.findLast((x) => x.evenement === "invitations")!.donnees as Invitation[]).find((i) => i.etiquette === "présentation")!;
    const jetonAutre = new URL(invitation.lien).pathname.split("/").at(-1)!;
    const autreJoueur = await ouvrir(jetonAutre);
    assert.deepEqual(await demander(autreJoueur.socket, "joueur:choisirNom", { nom: "Choisi" }), { ok: true });
    const [debutJ1, debutAutre, debutMj] = [j1.recu.length, autreJoueur.recu.length, mj.recu.length];
    const secretes = (recu: { evenement: string }[], debut: number) =>
      recu.slice(debut).map((x) => x.evenement).filter((e) => e === "presentation" || e === "journal:entree").sort();
    assert.deepEqual(await demander(mj.socket, "mj:presenter", { pionId: pions[1].id, phrase: "", destinataires: [invitation.id] }), { ok: true });
    const privee = (await demander<R>(mj.socket, "mj:presentation:creer", {})).id!;
    await demander(mj.socket, "mj:presentation:modifier", { id: privee, titre: "Lettre privée", destinataires: [invitation.id] });
    assert.deepEqual(await demander(mj.socket, "mj:presentation:montrer", { id: privee }), { ok: true });
    await attendre(100);
    const deuxFois = ["journal:entree", "journal:entree", "presentation", "presentation"];
    assert.deepEqual(secretes(autreJoueur.recu, debutAutre), deuxFois);
    assert.deepEqual(secretes(mj.recu, debutMj), deuxFois);
    assert.deepEqual(secretes(j1.recu, debutJ1), []);
    const aLeJournal = async (jeton: string) => JSON.stringify((await ouvrir(jeton)).recu.find((x) => x.evenement === "journal")!.donnees).includes("Lettre privée");
    assert.deepEqual([await aLeJournal(jetonAutre), await aLeJournal(jetons.joueur1), await aLeJournal(jetons.mj1)], [true, false, true]);
    // Personne de valable, ou joueur parti : refusé, jamais montré à tous.
    assert.equal((await demander<R>(mj.socket, "mj:presenter", { pionId: pions[1].id, phrase: "", destinataires: [] })).ok, false);
    await demander(mj.socket, "mj:supprimerInvitation", { id: invitation.id });
    assert.equal((await demander<R>(mj.socket, "mj:presentation:montrer", { id: privee })).ok, false);
    assert.deepEqual(await demander(mj.socket, "mj:presentation:modifier", { id: privee, destinataires: null }), { ok: true });
    assert.deepEqual(await demander(mj.socket, "mj:presentation:montrer", { id: privee }), { ok: true });
    await attendre(50);
    assert.deepEqual(secretes(j1.recu, debutJ1), ["journal:entree", "presentation"]);
    await demander(mj.socket, "mj:presentation:supprimer", { id: privee });

    // Présentations préparées : réservées au MJ, enregistrées, montrées d'un clic.
    assert.equal((await demander<R>(j1.socket, "mj:presentation:creer", {})).ok, false);
    assert.equal((await demander<R>(mj.socket, "mj:presentation:creer", { image: "inconnue" })).ok, false);
    const creation = await demander<R>(mj.socket, "mj:presentation:creer", {});
    assert.equal(creation.ok, true);
    const pid = creation.id!;
    assert.equal((await demander<R>(mj.socket, "mj:presentation:montrer", { id: pid })).ok, false, "vide : rien à montrer");
    const lettre = "Cher ami,\r\n\r\n  rendez-vous   à minuit.\n\n\n\n\nSigné : X";
    assert.deepEqual(await demander(mj.socket, "mj:presentation:modifier", { id: pid, titre: " Une  lettre ", texte: lettre }), { ok: true });
    await attendre(50);
    const preparees = mj.recu.filter((x) => x.evenement === "presentations").at(-1)!.donnees as { id: string; titre: string; texte: string }[];
    assert.deepEqual(preparees.map((x) => [x.titre, x.texte]), [["Une lettre", "Cher ami,\n\nrendez-vous à minuit.\n\n\nSigné : X"]]);
    assert.ok(!j1.recu.some((x) => x.evenement === "presentations"), "jamais envoyées aux joueurs");
    // Sans image, le texte n'est pas limité.
    const long = "a".repeat(5000);
    assert.deepEqual(await demander(mj.socket, "mj:presentation:modifier", { id: pid, texte: long }), { ok: true });
    const avantLibre = j1.recu.length;
    assert.deepEqual(await demander(mj.socket, "mj:presentation:montrer", { id: pid }), { ok: true });
    await attendre(100);
    const libre = j1.recu.slice(avantLibre).find((x) => x.evenement === "presentation")?.donnees as { nom: string; texte: string; libre: boolean };
    assert.deepEqual([libre.nom, libre.texte.length, libre.libre], ["Une lettre", 5000, true]);
    const ligneLibre = j1.recu.slice(avantLibre).find((x) => x.evenement === "journal:entree")?.donnees as { libelle: string };
    assert.equal(ligneLibre.libelle, "présente « Une lettre »");
    assert.deepEqual(await demander(mj.socket, "mj:presentation:supprimer", { id: pid }), { ok: true });
    assert.equal((await demander<R>(mj.socket, "mj:presentation:montrer", { id: pid })).ok, false);
    // Image ajustée : zoom et centre gardés (centre ramené dans l'image), envoyés avec la présentation.
    const avecImage = (await demander<R>(mj.socket, "mj:presentation:creer", { image: "a".repeat(32) })).id!;
    assert.deepEqual(await demander(mj.socket, "mj:presentation:modifier", { id: avecImage, cadrage: { zoom: 2, x: 0.9, y: 0.5 } }), { ok: true });
    assert.equal((await demander<R>(mj.socket, "mj:presentation:modifier", { id: avecImage, cadrage: { zoom: "x" } })).ok, false);
    await attendre(50);
    type AvecCadrage = { id: string; cadrage?: { zoom: number; x: number; y: number } | null };
    const cadree = () => (mj.recu.filter((x) => x.evenement === "presentations").at(-1)!.donnees as AvecCadrage[]).find((x) => x.id === avecImage)!;
    assert.deepEqual(cadree().cadrage, { zoom: 2, x: 0.75, y: 0.5 });
    const avantCadree = j1.recu.length;
    assert.deepEqual(await demander(mj.socket, "mj:presentation:montrer", { id: avecImage }), { ok: true });
    await attendre(100);
    const montree = j1.recu.slice(avantCadree).find((x) => x.evenement === "presentation")?.donnees as AvecCadrage;
    assert.deepEqual(montree.cadrage, { zoom: 2, x: 0.75, y: 0.5 });
    // Écriture choisie : gardée, envoyée avec la présentation ; une inconnue redevient la normale.
    assert.deepEqual(await demander(mj.socket, "mj:presentation:modifier", { id: avecImage, police: "gothique" }), { ok: true });
    const avantPolice = j1.recu.length;
    await demander(mj.socket, "mj:presentation:montrer", { id: avecImage });
    await attendre(100);
    assert.equal((j1.recu.slice(avantPolice).find((x) => x.evenement === "presentation")?.donnees as { police: string }).police, "gothique");
    await demander(mj.socket, "mj:presentation:modifier", { id: avecImage, police: "comic" });
    await attendre(50);
    assert.equal((cadree() as AvecCadrage & { police?: string }).police, "normale");
    // Une autre image (ou plus d'image) repart entière.
    assert.deepEqual(await demander(mj.socket, "mj:presentation:modifier", { id: avecImage, image: null }), { ok: true });
    await attendre(50);
    assert.equal(cadree().cadrage, null);
    await demander(mj.socket, "mj:presentation:supprimer", { id: avecImage });

    // Jets : attaque avec une arme (dégâts proposés), attaque monstrueuse ; refusés aux joueurs.
    const garde1 = pions[0];
    assert.equal((await demander<R>(j1.socket, "jet:pnj", { pionId: garde1.id, cible: { type: "attaque", index: 0 } })).ok, false);
    assert.deepEqual(await demander(mj.socket, "jet:pnj", { pionId: garde1.id, cible: { type: "attaque", index: 0 } }), { ok: true });
    await attendre(100);
    type Entree = { id: number; libelle: string; resultat: { type: string; valeur?: number; arme?: { degats: string; bonus: string | null }; de?: number; titre?: string; repetee?: boolean } };
    const journal = () => mj.recu.filter((x) => x.evenement === "journal:entree").map((x) => x.donnees as Entree);
    const attaque = journal().at(-1)!;
    assert.equal(attaque.libelle, "Garde 1 : Lance");
    assert.deepEqual([attaque.resultat.valeur, attaque.resultat.arme?.degats, attaque.resultat.arme?.bonus], [12, "2D8", "1D4"]);
    // Attaque spéciale : renverser (libellé, pas de dégâts), puis un autre garde résiste avec son esquive.
    assert.deepEqual(
      await demander(mj.socket, "jet:pnj", { pionId: garde1.id, cible: { type: "attaque", index: 0, manoeuvre: "renverser", cibleATerre: true } }),
      { ok: true },
    );
    await attendre(100);
    const renverser = mj.recu.filter((x) => x.evenement === "journal:entree").at(-1)!.donnees as {
      id: number;
      libelle: string;
      resultat: { faveurs: number; arme: { manoeuvre: string; supplement?: string } };
    };
    assert.deepEqual([renverser.libelle, renverser.resultat.faveurs, renverser.resultat.arme.manoeuvre, renverser.resultat.arme.supplement], ["Garde 1 : Renverser : Lance", 1, "renverser", undefined]);
    assert.equal((await demander<R>(mj.socket, "jet:degats", { id: renverser.id })).ok, false, "renverser ne fait pas de dégâts");
    assert.deepEqual(await demander(mj.socket, "jet:pnj", { pionId: pions[1].id, cible: { type: "esquive" }, opposeA: renverser.id }), { ok: true });
    await attendre(100);
    const resiste = mj.recu.filter((x) => x.evenement === "journal:entree").at(-1)!.donnees as { opposeA: number };
    assert.equal(resiste.opposeA, renverser.id);
    // Le MJ pose l'effet d'un clic : la cible tombe si le renversement réussit ; une seule fois.
    const pose = await demander<R>(mj.socket, "mj:manoeuvre:appliquer", { id: renverser.id });
    await attendre(100);
    const cibleRenversee = scenes().find((x) => x.id === scene.id)!.pions.find((p) => p.id === pions[1].id)!;
    if (pose.ok) {
      assert.equal(cibleRenversee.etat, "a-terre");
      assert.match((await demander<R>(mj.socket, "mj:manoeuvre:appliquer", { id: renverser.id })).erreur ?? "", /déjà posé/);
      await demander(mj.socket, "mj:modifierPion", { id: pions[1].id, etat: "normal" });
    } else {
      assert.match(pose.erreur ?? "", /Rien à poser/);
      assert.equal(cibleRenversee.etat, "normal");
    }
    assert.match((await demander<R>(mj.socket, "jet:attaqueMonstre", { pionId: garde1.id })).erreur ?? "", /pas un monstre/);
    const titres: string[] = [];
    for (let k = 0; k < 8; k++) {
      assert.deepEqual(await demander(mj.socket, "jet:attaqueMonstre", { pionId: pions[3].id, secret: true }), { ok: true });
      await attendre(30);
      titres.push(journal().at(-1)!.resultat.titre!);
    }
    for (let k = 1; k < titres.length; k++) assert.notEqual(titres[k], titres[k - 1], "même attaque deux fois de suite");
    // Attaque choisie dans la liste : sans dé, deux fois la même permise ; secrète, le joueur n'en lit rien.
    const temoin = await ouvrir(jetons.joueur1);
    const recuParJoueur = () => temoin.recu.filter((x) => x.evenement === "journal:entree").at(-1)!.donnees as { libelle: string | null; resultat: unknown; indice?: string };
    const choix = 1;
    for (const secret of [true, true, false]) {
      assert.deepEqual(await demander(mj.socket, "jet:attaqueMonstre", { pionId: pions[3].id, secret, choix }), { ok: true });
      await attendre(50);
      const vu = journal().at(-1)!.resultat as { de?: number; choisie?: boolean };
      assert.equal(vu.de, choix);
      assert.equal(vu.choisie, true);
      if (secret) assert.deepEqual([recuParJoueur().libelle, recuParJoueur().resultat, recuParJoueur().indice], [null, null, "Le MJ choisit une action en secret…"]);
      else assert.notEqual(recuParJoueur().resultat, null);
    }
    assert.match((await demander<R>(mj.socket, "jet:attaqueMonstre", { pionId: pions[3].id, choix: 99 })).erreur ?? "", /plus dans la fiche/);

    // PNJ affaibli : réglage et rappel pour le MJ seul, dégâts de son arme divisés par deux.
    assert.equal((await demander<R>(j1.socket, "mj:modifierPion", { id: garde1.id, affaibli: "moitie" })).ok, false);
    for (const id of [garde1.id, pions[3].id]) assert.deepEqual(await demander(mj.socket, "mj:modifierPion", { id, affaibli: "moitie" }), { ok: true });
    await demander(mj.socket, "jet:attaqueMonstre", { pionId: pions[3].id, choix });
    await attendre(50);
    assert.equal((journal().at(-1)!.resultat as { affaibli?: string }).affaibli, "moitie");
    assert.ok(!JSON.stringify(recuParJoueur().resultat).includes("affaibli"));
    assert.ok(!JSON.stringify(temoin.recu.filter((x) => x.evenement === "scene").at(-1) ?? {}).includes("moitie"));
    for (let k = 0; k < 60; k++) {
      await demander(mj.socket, "jet:pnj", { pionId: garde1.id, cible: { type: "attaque", index: 0 }, faveurs: 3 });
      await attendre(20);
      const jet = journal().at(-1)!;
      if (!(jet.resultat as { reussi?: boolean }).reussi) continue;
      assert.deepEqual(await demander(mj.socket, "jet:degats", { id: jet.id }), { ok: true });
      await attendre(50);
      const d = journal().at(-1)!.resultat as { total?: number; avantMoitie?: number };
      assert.equal(d.total, Math.ceil(d.avantMoitie! / 2));
      break;
    }
    assert.ok((journal().at(-1)!.resultat as { avantMoitie?: number }).avantMoitie, "aucune attaque réussie en 60 essais");

    // PS du pion : à 0, il est mort ; s'ils remontent, il revient.
    assert.deepEqual(await demander(mj.socket, "mj:pion:ps", { id: garde1.id, actuels: 0 }), { ok: true });
    await attendre(100);
    assert.equal(scenes().find((x) => x.id === scene.id)!.pions.find((p) => p.id === garde1.id)!.etat, "mort");
    assert.deepEqual(await demander(mj.socket, "mj:pion:ps", { id: garde1.id, actuels: 4 }), { ok: true });
    await attendre(100);
    assert.equal(scenes().find((x) => x.id === scene.id)!.pions.find((p) => p.id === garde1.id)!.etat, "normal");

    // Supprimer la fiche : les pions restent, sans fiche.
    assert.deepEqual(await demander(mj.socket, "mj:pnj:supprimer", { id: creee.id }), { ok: true });
    await attendre(100);
    assert.equal(scenes().find((x) => x.id === scene.id)!.pions.find((p) => p.id === garde1.id)!.pnjId, null);
    assert.deepEqual(pnjPartie(), [bete.ids![0], propre.id], "une fiche supprimée quitte la liste de la partie (sa copie reste)");
    await demander(mj.socket, "mj:montrerScene", { id: null });
  });
  it("repos : une fois par intervalle, de nouveau permis après +6 h sur l'horloge", async () => {
    const mj = await ouvrir(jetons.mj1);
    const j1 = await ouvrir(jetons.joueur1);
    const moi = (j1.recu.find((r) => r.evenement === "bienvenue")!.donnees as { moi: { id: number } }).moi.id;
    await demander(j1.socket, "joueur:choisirNom", { nom: "Testeur" });
    const reposer = (qui: typeof mj, sorte: string) => demander<{ ok: boolean; erreur?: string }>(qui.socket, "repos:prendre", { joueurId: moi, sorte });
    assert.equal((await reposer(j1, "round")).ok, true);
    assert.equal((await reposer(j1, "periode")).ok, true);
    assert.equal((await reposer(j1, "round")).ok, false, "un seul round de repos par intervalle");
    assert.equal((await reposer(j1, "periode")).ok, false, "une seule période de repos par intervalle");
    assert.equal((await reposer(mj, "round")).ok, true, "le MJ passe outre");
    // Une période de plus ne suffit pas tant qu'on reste dans le même intervalle…
    await demander(mj.socket, "mj:horloge", { action: "periode", sens: 1 });
    assert.equal((await reposer(j1, "round")).ok, false);
    // …mais 6 h plus tard, on est dans l'intervalle suivant.
    await demander(mj.socket, "mj:horloge", { action: "intervalle", sens: 1 });
    assert.equal((await reposer(j1, "round")).ok, true);
    assert.equal((await reposer(j1, "periode")).ok, true);
    assert.equal((await reposer(j1, "intervalle")).ok, true, "l'intervalle de repos n'a pas de limite");
    const autre = await ouvrir(jetons.joueur2);
    assert.equal((await reposer(autre, "round")).ok, false, "le joueur d'une autre partie ne fait pas reposer ce personnage");
    // Horloge remise au départ pour les autres tests.
    await demander(mj.socket, "mj:horloge", { action: "intervalle", sens: -1 });
    await demander(mj.socket, "mj:horloge", { action: "periode", sens: -1 });
  });
  it("voyage : éclaireur, marche du jour, marche forcée, groupe épuisé, froid", async () => {
    const mj = await ouvrir(jetons.mj1);
    const j1 = await ouvrir(jetons.joueur1);
    const moi = (j1.recu.find((r) => r.evenement === "bienvenue")!.donnees as { moi: { id: number } }).moi.id;
    await demander(j1.socket, "joueur:choisirNom", { nom: "Testeur" });
    type R = { ok: boolean; erreur?: string };
    const agir = (evenement: string, d: unknown = {}) => demander<R>(mj.socket, evenement, d);
    assert.equal((await demander<R>(j1.socket, "mj:voyage:avancer", {})).ok, false, "réservé au MJ");
    assert.match((await agir("mj:voyage:avancer")).erreur ?? "", /mode voyage est coupé/);
    assert.deepEqual(await agir("mj:voyage:actif", { actif: true }), { ok: true });
    assert.match((await agir("mj:voyage:avancer")).erreur ?? "", /éclaireur/);
    assert.equal((await agir("mj:voyage:reglages", { eclaireurId: moi, sansCarte: true })).ok, true);
    assert.deepEqual(await agir("mj:voyage:avancer"), { ok: true });
    await attendre(100);
    const entrees = () => j1.recu.filter((r) => r.evenement === "journal:entree").map((r) => r.donnees as { libelle: string; resultat: { type: string; voyage?: string; fleauxEquipement?: string[]; sorte?: string; km?: number } });
    const eclaireur = entrees().find((x) => x.resultat.voyage === "eclaireur")!;
    assert.equal(eclaireur.libelle, "Survie");
    assert.ok(eclaireur.resultat.fleauxEquipement?.includes("sans carte"));
    const etape = entrees().find((x) => x.resultat.type === "voyage" && x.resultat.sorte === "etape")!;
    assert.ok(etape.resultat.km === 15 || etape.resultat.km === 30);
    await agir("mj:voyage:reglages", { sentier: true });
    assert.deepEqual(await agir("mj:voyage:avancer"), { ok: true });
    assert.equal((await agir("mj:voyage:epuiser")).ok, true);
    assert.deepEqual(await agir("mj:voyage:avancer"), { ok: true });
    assert.match((await agir("mj:voyage:avancer")).erreur ?? "", /Trois intervalles/);
    await attendre(100);
    type F = { joueurId: number; etats: string[]; psActuels: number; pvActuels: number };
    const fiche = () => [...j1.recu].reverse().find((r) => r.evenement === "fiche" && (r.donnees as F).joueurId === moi)!.donnees as F;
    assert.ok(fiche().etats.includes("epuise"), "le groupe est Épuisé");
    assert.match((await agir("mj:voyage:epuiser")).erreur ?? "", /déjà/);
    const psAvant = fiche().psActuels;
    const pvAvant = fiche().pvActuels;
    assert.deepEqual(await agir("mj:voyage:froid"), { ok: true });
    await attendre(100);
    const froid = entrees().find((x) => x.resultat.type === "voyage" && x.resultat.sorte === "froid")!.resultat as unknown as { resistent: string[]; pertes: { ps: number }[] };
    assert.equal(fiche().psActuels, Math.max(0, psAvant - (froid.pertes[0]?.ps ?? 0)));
    // Froid raté : forcer la chance ; si la nouvelle tentative réussit, PS et PV sont rendus.
    const jetFroid = j1.recu
      .filter((r) => r.evenement === "journal:entree")
      .map((r) => r.donnees as { id: number; forceDe: number | null; resultat: { voyage?: string; reussi?: boolean; demon?: boolean } })
      .find((x) => x.resultat.voyage === "froid" && x.forceDe === null)!;
    // (Sur un Démon, la chance ne se force pas.)
    if (froid.pertes.length > 0 && !jetFroid.resultat.demon) {
      assert.deepEqual(await demander(mj.socket, "jet:forcer", { id: jetFroid.id, etat: "effraye" }), { ok: true });
      await attendre(150);
      const tentative = j1.recu.map((r) => r.donnees as { forceDe?: number; resultat?: { reussi: boolean } }).find((x) => x?.forceDe === jetFroid.id)!;
      if (tentative.resultat!.reussi) assert.deepEqual([fiche().psActuels, fiche().pvActuels], [psAvant, pvAvant], "pertes du froid rendues");
      else assert.equal(fiche().psActuels, Math.max(0, psAvant - froid.pertes[0].ps));
      await demander(j1.socket, "fiche:modifier", { joueurId: moi, modification: { champ: "etat", etat: "effraye", actif: false } });
    }
    assert.deepEqual(await agir("mj:voyage:nourrir", { joueurId: moi, action: "pecher", filet: true }), { ok: true });
    await attendre(150);
    // Rations pêchées (si la pêche a réussi) : ajoutées à la fiche d'un clic, une seule fois.
    type FR = F & { rations: number };
    const jetRations = j1.recu
      .filter((r) => r.evenement === "journal:entree")
      .map((r) => r.donnees as { id: number; resultat: { type: string; total?: number; rations?: { ajoutees: boolean } } })
      .find((x) => x.resultat.rations);
    if (jetRations) {
      assert.deepEqual(await demander(j1.socket, "voyage:rations", { id: jetRations.id }), { ok: true });
      await attendre(100);
      assert.equal((fiche() as FR).rations, jetRations.resultat.total);
      assert.match((await demander<R>(j1.socket, "voyage:rations", { id: jetRations.id })).erreur ?? "", /déjà/);
    }
    // Repas : une ration retirée, une fois par jour.
    const modifierFiche = (modification: unknown) => demander(j1.socket, "fiche:modifier", { joueurId: moi, modification });
    await modifierFiche({ champ: "rations", valeur: 1 });
    assert.deepEqual(await agir("mj:voyage:suivi", { joueurId: moi, mange: false }), { ok: true });
    assert.deepEqual(await agir("mj:voyage:repas"), { ok: true });
    await attendre(100);
    assert.equal((fiche() as FR).rations, 0);
    assert.deepEqual(await agir("mj:voyage:repas"), { ok: true });
    await attendre(100);
    const repas = entrees().filter((x) => x.resultat.sorte === "repas").map((x) => x.resultat as unknown as { mangent: string[]; dejaRassasies: string[] });
    assert.deepEqual([repas[0].mangent.length, repas[1].dejaRassasies.length], [1, 1]);
    // Lumière : allumée, dé lancé à la demande.
    assert.deepEqual(await agir("mj:voyage:lumiere", { action: "ajouter", sorte: "torche", porteur: "Testeur" }), { ok: true });
    await attendre(100);
    const voyage = () => [...mj.recu].reverse().find((r) => r.evenement === "voyage")!.donnees as { lumieres: { id: string }[] };
    const torche = voyage().lumieres[0];
    assert.deepEqual(await agir("mj:voyage:lumiere", { action: "lancer", id: torche.id }), { ok: true });
    await attendre(100);
    assert.ok(entrees().some((x) => x.resultat.sorte === "lumiere"));
    // Remise en état pour les autres tests : horloge, état, PS, voyage.
    await agir("mj:voyage:lumiere", { action: "retirer", id: torche.id });
    await agir("mj:voyage:actif", { actif: false });
    for (let k = 0; k < 3; k++) await agir("mj:horloge", { action: "intervalle", sens: -1 });
    await demander(j1.socket, "fiche:modifier", { joueurId: moi, modification: { champ: "etat", etat: "epuise", actif: false } });
    await demander(j1.socket, "fiche:modifier", { joueurId: moi, modification: { champ: "ps", valeur: psAvant } });
    await demander(j1.socket, "fiche:modifier", { joueurId: moi, modification: { champ: "pv", valeur: pvAvant } });
  });
  it("cartes : import par le MJ, trésor tiré au journal puis donné à un personnage", async () => {
    const mj = await ouvrir(jetons.mj1);
    const j1 = await ouvrir(jetons.joueur1);
    await demander(j1.socket, "joueur:choisirNom", { nom: "Testeur" });
    type R = { ok: boolean; erreur?: string };
    const contenu = JSON.stringify([{ genre: "tresor", titre: "Bourse perdue", valeur: "1D6×10 PC" }]);
    assert.equal((await demander<R>(j1.socket, "mj:importerCartes", { contenu })).ok, false, "réservé au MJ");
    assert.equal((await demander<R>(mj.socket, "mj:importerCartes", { contenu })).ok, true);
    assert.equal(j1.recu.some((r) => r.evenement === "cartes"), false, "les joueurs ne reçoivent pas les cartes");
    assert.equal((await demander<R>(j1.socket, "mj:tresor:tirer", {})).ok, false);
    assert.deepEqual(await demander(mj.socket, "mj:tresor:tirer", {}), { ok: true });
    await attendre(100);
    type E = { id: number; resultat: { type: string; pieces?: { total: number }; donneA?: string } };
    const tresor = mj.recu.filter((r) => r.evenement === "journal:entree").at(-1)!.donnees as E;
    assert.equal(tresor.resultat.type, "tresor");
    const total = tresor.resultat.pieces!.total;
    assert.ok(total >= 10 && total <= 60 && total % 10 === 0);
    const joueurId = (j1.recu.filter((r) => r.evenement === "fiche").at(-1)!.donnees as { joueurId: number }).joueurId;
    const avant = (j1.recu.filter((r) => r.evenement === "fiche").at(-1)!.donnees as { bourse: { cuivre: number } }).bourse.cuivre;
    assert.deepEqual(await demander(mj.socket, "mj:tresor:donner", { id: tresor.id, joueurId }), { ok: true });
    await attendre(100);
    const apres = (j1.recu.filter((r) => r.evenement === "fiche").at(-1)!.donnees as { bourse: { cuivre: number } }).bourse.cuivre;
    assert.equal(apres, avant + total);
    assert.match((await demander<R>(mj.socket, "mj:tresor:donner", { id: tresor.id, joueurId })).erreur ?? "", /Déjà donné/);
    // Remise en état : bourse et cartes.
    await demander(mj.socket, "fiche:modifier", { joueurId, modification: { champ: "bourse", piece: "cuivre", valeur: avant } });
    await demander(mj.socket, "mj:viderCartes", {});
  });

  it("décors : posés par le MJ seul, décor caché jamais envoyé aux joueurs", async () => {
    const mj = await ouvrir(jetons.mj1);
    const j1 = await ouvrir(jetons.joueur1);
    type R = { ok: boolean; erreur?: string };
    assert.equal((await demander<R>(mj.socket, "mj:creerScene", { nom: "Gué", type: "immersive", imageId: "a".repeat(32) })).ok, true);
    await attendre(100);
    type SceneRecue = { id: string; nom: string; decors: { cases: Record<string, string>; caches: string[] } };
    const sceneMj = () => (mj.recu.filter((x) => x.evenement === "scenes").at(-1)!.donnees as SceneRecue[]).find((x) => x.nom === "Gué")!;
    const sceneId = sceneMj().id;
    assert.deepEqual(await demander(mj.socket, "mj:montrerScene", { id: sceneId }), { ok: true });
    const riviere = { sceneId, cases: [{ col: 0, lig: 0 }, { col: 1, lig: 0 }], decor: "riviere" };
    assert.equal((await demander<R>(j1.socket, "mj:decor:peindre", riviere)).ok, false);
    assert.deepEqual(await demander(mj.socket, "mj:decor:peindre", riviere), { ok: true });
    assert.deepEqual(await demander(mj.socket, "mj:decor:peindre", { sceneId, cases: [{ col: 4, lig: 4 }], decor: "mur", cache: true }), { ok: true });
    assert.equal((await demander<R>(mj.socket, "mj:decor:peindre", { ...riviere, decor: "volcan" })).ok, false);
    await attendre(100);
    assert.deepEqual(sceneMj().decors, { cases: { "0,0": "riviere", "1,0": "riviere", "4,4": "mur" }, caches: ["4,4"] });
    const vue = j1.recu.filter((x) => x.evenement === "scene").at(-1)!.donnees as SceneRecue;
    assert.deepEqual(vue.decors, { cases: { "0,0": "riviere", "1,0": "riviere" }, caches: [] });
    assert.deepEqual(await demander(mj.socket, "mj:decor:vider", { sceneId }), { ok: true });
    await attendre(100);
    assert.deepEqual(sceneMj().decors, { cases: {}, caches: [] });
  });

  it("objets de la grille : nom seul pour les joueurs, mystère, carte et coffre au journal en secret", async () => {
    const mj = await ouvrir(jetons.mj1);
    const j1 = await ouvrir(jetons.joueur1);
    await demander(j1.socket, "joueur:choisirNom", { nom: "Testeur" });
    type R = { ok: boolean; erreur?: string };
    const contenu = JSON.stringify([
      { genre: "fortune", titre: "Tabouret", icone: "🪑", texte: "Frappez avec le tabouret.\nIl inflige 2D6 points de dégâts." },
      { genre: "tresor", titre: "Bourse perdue", valeur: "1D6 PO" },
    ]);
    assert.equal((await demander<R>(mj.socket, "mj:importerCartes", { contenu })).ok, true);
    assert.equal((await demander<R>(mj.socket, "mj:creerScene", { nom: "Taverne", type: "immersive", imageId: "a".repeat(32) })).ok, true);
    await attendre(100);
    type Objet = { id: string; genre: string; titre: string; texte: string; icone: string; cache: boolean };
    type SceneRecue = { id: string; nom: string; objets: Objet[] };
    const sceneMj = () => (mj.recu.filter((x) => x.evenement === "scenes").at(-1)!.donnees as SceneRecue[]).find((x) => x.nom === "Taverne")!;
    const scene = sceneMj();
    assert.deepEqual(await demander(mj.socket, "mj:montrerScene", { id: scene.id }), { ok: true });
    await attendre(100);
    const sceneJoueur = () => j1.recu.filter((x) => x.evenement === "scene").at(-1)!.donnees as SceneRecue;

    assert.equal((await demander<R>(j1.socket, "mj:objet:poser", { sceneId: scene.id, genre: "coffre", col: 1, lig: 1 })).ok, false, "réservé au MJ");
    assert.deepEqual(await demander(mj.socket, "mj:objet:poser", { sceneId: scene.id, genre: "fortune", carteId: "1", col: 5, lig: 5 }), { ok: true });
    assert.equal((await demander<R>(mj.socket, "mj:objet:poser", { sceneId: scene.id, genre: "coffre", col: 5, lig: 5 })).ok, false, "un objet par case");
    await attendre(100);
    const tabouret = sceneMj().objets[0];
    assert.deepEqual([tabouret.titre, tabouret.icone], ["Tabouret", "🪑"]);
    assert.match(tabouret.texte, /tabouret/);
    // Le joueur ne reçoit que le nom ; en mystère, ni nom ni icône ; caché, rien.
    assert.deepEqual([sceneJoueur().objets[0].titre, sceneJoueur().objets[0].texte], ["Tabouret", ""]);
    assert.deepEqual(await demander(mj.socket, "mj:objet:mystere", { sceneId: scene.id, id: tabouret.id, mystere: true }), { ok: true });
    await attendre(100);
    assert.deepEqual([sceneJoueur().objets[0].titre, sceneJoueur().objets[0].icone], ["???", "@mystere"]);
    assert.deepEqual(await demander(mj.socket, "mj:objet:cacher", { sceneId: scene.id, id: tabouret.id, cache: true }), { ok: true });
    await attendre(100);
    assert.equal(sceneJoueur().objets.length, 0);

    // Utilisée : la carte entre au journal en secret ; le joueur n'en voit que le nom, sans dés.
    assert.deepEqual(await demander(mj.socket, "mj:objet:utiliser", { sceneId: scene.id, id: tabouret.id }), { ok: true });
    await attendre(100);
    type E = { id: number; libelle: string | null; indice?: string; resultat: { type: string; degats?: string | null; coffre?: boolean } | null };
    const derniere = (c: typeof mj) => c.recu.filter((x) => x.evenement === "journal:entree").at(-1)!.donnees as E;
    assert.equal(derniere(mj).resultat!.type, "fortune");
    assert.equal(derniere(mj).resultat!.degats, "2D6");
    assert.equal(derniere(j1).resultat, null);
    assert.equal(derniere(j1).indice, "Arme de fortune : Tabouret");
    assert.equal(sceneMj().objets.length, 0, "une arme de fortune utilisée quitte la grille");
    assert.deepEqual(await demander(mj.socket, "mj:revelerJet", { id: derniere(mj).id }), { ok: true });
    await attendre(100);
    assert.equal(derniere(j1).resultat!.type, "fortune", "révélée par le MJ");

    // Contenu choisi : carte de trésor ou texte écrit, jamais envoyé aux joueurs.
    assert.deepEqual(await demander(mj.socket, "mj:objet:poser", { sceneId: scene.id, genre: "coffre", tresorId: "2", col: 3, lig: 3 }), { ok: true });
    await attendre(100);
    type Coffre = Objet & { tresor: string | null; contenu: string };
    const coffreCarte = sceneMj().objets[0] as Coffre;
    assert.equal(coffreCarte.tresor, "2");
    assert.equal((sceneJoueur().objets[0] as Coffre).tresor, null);
    assert.equal((await demander<R>(mj.socket, "mj:objet:contenu", { sceneId: scene.id, id: coffreCarte.id, tresorId: "1", contenu: "" })).ok, false, "pas une carte de trésor");
    assert.deepEqual(await demander(mj.socket, "mj:objet:contenu", { sceneId: scene.id, id: coffreCarte.id, tresorId: null, contenu: "12 PO" }), { ok: true });
    await attendre(100);
    assert.equal((sceneJoueur().objets[0] as Coffre).contenu, "");
    assert.deepEqual(await demander(mj.socket, "mj:objet:utiliser", { sceneId: scene.id, id: coffreCarte.id }), { ok: true });
    await attendre(100);
    type T = { titre: string; ecrit?: boolean; pieces: { total: number; piece: string } | null };
    const ecrit = derniere(mj).resultat as unknown as T;
    assert.deepEqual([ecrit.ecrit, ecrit.pieces?.total, ecrit.pieces?.piece], [true, 12, "PO"]);
    assert.deepEqual(await demander(mj.socket, "mj:objet:poser", { sceneId: scene.id, genre: "coffre", tresorId: "2", col: 3, lig: 3 }), { ok: true });
    await attendre(100);
    assert.deepEqual(await demander(mj.socket, "mj:objet:utiliser", { sceneId: scene.id, id: sceneMj().objets[0].id }), { ok: true });
    await attendre(100);
    assert.equal((derniere(mj).resultat as unknown as T).titre, "Bourse perdue");

    // Coffre : ouvert à la main par le MJ, un seul trésor, en secret.
    assert.deepEqual(await demander(mj.socket, "mj:objet:poser", { sceneId: scene.id, genre: "coffre", col: 2, lig: 2 }), { ok: true });
    await attendre(100);
    const avant = mj.recu.filter((x) => x.evenement === "journal:entree").length;
    assert.deepEqual(await demander(mj.socket, "mj:objet:utiliser", { sceneId: scene.id, id: sceneMj().objets[0].id }), { ok: true });
    await attendre(100);
    assert.equal(mj.recu.filter((x) => x.evenement === "journal:entree").length, avant + 1, "un seul trésor tiré");
    assert.deepEqual([derniere(mj).resultat!.type, derniere(mj).resultat!.coffre], ["tresor", true]);
    assert.equal(derniere(j1).indice, "Le coffre s'ouvre…");
    assert.equal(sceneMj().objets.length, 0);

    // Objet libre : emoji, nom et description choisis ; les joueurs lisent la description ; pas d'action.
    assert.deepEqual(
      await demander(mj.socket, "mj:objet:poser", { sceneId: scene.id, genre: "libre", icone: " 🗿🪨", titre: "  Statue ", texte: "Une statue\nmoussue.", col: 4, lig: 4 }),
      { ok: true },
    );
    await attendre(100);
    const statue = sceneMj().objets[0];
    assert.deepEqual([statue.genre, statue.icone, statue.titre, statue.texte], ["libre", "🗿", "Statue", "Une statue\nmoussue."]);
    assert.deepEqual([sceneJoueur().objets[0].titre, sceneJoueur().objets[0].texte], ["Statue", "Une statue\nmoussue."]);
    assert.equal((await demander<R>(mj.socket, "mj:objet:utiliser", { sceneId: scene.id, id: statue.id })).ok, false, "pas d'action");
    assert.deepEqual(await demander(mj.socket, "mj:objet:modifier", { sceneId: scene.id, id: statue.id, icone: "", titre: "", texte: "Brisée." }), { ok: true });
    await attendre(100);
    assert.deepEqual([sceneMj().objets[0].icone, sceneMj().objets[0].titre, sceneMj().objets[0].texte], ["📍", "Objet", "Brisée."]);
    assert.deepEqual(await demander(mj.socket, "mj:objet:mystere", { sceneId: scene.id, id: statue.id, mystere: true }), { ok: true });
    await attendre(100);
    assert.deepEqual([sceneJoueur().objets[0].titre, sceneJoueur().objets[0].texte], ["???", ""]);
    assert.deepEqual(await demander(mj.socket, "mj:objet:retirer", { sceneId: scene.id, id: statue.id }), { ok: true });

    await demander(mj.socket, "mj:montrerScene", { id: null });
    await demander(mj.socket, "mj:viderCartes", {});
  });

  it("objets et armes : bibliothèque du MJ, armes secrètes, présenter, donner, coffre", async () => {
    const mj = await ouvrir(jetons.mj1);
    const j1 = await ouvrir(jetons.joueur1);
    await attendre(100);
    type R = { ok: boolean; id?: string; erreur?: string };
    type Fiche = { joueurId: number; inventaire: { nom: string; poids: number; description?: string }[]; minuscules: { nom: string; poids: number }[]; armes: { nom: string; description?: string }[] };
    const dernier = <T>(c: typeof mj, evenement: string) => c.recu.filter((x) => x.evenement === evenement).at(-1)!.donnees as T;
    const vide = { nom: "", categorie: "divers", description: "", poids: 1, prix: "", image: null, etiquettes: [] };

    const potion = { ...vide, nom: "Fiole trouble", categorie: "potion", description: "Rend invisible.", poids: 2, etiquettes: ["essai"] };
    assert.equal((await demander<R>(j1.socket, "mj:article:enregistrer", { id: null, article: potion })).ok, false, "réservé au MJ");
    assert.equal((await demander<R>(mj.socket, "mj:article:enregistrer", { id: null, article: { ...potion, image: "0".repeat(32) } })).ok, false, "image inconnue");
    const cree = await demander<R>(mj.socket, "mj:article:enregistrer", { id: null, article: potion });
    const clef = await demander<R>(mj.socket, "mj:article:enregistrer", { id: null, article: { ...vide, nom: "Clef rouillée", poids: 0 } });
    assert.ok(cree.ok && clef.ok);
    await attendre(100);
    assert.equal(dernier<{ id: string }[]>(mj, "articles").length, 2);
    assert.equal(j1.recu.some((x) => x.evenement === "articles"), false, "jamais envoyé aux joueurs");
    // Import : même nom = mise à jour, étiquettes gardées ; les autres sont ajoutés.
    assert.ok((await demander<R>(mj.socket, "mj:article:importer", { contenu: JSON.stringify([{ nom: "FIOLE trouble", categorie: "potion", description: "Rend invisible.", poids: 2 }, { nom: "Pelle" }]) })).ok);
    await attendre(100);
    const articles = dernier<{ id: string; nom: string; etiquettes: string[] }[]>(mj, "articles");
    assert.equal(articles.length, 3);
    assert.deepEqual(articles.find((a) => a.id === cree.id)!.etiquettes, ["essai"]);

    // Armes : l'import garde celles créées à la main ; une arme secrète n'est pas envoyée aux joueurs.
    const lame = { nom: "Lame noire", competence: "epees", degats: "2D8", portee: "2", solidite: 9, forRequise: null, mains: 1, traits: "", sansBonus: false, description: "Murmure la nuit.", groupe: "Magiques", prix: "", image: null, etiquettes: [], secrete: true };
    const arme = await demander<R>(mj.socket, "mj:arme:enregistrer", { id: null, arme: lame });
    assert.ok(arme.ok, arme.erreur);
    assert.equal((await demander<R>(mj.socket, "mj:arme:enregistrer", { id: null, arme: { ...lame, nom: "LAME NOIRE" } })).ok, false, "nom déjà pris");
    assert.ok((await demander<R>(mj.socket, "mj:importerArmes", { contenu: JSON.stringify([{ nom: "Gourdin", competence: "marteaux", degats: "1D8" }]) })).ok);
    await attendre(100);
    const noms = (c: typeof mj) => dernier<{ nom: string }[]>(c, "armes").map((a) => a.nom);
    assert.deepEqual([noms(mj).includes("Lame noire"), noms(mj).includes("Gourdin")], [true, true]);
    assert.deepEqual([noms(j1).includes("Lame noire"), noms(j1).includes("Gourdin")], [false, true]);
    const j2 = await ouvrir(jetons.joueur1);
    await attendre(100);
    assert.equal(noms(j2).includes("Lame noire"), false, "ni à l'arrivée d'un joueur");

    // Présenter : l'effet n'est envoyé que si le MJ le demande.
    type P = { nom: string; objet?: boolean; phrase: string | null; texte?: string | null };
    assert.ok((await demander<R>(mj.socket, "mj:article:presenter", { genre: "article", id: cree.id, phrase: "Elle bout.", effet: false, destinataires: null })).ok);
    await attendre(100);
    assert.deepEqual([dernier<P>(j1, "presentation").nom, dernier<P>(j1, "presentation").phrase, dernier<P>(j1, "presentation").texte], ["FIOLE trouble", "Elle bout.", null]);
    assert.ok((await demander<R>(mj.socket, "mj:article:presenter", { genre: "arme", id: arme.id, phrase: "", effet: true, destinataires: null })).ok);
    await attendre(100);
    assert.match(dernier<P>(j1, "presentation").texte!, /2D8[^]*Murmure/);

    // Donner : inventaire, objets minuscules, armes.
    const joueurId = dernier<Fiche[]>(mj, "fiches")[0].joueurId;
    assert.equal((await demander<R>(j1.socket, "mj:article:donner", { genre: "article", id: cree.id, joueurId })).ok, false);
    for (const ref of [{ genre: "article", id: cree.id }, { genre: "article", id: clef.id }, { genre: "arme", id: arme.id }]) {
      assert.deepEqual(await demander(mj.socket, "mj:article:donner", { ...ref, joueurId }), { ok: true });
    }
    await attendre(100);
    const fiche = dernier<Fiche>(mj, "fiche");
    assert.deepEqual([fiche.inventaire.at(-1)!.nom, fiche.inventaire.at(-1)!.poids, fiche.inventaire.at(-1)!.description], ["FIOLE trouble", 2, "Rend invisible."]);
    assert.deepEqual([fiche.minuscules.at(-1)!.nom, fiche.minuscules.at(-1)!.poids], ["Clef rouillée", 0]);
    assert.deepEqual([fiche.armes.at(-1)!.nom, fiche.armes.at(-1)!.description], ["Lame noire", "Murmure la nuit."]);

    // Coffre : l'arme de la bibliothèque entre au journal en secret, puis va à la fiche ; un objet supprimé est signalé.
    type S = { id: string; nom: string; objets: { id: string; tresor: string | null }[] };
    const scene = () => dernier<S[]>(mj, "scenes").find((x) => x.nom === "Taverne")!;
    assert.equal((await demander<R>(mj.socket, "mj:objet:poser", { sceneId: scene().id, genre: "coffre", tresorId: "article:inconnu", col: 1, lig: 1 })).ok, false);
    assert.ok((await demander<R>(mj.socket, "mj:objet:poser", { sceneId: scene().id, genre: "coffre", tresorId: `article:${clef.id}`, col: 1, lig: 1 })).ok);
    assert.ok((await demander<R>(mj.socket, "mj:objet:poser", { sceneId: scene().id, genre: "coffre", tresorId: `arme:${arme.id}`, col: 2, lig: 1 })).ok);
    assert.ok((await demander<R>(mj.socket, "mj:article:supprimer", { id: clef.id })).ok);
    await attendre(100);
    const [perdu, plein] = scene().objets;
    assert.match((await demander<R>(mj.socket, "mj:objet:utiliser", { sceneId: scene().id, id: perdu.id })).erreur!, /plus dans la bibliothèque/);
    assert.deepEqual(await demander(mj.socket, "mj:objet:utiliser", { sceneId: scene().id, id: plein.id }), { ok: true });
    await attendre(100);
    const entree = dernier<{ id: number; resultat: { titre: string } | null }>(mj, "journal:entree");
    assert.equal(entree.resultat!.titre, "Lame noire");
    assert.equal(dernier<{ resultat: unknown }>(j1, "journal:entree").resultat, null, "en secret");
    assert.deepEqual(await demander(mj.socket, "mj:tresor:donner", { id: entree.id, joueurId }), { ok: true });
    await attendre(100);
    assert.equal(dernier<Fiche>(mj, "fiche").armes.filter((a) => a.nom === "Lame noire").length, 2);

    await demander(mj.socket, "mj:objet:retirer", { sceneId: scene().id, id: perdu.id });
    assert.ok((await demander<R>(mj.socket, "mj:arme:supprimer", { id: arme.id })).ok);
    await demander(mj.socket, "mj:viderArmes", {});
  });

  it("journal : le MJ supprime une carte, avec la réponse qui s'y oppose", async () => {
    const mj = await ouvrir(jetons.mj1);
    const j1 = await ouvrir(jetons.joueur1);
    await demander(j1.socket, "joueur:choisirNom", { nom: "Testeur" });
    type E = { id: number; libelle: string; opposeA: number | null };
    const entrees = () => j1.recu.filter((r) => r.evenement === "journal:entree").map((r) => r.donnees as E);
    await demander(j1.socket, "jet:competence", { libelle: "Carte à supprimer", valeur: 10, faveurs: 0, fleaux: 0, secret: false });
    await attendre(100);
    const jet = entrees().find((e) => e.libelle === "Carte à supprimer")!;
    await demander(mj.socket, "jet:competence", { libelle: "Réponse", valeur: 10, faveurs: 0, fleaux: 0, secret: false, opposeA: jet.id });
    await attendre(100);
    const reponse = entrees().find((e) => e.libelle === "Réponse")!;
    assert.equal(reponse.opposeA, jet.id);
    type R = { ok: boolean; erreur?: string };
    assert.equal((await demander<R>(j1.socket, "mj:journal:supprimer", { id: jet.id })).ok, false, "réservé au MJ");
    assert.deepEqual(await demander(mj.socket, "mj:journal:supprimer", { id: jet.id }), { ok: true });
    await attendre(100);
    const retires = j1.recu.find((r) => r.evenement === "journal:retirer")!.donnees as number[];
    assert.deepEqual(retires.sort(), [jet.id, reponse.id].sort());
    assert.match((await demander<R>(mj.socket, "mj:journal:supprimer", { id: jet.id })).erreur ?? "", /n'existe plus/);
  });
  it("onglets cachés : leur contenu n'est pas envoyé aux autres joueurs, ni en direct ni à l'arrivée", async () => {
    const mj = await ouvrir(jetons.mj1);
    const j1 = await ouvrir(jetons.joueur1);
    const moi = (j1.recu.find((r) => r.evenement === "bienvenue")!.donnees as { moi: { id: number } }).moi.id;
    await demander(j1.socket, "joueur:choisirNom", { nom: "Testeur" });
    await demander(mj.socket, "mj:creerInvitation", { etiquette: "curieux" });
    await attendre(100);
    const invitation = (mj.recu.findLast((x) => x.evenement === "invitations")!.donnees as Invitation[]).find((i) => i.etiquette === "curieux")!;
    const jeton = invitation.lien.split("/").at(-1)!;
    const j2 = await ouvrir(jeton);
    type F = { joueurId: number; nomPersonnage: string; textes: { notes: string }; ongletsCaches: string[] };
    type R = { ok: boolean };
    const vue = (qui: typeof j1) => qui.recu.findLast((r) => r.evenement === "fiche" && (r.donnees as F).joueurId === moi)!.donnees as F;
    const modifier = (socket: Socket, modification: unknown) => demander<R>(socket, "fiche:modifier", { joueurId: moi, modification });
    await modifier(j1.socket, { champ: "texte", id: "notes", valeur: "Mon secret" });
    await attendre(100);
    assert.equal(vue(j2).textes.notes, "Mon secret", "visible de tous par défaut");
    assert.equal((await modifier(j2.socket, { champ: "ongletCache", onglet: "notes", actif: true })).ok, false, "pas la fiche d'un autre");
    assert.equal((await modifier(j1.socket, { champ: "ongletCache", onglet: "notes", actif: true })).ok, true);
    await modifier(j1.socket, { champ: "texte", id: "notes", valeur: "Autre secret" });
    await attendre(100);
    assert.equal(vue(j2).textes.notes, "");
    assert.deepEqual(vue(j2).ongletsCaches, ["notes"]);
    assert.equal(vue(j1).textes.notes, "Autre secret");
    assert.equal(vue(mj).textes.notes, "Autre secret");
    // À l'arrivée (ou après un rechargement).
    const arrivee = async (j: string) => {
      const x = await ouvrir(j);
      await attendre(100);
      return (x.recu.find((r) => r.evenement === "fiches")!.donnees as F[]).find((f) => f.joueurId === moi)!;
    };
    assert.equal((await arrivee(jeton)).textes.notes, "");
    assert.equal((await arrivee(jetons.joueur1)).textes.notes, "Autre secret");
    assert.equal((await arrivee(jetons.mj1)).textes.notes, "Autre secret");
    assert.ok(!JSON.stringify(j2.recu).includes("Autre secret"), "rien n'a fuité");
    // Le MJ peut le montrer de nouveau.
    assert.equal((await modifier(mj.socket, { champ: "ongletCache", onglet: "notes", actif: false })).ok, true);
    await attendre(100);
    assert.equal(vue(j2).textes.notes, "Autre secret");
    await modifier(j1.socket, { champ: "texte", id: "notes", valeur: "" });
    await demander(mj.socket, "mj:supprimerInvitation", { id: invitation.id });
  });
  it("sorts : liste importée par le MJ, sort ajouté à la fiche, lancé avec ses PV", async () => {
    const mj = await ouvrir(jetons.mj1);
    const j1 = await ouvrir(jetons.joueur1);
    const moi = (j1.recu.find((r) => r.evenement === "bienvenue")!.donnees as { moi: { id: number } }).moi.id;
    await demander(j1.socket, "joueur:choisirNom", { nom: "Testeur" });
    const soin = { nom: "Soin", ecole: "animisme", rang: 1, puissance: true, effet: "soins", formule: "2D6", parNiveau: "1D6" };
    const contenu = JSON.stringify([soin, { nom: "Lueur", ecole: "universel", rang: 0 }]);
    assert.equal((await demander<{ ok: boolean }>(j1.socket, "mj:importerSorts", { contenu })).ok, false, "seul le MJ importe");
    assert.equal((await demander<{ ok: boolean }>(mj.socket, "mj:importerSorts", { contenu })).ok, true);
    await attendre(100);
    const liste = [...j1.recu].reverse().find((r) => r.evenement === "sorts")!.donnees as { nom: string }[];
    assert.deepEqual(liste.map((x) => x.nom), ["Soin", "Lueur"], "les joueurs reçoivent la liste");
    const modifier = (modification: unknown) => demander<{ ok: boolean; erreur?: string }>(j1.socket, "fiche:modifier", { joueurId: moi, modification });
    await modifier({ champ: "ajouterEcole", nom: "Animisme", niveau: 15 });
    assert.equal((await modifier({ champ: "ajouterSort", sort: liste[0] })).ok, true);
    assert.equal((await modifier({ champ: "ajouterSort", sort: liste[1] })).ok, true);
    await attendre(100);
    type F = { joueurId: number; pvActuels: number; sorts: { id: string; nom: string }[] };
    const fiche = () => [...j1.recu].reverse().find((r) => r.evenement === "fiche" && (r.donnees as F).joueurId === moi)!.donnees as F;
    const avant = fiche().pvActuels;
    const sort = fiche().sorts.find((x) => x.nom === "Soin")!;
    const r = await demander<{ ok: boolean; erreur?: string }>(j1.socket, "jet:sort", { joueurId: moi, sortId: sort.id, niveau: 2, faveurs: 0, fleaux: 0, secret: false });
    assert.equal(r.ok, true, r.erreur);
    await attendre(100);
    assert.equal(fiche().pvActuels, avant - 4, "2 PV par niveau de puissance");
    const tour = fiche().sorts.find((x) => x.nom === "Lueur")!;
    assert.equal((await demander<{ ok: boolean }>(j1.socket, "jet:sort", { joueurId: moi, sortId: tour.id, faveurs: 0, fleaux: 0, secret: false })).ok, true);
    await attendre(100);
    assert.equal(fiche().pvActuels, avant - 5, "un tour coûte 1 PV");
    await demander(mj.socket, "mj:viderSorts", {});
  });

  it("plusieurs personnages par joueur : créer, jouer, cacher, lancer, dupliquer, supprimer", async () => {
    type P = import("../shared/personnages.ts").PersonnageJoueur;
    type E = import("../shared/jets.ts").EntreeJournal;
    type Rep = { ok: boolean; id?: string; erreur?: string };
    const mj = await ouvrir(jetons.mj1);
    const joueur = await ouvrir(jetons.joueur1);
    const { liens } = await (async () => {
      const r = await demander<Rep>(mj.socket, "mj:creerInvitation", { etiquette: "témoin" });
      assert.equal(r.ok, true);
      await attendre(80);
      const inv = mj.recu.filter((x) => x.evenement === "invitations").at(-1)!.donnees as Invitation[];
      return { liens: inv };
    })();
    const jetonAutre = liens.find((x) => x.etiquette === "témoin")!.lien.split("/").at(-1)!;
    const autre = await ouvrir(jetonAutre);
    await demander(joueur.socket, "joueur:choisirNom", { nom: "Camille" });
    await demander(autre.socket, "joueur:choisirNom", { nom: "Témoin" });
    const liste = async (c: { recu: { evenement: string; donnees: unknown }[] }) => {
      await attendre(80);
      return c.recu.filter((x) => x.evenement === "personnages").at(-1)!.donnees as P[];
    };
    const premier = (await liste(joueur)).find((p) => p.joueur === "Camille")!;
    assert.equal(premier.actif, true);

    // Créé caché : son joueur et le MJ le voient, pas l'autre joueur.
    const cree = await demander<Rep>(joueur.socket, "personnage:creer", { nom: "Seconde" });
    assert.equal(cree.ok, true);
    const id = Number(cree.id);
    assert.equal((await liste(joueur)).find((p) => p.id === id)?.cache, true);
    assert.ok((await liste(mj)).some((p) => p.id === id));
    assert.ok(!(await liste(autre)).some((p) => p.id === id));
    assert.ok(!autre.recu.some((x) => JSON.stringify(x.donnees ?? null).includes("Seconde")));

    // Un autre joueur n'y touche pas.
    for (const [evt, d] of [["personnage:jouer", { id }], ["personnage:montrer", { id, visible: true }], ["personnage:supprimer", { id }]] as const) {
      assert.equal((await demander<Rep>(autre.socket, evt, d)).ok, false);
    }

    // Joué : actif et visible, le premier reste visible ; sa fiche arrive chez les autres.
    assert.equal((await demander<Rep>(joueur.socket, "personnage:jouer", { id })).ok, true);
    const apres = await liste(autre);
    assert.deepEqual(apres.filter((p) => p.joueur === "Camille").map((p) => [p.id, p.actif, p.cache]), [[premier.id, false, false], [id, true, false]]);
    assert.ok(autre.recu.some((x) => x.evenement === "fiche" && (x.donnees as { joueurId: number }).joueurId === id));

    // « Lancer les dés » lance pour l'actif, la fiche pour le sien ; personne d'autre ne lance depuis elle.
    const dernier = async () => {
      await attendre(80);
      return autre.recu.filter((x) => x.evenement === "journal:entree").at(-1)!.donnees as E;
    };
    assert.equal((await demander<Rep>(joueur.socket, "jet:libre", { libelle: "", formule: "1D6", secret: false, pourId: null })).ok, true);
    assert.deepEqual([(await dernier()).pourId, (await dernier()).pourNom], [id, "Seconde"]);
    assert.equal((await demander<Rep>(joueur.socket, "repos:prendre", { joueurId: premier.id, sorte: "round" })).ok, true);
    assert.equal((await dernier()).pourId, null);
    assert.equal((await demander<Rep>(autre.socket, "repos:prendre", { joueurId: id, sorte: "round" })).ok, false);

    // Caché : la fiche se retire chez tous, le premier redevient l'actif.
    assert.equal((await demander<Rep>(joueur.socket, "personnage:montrer", { id, visible: false })).ok, true);
    assert.ok(!(await liste(autre)).some((p) => p.id === id));
    assert.ok(autre.recu.some((x) => x.evenement === "fiche:supprimee" && x.donnees === id));
    assert.equal((await liste(joueur)).find((p) => p.id === premier.id)?.actif, true);

    // Dupliqué vers l'autre partie, avec le lien du joueur dans cette partie ; copie cachée et indépendante.
    const joueur2 = await ouvrir(jetons.joueur2);
    await demander(joueur2.socket, "joueur:choisirNom", { nom: "Camille B" });
    const destinations = await demander<{ cle: string }[]>(joueur.socket, "personnage:destinations", { jetons: [jetons.joueur1, jetons.joueur2, jetons.mj2, "faux"] });
    assert.deepEqual(destinations.map((x) => x.cle), [jetons.joueur2]);
    assert.equal((await demander<Rep>(joueur.socket, "personnage:dupliquer", { id, vers: jetons.mj2 })).ok, false);
    assert.equal((await demander<Rep>(joueur.socket, "personnage:dupliquer", { id, vers: jetons.joueur2 })).ok, true);
    const copie = (await liste(joueur2)).find((p) => p.nom === "Seconde")!;
    assert.equal(copie.cache, true);
    assert.notEqual(copie.id, id);

    // Supprimé ; jamais le premier. La copie reste, et personne ne se connecte « comme » un personnage de plus.
    assert.equal((await demander<Rep>(joueur.socket, "personnage:supprimer", { id: premier.id })).ok, false);
    assert.equal((await demander<Rep>(joueur.socket, "personnage:supprimer", { id })).ok, true);
    assert.ok(!(await liste(mj)).some((p) => p.id === id));
    assert.ok((await liste(joueur2)).some((p) => p.id === copie.id));
    const invitations = mj.recu.filter((x) => x.evenement === "invitations").at(-1)!.donnees as Invitation[];
    assert.ok(!invitations.some((x) => x.nom === "Seconde"));
  });
});
