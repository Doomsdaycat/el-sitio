// Fiches de personnage : un onglet par personnage, modifiables par le joueur concerné et le MJ.
// L'écran ne change rien de lui-même : chaque modification part au serveur, qui renvoie la fiche.

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  AGES,
  bonusDegats,
  CARAC_MAX,
  CARAC_MIN,
  CARACS,
  COMPETENCES,
  deplacement,
  etatGenant,
  FAMILLES,
  NIVEAU_MAX,
  NIVEAU_MIN,
  niveauCompetence,
  nomFiche,
  NOMS_CARACS,
  PROFESSIONS,
  psMax,
  pvMax,
  TEXTE_COURT_MAX,
  TEXTE_LONG_MAX,
  HEROIQUES,
  encombrement,
  MAX_FIXE_MAX,
  OBJETS_MAX,
  POIDS_MAX,
  MAX_FIXE_MIN,
  PHRASE_MAX,
  PIECES_MAX,
  valeurBourse,
  type Carac,
  type CibleJetFiche,
  type IdCompetence,
  type Fiche,
  type ModificationFiche,
} from "../../shared/fiche.ts";
import { ETATS } from "../../shared/jets.ts";
import type { Reponse } from "../../shared/messages.ts";
import { socket } from "./connexion.ts";
import { apresJet, useEtat } from "./etat.ts";
import { Bascule } from "./Bascule.tsx";
import { JetsMort } from "./JetsMort.tsx";

// ---------------------------------------------------------------------------
// Champs : on garde ce que la personne tape tant qu'elle est dans le champ,
// et on l'envoie au serveur en sortant du champ (ou avec Entrée).

function ChampNombre(props: {
  valeur: number | null;
  min: number;
  max: number;
  surValider: (n: number | null) => void;
  videAutorise?: boolean;
  placeholder?: string;
  desactive?: boolean;
  label: string;
  classe?: string;
  /** Nombre de chiffres qu'on peut taper (2 par défaut). */
  chiffres?: number;
}) {
  const { valeur, min, max, surValider, videAutorise, placeholder, desactive, label, classe, chiffres = 2 } = props;
  const [brouillon, setBrouillon] = useState<string | null>(null);

  function valider() {
    if (brouillon === null) return;
    const texte = brouillon.trim();
    setBrouillon(null);
    if (texte === "") {
      if (videAutorise && valeur !== null) surValider(null);
      return;
    }
    const n = Number(texte);
    if (n !== valeur) surValider(n);
  }

  return (
    <input
      className={`champ-nombre ${classe ?? ""}`}
      inputMode="numeric"
      aria-label={label}
      title={`${label} (${min} à ${max})`}
      disabled={desactive}
      placeholder={placeholder}
      value={brouillon ?? (valeur === null ? "" : String(valeur))}
      onFocus={(e) => {
        setBrouillon(valeur === null ? "" : String(valeur));
        e.currentTarget.select();
      }}
      onChange={(e) => setBrouillon(e.target.value.replace(/\D/g, "").slice(0, chiffres))}
      onBlur={valider}
      onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          setBrouillon(null);
          e.currentTarget.blur();
        }
      }}
    />
  );
}

