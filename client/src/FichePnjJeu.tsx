// Fiche d'un pion de PNJ en jeu (MJ) : s'ouvre à droite de la carte d'un clic sur le pion, ou
// depuis le combat. PS du pion, jets de compétence, attaques et parades avec ses armes, attaques
// monstrueuses (D6, jamais deux fois de suite la même). La fiche se modifie dans Gestion › PNJ.

import { ActionsPion, DetailActionsPion, IconesMarqueurs, ReglageDegats, type ExtensionPion } from "./ActionsPion.tsx";
import { joueurDe, nomPersonnage } from "./noms.ts";
import { useState } from "react";
import { NOM_PION_MAX } from "../../shared/carte.ts";
import type { Pion } from "../../shared/carte.ts";
import type { Reponse } from "../../shared/messages.ts";
import { bonusEnDes, CATEGORIES_PNJ, ESQUIVE_MONSTRE, ETIQUETTE_EN_JEU, NIVEAU_PAR_DEFAUT, TAILLES_PNJ, type FichePnj } from "../../shared/pnj.ts";
import { PHRASE_PRESENTATION_MAX } from "../../shared/jets.ts";
import { Bascule } from "./Bascule.tsx";
import { socket } from "./connexion.ts";
import { ChoixDestinataires } from "./Destinataires.tsx";
import { apresJet, changerReglages, editerPnj, ouvrirFichePion, ouvrirGestion, useEtat } from "./etat.ts";
import { manoeuvresPossibles, tireADistance, type IdManoeuvre } from "../../shared/manoeuvres.ts";
import { BoutonAttaque, SituationAttaque } from "./Manoeuvres.tsx";
import { MedaillonPnj } from "./GestionPnj.tsx";
import { Infobulle } from "./Infobulle.tsx";
import { ReglagePs } from "./ReglagePs.tsx";

/** PS d'un pion de PNJ : − / + (rester appuyé pour aller plus vite). */
export function PsPion({ pion }: { pion: Pion }) {
  const [erreur, setErreur] = useState<string | null>(null);
  if (!pion.ps) return null;
  const changer = (n: number) => socket.emit("mj:pion:ps", { id: pion.id, actuels: n }, (r: Reponse) => setErreur(r.ok ? null : r.erreur));
  return (
    <div className="ps-pion">
      <ReglagePs actuels={pion.ps.actuels} max={pion.ps.max} changer={changer} suffixe=" PS" />
      {erreur && <p className="erreur">{erreur}</p>}
    </div>
  );
}

/** Nom d'un pion de PNJ : un clic pour le modifier (Entrée ou clic ailleurs : enregistrer ; Échap : annuler). */
export function NomPionModifiable({ pion }: { pion: Pion }) {
  const [saisie, setSaisie] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  if (saisie === null) {
    return (
      <button type="button" className="nom-modifiable" title="Clic pour renommer ce pion" onClick={() => setSaisie(pion.nom)}>
        {pion.nom}
        {erreur && <span className="erreur petit"> {erreur}</span>}
      </button>
    );
  }
  const valider = () => {
    const nom = saisie.trim();
    setSaisie(null);
    if (nom === "" || nom === pion.nom) return;
    socket.emit("mj:modifierPion", { id: pion.id, nom }, (r: Reponse) => setErreur(r.ok ? null : r.erreur));
  };
  return (
    <input
      className="saisie-nom-pion"
      value={saisie}
      maxLength={NOM_PION_MAX}
      aria-label={`Nouveau nom de ${pion.nom}`}
      autoFocus
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setSaisie(e.target.value)}
      onBlur={valider}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          e.stopPropagation();
          setSaisie(null);
        }
      }}
    />
  );
}

/**
 * Jet d'un PNJ avec les réglages communs (faveurs, fléaux de « Lancer les dés », cible à terre,
 * surprise) et l'opposition en cours (« S'opposer » ou « Résister » dans le journal).
 */
