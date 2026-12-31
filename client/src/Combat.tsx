// Panneau Combat : ordre d'initiative du round, tour en cours, actions (j'ai joué, attendre,
// course, réaction), et pour le MJ la préparation des participants et le tirage.

import { Chevron } from "./Chevron.tsx";
import { Fragment, useState, type FormEvent } from "react";
import { BoutonConfirmer } from "./BoutonConfirmer.tsx";
import {
  carteCourante,
  cartesDe,
  cartesPourAttendre,
  CARTES_MAX_PAR_COMBATTANT,
  deplacementDuRound,
  deplacementRestant,
  NB_CARTES,
  NOM_COMBATTANT_MAX,
  pionsDuCombattant,
  surpriseEnAttente,
  type CarteTiree,
  type Combat as DonneesCombat,
  type Combattant,
} from "../../shared/combat.ts";
import { accorder, deplacement, possede, psMax, type Fiche } from "../../shared/fiche.ts";
import { dejaPris } from "../../shared/repos.ts";
import type { Reponse } from "../../shared/messages.ts";
import { socket } from "./connexion.ts";
import { ouvrirFichePion, preparerScene, useEtat } from "./etat.ts";
import { Bascule } from "./Bascule.tsx";
import { JetsMort } from "./JetsMort.tsx";
import { useIntervalle } from "./Repos.tsx";
import { joueurDe, nomPersonnage, useMiens } from "./noms.ts";
import { ActionsPnj, PsPion } from "./FichePnjJeu.tsx";
import { ReglagePs } from "./ReglagePs.tsx";
import type { Pion } from "../../shared/carte.ts";
import type { FichePnj } from "../../shared/pnj.ts";

/** MJ : pions de la scène montrée et fiches de la bibliothèque, pour les PNJ du combat. */
function usePnjDuCombat() {
  const scene = useEtat("scene");
  const bibliotheque = useEtat("pnj");
  const pions = (x: Combattant): Pion[] =>
    pionsDuCombattant(x)
      .map((id) => scene?.pions.find((p) => p.id === id))
      .filter((p): p is Pion => !!p);
  const fiche = (x: Combattant): FichePnj | undefined => (x.pnjId ? bibliotheque.find((f) => f.id === x.pnjId) : undefined);
  /** Tous ses pions à 0 PS (ou morts) : hors de combat. */
  const horsCombat = (x: Combattant): boolean => {
    const liste = pions(x);
    if (liste.length > 0 && liste.every((p) => p.ps)) return liste.every((p) => p.ps!.actuels === 0 || p.etat === "mort");
    return x.ps?.actuels === 0;
  };
  return { pions, fiche, horsCombat };
}

type Emettre = (evenement: string, donnees?: object) => void;

export function useNoms() {
  const fiches = useEtat("fiches");
  const presents = useEtat("presents");
  const personnages = useEtat("personnages");
  const nom = (x: Combattant): string => {
    if (x.type === "pnj" || x.joueurId === null) return x.nom;
    const joueur = presents?.find((p) => p.id === joueurDe(personnages, x.joueurId))?.nom ?? "?";
    return nomPersonnage(fiches, x.joueurId, joueur);
  };
  const fiche = (x: Combattant) => (x.joueurId !== null ? fiches?.find((f) => f.joueurId === x.joueurId) : undefined);
  return { nom, fiche };
}

/** PS maximum d'un PNJ, modifiable à tout moment (vide : pas de suivi des PS). */
function ChampPsMax(props: { x: Combattant; emettre: Emettre }) {
  const { x, emettre } = props;
  const [brouillon, setBrouillon] = useState<string | null>(null);
  function valider() {
    if (brouillon === null) return;
    const texte = brouillon.trim();
    setBrouillon(null);
    if (texte === "") {
      if (x.ps) emettre("mj:combat:modifier", { id: x.id, ps: null });
      return;
    }
    const max = Number(texte);
    if (max === x.ps?.max) return;
    // Nouveau maximum : les PS actuels restent, sans dépasser le maximum (pleins si c'est le premier).
    const actuels = x.ps ? Math.min(x.ps.actuels, max) : max;
    emettre("mj:combat:modifier", { id: x.id, ps: { actuels, max } });
  }
  return (
    <input
      className="champ-nombre"
      inputMode="numeric"
      aria-label={`PS maximum de ${x.nom}`}
      title="PS maximum (visibles de toi seul)"
      placeholder="PS"
      value={brouillon ?? (x.ps ? String(x.ps.max) : "")}
      onFocus={(e) => {
        setBrouillon(x.ps ? String(x.ps.max) : "");
        e.currentTarget.select();
      }}
      onChange={(e) => setBrouillon(e.target.value.replace(/\D/g, "").slice(0, 3))}
      onBlur={valider}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
    />
  );
}