function ChampTexte(props: {
  valeur: string;
  max: number;
  surValider: (texte: string) => void;
  multiligne?: boolean;
  desactive?: boolean;
  label: string;
  placeholder?: string;
}) {
  const { valeur, max, surValider, multiligne, desactive, label, placeholder } = props;
  const [brouillon, setBrouillon] = useState<string | null>(null);
  const minuterie = useRef<number | undefined>(undefined);

  function envoyer(texte: string) {
    window.clearTimeout(minuterie.current);
    if (texte !== valeur) surValider(texte);
  }

  // Pour les grandes zones, on enregistre aussi pendant la frappe (après une courte pause).
  function changer(texte: string) {
    setBrouillon(texte);
    if (multiligne) {
      window.clearTimeout(minuterie.current);
      minuterie.current = window.setTimeout(() => envoyer(texte), 1500);
    }
  }

  useEffect(() => () => window.clearTimeout(minuterie.current), []);

  const commun = {
    "aria-label": label,
    disabled: desactive,
    maxLength: max,
    placeholder,
    value: brouillon ?? valeur,
    onFocus: () => setBrouillon(valeur),
    onBlur: () => {
      if (brouillon !== null) envoyer(brouillon);
      setBrouillon(null);
    },
  };

  return multiligne ? (
    <textarea {...commun} rows={5} onChange={(e) => changer(e.target.value)} />
  ) : (
    <input
      {...commun}
      onChange={(e) => changer(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
    />
  );
}


// ---------------------------------------------------------------------------
// Petits éléments de la fiche

/** Bonus aux dégâts affiché comme dans le livre : « +1D4 », ou « — » sans bonus. */
const signe = (bonus: string | null) => (bonus ? `+${bonus}` : "—");

/** Initiales du médaillon : deux lettres au plus. */
function initiales(nom: string): string {
  const mots = nom.split(/[\s-]+/).filter(Boolean);
  return ((mots[0]?.[0] ?? "?") + (mots[1]?.[0] ?? "")).toUpperCase();
}

/** Nom cliquable pour lancer, ou simple texte si on ne peut pas lancer depuis cette fiche. */
function BoutonJet(p: {
  cible: CibleJetFiche;
  titre: string;
  lancer: ((cible: CibleJetFiche) => void) | null;
  children: React.ReactNode;
}) {
  if (!p.lancer) return <span className="nom-jet">{p.children}</span>;
  const lancer = p.lancer;
  return (
    <button type="button" className="bouton-jet" title={p.titre} onClick={() => lancer(p.cible)}>
      {p.children}
    </button>
  );
}

/** Marqueur de progression : une étincelle qui s'éveille (Dragon ou Démon, ou clic). */
function Progression(p: { actif: boolean; nom: string; modifiable: boolean; surChangement: (actif: boolean) => void }) {
  const aide = p.actif
    ? `${p.nom} : marqueur de progression (jet de progression en fin de séance)`
    : `${p.nom} : pas de marqueur de progression`;
  return (
    <button
      type="button"
      className={p.actif ? "progression actif" : "progression"}
      aria-pressed={p.actif}
      aria-label={aide}
      title={aide}
      disabled={!p.modifiable}
      onClick={() => p.surChangement(!p.actif)}
    >
      ✨
    </button>
  );
}

function LigneCompetence(p: {
  id: string;
  nom: string;
  carac: Carac;
  niveau: number;
  base: boolean;
  cible: CibleJetFiche;
  fiche: Fiche;
  lancer: ((cible: CibleJetFiche) => void) | null;
  modifier: (m: ModificationFiche) => void;
  surNiveau: (n: number | null) => void;
  /** Bouton pour retirer la ligne (écoles de magie). */
  retirer?: () => void;
}) {
  const { fiche, lancer } = p;
  const etat = etatGenant(fiche, p.carac);
  return (
    <li className={lancer ? "ligne-competence lancable" : "ligne-competence"}>
      <Progression
        actif={fiche.progression.includes(p.id)}
        nom={p.nom}
        modifiable={lancer !== null}
        surChangement={(actif) => p.modifier({ champ: "progression", id: p.id, actif })}
      />
      <BoutonJet cible={p.cible} titre={`Lancer ${p.nom} (${p.niveau})`} lancer={lancer}>
        {p.nom}
      </BoutonJet>
      {lancer && <span className="indice-lancer">lancer</span>}
      {etat && (
        <span className="etiquette danger" title={`Fléau : ${ETATS.find((e) => e.id === etat)?.nom}`}>
          fléau
        </span>
      )}
      <span className="carac-competence">{p.carac}</span>
      <ChampNombre
        label={p.nom}
        valeur={p.base ? null : p.niveau}
        placeholder={String(p.niveau)}
        min={NIVEAU_MIN}
        max={NIVEAU_MAX}
        videAutorise={p.retirer === undefined}
        desactive={lancer === null}
        classe={p.base ? "base" : ""}
        surValider={p.surNiveau}
      />
      {p.retirer && (
        <button type="button" className="lien" aria-label={`Retirer ${p.nom}`} onClick={p.retirer}>
          ✕
        </button>
      )}
    </li>
  );
}

/** Jauge de PS ou de PV : − barre +, valeur actuelle et maximum (modifiable). */
function Jauge(p: {
  sigle: "PS" | "PV";
  nom: string;
  actuel: number;
  max: number;
  maxParDefaut: number;
  maxFixe: number | null;
  modifiable: boolean;
  surActuel: (n: number) => void;
  surMax: (n: number | null) => void;
}) {
  const part = p.max > 0 ? Math.min(100, (p.actuel / p.max) * 100) : 0;
  return (
    <div className={p.sigle === "PS" ? "jauge ps" : "jauge pv"}>
      <span className="jauge-sigle" title={p.nom}>
        {p.sigle}
      </span>
      {p.modifiable && (
        <button type="button" className="secondaire" disabled={p.actuel <= 0} aria-label={`${p.nom} : moins 1`} onClick={() => p.surActuel(p.actuel - 1)}>
          −
        </button>
      )}
      <span className="jauge-barre" aria-hidden="true">
        <span style={{ width: `${part}%` }} />
      </span>
      {p.modifiable && (
        <button type="button" className="secondaire" disabled={p.actuel >= p.max} aria-label={`${p.nom} : plus 1`} onClick={() => p.surActuel(p.actuel + 1)}>
          +
        </button>
      )}
      <span className={p.actuel === 0 ? "jauge-chiffre vide" : "jauge-chiffre"}>
        {p.actuel} /{" "}
        <ChampNombre
          label={`${p.nom} maximum (vide : ${p.maxParDefaut}, la valeur de ${p.sigle === "PS" ? "CON" : "VOL"})`}
          valeur={p.maxFixe}
          placeholder={String(p.maxParDefaut)}
          min={MAX_FIXE_MIN}
          max={MAX_FIXE_MAX}
          videAutorise
          desactive={!p.modifiable}
          classe={p.maxFixe === null ? "max base" : "max"}
          surValider={p.surMax}
        />
      </span>
    </div>
  );
}

/** Bloc de compétences replié : on montre celles qu'on a travaillées (niveau ou progression). */
function useRepli(fiche: Fiche, ids: string[]): { visibles: (id: string) => boolean; cachees: number; deplie: boolean; basculer: () => void } {
  const [deplie, setDeplie] = useState(false);
  const travaillees = ids.filter((id) => fiche.competences[id as IdCompetence] !== undefined || fiche.progression.includes(id));
  // Fiche neuve : rien n'est encore travaillé, on montre tout.
  const toutes = deplie || travaillees.length === 0;
  return {
    visibles: (id) => toutes || travaillees.includes(id),
    cachees: toutes ? 0 : ids.length - travaillees.length,
    deplie: deplie && travaillees.length > 0,
    basculer: () => setDeplie((d) => !d),
  };
}

// ---------------------------------------------------------------------------
// Inventaire (F2) : objets et encombrement

function Inventaire(p: {
  fiche: Fiche;
  modifiable: boolean;
  modifier: (m: ModificationFiche) => void;
  repondre: (r: Reponse) => void;
}) {
  const { fiche, modifiable, modifier } = p;
  const [nom, setNom] = useState("");
  const [poids, setPoids] = useState(1);
  const e = encombrement(fiche);

  function ajouter(ev: FormEvent) {
    ev.preventDefault();
    socket.emit(
      "fiche:modifier",
      { joueurId: fiche.joueurId, modification: { champ: "ajouterObjet", nom, poids } },
      (r: Reponse) => {
        p.repondre(r);
        if (r.ok) {
          setNom("");
          setPoids(1);
        }
      },
    );
  }

  return (
    <section className="carte fiche-bloc">
      <div className="fiche-bloc-titre">
        <h3>Inventaire</h3>
        <span
          className={e.surcharge ? "encombrement surcharge" : "encombrement"}
          title={`Capacité : moitié de la FOR (arrondie au-dessus)${fiche.sacADos ? " + 2 (sac à dos)" : ""}`}
        >
          {e.porte} / {e.limite} objets
          {e.surcharge && <span className="etiquette danger">surchargé</span>}
        </span>
      </div>
      {e.surcharge && (
        <p className="petit avertissement-encombrement">
          Surchargé : un jet de FOR à chaque déplacement en combat ou marche de voyage ; en cas d'échec, lâcher sa
          charge ou rester sur place.
        </p>
      )}
      <ul className="liste-objets">
        {fiche.inventaire.map((o) => (
          <li key={o.id} className="ligne-objet">
            <ChampTexte
              label="Objet"
              valeur={o.nom}
              max={TEXTE_COURT_MAX}
              desactive={!modifiable}
              surValider={(v) => modifier({ champ: "objet", id: o.id, nom: v, poids: o.poids })}
            />
            <ChampNombre
              label={`Poids de ${o.nom} (1 = objet ordinaire)`}
              valeur={o.poids}
              min={1}
              max={POIDS_MAX}
              chiffres={1}
              desactive={!modifiable}
              classe={o.poids > 1 ? "poids lourd" : "poids"}
              surValider={(n) => n !== null && modifier({ champ: "objet", id: o.id, nom: o.nom, poids: n })}
            />
            {modifiable && (
              <button type="button" className="lien" aria-label={`Retirer ${o.nom}`} onClick={() => modifier({ champ: "retirerObjet", id: o.id })}>
                ✕
              </button>
            )}
          </li>
        ))}
        {e.pieces > 0 && (
          <li className="ligne-objet discret" title="Les pièces comptent pour un objet par centaine">
            <span className="nom-objet">Pièces de la bourse</span>
            <span className="poids-fixe">{e.pieces}</span>
          </li>
        )}
      </ul>
      {fiche.inventaire.length === 0 && e.pieces === 0 && <p className="discret petit">Aucun objet.</p>}
      {modifiable && fiche.inventaire.length < OBJETS_MAX && (
        <form className="ajout-objet" onSubmit={ajouter}>
          <input value={nom} onChange={(ev) => setNom(ev.target.value)} maxLength={TEXTE_COURT_MAX} placeholder="Nouvel objet (ex. : Corde, 10 m)" aria-label="Nouvel objet" />
          <select value={poids} onChange={(ev) => setPoids(Number(ev.target.value))} aria-label="Poids" title="Poids : 1 pour un objet ordinaire, plus pour un objet lourd">
            {Array.from({ length: POIDS_MAX }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n === 1 ? "poids 1" : `lourd ${n}`}
              </option>
            ))}
          </select>
          <button type="submit" className="secondaire" disabled={nom.trim() === ""}>
            Ajouter
          </button>
        </form>
      )}
      <div className="ligne-heroique">
        <Bascule actif={fiche.sacADos} desactive={!modifiable} aide="Un sac à dos augmente de 2 la capacité (il ne compte pas lui-même)" surChangement={(a) => modifier({ champ: "sacADos", actif: a })}>
          Sac à dos (+2)
        </Bascule>
      </div>
      <label className="champ-fiche">
        <span>Objets minuscules</span>
        <ChampTexte label="Objets minuscules" valeur={fiche.minuscules} max={PHRASE_MAX} desactive={!modifiable} placeholder={modifiable ? "Ne comptent pas (ex. : clé, dé pipé)" : "—"} surValider={(v) => modifier({ champ: "minuscules", valeur: v })} />
      </label>
      <label className="champ-fiche">
        <span>Souvenir</span>
        <ChampTexte label="Souvenir" valeur={fiche.souvenir} max={PHRASE_MAX} desactive={!modifiable} placeholder={modifiable ? "Une fois par séance : récupérer d'un état de plus au repos" : "—"} surValider={(v) => modifier({ champ: "souvenir", valeur: v })} />
      </label>
      <p className="discret petit">Armes à portée de main, armure, heaume et objets minuscules ne comptent pas.</p>
    </section>
  );
}