function useLancerPnj(pionId: string | null, pnjId: string, secret: boolean, surErreur: (e: string | null) => void) {
  const reglages = useEtat("reglages");
  const cibleOpposition = useEtat("cibleOpposition");
  return (
    cible:
      | { type: "competence"; nom: string }
      | { type: "attaque"; index: number; manoeuvre?: IdManoeuvre | null }
      | { type: "parade"; index: number }
      | { type: "esquive" },
  ) =>
    socket.emit(
      "jet:pnj",
      {
        pionId,
        pnjId: pionId ? null : pnjId,
        secret,
        cible: cible.type === "attaque" ? { ...cible, cibleATerre: reglages.cibleATerre, surprise: reglages.surprise } : cible,
        faveurs: reglages.faveurs,
        fleaux: reglages.fleaux,
        opposeA: cibleOpposition?.id ?? null,
        ouverte: cibleOpposition !== null && reglages.ouverte,
      },
      (r: Reponse) => {
        surErreur(r.ok ? null : r.erreur);
        if (r.ok) apresJet();
      },
    );
}

/** Boutons de jet d'un PNJ : attaques (monstre) ou armes, esquive. `avecAttaques` : la table
 *  d'attaques du monstre juste sous son bouton (fiche du pion). */
export function ActionsPnj({
  fiche,
  pionId,
  secret,
  compact = false,
  avecAttaques = false,
}: {
  fiche: FichePnj;
  pionId: string | null;
  secret: boolean;
  compact?: boolean;
  avecAttaques?: boolean;
}) {
  const [erreur, setErreur] = useState<string | null>(null);
  const repondre = (r: Reponse) => setErreur(r.ok ? null : r.erreur);
  const qui = { pionId, pnjId: pionId ? null : fiche.id, secret };
  const lancerPnj = useLancerPnj(pionId, fiche.id, secret, setErreur);
  const jet = (cible: Parameters<typeof lancerPnj>[0]) => lancerPnj(cible);
  const esquive = fiche.competences.find((c) => c.nom.toLowerCase() === "esquive")?.niveau ?? (fiche.categorie === "monstre" ? ESQUIVE_MONSTRE : NIVEAU_PAR_DEFAUT);
  return (
    <div className={compact ? "actions-pnj-jeu compact" : "actions-pnj-jeu"}>
      {fiche.categorie === "monstre" ? (
        <>
          <button
            type="button"
            className="secondaire"
            title="1D6 dans sa table d'attaques ; jamais deux fois de suite la même. Toujours réussie (esquivable)."
            onClick={() => socket.emit("jet:attaqueMonstre", qui, repondre)}
          >
            🐾 Attaque monstrueuse
          </button>
          {avecAttaques && fiche.attaques.length > 0 && (
            <ol className="attaques-pnj">
              {fiche.attaques.map((l) => (
                <li key={l.min}>
                  <span className="de-attaque">{l.min === l.max ? l.min : `${l.min}-${l.max}`}</span>
                  <Infobulle libelle={`${l.titre} : ${l.texte}`} bulle={l.texte} sansFocus>
                    <button
                      type="button"
                      className="choix-attaque"
                      aria-label={`Envoyer au journal : ${l.titre || l.texte.slice(0, 40)}${secret ? " (en secret)" : ""}`}
                      onClick={() => socket.emit("jet:attaqueMonstre", { ...qui, choix: l.min }, repondre)}
                    >
                      {l.titre || l.texte.slice(0, 40)}
                    </button>
                  </Infobulle>
                </li>
              ))}
            </ol>
          )}
        </>
      ) : (
        fiche.armes.map((a, i) => (
          <span key={i} className="arme-pnj-jeu">
            <BoutonAttaque
              titre={`Attaque : ${a.niveau}, dégâts ${a.degats}${bonusEnDes(fiche) ? `+${bonusEnDes(fiche)}` : ""}`}
              possibles={compact ? [] : manoeuvresPossibles(a, tireADistance(a.portee))}
              traits={a.traits}
              surAttaque={(m) => jet({ type: "attaque", index: i, manoeuvre: m })}
            >
              ⚔️ {a.nom}
            </BoutonAttaque>
            {!compact && (
              <button type="button" className="secondaire" title={`Parade : ${a.niveau}`} onClick={() => jet({ type: "parade", index: i })}>
                🛡️ Parer
              </button>
            )}
          </span>
        ))
      )}
      <button type="button" className="secondaire" title={`Esquive : ${esquive}`} onClick={() => jet({ type: "esquive" })}>
        💨 Esquive {esquive}
      </button>
      {erreur && <p className="erreur">{erreur}</p>}
    </div>
  );
}