/** Réglages des participants (MJ) : avant le premier tirage, et en cours de combat. */
function Participants(props: { combat: DonneesCombat; emettre: Emettre }) {
  const { combat, emettre } = props;
  const { nom } = useNoms();
  const { pions, fiche, horsCombat } = usePnjDuCombat();
  const { fiche: fichePj } = useNoms();
  const [grouper, setGrouper] = useState(true);
  const [nomPnj, setNomPnj] = useState("");
  const [cartes, setCartes] = useState(1);
  const [ps, setPs] = useState("");
  // Les morts ne tirent plus de carte.
  const total = combat.combattants.reduce((n, x) => n + (horsCombat(x) || fichePj(x)?.decede ? 0 : x.nbCartes), 0);

  function ajouter(e: FormEvent) {
    e.preventDefault();
    emettre("mj:combat:ajouterPnj", { nom: nomPnj, nbCartes: cartes, psMax: ps === "" ? null : Number(ps) });
    setNomPnj("");
    setPs("");
  }

  return (
    <div className="participants">
      <ul className="liste-participants">
        {combat.combattants.map((x) => (
          <li key={x.id}>
            <span className="nom-participant">
              {nom(x)}
              {x.type === "pj" && <span className="discret petit"> (joueur)</span>}
            </span>
            {x.type === "pnj" && (
              <select
                aria-label="Nombre de cartes"
                title="Cartes par round (plusieurs pour certains monstres)"
                value={x.nbCartes}
                onChange={(e) => emettre("mj:combat:modifier", { id: x.id, nbCartes: Number(e.target.value) })}
              >
                {Array.from({ length: CARTES_MAX_PAR_COMBATTANT }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n} carte{n > 1 ? "s" : ""}
                  </option>
                ))}
              </select>
            )}
            {x.type === "pnj" &&
              (pions(x).some((p) => p.ps) ? (
                <span className="discret petit" title="PS portés par le pion (fiche de la bibliothèque)">
                  PS sur {pions(x).length > 1 ? "les pions" : "le pion"}
                </span>
              ) : (
                <ChampPsMax x={x} emettre={emettre} />
              ))}
            {(x.pionIds?.length ?? 0) > 1 && (
              <button type="button" className="lien" title="Chaque suppôt aura sa propre carte" onClick={() => emettre("mj:combat:separer", { id: x.id })}>
                Séparer
              </button>
            )}
            {!x.pionIds &&
              x.pnjId &&
              fiche(x)?.categorie === "suppot" &&
              combat.combattants.filter((y) => y.pnjId === x.pnjId && !y.pionIds).length > 1 &&
              combat.combattants.find((y) => y.pnjId === x.pnjId && !y.pionIds)?.id === x.id && (
                <button type="button" className="lien" title="Tous les suppôts de cette fiche sur une seule carte" onClick={() => emettre("mj:combat:grouper", { pnjId: x.pnjId })}>
                  Grouper
                </button>
              )}
            {combat.phase === "preparation" && (
              <Bascule
                petit
                actif={x.surprise}
                aide="Attaque surprise : choisit sa carte au premier round"
                surChangement={(surprise) => emettre("mj:combat:modifier", { id: x.id, surprise })}
              >
                ⚡ Surprend
              </Bascule>
            )}
            <BoutonConfirmer variante="lien" confirmation="Retirer ?" aide={`Retirer ${nom(x)} du combat, avec ses cartes`} surConfirmer={() => emettre("mj:combat:retirer", { id: x.id })}>
              Retirer
            </BoutonConfirmer>
          </li>
        ))}
      </ul>
      <p className={total > NB_CARTES ? "erreur petit" : "discret petit"}>
        {total} carte{total > 1 ? "s" : ""} sur {NB_CARTES}
        {total > NB_CARTES && " : regroupe des PNJ (une carte pour un groupe)."}
      </p>
      <div className="boutons-participants">
        <button type="button" className="secondaire" onClick={() => emettre("mj:combat:ajouterPionsScene", { grouper })}>
          Ajouter les PNJ de la scène
        </button>
        <Bascule petit actif={grouper} aide="Les suppôts d'une même fiche partagent une carte d'initiative (tu peux les séparer ensuite)" surChangement={setGrouper}>
          Suppôts groupés
        </Bascule>
        <button type="button" className="secondaire" onClick={() => emettre("mj:combat:ajouterJoueurs")}>
          Ajouter les joueurs manquants
        </button>
      </div>
      <form className="ajout-participant" onSubmit={ajouter}>
        <input
          value={nomPnj}
          onChange={(e) => setNomPnj(e.target.value)}
          maxLength={NOM_COMBATTANT_MAX}
          placeholder="PNJ ou groupe (ex. : Loups ×3)"
          aria-label="Nom du PNJ ou du groupe"
        />
        <select value={cartes} onChange={(e) => setCartes(Number(e.target.value))} aria-label="Cartes">
          {Array.from({ length: CARTES_MAX_PAR_COMBATTANT }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>
              {n} carte{n > 1 ? "s" : ""}
            </option>
          ))}
        </select>
        <input
          className="champ-nombre"
          value={ps}
          onChange={(e) => setPs(e.target.value.replace(/\D/g, "").slice(0, 3))}
          placeholder="PS"
          aria-label="PS (facultatif)"
          title="PS (facultatif, visibles de toi seul)"
        />
        <button type="submit" className="secondaire" disabled={nomPnj.trim() === ""}>
          Ajouter
        </button>
      </form>
    </div>
  );
}

