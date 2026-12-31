// Journal partagé des jets de dés, du plus récent au plus ancien.

import { estASoi } from "../../shared/personnages.ts";
import { effetArme } from "../../shared/articles.ts";
import { illustrationTresor } from "../../shared/icones.ts";
import { IllustrationJeu } from "./iconesObjets.tsx";
import { estPiege, gainTresor, type DonTresor, type ResultatTresor } from "../../shared/cartes.ts";
import { momentDe, plageIntervalle, texteHeure, type Meteo } from "../../shared/horloge.ts";
import { CielPixels } from "./Horloge.tsx";
import { Chevron } from "./Chevron.tsx";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { BoutonConfirmer } from "./BoutonConfirmer.tsx";
import {
  dernierEssai,
  jetsLies,
  ETATS,
  nomEtat,
  joueurConcerne,
  oppositionPermetDeForcer,
  peutForcerPar,
  peutLancerDegatsPar,
  AIDE_CONTRE_ATTAQUE,
  formuleDegats,
  resoudreOpposition,
  trouverOpposant,
  type EntreeJournal,
  type IdEtat,
  type ResultatCompetence,
  type SortDuJet,
  type ResultatLibre,
} from "../../shared/jets.ts";
import type { Reponse } from "../../shared/messages.ts";
import { infosTable, tableProposee, type ResultatTable } from "../../shared/tables.ts";
import { socket } from "./connexion.ts";
import { useNomsDestinataires } from "./Destinataires.tsx";
import { choisirCibleOpposition, montrerPresentation, useEtat } from "./etat.ts";
import { MedaillonPnj } from "./GestionPnj.tsx";
import { emojiArticle, ImageArticle } from "./ImageArticle.tsx";
import type { ResultatPresentation } from "../../shared/jets.ts";
import { sansMarkdown } from "../../shared/presentations.ts";
import { urlImage } from "../../shared/scenes.ts";
import { AIDE_REPOUSSER, choixCritiques, CRITIQUES, effetManoeuvre, issueManoeuvre, manoeuvre, peutRepousser, texteEffet, type ChoixCritique } from "../../shared/manoeuvres.ts";
import type { GainRepos as Gain, ResultatRepos } from "../../shared/repos.ts";
import { rappelAffaibli } from "../../shared/affaibli.ts";
import { ACTIONS_VOYAGE, type ResultatVoyage } from "../../shared/voyage.ts";
import { estFeminin } from "../../shared/fiche.ts";
import { nomAuteur, nomCampAffiche, nomPour, useMiens } from "./noms.ts";