/**
 * Corps d'une fiche de PNJ en jeu : chiffres, jets (compétences, attaques, esquive), armes,
 * capacités, notes. Les jets se font pour un pion (ses PS, sa dernière attaque) ou, sans pion,
 * pour la fiche elle-même.
 */
/** `sansNotes` : l'onglet PNJ montre les notes à part, modifiables. */
export function DetailFichePnj({ fiche, pionId, sansNotes = false }: { fiche: FichePnj; pionId: string | null; sansNotes?: boolean }) {
  // Réglage commun avec « Lancer les dés » et l'onglet Combat : un seul « secret » partout.
  const { secret } = useEtat("reglages");
  const [erreur, setErreur] = useState<string | null>(null);
  const lancerPnj = useLancerPnj(pionId, fiche.id, secret, setErreur);
  const jetCompetence = (nom: string) => lancerPnj({ type: "competence", nom });
  return (
    <>
      <ul className="chiffres-pnj">
        <li title="Armure">🛡️ {fiche.armure}</li>
        <li title={fiche.categorie === "monstre" ? "Déplacement par tour" : "Déplacement"}>🥾 {fiche.deplacement} m</li>
        {fiche.pv !== null && <li title="Points de volonté">✨ {fiche.pv} PV</li>}
        {fiche.categorie === "monstre" && <li title="Férocité : cartes d'initiative par round">🔥 Férocité {fiche.ferocite}</li>}
        {fiche.bonusDegats && <li title="Bonus aux dégâts">💪 +{fiche.bonusDegats}</li>}
      </ul>
      <div className="ligne-secret">
        <Bascule petit actif={secret} aide="Tous tes jets sont secrets, ici, dans le combat et dans « Lancer les dés » (tu les révèles dans le journal)" surChangement={(x) => changerReglages({ secret: x })}>
          🥷 Jets secrets
        </Bascule>
        {fiche.categorie !== "monstre" && fiche.armes.length > 0 && <SituationAttaque pnj />}
      </div>
      <ActionsPnj fiche={fiche} pionId={pionId} secret={secret} avecAttaques />
      {fiche.armes.length > 0 && (
        <ul className="armes-pnj">
          {fiche.armes.map((a, i) => (
            <li key={i}>
              <strong>{a.nom}</strong>{" "}
              <span className="discret">
                📖 {a.niveau} · 💥 {a.degats}
                {bonusEnDes(fiche) ? `+${fiche.bonusDegats}` : ""}
                {a.portee ? ` · 📏 ${a.portee}` : ""}
              </span>
              {a.traits && <span className="discret petit"> · {a.traits}</span>}
            </li>
          ))}
        </ul>
      )}
      <div className="competences-pnj">
        {fiche.competences.map((c) => (
          <button key={c.nom} type="button" className="secondaire" title={`Jet de ${c.nom} : ${c.niveau}`} onClick={() => jetCompetence(c.nom)}>
            {c.nom} {c.niveau}
          </button>
        ))}
        <button type="button" className="secondaire" title="Une compétence que le PNJ n'a pas notée vaut 5" onClick={() => jetCompetence("Autre compétence")}>
          🎲 Autre ({NIVEAU_PAR_DEFAUT})
        </button>
      </div>
      {erreur && <p className="erreur">{erreur}</p>}
      {fiche.capacites && <p className="texte-pnj">{fiche.capacites}</p>}
      {fiche.notes && !sansNotes && <p className="texte-pnj discret">{fiche.notes}</p>}
      <ModifierFiche fiche={fiche} pionId={pionId} />
    </>
  );
}

/**
 * « ✏️ Modifier la fiche ». Depuis un pion dont la fiche sert de modèle, on choisit : modifier le
 * modèle (tous ses pions changent) ou « ce pion seulement » (le serveur crée une copie au nom du
 * pion, étiquetée « en jeu », et y rattache le pion). Une fiche « en jeu » d'un seul pion s'ouvre
 * directement.
 */