/** Choix des cartes par les attaquants qui surprennent (premier round). */
function ChoixSurprise(props: { combat: DonneesCombat; moiId: number; estMj: boolean; emettre: Emettre }) {
  const { combat, moiId, estMj, emettre } = props;
  const { nom } = useNoms();
  const mesNumeros = useMiens(moiId);
  const prises = new Set(Object.values(combat.choixSurprise).flat());
  const attente = surpriseEnAttente(combat);
  const miens = attente.filter((x) => estMj || mesNumeros.includes(x.joueurId ?? -1));

  return (
    <div className="choix-surprise">
      <p>
        <strong>Attaque surprise</strong> : {attente.map(nom).join(", ")}{" "}
        {attente.length > 1 ? "choisissent" : "choisit"} sa carte. Les autres cartes seront tirées ensuite.
      </p>
      {miens.map((x) => (
        <div key={x.id}>
          <p className="petit">{estMj || miens.length > 1 ? `Carte pour ${nom(x)} :` : "Choisis ta carte :"}</p>
          <div className="cartes-a-choisir">
            {Array.from({ length: NB_CARTES }, (_, i) => i + 1).map((v) => (
              <button
                key={v}
                type="button"
                className="carte-initiative"
                disabled={prises.has(v)}
                onClick={() => emettre("combat:choisirCarte", { combattantId: x.id, valeur: v })}
              >
                {v}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Ordre du round : une ligne courte par carte (numéro, nom, où en est son tour). Un clic sur le
 * nom déplie le détail : PS à régler, et pour le MJ le déplacement restant et la réaction d'un joueur.
 */
function Ordre(props: { combat: DonneesCombat; moiId: number; estMj: boolean; emettre: Emettre }) {
  const { combat, moiId, estMj, emettre } = props;
  const { nom, fiche } = useNoms();
  const pnj = usePnjDuCombat();
  const miens = useMiens(moiId);
  const secret = useEtat("reglages").secret;
  const [deplie, setDeplie] = useState<string | null>(null);
  const courante = carteCourante(combat);
  const cartes = [...combat.cartes].sort((a, b) => a.valeur - b.valeur);
  // Après les cartes, ceux qui n'en ont pas : renforts du round (pour tous) ; morts et PNJ séparés (MJ).
  const sansCarte = combat.combattants.filter((x) => cartesDe(combat, x.id).length === 0 && (estMj || x.renfort || fiche(x)?.decede));
  const lignes: { carte: CarteTiree | null; x: Combattant | undefined }[] = [
    ...cartes.map((carte) => ({ carte, x: combat.combattants.find((y) => y.id === carte.combattantId) })),
    ...sansCarte.map((x) => ({ carte: null, x })),
  ];

  return (
    <ol className="ordre-combat">
      {lignes.map(({ carte, x }) => {
        if (!x) return null;
        const cle = carte ? `${carte.valeur}` : x.id;
        const siennes = cartesDe(combat, x.id);
        const rang = carte && siennes.length > 1 ? ` (${siennes.findIndex((s) => s.valeur === carte.valeur) + 1}/${siennes.length})` : "";
        const f = fiche(x);
        const reglerFiche = !!f && (estMj || miens.includes(f.joueurId));
        const aDetail = reglerFiche || estMj;
        const ouverte = aDetail && deplie === cle;
        const estCourante = !!carte && courante?.valeur === carte.valeur;
        const estMoi = x.type === "pj" && miens.includes(x.joueurId ?? -1);
        // État marquant (pas de chiffres sur la ligne) : à terre (joueur), hors de combat (PNJ, MJ seulement).
        const aTerre = !!f && f.psActuels === 0;
        const horsCombat = estMj && x.type === "pnj" && pnj.horsCombat(x);
        const classes = ["ligne-ordre", x.type === "pj" ? "pj" : "pnj"];
        if (!carte || carte.jouee) classes.push("jouee");
        if (estCourante) classes.push("courante");
        if (estMoi) classes.push("moi");
        if (ouverte) classes.push("ouverte");
        const contenuNom = (
          <>
            <span className="nom-texte">
              {nom(x)}
              {rang}
              {estMoi && <span className="discret"> (toi)</span>}
            </span>
            {estCourante ? (
              <span className="etiquette accent">{estMoi ? "à toi" : "son tour"}</span>
            ) : !carte ? (
              !horsCombat && !f?.decede && (
                <span className="etiquette pointilles" title="Arrivé pendant le round : il tirera sa carte au prochain">
                  prochain round
                </span>
              )
            ) : carte.jouee ? (
              <span className="etiquette sans-cadre">a joué</span>
            ) : carte.attendue ? (
              <span className="etiquette sans-cadre">a attendu</span>
            ) : null}
            {(combat.gardes ?? []).includes(x.id) && (
              <span className="etiquette accent pointilles" title="Vétéran : garde sa carte au prochain round">
                🎖 garde
              </span>
            )}
            {f?.decede ? (
              <span className="etiquette danger">† {accorder(f, "mort", "morte")}</span>
            ) : (
              aTerre && <span className="etiquette danger">à terre</span>
            )}
            {horsCombat && <span className="etiquette danger">mort</span>}
          </>
        );
        return (
          <li key={cle} className={classes.join(" ")}>
            <div className="ligne-ordre-resume">
              {carte ? <button
                type="button"
                className="carte-initiative"
                data-carte-initiative={carte.valeur}
                disabled={!estMj}
                title={estMj ? (carte.jouee ? "Remettre la carte face visible" : "Retourner la carte (tour joué ou réaction)") : `Carte ${carte.valeur}`}
                onClick={() => emettre("mj:combat:retourner", { valeur: carte.valeur, jouee: !carte.jouee })}
              >
                {carte.valeur}
              </button> : (
                <span className="carte-initiative" title="Pas de carte ce round">
                  –
                </span>
              )}
              {aDetail ? (
                <button
                  type="button"
                  className="nom-participant nom-depliable"
                  aria-expanded={ouverte}
                  title={ouverte ? "Replier" : "Détails : santé, déplacement…"}
                  onClick={() => setDeplie(ouverte ? null : cle)}
                >
                  <Chevron ouvert={ouverte} />
                  {contenuNom}
                </button>
              ) : (
                <span className="nom-participant">
                  {/* Place du chevron, pour que les noms restent alignés. */}
                  <span className="place-chevron" aria-hidden="true" />
                  {contenuNom}
                </span>
              )}
            </div>
            {ouverte && (
              <div className="encadre ligne-ordre-detail">
                {f && reglerFiche && (
                  <ReglagePs
                    actuels={f.psActuels}
                    max={psMax(f)}
                    temporaires={f.psTemporaires}
                    suffixe=" PS"
                    changer={(n) => emettre("fiche:modifier", { joueurId: f.joueurId, modification: { champ: "psTotal", valeur: n } })}
                  />
                )}
                {estMj && x.ps && (
                  <ReglagePs
                    actuels={x.ps.actuels}
                    max={x.ps.max}
                    suffixe=" PS"
                    changer={(n) => emettre("mj:combat:modifier", { id: x.id, ps: { ...x.ps!, actuels: n } })}
                  />
                )}
                {estMj && x.type === "pnj" && <DetailPnjMj combattant={x} pions={pnj.pions(x)} fiche={pnj.fiche(x)} secret={secret} />}
                {estMj && x.type === "pj" && (
                  <DetailJoueurMj combat={combat} combattant={x} deplacementFiche={f ? deplacement(f) : null} emettre={emettre} />
                )}
                {estMj && <GarderCarte combat={combat} combattant={x} emettre={emettre} pour={nom(x)} />}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** MJ, dans le détail d'un PNJ de la bibliothèque : PS de chaque pion, fiche, attaques. */
function DetailPnjMj(props: { combattant: Combattant; pions: Pion[]; fiche: FichePnj | undefined; secret: boolean }) {
  const { pions, fiche, secret } = props;
  if (pions.length === 0 && !fiche) return null;
  return (
    <div className="detail-pnj-combat">
      {pions.map((p) => (
        <div key={p.id} className="pion-pnj-combat">
          <span className="nom-pion-combat">{p.nom}</span>
          <PsPion pion={p} />
          {p.pnjId && (
            <button type="button" className="secondaire" title="Ouvrir sa fiche à côté de la carte" aria-label={`Fiche de ${p.nom}`} onClick={() => ouvrirFichePion(p.id)}>
              📜
            </button>
          )}
          {fiche && <ActionsPnj fiche={fiche} pionId={p.id} secret={secret} compact />}
        </div>
      ))}
    </div>
  );
}

/** MJ, dans le détail d'un personnage joueur : déplacement restant et réaction (souvent hors de son tour). */
function DetailJoueurMj(props: {
  combat: DonneesCombat;
  combattant: Combattant;
  deplacementFiche: number | null;
  emettre: Emettre;
}) {
  const { combat, combattant, deplacementFiche, emettre } = props;
  const m = combat.mouvements[combattant.id];
  const reste = deplacementRestant(m, deplacementFiche);
  const total = deplacementDuRound(m, deplacementFiche);
  const peutReagir = cartesDe(combat, combattant.id).some((x) => !x.jouee);
  return (
    <>
      <span className="detail-deplacement" title="Déplacement restant ce round">
        🥾{" "}
        {reste !== null && total !== null ? (
          <>
            <strong>{reste}</strong>/{total} m{m?.course ? " · course" : ""}
            {m?.reaction && <span className="discret"> · réaction faite</span>}
          </>
        ) : (
          <span className="discret">famille à choisir</span>
        )}
      </span>
      {peutReagir && (
        <button
          type="button"
          className="secondaire"
          title="Réaction (parer, esquiver) : sa carte est retournée et il ne se déplace plus ce round"
          onClick={() => emettre("combat:reaction", { combattantId: combattant.id })}
        >
          Réaction
        </button>
      )}
    </>
  );
}

/**
 * Capacité héroïque Vétéran : garder sa carte au prochain tirage au lieu d'en tirer une nouvelle
 * (1 PV, retiré au moment du tirage). Seulement avec une seule carte par round.
 */
function GarderCarte(props: { combat: DonneesCombat; combattant: Combattant; emettre: Emettre; pour?: string }) {
  const { combat, combattant, emettre, pour } = props;
  const { fiche } = useNoms();
  const siennes = cartesDe(combat, combattant.id);
  // Seulement pour un personnage joueur dont la fiche a la capacité Vétéran cochée.
  if (combattant.type !== "pj" || !possede(fiche(combattant), "veteran")) return null;
  if (combat.phase !== "round" || combattant.nbCartes !== 1 || siennes.length !== 1) return null;
  const garde = (combat.gardes ?? []).includes(combattant.id);
  return (
    <Bascule
      actif={garde}
      aide="Capacité héroïque Vétéran : au prochain round, garder cette carte au lieu d'en tirer une nouvelle (1 PV, retiré au tirage)"
      surChangement={(garder) => emettre("combat:garderCarte", { combattantId: combattant.id, garder })}
    >
      🎖 {pour ? `${pour} garde sa carte` : "Garder ma carte"} ({siennes[0].valeur}) · 1 PV
    </Bascule>
  );
}

/** Actions de celui dont c'est le tour, et déplacement du round pour son personnage. */
function MesActions(props: { combat: DonneesCombat; moiId: number; estMj: boolean; emettre: Emettre }) {
  const { combat, moiId, estMj, emettre } = props;
  const { nom, fiche } = useNoms();
  const mesNumeros = useMiens(moiId);
  const [attente, setAttente] = useState("");
  const courante = carteCourante(combat);
  const duTour = courante ? combat.combattants.find((x) => x.id === courante.combattantId) : undefined;
  const monTour = !!duTour && (estMj || (duTour.type === "pj" && mesNumeros.includes(duTour.joueurId ?? -1)));
  const echangeables = cartesPourAttendre(combat);
  // Un joueur peut avoir plusieurs personnages dans le combat : une ligne d'actions pour chacun.
  const miens = estMj ? [] : combat.combattants.filter((x) => x.type === "pj" && mesNumeros.includes(x.joueurId ?? -1));
  const nomSi = (x: Combattant) => (miens.length > 1 ? nom(x) : undefined);

  return (
    <div className="mes-actions">
      {courante && duTour ? (
        <p className={monTour && !estMj ? "a-toi" : undefined}>
          {monTour && !estMj ? (
            <strong>{miens.length > 1 ? `C'est le tour de ${nom(duTour)} !` : "C'est ton tour !"}</strong>
          ) : (
            <>
              Au tour de <strong>{nom(duTour)}</strong> (carte {courante.valeur})
            </>
          )}
        </p>
      ) : (
        <p className="discret">Tout le monde a joué : round terminé.</p>
      )}

      {monTour && courante && (
        <div className="boutons-tour">
          <button type="button" onClick={() => emettre("combat:terminerTour")}>
            {estMj ? "Tour suivant" : "J'ai joué"}
          </button>
          {echangeables.length > 0 && (
            <span className="attendre">
              <select value={attente} onChange={(e) => setAttente(e.target.value)} aria-label="Attendre : échanger avec">
                <option value="">Attendre…</option>
                {echangeables.map((c) => {
                  const x = combat.combattants.find((y) => y.id === c.combattantId);
                  return (
                    <option key={c.valeur} value={c.valeur}>
                      échanger avec {x ? nom(x) : "?"} (carte {c.valeur})
                    </option>
                  );
                })}
              </select>
              <button
                type="button"
                className="secondaire"
                disabled={attente === ""}
                onClick={() => {
                  emettre("combat:attendre", { valeur: Number(attente) });
                  setAttente("");
                }}
              >
                Attendre
              </button>
            </span>
          )}
        </div>
      )}

      {/* Round de repos (une action) : à son tour, pour un personnage joueur debout. */}
      {duTour?.type === "pj" && monTour && combat.phase === "round" && fiche(duTour) && <RoundDeRepos fiche={fiche(duTour)!} estMj={estMj} />}
      {/* À 0 PS, à son tour : le jet contre la mort (le joueur, ou le MJ à sa place). */}
      {duTour?.type === "pj" && monTour && combat.phase === "round" && fiche(duTour) && (
        <JetsMort fiche={fiche(duTour)!} peutLancer estMj={estMj} compact />
      )}
      {miens.map((x) => (
        <Fragment key={x.id}>
          {combat.phase === "round" && <MonDeplacement combat={combat} combattant={x} emettre={emettre} fiche={fiche(x)} pour={nomSi(x)} nomVisible />}
          <GarderCarte combat={combat} combattant={x} emettre={emettre} pour={nomSi(x)} />
        </Fragment>
      ))}
      {/* MJ : pendant le tour d'un joueur, il peut jouer à sa place (course, réaction, déplacement). */}
      {estMj && duTour?.type === "pj" && combat.phase === "round" && (
        <MonDeplacement combat={combat} combattant={duTour} emettre={emettre} fiche={fiche(duTour)} pour={nom(duTour)} />
      )}
    </div>
  );
}

function MonDeplacement(props: {
  combat: DonneesCombat;
  combattant: Combattant;
  emettre: Emettre;
  fiche: ReturnType<ReturnType<typeof useNoms>["fiche"]>;
  /** MJ qui joue à la place du joueur : nom du personnage dans le titre. */
  pour?: string;
  /** Joueur à plusieurs personnages : le nom est écrit devant les boutons. */
  nomVisible?: boolean;
}) {
  // Le déplacement restant n'est plus écrit ici (interface allégée, 29 novembre) : il reste
  // dans le détail d'un personnage (MJ) et, sur la carte, la trace devient rouge au-delà.
  const { combat, combattant, emettre, pour } = props;
  const m = combat.mouvements[combattant.id];
  const peutReagir = cartesDe(combat, combattant.id).some((x) => !x.jouee);
  if (!m) return null;
  return (
    <div className="mon-deplacement">
      <div className="boutons-tour" aria-label={pour ? `Actions de ${pour}` : undefined}>
        {props.nomVisible && pour && <span className="petit discret">{pour} :</span>}
        <Bascule
          actif={m.course}
          desactive={m.reaction}
          aide="Action Course : déplacement doublé ce round"
          surChangement={(course) => emettre("combat:course", { combattantId: combattant.id, course })}
        >
          🏃 Course
        </Bascule>
        <button
          type="button"
          className="secondaire"
          disabled={!peutReagir}
          title="Parer ou esquiver : ta carte est retournée et tu ne te déplaces plus ce round"
          onClick={() => emettre("combat:reaction", { combattantId: combattant.id })}
        >
          Réaction
        </button>
      </div>
    </div>
  );
}

export function Combat({ moiId, estMj }: { moiId: number; estMj: boolean }) {
  const combat = useEtat("combat");
  const [erreur, setErreur] = useState<string | null>(null);
  const [voirParticipants, setVoirParticipants] = useState(false);
  // Le combat se joue sur la scène montrée aux joueurs : sans scène immersive montrée, pas de carte.
  const sceneMontree = useEtat("scene");
  const scenes = useEtat("scenes");
  const prepareeId = useEtat("scenePreparee");
  const [avertir, setAvertir] = useState(false);
  const avecCarte = sceneMontree?.type === "immersive";
  const prepareeImmersive =
    prepareeId && prepareeId !== sceneMontree?.id ? scenes?.find((x) => x.id === prepareeId && x.type === "immersive") : undefined;

  const emettre: Emettre = (evenement, donnees = {}) =>
    (socket.emit as (e: string, d: object, r: (r: Reponse) => void) => void)(evenement, donnees, (r: Reponse) =>
      setErreur(r.ok ? null : r.erreur),
    );

  // Hors combat : une seule ligne pour le MJ, rien pour les joueurs.
  if (!combat) {
    if (!estMj) return null;
    const commencer = () => {
      setAvertir(false);
      emettre("mj:combat:commencer");
    };
    return (
      <section className="carte combat combat-vide">
        <div className="combat-vide-ligne">
          <span className="discret">⚔️ Pas de combat</span>
          {!avertir && (
            <button type="button" className="secondaire" onClick={() => (avecCarte ? commencer() : setAvertir(true))}>
              Commencer
            </button>
          )}
        </div>
        {/* Pas de scène immersive montrée : on prévient avant de commencer sans carte. */}
        {avertir && (
          <div className="encadre attente avertissement-combat">
            {prepareeImmersive ? (
              <p>
                Le combat se joue sur la scène <strong>montrée aux joueurs</strong>, et « {prepareeImmersive.nom} » est seulement en
                préparation.
              </p>
            ) : (
              <p>
                Aucune carte n'est montrée aux joueurs : le combat se jouera <strong>sans carte</strong> (pas de pions, ni de
                déplacements suivis).
              </p>
            )}
            <div className="boutons-tour">
              {prepareeImmersive && (
                <button
                  type="button"
                  onClick={() =>
                    socket.emit("mj:montrerScene", { id: prepareeImmersive.id }, (r: Reponse) => {
                      if (!r.ok) {
                        setErreur(r.erreur);
                        return;
                      }
                      preparerScene(null);
                      commencer();
                    })
                  }
                >
                  Montrer cette scène et commencer
                </button>
              )}
              <button type="button" className="secondaire" onClick={commencer}>
                Commencer sans carte
              </button>
              <button type="button" className="lien" onClick={() => setAvertir(false)}>
                Annuler
              </button>
            </div>
          </div>
        )}
        {erreur && <p className="erreur">{erreur}</p>}
      </section>
    );
  }

  const titre =
    combat.phase === "preparation"
      ? "Combat : préparation"
      : combat.phase === "surprise"
        ? "Combat : surprise"
        : `Combat · round ${combat.round}`;

  return (
    <section className="carte combat">
      <h2>
        {titre}
        {estMj && !avecCarte && (
          <span className="etiquette attente" title="Aucune scène immersive montrée aux joueurs : pas de pions ni de déplacements suivis">
            sans carte
          </span>
        )}
      </h2>

      {combat.phase === "preparation" &&
        (estMj ? (
          <>
            <Participants combat={combat} emettre={emettre} />
            <button type="button" className="bouton-lancer" onClick={() => emettre("mj:combat:tirer")}>
              Tirer l'initiative
            </button>
          </>
        ) : (
          <p className="discret">Le MJ prépare le combat…</p>
        ))}

      {combat.phase === "surprise" && <ChoixSurprise combat={combat} moiId={moiId} estMj={estMj} emettre={emettre} />}

      {combat.phase === "round" && (
        <>
          <Ordre combat={combat} moiId={moiId} estMj={estMj} emettre={emettre} />
          <MesActions combat={combat} moiId={moiId} estMj={estMj} emettre={emettre} />
          {estMj && voirParticipants && <Participants combat={combat} emettre={emettre} />}
        </>
      )}

      {/* MJ : actions du combat, sur une seule ligne. */}
      {estMj && (
        <div className="actions-combat-mj">
          {combat.phase === "round" && (
            <>
              <button
                type="button"
                className={carteCourante(combat) !== null ? "secondaire" : "bouton-round"}
                disabled={carteCourante(combat) !== null}
                title={
                  carteCourante(combat) !== null
                    ? "Disponible quand tout le monde a joué (ou retourne les cartes restantes)"
                    : "Nouveau tirage d'initiative"
                }
                onClick={() => emettre("mj:combat:tirer")}
              >
                Round suivant
              </button>
              <button type="button" className="lien" onClick={() => setVoirParticipants((v) => !v)}>
                {voirParticipants ? "Masquer les participants" : "Participants…"}
              </button>
            </>
          )}
          <BoutonConfirmer
            variante="lien"
            confirmation="Confirmer : fin du combat"
            surConfirmer={() => {
              emettre("mj:combat:finir");
            }}
          >
            Fin du combat
          </BoutonConfirmer>
        </div>
      )}
      {erreur && <p className="erreur">{erreur}</p>}
    </section>
  );
}

/** Round de repos à son tour de combat (compte comme une action) : 1D6 PV, une fois par intervalle. */
function RoundDeRepos({ fiche, estMj }: { fiche: Fiche; estMj: boolean }) {
  const intervalle = useIntervalle();
  const [erreur, setErreur] = useState<string | null>(null);
  if (fiche.psActuels === 0 || fiche.decede) return null;
  const deja = dejaPris(fiche, "round", intervalle);
  return (
    <div className="boutons-tour">
      <button
        type="button"
        className="secondaire"
        disabled={deja}
        title={
          deja
            ? `Round de repos déjà pris pendant cet intervalle : de nouveau possible au prochain intervalle de l'horloge${estMj ? " (le MJ peut passer outre depuis la fiche)" : ""}`
            : "Une action : 1D6 PV, une fois par intervalle"
        }
        onClick={() =>
          socket.emit("repos:prendre", { joueurId: fiche.joueurId, sorte: "round" }, (r: Reponse) => setErreur(r.ok ? null : r.erreur))
        }
      >
        😮‍💨 Round de repos
      </button>
      {erreur && <p className="erreur">{erreur}</p>}
    </div>
  );
}