// ---------------------------------------------------------------------------
// La fiche

function FicheVue(props: {
  fiche: Fiche;
  nomJoueur: string | null;
  modifiable: boolean;
  estMj: boolean;
}) {
  const { fiche, nomJoueur, modifiable, estMj: estMjFiche } = props;
  const reglages = useEtat("reglages");
  const cibleOpposition = useEtat("cibleOpposition");
  const [erreur, setErreur] = useState<string | null>(null);
  const [nouvelleEcole, setNouvelleEcole] = useState("");
  const [niveauEcole, setNiveauEcole] = useState("");

  function repondre(r: Reponse) {
    setErreur(r.ok ? null : r.erreur);
  }

  function modifier(modification: ModificationFiche) {
    socket.emit("fiche:modifier", { joueurId: fiche.joueurId, modification }, repondre);
  }

  function lancer(cible: CibleJetFiche) {
    socket.emit(
      "jet:fiche",
      {
        joueurId: fiche.joueurId,
        cible,
        faveurs: reglages.faveurs,
        fleaux: reglages.fleaux,
        secret: reglages.secret,
        opposeA: cibleOpposition?.id ?? null,
        ouverte: cibleOpposition !== null && reglages.ouverte,
      },
      (r: Reponse) => {
        repondre(r);
        if (r.ok) apresJet();
      },
    );
  }

  function ajouterEcole(e: FormEvent) {
    e.preventDefault();
    socket.emit(
      "fiche:modifier",
      {
        joueurId: fiche.joueurId,
        modification: { champ: "ajouterEcole", nom: nouvelleEcole, niveau: Number(niveauEcole) },
      },
      (r: Reponse) => {
        repondre(r);
        if (r.ok) {
          setNouvelleEcole("");
          setNiveauEcole("");
        }
      },
    );
  }

  const lanceur = modifiable ? lancer : null;
  const dep = deplacement(fiche);
  const generales = COMPETENCES.filter((c) => !c.arme);
  const armes = COMPETENCES.filter((c) => c.arme);
  const repliGenerales = useRepli(fiche, generales.map((c) => c.id));
  const repliArmes = useRepli(fiche, armes.map((c) => c.id));
  const nom = nomFiche(fiche, nomJoueur);
  const totalPa = valeurBourse(fiche.bourse) / 10;

  const ligneCompetence = (c: (typeof COMPETENCES)[number]) => {
    const { niveau, base } = niveauCompetence(fiche, c.id);
    return (
      <LigneCompetence
        key={c.id}
        id={c.id}
        nom={c.nom}
        carac={c.carac}
        niveau={niveau}
        base={base}
        cible={{ type: "competence", id: c.id }}
        fiche={fiche}
        lancer={lanceur}
        modifier={modifier}
        surNiveau={(n) => modifier({ champ: "competence", id: c.id, valeur: n })}
      />
    );
  };

  const boutonRepli = (r: ReturnType<typeof useRepli>) =>
    (r.cachees > 0 || r.deplie) && (
      <li>
        <button type="button" className="lien repli-competences" onClick={r.basculer}>
          {r.deplie ? "Replier" : `… ${r.cachees} autres`}
        </button>
      </li>
    );

  return (
    <div className="fiche">
      {erreur && <p className="erreur">{erreur}</p>}
      {!modifiable && (
        <p className="discret petit">Fiche en lecture seule : seuls son joueur et le MJ peuvent la modifier.</p>
      )}

      {/* En-tête : médaillon, nom, identité, apparence et faiblesse ; jauges à droite. */}
      <section className="carte fiche-entete">
        <div className="medaillon" aria-hidden="true">
          {initiales(nom)}
        </div>
        <div className="fiche-qui">
          <div className="fiche-nom">
            <ChampTexte
              label="Nom du personnage"
              valeur={fiche.nomPersonnage}
              max={TEXTE_COURT_MAX}
              desactive={!modifiable}
              placeholder={`Personnage de ${nomJoueur ?? "?"}`}
              surValider={(v) => modifier({ champ: "nomPersonnage", valeur: v })}
            />
          </div>
          <div className="fiche-identite">
            <select aria-label="Famille" value={fiche.famille} disabled={!modifiable} onChange={(e) => modifier({ champ: "famille", valeur: e.target.value })}>
              <option value="">Famille ?</option>
              {FAMILLES.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.nom}
                </option>
              ))}
            </select>
            <select aria-label="Profession" value={fiche.profession} disabled={!modifiable} onChange={(e) => modifier({ champ: "profession", valeur: e.target.value })}>
              <option value="">Profession ?</option>
              {PROFESSIONS.map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </select>
            <select aria-label="Âge" value={fiche.age} disabled={!modifiable} onChange={(e) => modifier({ champ: "age", valeur: e.target.value })}>
              <option value="">Âge ?</option>
              {AGES.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
            {nomJoueur && <span className="discret petit">joué par {nomJoueur}</span>}
          </div>
          <div className="fiche-apparence">
            <ChampTexte
              label="Apparence"
              valeur={fiche.apparence}
              max={PHRASE_MAX}
              desactive={!modifiable}
              placeholder={modifiable ? "Une phrase qui décrit ton personnage…" : ""}
              surValider={(v) => modifier({ champ: "apparence", valeur: v })}
            />
          </div>
          <label className="fiche-faiblesse">
            <span>Faiblesse :</span>
            <ChampTexte
              label="Faiblesse"
              valeur={fiche.faiblesse}
              max={PHRASE_MAX}
              desactive={!modifiable}
              placeholder={modifiable ? "facultatif" : "—"}
              surValider={(v) => modifier({ champ: "faiblesse", valeur: v })}
            />
          </label>
        </div>
        <div className="fiche-jauges">
          <Jauge
            sigle="PS"
            nom="Points de santé"
            actuel={fiche.psActuels}
            max={psMax(fiche)}
            maxParDefaut={fiche.caracs.CON}
            maxFixe={fiche.psMaxFixe}
            modifiable={modifiable}
            surActuel={(n) => modifier({ champ: "ps", valeur: n })}
            surMax={(n) => modifier({ champ: "psMax", valeur: n })}
          />
          <Jauge
            sigle="PV"
            nom="Points de volonté"
            actuel={fiche.pvActuels}
            max={pvMax(fiche)}
            maxParDefaut={fiche.caracs.VOL}
            maxFixe={fiche.pvMaxFixe}
            modifiable={modifiable}
            surActuel={(n) => modifier({ champ: "pv", valeur: n })}
            surMax={(n) => modifier({ champ: "pvMax", valeur: n })}
          />
        </div>
      </section>

      <JetsMort fiche={fiche} peutLancer={modifiable} estMj={estMjFiche} />

      {/* Caractéristiques (chacune avec son état), puis les valeurs calculées. */}
      <section className="fiche-caracs">
        {CARACS.map((c) => {
          const etat = ETATS.find((e) => e.carac === c)!;
          const actif = fiche.etats.includes(etat.id);
          return (
            <div key={c} className={actif ? "carte-carac genee" : "carte-carac"}>
              <BoutonJet cible={{ type: "carac", carac: c }} titre={`Jet de ${NOMS_CARACS[c]}`} lancer={lanceur}>
                {c}
              </BoutonJet>
              <ChampNombre
                label={NOMS_CARACS[c]}
                valeur={fiche.caracs[c]}
                min={CARAC_MIN}
                max={CARAC_MAX}
                desactive={!modifiable}
                classe="grand"
                surValider={(n) => n !== null && modifier({ champ: "carac", carac: c, valeur: n })}
              />
              <Bascule
                petit
                ton="danger"
                actif={actif}
                desactive={!modifiable}
                aide={`État ${etat.nom} : un fléau sur les jets de ${etat.carac}`}
                surChangement={(a) => modifier({ champ: "etat", etat: etat.id, actif: a })}
              >
                {etat.nom}
              </Bascule>
            </div>
          );
        })}
        <div className="carte-carac calculee" title="Déplacement : famille, modifié par l'AGI">
          <span className="nom-jet">Déplac.</span>
          <span className="valeur-calculee">{dep === null ? "—" : `${dep} m`}</span>
        </div>
        <div className="carte-carac calculee" title="Bonus aux dégâts des armes de FOR">
          <span className="nom-jet">Bonus FOR</span>
          <span className="valeur-calculee">{signe(bonusDegats(fiche.caracs.FOR))}</span>
        </div>
        <div className="carte-carac calculee" title="Bonus aux dégâts des armes d'AGI">
          <span className="nom-jet">Bonus AGI</span>
          <span className="valeur-calculee">{signe(bonusDegats(fiche.caracs.AGI))}</span>
        </div>
      </section>

      <div className="fiche-colonnes">
        {/* Gauche : ce qu'on lance. */}
        <div className="fiche-colonne">
          <section className="carte fiche-bloc">
            <div className="fiche-bloc-titre">
              <h3>Compétences</h3>
              <span className="discret petit">✨ = progression · vide = chance de base</span>
            </div>
            <ul className="liste-competences">
              {generales.filter((c) => repliGenerales.visibles(c.id)).map(ligneCompetence)}
              {boutonRepli(repliGenerales)}
            </ul>
            <h4>Compétences d'armes</h4>
            <ul className="liste-competences">
              {armes.filter((c) => repliArmes.visibles(c.id)).map(ligneCompetence)}
              {boutonRepli(repliArmes)}
            </ul>
            <h4>Écoles de magie</h4>
            <ul className="liste-competences">
              {fiche.ecoles.map((e) => (
                <LigneCompetence
                  key={e.id}
                  id={e.id}
                  nom={e.nom}
                  carac="INT"
                  niveau={e.niveau}
                  base={false}
                  cible={{ type: "ecole", id: e.id }}
                  fiche={fiche}
                  lancer={lanceur}
                  modifier={modifier}
                  surNiveau={(n) => n !== null && modifier({ champ: "ecole", id: e.id, nom: e.nom, niveau: n })}
                  retirer={modifiable ? () => modifier({ champ: "retirerEcole", id: e.id }) : undefined}
                />
              ))}
            </ul>
            {fiche.ecoles.length === 0 && !modifiable && <p className="discret petit">Aucune.</p>}
            {modifiable && (
              <form className="ajout-ecole" onSubmit={ajouterEcole}>
                <input
                  value={nouvelleEcole}
                  onChange={(e) => setNouvelleEcole(e.target.value)}
                  maxLength={TEXTE_COURT_MAX}
                  placeholder="ex. : Élémentalisme"
                  aria-label="Nom de l'école de magie"
                />
                <input
                  value={niveauEcole}
                  onChange={(e) => setNiveauEcole(e.target.value.replace(/\D/g, "").slice(0, 2))}
                  inputMode="numeric"
                  placeholder="niv."
                  aria-label="Niveau"
                  className="champ-nombre"
                />
                <button type="submit" className="secondaire" disabled={nouvelleEcole.trim() === "" || niveauEcole === ""}>
                  Ajouter
                </button>
              </form>
            )}
          </section>

          <section className="carte fiche-bloc">
            <h3>Capacités et sorts</h3>
            <ChampTexte
              label="Capacités et sorts"
              valeur={fiche.textes.capacites}
              max={TEXTE_LONG_MAX}
              multiligne
              desactive={!modifiable}
              placeholder={modifiable ? "Capacité innée, capacités héroïques, sorts et tours de magie…" : ""}
              surValider={(v) => modifier({ champ: "texte", id: "capacites", valeur: v })}
            />
            <div className="ligne-heroique">
              <span className="discret petit">Suivies par l'outil :</span>
              {HEROIQUES.map((h) => (
                <Bascule
                  key={h.id}
                  actif={fiche.heroiques.includes(h.id)}
                  desactive={!modifiable}
                  aide={`${h.nom} : ${h.effet}`}
                  surChangement={(a) => modifier({ champ: "heroique", id: h.id, actif: a })}
                >
                  {h.nom}
                </Bascule>
              ))}
            </div>
          </section>
        </div>

        {/* Droite : ce qu'on porte. */}
        <div className="fiche-colonne">
          {(
            [
              ["armes", "Armes et armure", "Armes à portée de main (3 au plus), armure, heaume…"],
            ] as const
          ).map(([id, titre, aide]) => (
            <section key={id} className="carte fiche-bloc">
              <h3>{titre}</h3>
              <ChampTexte
                label={titre}
                valeur={fiche.textes[id]}
                max={TEXTE_LONG_MAX}
                multiligne
                desactive={!modifiable}
                placeholder={modifiable ? aide : ""}
                surValider={(v) => modifier({ champ: "texte", id, valeur: v })}
              />
            </section>
          ))}

          <Inventaire fiche={fiche} modifiable={modifiable} modifier={modifier} repondre={repondre} />

          <section className="carte fiche-bloc">
            <div className="fiche-bloc-titre">
              <h3>Bourse</h3>
              <span className="discret" title="Valeur totale en pièces d'argent (1 PO = 10 PA, 1 PA = 10 PC)">
                = {totalPa.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} PA
              </span>
            </div>
            <div className="bourse">
              {(
                [
                  ["or", "PO", "Pièces d'or"],
                  ["argent", "PA", "Pièces d'argent"],
                  ["cuivre", "PC", "Pièces de cuivre"],
                ] as const
              ).map(([piece, sigle, nomPiece]) => (
                <label key={piece} className="piece">
                  <ChampNombre
                    label={nomPiece}
                    valeur={fiche.bourse[piece]}
                    min={0}
                    max={PIECES_MAX}
                    chiffres={5}
                    desactive={!modifiable}
                    surValider={(n) => modifier({ champ: "bourse", piece, valeur: n ?? 0 })}
                  />
                  <span>{sigle}</span>
                </label>
              ))}
            </div>
          </section>

          <section className="carte fiche-bloc">
            <h3>Notes</h3>
            <ChampTexte
              label="Notes"
              valeur={fiche.textes.notes}
              max={TEXTE_LONG_MAX}
              multiligne
              desactive={!modifiable}
              surValider={(v) => modifier({ champ: "texte", id: "notes", valeur: v })}
            />
          </section>
        </div>
      </div>
    </div>
  );
}