function ModifierFiche({ fiche, pionId }: { fiche: FichePnj; pionId: string | null }) {
  const scenes = useEtat("scenes") ?? [];
  const [choix, setChoix] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const nbPions = scenes.flatMap((s) => s.pions).filter((p) => p.pnjId === fiche.id).length;
  const propre = fiche.etiquettes.some((e) => e.toLowerCase() === ETIQUETTE_EN_JEU) && nbPions <= 1;
  const editer = (id: string) => {
    editerPnj(id);
    ouvrirGestion("pnj");
  };
  if (pionId === null || propre) {
    return (
      <button type="button" className="lien" onClick={() => editer(fiche.id)}>
        ✏️ Modifier la fiche
      </button>
    );
  }
  if (!choix) {
    return (
      <button type="button" className="lien" onClick={() => setChoix(true)}>
        ✏️ Modifier la fiche…
      </button>
    );
  }
  return (
    <div className="choix-modifier-fiche encadre">
      <div className="entete-choix">
        <span className="petit">Que veux-tu modifier ?</span>
        <button type="button" className="lien" onClick={() => setChoix(false)}>
          Annuler
        </button>
      </div>
      <button
        type="button"
        className="secondaire choix"
        title={`Change la fiche « ${fiche.nom} » de la bibliothèque, donc tous ses pions, dans toutes les parties`}
        onClick={() => editer(fiche.id)}
      >
        📚 Le modèle
        <span className="discret petit">
          {nbPions} pion{nbPions > 1 ? "s" : ""} ici
        </span>
      </button>
      <button
        type="button"
        className="secondaire choix"
        title={`Crée une fiche à part pour ce pion (étiquette « ${ETIQUETTE_EN_JEU} ») ; le modèle ne change pas`}
        onClick={() =>
          socket.emit("mj:pnj:fichePropre", { pionId }, (r: Reponse) => {
            if (!r.ok) return setErreur(r.erreur);
            if (r.id) editer(r.id);
          })
        }
      >
        🎭 Ce pion seulement
        <span className="discret petit">copie « {ETIQUETTE_EN_JEU} »</span>
      </button>
      {erreur && <p className="erreur">{erreur}</p>}
    </div>
  );
}

/**
 * « 🎭 Présenter aux joueurs » : déplie une phrase d'accroche facultative, puis le serveur ouvre la
 * fenêtre de présentation chez tous ou chez les joueurs choisis (portrait, nom ; jamais les chiffres de la fiche).
 */
