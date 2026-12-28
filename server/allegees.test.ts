// Versions allégées des images : npm run tester

import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import sharp from "sharp";

const dossier = mkdtempSync(join(tmpdir(), "brumeland-allegees-"));
process.env.BRUMELAND_BASE = join(dossier, "brumeland.db");
const { dimensionsImage, oublierAllegees, versionAllegee } = await import("./allegees.ts");
after(() => rmSync(dossier, { recursive: true, force: true }));

const medias = join(dossier, "medias");
mkdirSync(medias);
const bruit = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: "#446644", noise: { type: "gaussian", mean: 120, sigma: 40 } } });

test("une grande image est réduite, l'original reste intact", async () => {
  const id = "a".repeat(32);
  const origine = await bruit(3000, 1500).jpeg({ quality: 95 }).toBuffer();
  writeFileSync(join(medias, `${id}.jpg`), origine);
  const [un, deux] = await Promise.all([versionAllegee(id, `${id}.jpg`, "ecran"), versionAllegee(id, `${id}.jpg`, "ecran")]);
  assert.ok(un);
  assert.equal(un, deux);
  const infos = await sharp(un).metadata();
  assert.deepEqual([infos.format, infos.width, infos.height], ["webp", 2560, 1280]);
  assert.deepEqual(readFileSync(join(medias, `${id}.jpg`)), origine);
  assert.deepEqual(await dimensionsImage(`${id}.jpg`), { largeur: 3000, hauteur: 1500 });
  // Image supprimée : ses versions partent aussi.
  oublierAllegees(`${id}.jpg`);
  assert.ok(!existsSync(un));
  assert.deepEqual(readdirSync(join(dossier, "allegees")), []);
});

test("une photo tournée garde les dimensions vues par le navigateur", async () => {
  const id = "b".repeat(32);
  await bruit(600, 300).withMetadata({ orientation: 6 }).jpeg({ quality: 100 }).toFile(join(medias, `${id}.jpg`));
  assert.deepEqual(await dimensionsImage(`${id}.jpg`), { largeur: 300, hauteur: 600 });
  const chemin = await versionAllegee(id, `${id}.jpg`, "vignette");
  const infos = await sharp(chemin!).metadata();
  assert.deepEqual([infos.width, infos.height], [240, 480]);
});

test("image légère, animée ou illisible : l'original est gardé", async () => {
  await bruit(200, 100).png().toFile(join(medias, "petite.png"));
  assert.equal(await versionAllegee("petite", "petite.png", "ecran"), null);
  const images = await Promise.all([1, 2].map(() => bruit(900, 900).png().toBuffer()));
  await sharp(images, { join: { animated: true } }).gif().toFile(join(medias, "animee.gif"));
  assert.equal((await sharp(join(medias, "animee.gif")).metadata()).pages, 2);
  assert.equal(await versionAllegee("animee", "animee.gif", "vignette"), null);
  writeFileSync(join(medias, "cassee.png"), "rien");
  assert.equal(await versionAllegee("cassee", "cassee.png", "ecran"), null);
  assert.equal(await dimensionsImage("cassee.png"), null);
});