export function Fiches({ moiId, estMj }: { moiId: number; estMj: boolean }) {
  const fiches = useEtat("fiches");
  const presents = useEtat("presents");
  const [choisie, setChoisie] = useState<number | null>(null);

  if (fiches === null) return null;
  const present = (id: number) => presents?.find((p) => p.id === id);
  const nomJoueur = (id: number) => present(id)?.nom ?? null;
  const connecte = (id: number) => present(id)?.connecte === true;

  // Les personnages des joueurs connectés d'abord (à gauche), puis par nom.
  const ordonnees = [...fiches].sort(
    (a, b) =>
      Number(connecte(b.joueurId)) - Number(connecte(a.joueurId)) ||
      nomFiche(a, nomJoueur(a.joueurId)).localeCompare(nomFiche(b, nomJoueur(b.joueurId)), "fr"),
  );
  // Un joueur ouvre d'abord sa propre fiche.
  const active =
    ordonnees.find((f) => f.joueurId === choisie) ?? ordonnees.find((f) => f.joueurId === moiId) ?? ordonnees[0] ?? null;

  return (
    <div className="fiches defile">
      {ordonnees.length === 0 ? (
        <p className="discret">
          Aucun personnage pour l'instant : une fiche apparaît dès qu'un joueur a choisi son nom.
        </p>
      ) : (
        <>
          <div className="onglets" role="tablist">
            {ordonnees.map((f) => (
              <button
                key={f.joueurId}
                type="button"
                role="tab"
                aria-selected={f.joueurId === active?.joueurId}
                className={f.joueurId === active?.joueurId ? "onglet actif" : "onglet"}
                title={connecte(f.joueurId) ? "Joueur connecté" : "Joueur absent"}
                onClick={() => setChoisie(f.joueurId)}
              >
                <span className={connecte(f.joueurId) ? "pastille-presence connecte" : "pastille-presence"} aria-hidden="true" />
                {nomFiche(f, nomJoueur(f.joueurId))}
                {f.joueurId === moiId && <span className="discret"> (toi)</span>}
              </button>
            ))}
          </div>
          {active && (
            <FicheVue
              key={active.joueurId}
              fiche={active}
              nomJoueur={nomJoueur(active.joueurId)}
              modifiable={estMj || active.joueurId === moiId}
              estMj={estMj}
            />
          )}
        </>
      )}
    </div>
  );
}