function heure(iso: string): string {
  return new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

function pluriel(n: number, mot: string): string {
  return `${n} ${mot}${n > 1 ? "x" : ""}`;
}

/** Verdict d'un jet de compétence. Un Dragon est une réussite, un Démon un échec (barre verte ou rouge). */
function verdictCompetence(r: ResultatCompetence): { texte: string; classe: string; barre: "reussite" | "echec" } {
  if (r.dragon) return { texte: "Dragon !", classe: "dragon", barre: "reussite" };
  if (r.demon) return { texte: "Démon !", classe: "demon", barre: "echec" };
  return r.reussi ? { texte: "Réussite", classe: "reussite", barre: "reussite" } : { texte: "Échec", classe: "echec", barre: "echec" };
}

/** Rappel du Dragon d'un sort : trois effets, un seul au choix. */
const AIDE_DRAGON_SORT =
  "Dragon sur un sort, un effet au choix : effet doublé (dégâts, soins ou portée), sort gratuit (les PV sont rendus), ou lancer aussitôt un autre sort avec un fléau.";

/** Sous un sort : PV dépensés, niveau, grimoire, armure métallique, Dragon et Démon. */
function NoteSort({ sort, dragon, demon }: { sort: SortDuJet; dragon: boolean; demon: boolean }) {
  const morceaux = [`−${sort.pv} PV`];
  if (sort.choixDragon === "pv") morceaux[0] = `${sort.pv} PV rendus (Dragon)`;
  if (sort.grimoire) morceaux.push("non préparé : depuis le grimoire, temps d'incantation doublé");
  return (
    <>
      <p className="discret note-jet">{morceaux.join(" · ")}</p>
      {sort.metal && <p className="note-jet attention">⚠️ Armure métallique portée : le métal empêche la magie.</p>}
      {dragon && !sort.choixDragon && <p className="discret note-jet" title={AIDE_DRAGON_SORT}>Dragon : effet doublé, sort gratuit, ou un autre sort aussitôt (avec un fléau).</p>}
      {demon && <p className="discret note-jet">Démon : pas de chance forcée, incident magique.</p>}
    </>
  );
}

/** Dés d'un jet de compétence (le dé écarté barré) et ce qui a joué : valeur, faveurs, fléaux. */
function DesCompetence({ r }: { r: ResultatCompetence }) {
  const net = r.faveurs - r.fleaux;
  return (
    <div className="detail-jet">
      <span className="des">
        {r.des.map((de, i) => (
          <span
            key={i}
            className={i === r.indexGarde ? "de garde" : "de ecarte"}
            title={i === r.indexGarde ? "dé retenu" : "dé écarté"}
          >
            {de}
          </span>
        ))}
      </span>
      <span className="discret">
        sous {r.valeur}
        {r.faveurs > 0 && <> · {r.faveurs} faveur{r.faveurs > 1 ? "s" : ""}</>}
        {r.fleaux > 0 && <> · {pluriel(r.fleaux, "fléau")}</>}
        {r.fleauEtat && <> (dont 1 dû à l'état {ETATS.find((e) => e.id === r.fleauEtat)?.nom})</>}
        {r.fleauxEquipement && r.fleauxEquipement.length > 0 && <> (dont {r.fleauxEquipement.length} dû{r.fleauxEquipement.length > 1 ? "s" : ""} à : {r.fleauxEquipement.join(", ")})</>}
        {r.faveurs > 0 && r.fleaux > 0 && net === 0 && <> (s'annulent)</>}
      </span>
    </div>
  );
}

/** Formule écrite avec le nombre de dés (« 1D8+1D4 »), même pour les jets enregistrés avant. */
function formuleAffichee(r: ResultatLibre): string {
  return r.termes
    .map((t, i) => {
      const signe = t.signe < 0 ? "-" : i > 0 ? "+" : "";
      return signe + (t.nombre === 0 ? String(t.fixe) : `${t.nombre}D${t.faces}`);
    })
    .join("");
}

/** Tirage sur une table aléatoire : le dé et le titre de la ligne tirée (l'effet est dessous). */
function DesTable({ r }: { r: ResultatTable }) {
  return (
    <div className="detail-jet">
      {!r.choisie && (
        <span className="des">
          <span className="de garde" title={`D${r.faces}`}>
            {r.de}
          </span>
        </span>
      )}
      <span className="discret">
        {r.cle === null ? "🐾" : "📜"}
        {!r.choisie && ` D${r.faces}`}
      </span>
      {r.titre && <strong className="titre-table">{r.titre}</strong>}
      {r.repetee && (
        <span className="discret petit" title="Un monstre ne fait jamais deux fois de suite la même attaque : on prend la suivante">
          (même attaque que la précédente : la suivante)
        </span>
      )}
    </div>
  );
}

/** Trésor tiré au hasard : la carte, ses dés (pièces ou sous-table) et ce qu'on obtient, avec l'illustration du jeu si elle est déposée. */
function DesTresor({ r }: { r: ResultatTresor }) {
  return (
    <div className="tresor-illustre">
      {r.don ? (
        <ImageArticle image={(r.don.genre === "arme" ? r.don.arme : r.don.article).image} defaut={r.don.genre === "arme" ? "⚔️" : emojiArticle(r.don.article)} classe="vignette-article" />
      ) : (
        <IllustrationJeu cle={illustrationTresor(r)} />
      )}
      <div className="detail-jet">
        <span className="des">
          {r.pieces?.des.map((d, i) => (
            <span key={i} className="de garde" title={`D${r.pieces!.faces}`}>
              {d}
            </span>
          ))}
          {r.sousTable && (
            <span className="de garde" title={`D${r.sousTable.faces}`}>
              {r.sousTable.de}
            </span>
          )}
        </span>
        <span className="discret">
          {r.don ? "" : "💰 "}
          {r.titre}
        </span>
        {r.sousTable && <strong className="titre-table">{r.sousTable.ligne}</strong>}
        {r.pieces && r.pieces.fois > 1 && <span className="discret petit">× {r.pieces.fois}</span>}
      </div>
    </div>
  );
}

/** Description d'un objet, chiffres et effet d'une arme, trouvés dans un coffre. */
const effetDon = (d: DonTresor) => (d.genre === "arme" ? effetArme(d.arme) : d.article.description);

/** MJ : donner un trésor à un personnage (bourse ou inventaire), une seule fois. */
function DonnerTresor({ id, r, repondre }: { id: number; r: ResultatTresor; repondre: (rep: Reponse) => void }) {
  const fiches = useEtat("fiches") ?? [];
  const [joueurId, setJoueurId] = useState<number | "">("");
  if (r.donneA) return <p className="discret petit note-jet">Donné à {r.donneA}.</p>;
  if (estPiege(r) || fiches.length === 0) return null;
  const gain = gainTresor(r);
  return (
    <div className="donner-tresor">
      <select value={joueurId} onChange={(e) => setJoueurId(e.target.value === "" ? "" : Number(e.target.value))} aria-label="Personnage qui reçoit le trésor">
        <option value="">Donner à…</option>
        {fiches.map((f) => (
          <option key={f.joueurId} value={f.joueurId}>
            {f.nomPersonnage || "Personnage sans nom"}
          </option>
        ))}
      </select>
      <button
        type="button"
        className="secondaire"
        disabled={joueurId === ""}
        title={gain.pieces ? `Ajoute ${gain.pieces.montant} ${gain.pieces.piece} à sa bourse` : `Ajoute « ${gain.objet} » à ${r.don?.genre === "arme" ? "ses armes" : "son inventaire"}`}
        onClick={() => joueurId !== "" && socket.emit("mj:tresor:donner", { id, joueurId }, repondre)}
      >
        {gain.pieces ? "💰 Bourse" : r.don?.genre === "arme" ? "⚔️ Armes" : "🎒 Inventaire"}
      </button>
    </div>
  );
}

/** Au-delà de cette longueur, l'effet peut se réduire à ses deux premières lignes. */
const EFFET_LONG = 140;

/** Effet tiré sur une table : sur toute la largeur de la carte, en texte normal ; réductible s'il est long. */
function EffetTable({ texte }: { texte: string }) {
  const [reduit, setReduit] = useState(false);
  const long = texte.length > EFFET_LONG;
  return (
    <div className="effet-table">
      <p className={reduit ? "texte-table-tiree reduit" : "texte-table-tiree"}>{texte}</p>
      {long && (
        <button type="button" className="lien" aria-expanded={!reduit} onClick={() => setReduit((x) => !x)}>
          <Chevron petit ouvert={!reduit} /> {reduit ? "Lire tout" : "Réduire"}
        </button>
      )}
    </div>
  );
}

/** Un lancer d'une formule : chaque dé et chaque valeur fixe. */
function TermesLibre({ termes }: { termes: ResultatLibre["termes"] }) {
  return termes.map((t, i) => (
    <span key={i} className="terme">
      {(i > 0 || t.signe < 0) && <span className="signe">{t.signe < 0 ? "−" : "+"}</span>}
      {t.nombre === 0 ? (
        <span className="fixe">{t.fixe}</span>
      ) : (
        t.des.map((de, j) => (
          <span key={j} className="de" title={`1D${t.faces}`}>
            {de}
          </span>
        ))
      )}
    </span>
  ));
}

/** Dés d'un jet libre (formule, puis chaque dé). Le total s'affiche à droite de la carte. */
function DesLibre({ r }: { r: ResultatLibre }) {
  const bonus = [
    r.faveurs ? `${r.faveurs} faveur${r.faveurs > 1 ? "s" : ""}` : null,
    r.fleaux ? `${r.fleaux} fléau${r.fleaux > 1 ? "x" : ""}` : null,
  ].filter(Boolean);
  return (
    <>
      <div className="detail-jet">
        <span className="discret">{[formuleAffichee(r), ...bonus].join(" · ")}</span>
        <span className="des">
          <TermesLibre termes={r.termes} />
        </span>
      </div>
      {r.avantMoitie !== undefined && <p className="discret petit note-jet">Moitié de {r.avantMoitie}</p>}
      {r.ecartes && r.ecartes.length > 0 && (
        <p className="discret petit note-jet">
          {r.ecartes.length > 1 ? "Totaux écartés" : "Total écarté"} : <s>{r.ecartes.map((e) => e.total).join(", ")}</s>
        </p>
      )}
    </>
  );
}

/** Les deux jets d'origine d'une opposition à laquelle ce jet appartient, s'il y en a une. */
function paireOpposition(
  entree: EntreeJournal,
  journal: EntreeJournal[],
): { actif: EntreeJournal; opposant: EntreeJournal } | null {
  const racineId = entree.forceDe ?? entree.id;
  const racine = journal.find((e) => e.id === racineId) ?? entree;
  const actif =
    racine.opposeA !== null ? journal.find((e) => e.id === racine.opposeA) : racine;
  const opposant = racine.opposeA !== null ? racine : trouverOpposant(racine.id, journal);
  return actif && opposant ? { actif, opposant } : null;
}

function majuscule(texte: string): string {
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}

/** Résultat d'une opposition, affiché sous le jet le plus récent des deux camps. */
function ResultatOpposition(props: {
  entree: EntreeJournal;
  paire: { actif: EntreeJournal; opposant: EntreeJournal };
  journal: EntreeJournal[];
  estMj: boolean;
}) {
  const { entree, paire, journal, estMj } = props;
  const fiches = useEtat("fiches");
  const [erreur, setErreur] = useState<string | null>(null);
  const essaiA = dernierEssai(paire.actif.id, journal);
  const essaiO = dernierEssai(paire.opposant.id, journal);
  if (!essaiA || !essaiO) return null;
  if (entree.id !== Math.max(essaiA.id, essaiO.id)) return null;

  const rA = essaiA.resultat;
  const rO = essaiO.resultat;
  if (rA === null || rO === null) {
    return <p className="issue-opposition discret">Résultat de l'opposition gardé secret par le MJ.</p>;
  }
  if (rA.type !== "competence" || rO.type !== "competence") return null;

  const ouverte = paire.opposant.ouverte;
  const issue = resoudreOpposition(rA, rO, ouverte);
  const a = nomCampAffiche(paire.actif, fiches);
  const o = nomCampAffiche(paire.opposant, fiches);
  let texte: string;
  if (ouverte) {
    texte =
      issue === "egalite"
        ? "Égalité : relancez (chacun peut forcer la chance)."
        : `${majuscule(issue === "actif" ? a : o)} l'emporte.`;
  } else {
    // Attaque spéciale (renverser, désarmer, agripper) : ce qui arrive, à appliquer par le MJ.
    const speciale = rA.arme?.manoeuvre ? issueManoeuvre(rA.arme.manoeuvre, issue === "actif", majuscule(a), o) : null;
    texte = speciale ?? (issue === "actif" ? `${majuscule(a)} réussit face à ${o}.` : `${majuscule(a)} échoue face à ${o}.`);
  }
  // Renverser, agripper : le MJ pose l'effet sur les pions d'un clic (une fois).
  const effet = !ouverte && rA.arme?.manoeuvre ? effetManoeuvre(rA.arme.manoeuvre, issue === "actif") : null;
  const origine = paire.actif.resultat;
  const pose = origine?.type === "competence" && !!origine.arme?.effetApplique;
  return (
    <p className={`issue-opposition ${issue}`}>
      <span className="discret">Opposition{ouverte ? " ouverte" : ""} : </span>
      {texte}
      {((effet && estMj && !pose) || (effet && pose) || erreur) && (
        <span className="effet-opposition">
      {effet && estMj && !pose && (
        <button
          type="button"
          className="secondaire appliquer-effet"
          title="Poser l'effet sur les pions (état « à terre », marqueur « Agrippé »)"
          onClick={() => socket.emit("mj:manoeuvre:appliquer", { id: paire.actif.id }, (rep: Reponse) => !rep.ok && setErreur(rep.erreur))}
        >
          Appliquer : {texteEffet(effet, majuscule(a), o)}
        </button>
      )}
      {effet && pose && <span className="discret">✓ Effet posé sur les pions</span>}
      {erreur && <span className="erreur">{erreur}</span>}
        </span>
      )}
    </p>
  );
}


/** Ligne de voyage : étape de marche, camp, froid, groupe épuisé, temps qui passe, repas, lumière. */
function ApercuVoyage({ r }: { r: ResultatVoyage }) {
  const liste = (noms: string[]) => noms.join(", ");
  if (r.sorte === "etape") {
    return (
      <p className="detail-jet">
        🧭 {r.km} km {r.mode === "cheval" ? "à cheval" : "à pied"}
        {r.raccourci && " (raccourci : distance doublée)"} · {r.kmJour} km aujourd'hui, intervalle de marche {r.intervalle}
        {r.forcee && <span className="attention"> · marche forcée : le groupe est Épuisé</span>}
      </p>
    );
  }
  if (r.sorte === "camp") {
    return (
      <p className="detail-jet">
        {r.dorment.length > 0 && <>💤 Dorment : {liste(r.dorment)}. </>}
        {r.abrites.length > 0 && <>⛺ Sous la tente : {liste(r.abrites)}. </>}
        {r.eveilles.length > 0 && <span className="attention">Ne dorment pas (pas de repos) : {liste(r.eveilles)}.</span>}
      </p>
    );
  }
  if (r.sorte === "froid") {
    return (
      <p className="detail-jet">
        {r.resistent.length > 0 && <>Résistent : {liste(r.resistent)}. </>}
        {r.pertes.map((p) => (
          <span key={p.nom} className="attention">
            {p.nom} : −{p.ps} PS, −{p.pv} PV.{" "}
          </span>
        ))}
        {r.pertes.length > 0 && <span className="discret">Plus de récupération ni de guérison avant de se réchauffer.</span>}
      </p>
    );
  }
  if (r.sorte === "chance") return <p className="detail-jet">🍀 {r.texte}</p>;
  if (r.sorte === "temps") {
    const somme = (des: number[]) => des.reduce((a, b) => a + b, 0);
    return (
      <>
        {r.faim.map((f) => (
          <p key={`f${f.nom}`} className="detail-jet attention">
            🍖 {f.nom} : faim, {f.jours.length} PS de dégâts à retirer ({f.jours.length > 1 ? `jours ${f.jours.join(", ")}` : `jour ${f.jours[0]}`} sans
            manger).
          </p>
        ))}
        {r.sommeil.map((s) => (
          <p key={`s${s.nom}`} className="detail-jet attention">
            🥱 {s.nom} : manque de sommeil, {somme(s.des)} PV à retirer (🎲 {s.des.join(" + ")} ; {s.veille} intervalles sans dormir).
          </p>
        ))}
        {r.reposes.length > 0 && <p className="detail-jet">💤 Ont dormi, plus privés de sommeil : {liste(r.reposes)}.</p>}
        {r.eteintes.map((l) => (
          <p key={`l${l.nom}`} className="detail-jet">
            🔥 {l.nom} s'éteint{l.minutes > 15 ? ` (après ${l.minutes >= 60 ? `${Math.floor(l.minutes / 60)} h ${String(l.minutes % 60).padStart(2, "0")}` : `${l.minutes} min`})` : ""}.
          </p>
        ))}
      </>
    );
  }
  if (r.sorte === "repas") {
    return (
      <p className="detail-jet">
        {r.mangent.length > 0 && <>🍽️ Mangent une ration : {liste(r.mangent)}. </>}
        {r.dejaRassasies.length > 0 && <span className="discret">Ont déjà mangé aujourd'hui : {liste(r.dejaRassasies)}. </span>}
        {r.sansRation.length > 0 && <span className="attention">Sans ration : {liste(r.sansRation)}.</span>}
      </p>
    );
  }
  if (r.sorte === "lumiere") {
    return (
      <p className="detail-jet">
        🎲 D{r.de} : {r.resultat} · {r.nom} {r.resultat === 1 ? <span className="attention">s'éteint.</span> : "reste allumée."}
      </p>
    );
  }
  return <p className="detail-jet">😩 Épuisés : {liste(r.noms)}.</p>;
}

/** Ligne de points rendus par un repos : « PS 3 → 7 (🎲 2 + 2) ». */
function GainRepos({ sigle, g }: { sigle: string; g: Gain | null }) {
  if (!g) return null;
  return (
    <span>
      <strong>{sigle}</strong> {g.avant} → {g.apres}
      {g.des.length > 0 && <span className="discret"> (🎲 {g.des.join(" + ")})</span>}
    </span>
  );
}

/** Un repos : points rendus, états récupérés. */
function ApercuRepos({ r, feminin }: { r: ResultatRepos; feminin: boolean }) {
  const mentions = [
    r.soigne ? `${feminin ? "soignée" : "soigné"} par un autre (Soins réussis)` : null,
    r.meditation ? "méditation" : null,
    r.temporaires ? `fin des PS temporaires (${r.temporaires})` : null,
    r.horsLimite ? "déjà pris pendant cet intervalle (MJ)" : null,
  ].filter(Boolean);
  return (
    <div className="apercu-repos">
      <GainRepos sigle="PS" g={r.ps} />
      <GainRepos sigle="PV" g={r.pv} />
      {r.etats.length > 0 && (
        <span>
          {r.etats.length > 1 ? "États récupérés" : "État récupéré"} :{" "}
          {r.etats.map((id) => nomEtat(ETATS.find((e) => e.id === id)!, feminin)).join(", ")}
        </span>
      )}
      {mentions.length > 0 && <span className="discret petit">{mentions.join(" · ")}</span>}
    </div>
  );
}

/** Un nouvel intervalle commence (horloge du jour avancée par le MJ). */
function ApercuHorloge({ horloge, meteo }: { horloge: number; meteo?: Meteo }) {
  const m = momentDe(horloge);
  return (
    <div className="apercu-horloge">
      <CielPixels horloge={horloge} meteo={meteo} />
      <span>
        {texteHeure(m)} <span className="discret">· {m.nomIntervalle.toLowerCase()} ({plageIntervalle(m.intervalle)})</span>
      </span>
    </div>
  );
}

/** Ligne du journal d'un PNJ présenté : petit portrait et phrase, « Revoir » rouvre la fenêtre. */
function ApercuPresentation({ id, r }: { id: number; r: ResultatPresentation }) {
  return (
    <div className="apercu-presentation">
      {r.objet ? (
        <ImageArticle image={r.image} defaut="🎒" classe="vignette-article" />
      ) : !r.libre ? (
        <MedaillonPnj nom={r.nom} image={r.image} />
      ) : (
        r.image && <img className="vignette-presentation" src={urlImage(r.image, "vignette")} alt="" loading="lazy" />
      )}
      {(r.phrase || r.texte) && (
        <div className="textes-apercu">
          {r.phrase && <p className="phrase-presentation">« {r.phrase} »</p>}
          {r.texte && <p className="texte-apercu-presentation">{sansMarkdown(r.texte)}</p>}
        </div>
      )}
      <button type="button" className="lien" onClick={() => montrerPresentation({ id, ...r })}>
        Revoir
      </button>
    </div>
  );
}

export function Entree(props: {
  entree: EntreeJournal;
  journal: EntreeJournal[];
  moiId: number;
  estMj: boolean;
}) {
  const { entree, journal, moiId, estMj } = props;
  const [choixEtat, setChoixEtat] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const r = entree.resultat;
  const masque = r === null;
  const etat = ETATS.find((e) => e.id === entree.etat);
  const fiches = useEtat("fiches");
  const concerne = joueurConcerne(entree);
  const ficheConcernee = fiches?.find((f) => f.joueurId === concerne);
  const feminin = !!ficheConcernee && estFeminin(ficheConcernee);
  const etatsDejaSubis = ficheConcernee?.etats ?? [];
  const pour = nomPour(entree, fiches);
  const pourQui = useNomsDestinataires(r?.type === "presentation" ? r.destinataires : undefined, moiId);
  const miens = useMiens(moiId);
  const moi = { id: moiId, role: estMj ? ("mj" as const) : ("joueur" as const), personnages: miens };
  const estAMoi = estASoi(moi, concerne);
  /** Un joueur ne s'oppose pas à son propre personnage, sauf s'il en a un autre en jeu. */
  const autreVisible = useEtat("personnages").some((p) => p.joueurId === moiId && !p.cache && p.id !== concerne);
  const opposant = trouverOpposant(entree.id, journal);
  const paire = r?.type === "competence" || masque ? paireOpposition(entree, journal) : null;
  const cibleDeOpposition =
    entree.opposeA !== null ? journal.find((e) => e.id === entree.opposeA) : undefined;
  const peutSOpposer =
    r?.type === "competence" &&
    entree.forceDe === null &&
    entree.opposeA === null &&
    !opposant &&
    (estMj || !estAMoi || autreVisible);
  const peutForcerIci = peutForcerPar(entree, moi) && oppositionPermetDeForcer(entree, opposant);

  function repondre(rep: Reponse) {
    if (rep.ok) {
      setChoixEtat(false);
      setErreur(null);
    } else {
      setErreur(rep.erreur);
    }
  }

  // Attaque réussie : ses dégâts se lancent depuis le journal (le joueur concerné ou le MJ).
  const degats = !masque && peutLancerDegatsPar(entree, moi);
  function lancerDegats(double: boolean, critique: ChoixCritique | null = null) {
    socket.emit("jet:degats", critique ? { id: entree.id, critique } : { id: entree.id, double }, repondre);
  }

  // Dragon sur un sort : reprendre ses PV (un des trois effets au choix), tant qu'aucun n'est choisi.
  const rendrePv =
    !masque && r?.type === "competence" && !!r.sort && r.dragon && !r.sort.choixDragon && (estMj || estAMoi);

  // Table proposée sous ce jet (T3) : incident après un Démon sur une attaque, terreur après un
  // jet de VOL raté ; une seule fois, par le joueur concerné ou le MJ.
  const proposee =
    r?.type === "competence" && !r.tableLancee && !r.contreLaMort && (estMj || estAMoi)
      ? tableProposee({ libelle: entree.libelle, reussi: r.reussi, demon: r.demon, arme: r.arme, sort: r.sort, voyage: r.voyage })
      : null;
  function lancerTable() {
    if (proposee) socket.emit("jet:table", { cle: proposee, depuis: entree.id }, repondre);
  }

  function forcer(id: IdEtat) {
    socket.emit("jet:forcer", { id: entree.id, etat: id }, repondre);
  }

  // Verdict (à droite) et couleur de la barre : vert réussite, rouge échec, neutre sinon.
  const verdict = r?.type === "competence" ? verdictCompetence(r) : null;
  const classes = ["entree"];
  if (entree.forceDe !== null) classes.push("tentative");
  if (entree.secret && !entree.revele) classes.push("secret");
  if (verdict) classes.push(`barre-${verdict.barre}`);
  // Contexte en petit, sous « qui · quoi » : pour qui, opposition, état subi.
  const contexte: React.ReactNode[] = [];
  if (pour) contexte.push(<>pour {pour}</>);
  if (pourQui) contexte.push(<>montrée seulement à {pourQui}</>);
  if (entree.opposeA !== null) {
    contexte.push(
      <>
        {entree.ouverte ? "opposition ouverte" : "s'oppose"}
        {cibleDeOpposition && <> à {nomCampAffiche(cibleDeOpposition, fiches)}</>}
      </>,
    );
  }
  if (etat) contexte.push(<>devient {nomEtat(etat, feminin)} ({etat.carac})</>);
  // Attaque spéciale et situation de l'attaque (cible à terre, surprise).
  const armeDuJet = r?.type === "competence" ? r.arme : null;
  const speciale = manoeuvre(armeDuJet?.manoeuvre);
  if (speciale) {
    contexte.push(
      <span title={speciale.aide}>
        {speciale.icone} {speciale.resistance
          ? `pas de dégâts, la cible résiste (${speciale.resistance})`
          : speciale.id === "lancer"
            ? "arme lancée, aux pieds de la cible"
            : "si elle touche, l'armure ne compte pas"}
      </span>,
    );
  }
  if (armeDuJet?.cibleATerre) contexte.push(<>🎯 cible à terre{armeDuJet.supplement ? ` (+${armeDuJet.supplement})` : ""}</>);
  if (armeDuJet?.surprise) contexte.push(<>🥷 surprise : ni parade ni esquive</>);
  // Jet du gestionnaire de voyage.
  if (r?.type === "competence" && r.voyage) {
    const a = ACTIONS_VOYAGE[r.voyage];
    contexte.push(<>{a.icone} voyage : {a.nom}</>);
  }
  // Coup au corps à corps qui touche : on peut repousser la cible (selon les bonus de FOR).
  if (r?.type === "competence" && r.reussi && armeDuJet && peutRepousser(armeDuJet)) {
    contexte.push(<span title={AIDE_REPOUSSER}>↔️ repousser possible (survol)</span>);
  }
  // Coup critique choisi en lançant les dégâts.
  if (armeDuJet?.critique && armeDuJet.critique !== "double") {
    contexte.push(<span title={CRITIQUES[armeDuJet.critique].aide}>{CRITIQUES[armeDuJet.critique].icone} coup critique : {CRITIQUES[armeDuJet.critique].nom.toLowerCase()}</span>);
  }

  // PNJ affaibli par le MJ (les joueurs ne reçoivent pas cette mention).
  const affaibli = rappelAffaibli(armeDuJet?.affaibli ?? (r?.type === "table" ? r.affaibli : null));
  if (affaibli) contexte.push(<>🪶 affaibli : {affaibli}</>);

  const actions = (
    <>
      {peutForcerIci && !choixEtat && (
        <button type="button" className="secondaire" onClick={() => setChoixEtat(true)}>
          Forcer la chance
        </button>
      )}
      {peutSOpposer && (
        <button
          type="button"
          className="secondaire"
          title={speciale?.resistance ? `La cible résiste avec : ${speciale.resistance}. ${speciale.aideResistance ?? ""}` : undefined}
          onClick={() => choisirCibleOpposition(entree)}
        >
          {speciale?.resistance ? "Résister" : "S'opposer"}
        </button>
      )}
      {degats && r?.type === "competence" && r.sort?.formule && (
        <>
          <button type="button" className="secondaire" title={`Lancer ${r.sort.formule}`} onClick={() => lancerDegats(false)}>
            {r.sort.effet === "soins" ? "Soins" : "Dégâts"}
          </button>
          {r.dragon && !r.sort.choixDragon && (
            <button type="button" className="secondaire" title={`Dragon : lancer ${formuleDegats({ degats: r.sort.formule, bonus: null }, true)} (dés doublés)`} onClick={() => lancerDegats(true)}>
              {r.sort.effet === "soins" ? "Soins ×2" : "Dégâts ×2"}
            </button>
          )}
        </>
      )}
      {rendrePv && r?.type === "competence" && r.sort && (
        <button type="button" className="secondaire" title={AIDE_DRAGON_SORT} onClick={() => socket.emit("sort:rendrePv", { id: entree.id }, repondre)}>
          Reprendre {r.sort.pv} PV
        </button>
      )}
      {degats && r?.type === "competence" && r.arme && r.arme.action === "parade" && (
        <button type="button" className="secondaire" title={`${AIDE_CONTRE_ATTAQUE} Lancer ${formuleDegats(r.arme)}.`} onClick={() => lancerDegats(false)}>
          Contre-attaque
        </button>
      )}
      {degats && r?.type === "competence" && r.arme && r.arme.action === "attaque" && (
        <>
          <button type="button" className="secondaire" title={`Lancer ${formuleDegats(r.arme)}`} onClick={() => lancerDegats(false)}>
            Dégâts
          </button>
          {r.dragon &&
            choixCritiques(r.arme).map((c) => (
              <button
                key={c}
                type="button"
                className="secondaire"
                title={`${CRITIQUES[c].aide} Lancer ${formuleDegats(r.arme!, c === "double")}.`}
                onClick={() => lancerDegats(false, c)}
              >
                {CRITIQUES[c].nom}
              </button>
            ))}
        </>
      )}
      {proposee && (
        <button
          type="button"
          className="secondaire"
          title={`Lancer la table « ${infosTable(proposee).nom} » (D${infosTable(proposee).faces})`}
          onClick={lancerTable}
        >
          {proposee === "terreur" ? "Terreur" : proposee === "chasse" ? "Chasse" : "Incident"}
        </button>
      )}
      {!masque && r?.type === "libre" && r.rations && !r.rations.ajoutees && (estMj || miens.includes(r.rations.joueurId)) && (
        <button
          type="button"
          className="secondaire"
          title={`Ajouter ces ${r.total} rations à la fiche`}
          onClick={() => socket.emit("voyage:rations", { id: entree.id }, repondre)}
        >
          🍖 Ajouter
        </button>
      )}
      {estMj && entree.secret && !entree.revele && (
        <button type="button" className="secondaire" onClick={() => socket.emit("mj:revelerJet", { id: entree.id }, repondre)}>
          Révéler
        </button>
      )}
    </>
  );

  return (
    <li className={classes.join(" ")}>
      <div className="entree-gauche">
        <div className="entree-qui">
          <strong>{nomAuteur(entree, fiches)}</strong>
          {entree.secret && (
            <span
              className={entree.revele ? "icone-secret revele" : "icone-secret"}
              title={entree.revele ? "Jet secret, révélé aux joueurs" : "Jet secret : les joueurs ne voient pas le résultat"}
              aria-label={entree.revele ? "jet secret, révélé" : "jet secret"}
            >
              {" 🥷"}
            </span>
          )}
          {entree.forceDe !== null && <span className="discret"> · relance</span>}
          {entree.libelle && <span className="libelle"> · {entree.libelle}</span>}
        </div>
        {contexte.length > 0 && (
          <div className="entree-contexte">
            {contexte.map((c, i) => (
              <span key={i}>
                {i > 0 && " · "}
                {c}
              </span>
            ))}
          </div>
        )}
        {masque ? (
          <p className="discret jet-cache">{entree.indice ?? "Le MJ lance les dés en secret…"}</p>
        ) : r.type === "competence" ? (
          <DesCompetence r={r} />
        ) : r.type === "table" ? (
          <DesTable r={r} />
        ) : r.type === "presentation" ? (
          <ApercuPresentation id={entree.id} r={r} />
        ) : r.type === "horloge" ? (
          <ApercuHorloge horloge={r.horloge} meteo={r.meteo} />
        ) : r.type === "repos" ? (
          <ApercuRepos r={r} feminin={feminin} />
        ) : r.type === "voyage" ? (
          <ApercuVoyage r={r} />
        ) : r.type === "tresor" ? (
          <DesTresor r={r} />
        ) : r.type === "fortune" ? (
          <p className="detail-jet discret">Arme de fortune</p>
        ) : r.type === "tour" ? (
          <p className="detail-jet discret">Tour de magie : réussi d'office · −{r.pv} PV</p>
        ) : (
          <DesLibre r={r} />
        )}
        {r?.type === "competence" && r.contreLaMort && (
          <p className="note-jet">
            {r.contreLaMort.issue === "sauve"
              ? `Trois réussites : ${feminin ? "sauvée" : "sauvé"}, ${r.contreLaMort.psRendus} PS rendu${(r.contreLaMort.psRendus ?? 0) > 1 ? "s" : ""}.`
              : r.contreLaMort.issue === "mort"
                ? "† Trois échecs : le personnage meurt."
                : `Jets contre la mort : ${r.contreLaMort.reussites} réussite${r.contreLaMort.reussites > 1 ? "s" : ""}, ${r.contreLaMort.echecs} échec${r.contreLaMort.echecs > 1 ? "s" : ""}.`}
          </p>
        )}
        {!masque && r?.type === "competence" && r.sort && <NoteSort sort={r.sort} dragon={r.dragon} demon={r.demon} />}
        {!masque && (r?.type === "tour" ? r.metal : false) && <p className="note-jet attention">⚠️ Armure métallique portée : le métal empêche la magie.</p>}
        {entree.auteurId === moiId && entree.auteurRole === "joueur" && r?.type === "competence" && r.demon && !r.contreLaMort && (
          <p className="discret note-jet">Démon : impossible de forcer la chance sur ce jet.</p>
        )}
      </div>
      <div className="entree-droite">
        <span className="heure">
          {estMj && (
            <BoutonConfirmer
              variante="lien"
              classe="supprimer-entree"
              aide="Supprimer cette carte du journal (et ses relances ou réponses)"
              confirmation="Supprimer ?"
              surConfirmer={() => socket.emit("mj:journal:supprimer", { id: entree.id }, repondre)}
            >
              ✕
            </BoutonConfirmer>
          )}
          {heure(entree.creeLe)}
        </span>
        {verdict ? (
          <span className={`verdict ${verdict.classe}`}>{verdict.texte}</span>
        ) : r?.type === "libre" ? (
          <span className="verdict total">= {r.total}</span>
        ) : r?.type === "table" && !r.choisie ? (
          <span className="verdict total" title={`Résultat du D${r.faces}`}>
            = {r.de}
          </span>
        ) : r?.type === "tresor" && r.pieces ? (
          <span className="verdict total">
            {r.pieces.total} {r.pieces.piece}
          </span>
        ) : null}
        <div className="entree-actions">{actions}</div>
      </div>
      {r?.type === "table" && <EffetTable texte={r.texte} />}
      {r?.type === "tresor" && !r.don && r.texte && <EffetTable texte={r.texte} />}
      {r?.type === "fortune" && <EffetTable texte={r.texte} />}
      {r?.type === "fortune" && estMj && r.degats && (
        <div className="donner-tresor">
          <button
            type="button"
            className="secondaire"
            title={`Lancer ${r.degats} (le bonus aux dégâts éventuel se lance à part)`}
            onClick={() => socket.emit("jet:libre", { libelle: `${r.titre} : dégâts`, formule: r.degats!, secret: entree.secret && !entree.revele }, repondre)}
          >
            💥 Dégâts {r.degats}
          </button>
        </div>
      )}
      {r?.type === "tresor" && r.don && effetDon(r.don) !== "" && <EffetTable texte={effetDon(r.don)} />}
      {r?.type === "tresor" && estMj && <DonnerTresor id={entree.id} r={r} repondre={repondre} />}
      {paire && <ResultatOpposition entree={entree} paire={paire} journal={journal} estMj={estMj} />}

      {choixEtat && (
        <div className="choix-etat">
          <p>
            {estMj && pour
              ? `Quel état pour ${pour} ? (pas un état déjà subi)`
              : "Quel état subis-tu ? (pas un état que tu as déjà)"}
          </p>
          <div className="etats">
            {ETATS.map((e) => {
              const deja = etatsDejaSubis.includes(e.id);
              return (
                <button
                  key={e.id}
                  type="button"
                  className="secondaire"
                  disabled={deja}
                  title={deja ? "État déjà subi" : undefined}
                  onClick={() => forcer(e.id)}
                >
                  {nomEtat(e, feminin)} <span className="discret">({e.carac})</span>
                </button>
              );
            })}
            <button type="button" className="lien" onClick={() => setChoixEtat(false)}>
              Annuler
            </button>
          </div>
        </div>
      )}
      {erreur && <p className="erreur">{erreur}</p>}
    </li>
  );
}

/**
 * Onglet « Jets » : le journal, du plus ancien au plus récent (le plus récent en bas, juste
 * au-dessus de la barre de lancer, comme une discussion). Il suit les nouveaux jets, sauf si
 * l'on est remonté lire plus haut.
 */
/** Même carte qu'au dernier affichage : le jet et ceux qui lui sont liés n'ont pas changé. */
const EntreeMemo = memo(
  Entree,
  (a, b) =>
    a.entree === b.entree &&
    a.moiId === b.moiId &&
    a.estMj === b.estMj &&
    a.journal.length === b.journal.length &&
    a.journal.every((e, i) => e === b.journal[i]),
);

export function Journal({ moiId, estMj }: { moiId: number; estMj: boolean }) {
  const journal = useEtat("journal");
  // Chaque carte ne reçoit que les jets liés au sien (relances, opposition) : un nouveau jet ne fait
  // pas redessiner tout le journal.
  const lies = useMemo(() => jetsLies(journal ?? []), [journal]);
  const liste = useRef<HTMLOListElement>(null);
  const enBas = useRef(true);

  // Nouveau jet (ou arrivée) : on descend tout en bas, si l'on y était déjà.
  useEffect(() => {
    const el = liste.current;
    if (el && enBas.current) el.scrollTop = el.scrollHeight;
  }, [journal]);

  function vider() {
    socket.emit("mj:viderJournal", {}, () => undefined);
  }

  return (
    <section className="journal">
      {journal === null ? (
        <p className="discret">Chargement…</p>
      ) : journal.length === 0 ? (
        <p className="discret journal-vide">Aucun jet pour l'instant.</p>
      ) : (
        <ol
          className="liste-journal defile"
          ref={liste}
          onScroll={(e) => {
            const el = e.currentTarget;
            enBas.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
          }}
        >
          {estMj && (
            <li className="journal-entete">
              <BoutonConfirmer variante="lien" confirmation="Confirmer : tout effacer" surConfirmer={vider}>
                Vider le journal
              </BoutonConfirmer>
            </li>
          )}
          {journal.map((entree) => (
            <EntreeMemo key={entree.id} entree={entree} journal={lies.get(entree.id)!} moiId={moiId} estMj={estMj} />
          ))}
        </ol>
      )}
    </section>
  );
}