export function PresenterPnj({ pionId, pnjId }: { pionId: string | null; pnjId: string | null }) {
  const [ouvert, setOuvert] = useState(false);
  const [phrase, setPhrase] = useState("");
  const [destinataires, setDestinataires] = useState<number[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  if (!ouvert) {
    return (
      <button type="button" className="secondaire bouton-presenter" title="Montrer son portrait et son nom aux joueurs (tous, ou ceux que tu choisis)" onClick={() => setOuvert(true)}>
        🎭 Présenter aux joueurs
      </button>
    );
  }
  const presenter = () =>
    socket.emit("mj:presenter", { pionId, pnjId, phrase, destinataires }, (r: Reponse) => {
      if (!r.ok) return setErreur(r.erreur);
      setOuvert(false);
      setPhrase("");
      setDestinataires(null);
      setErreur(null);
    });
  return (
    <form
      className="presenter-pnj encadre"
      onSubmit={(e) => {
        e.preventDefault();
        presenter();
      }}
    >
      <input
        autoFocus
        value={phrase}
        maxLength={PHRASE_PRESENTATION_MAX}
        placeholder="Phrase d'accroche (facultatif)"
        aria-label="Phrase d'accroche"
        onChange={(e) => setPhrase(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && setOuvert(false)}
      />
      <ChoixDestinataires choisis={destinataires} surChangement={setDestinataires} />
      <div className="boutons-presenter">
        <button type="submit">🎭 Présenter</button>
        <button type="button" className="lien" onClick={() => setOuvert(false)}>
          Annuler
        </button>
      </div>
      {erreur && <p className="erreur">{erreur}</p>}
    </form>
  );
}

/**
 * Panneau à droite de la carte, ouvert d'un clic sur un pion (`pionFiche`) : ses actions (marqueurs,
 * cacher, mort ou à terre, portrait, retirer), puis sa fiche quand c'est un PNJ de la bibliothèque.
 */
export function PanneauFichePion() {
  const pionId = useEtat("pionFiche");
  const scenes = useEtat("scenes") ?? [];
  const bibliotheque = useEtat("pnj");
  const fiches = useEtat("fiches");
  const personnages = useEtat("personnages");
  const presents = useEtat("presents");
  const [extension, setExtension] = useState<ExtensionPion>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const scene = scenes.find((s) => s.pions.some((p) => p.id === pionId));
  const pion = scene?.pions.find((p) => p.id === pionId);
  const fiche = pion?.pnjId ? bibliotheque.find((f) => f.id === pion.pnjId) : undefined;
  if (!pion || !scene) return null;
  const nom = pion.type === "pj" && pion.joueurId !== null ? nomPersonnage(fiches, pion.joueurId, presents?.find((x) => x.id === joueurDe(personnages, pion.joueurId))?.nom ?? pion.nom) : pion.nom;
  const repondre = (r: Reponse) => setErreur(r.ok ? null : r.erreur);
  const categorie = fiche && CATEGORIES_PNJ.find((c) => c.id === fiche.categorie);
  const taille = fiche && TAILLES_PNJ.find((t) => t.id === fiche.taille);

  return (
    <aside className="panneau-reglages fiche-pnj-jeu defile" aria-label={`Pion ${nom}`}>
      <div className="panneau-reglages-entete">
        {pion.type === "pnj" ? (
          <button
            type="button"
            className={extension === "portrait" ? "medaillon-cliquable actif" : "medaillon-cliquable"}
            title="Changer le portrait du pion"
            aria-label={`Portrait de ${nom}`}
            aria-expanded={extension === "portrait"}
            onClick={() => setExtension(extension === "portrait" ? null : "portrait")}
          >
            <MedaillonPnj nom={nom} image={pion.image} />
            <span className="crayon-medaillon" aria-hidden="true">
              🖼️
            </span>
          </button>
        ) : (
          <MedaillonPnj nom={nom} image={pion.image} />
        )}
        <div className="titre-fiche-pnj">
          <h3>{pion.type === "pnj" ? <NomPionModifiable pion={pion} /> : nom}</h3>
          {fiche && (
            <span className="discret petit">
              {categorie?.nom}
              {taille && fiche.taille !== "normale" ? ` · ${taille.nom}` : ""}
              {fiche.nom !== pion.nom && !pion.nom.startsWith(fiche.nom) ? ` · ${fiche.nom}` : ""}
            </span>
          )}
        </div>
        <button type="button" className="secondaire fermer-reglages" aria-label="Fermer la fiche" onClick={() => ouvrirFichePion(null)}>
          ✕
        </button>
      </div>
      {/* Actions sur le pion lui-même (comme dans la liste des réglages de la scène). */}
      <div className="actions-pion-panneau">
        <ActionsPion pion={pion} nom={nom} sceneId={scene.id} extension={extension} changerExtension={setExtension} repondre={repondre} />
        {(pion.etat !== "normal" || pion.cache || pion.marqueurs.length + pion.statuts.length > 0) && (
          <span className="etat-pion-panneau">
            {pion.etat === "mort" && <span className="etiquette danger plein">mort</span>}
            {pion.etat === "a-terre" && <span className="etiquette danger plein">à terre</span>}
            {pion.cache && <span className="etiquette pointilles">caché</span>}
            <IconesMarqueurs pion={pion} />
          </span>
        )}
        <DetailActionsPion pion={pion} extension={extension} repondre={repondre} />
        {erreur && <p className="erreur">{erreur}</p>}
      </div>
      {pion.type === "pnj" && <PresenterPnj pionId={pion.id} pnjId={null} />}
      <PsPion pion={pion} />
      {pion.type === "pj" ? null : !fiche ? (
        <p className="discret petit">{pion.pnjId ? "Ce pion n'a plus de fiche dans la bibliothèque." : "Pion simple, sans fiche."}</p>
      ) : (
        <>
          <ReglageDegats pion={pion} />
          <DetailFichePnj key={fiche.id} fiche={fiche} pionId={pion.id} />
        </>
      )}
    </aside>
  );
}
