// Fiches de personnage : un onglet par personnage, modifiables par le joueur concerné et le MJ.
// L'écran ne change rien de lui-même : chaque modification part au serveur, qui renvoie la fiche.

import { MedaillonPnj } from "./GestionPnj.tsx";
import { joueurDe, useMiens } from "./noms.ts";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import {
  AGES,
  bonusDegats,
  CARAC_MAX,
  CARAC_MIN,
  CARACS,
  COMPETENCES,
  deplacement,
  deplacementCalcule,
  DEPLACEMENT_MAX,
  DEPLACEMENT_MIN,
  etatGenant,
  FORMES_FAMILLES,
  NIVEAU_MAX,
  NIVEAU_MIN,
  niveauCompetence,
  nomFiche,
  NOMS_CARACS,
  FORMES_PROFESSIONS,
  psMax,
  pvMax,
  TEXTE_COURT_MAX,
  TEXTE_LONG_MAX,
  HEROIQUES,
  ARMES_EN_MAIN_MAX,
  ARMES_MAX,
  encombrement,
  FLEAU_DISTANCE,
  accorder,
  estFeminin,
  fleauxEquipement,
  AVATAR_TAILLE_MAX,
  forceArme,
  indiceArmure,
  MATIERES,
  PROTECTIONS_MAX,
  rangesAuSac,
  type Arme,
  type GenreProtection,
  type Protection,
  MAX_FIXE_MAX,
  OBJETS_MAX,
  POIDS_MAX,
  MAX_FIXE_MIN,
  PHRASE_MAX,
  PIECES_MAX,
  RATIONS_MAX,
  porteeEnMetres,
  HISTOIRE_MAX,
  valeurBourse,
  type Carac,
  type CibleJetFiche,
  type IdCompetence,
  type Fiche,
  type ModificationFiche,
  COMPETENCES_DISTANCE,
  ONGLETS_FICHE,
  type IdOngletFiche,
} from "../../shared/fiche.ts";
import { manoeuvresPossibles } from "../../shared/manoeuvres.ts";
import { BoutonAttaque, SituationAttaque } from "./Manoeuvres.tsx";
import { ETATS, nomEtat } from "../../shared/jets.ts";
import type { Reponse } from "../../shared/messages.ts";
import { jeton, socket } from "./connexion.ts";
import { apresJet, changerReglages, recadrer, useEtat } from "./etat.ts";
import { ImageCadree } from "./ImageCadree.tsx";
import { MenuGenre } from "./MenuGenre.tsx";
import { Compteur } from "./PanneauJet.tsx";
import { useReglageAppuye } from "./ReglagePs.tsx";
import { groupesArmes } from "./GestionArmes.tsx";
import { Bascule, BasculeIcone } from "./Bascule.tsx";
import { Repos } from "./Repos.tsx";
import { SortsFiche } from "./SortsFiche.tsx";
import { CommandesOrdre, useOrdre, type OrdreLigne } from "./Ordre.tsx";
import { Bouclier } from "./Bouclier.tsx";
import { MARQUEURS, nomMarqueur } from "../../shared/carte.ts";
import { Infobulle } from "./Infobulle.tsx";
import { BoutonConfirmer } from "./BoutonConfirmer.tsx";
import { JetsMort } from "./JetsMort.tsx";
import { ZoneTexte } from "./ZoneTexte.tsx";
import { TexteMarkdown } from "./TexteMarkdown.tsx";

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

export function ChampTexte(props: {
  valeur: string;
  max: number;
  surValider: (texte: string) => void;
  multiligne?: boolean;
  desactive?: boolean;
  label: string;
  placeholder?: string;
  /** Hauteur de départ d'une zone sur plusieurs lignes (px). */
  hauteur?: number;
  autoFocus?: boolean;
  /** Appelé quand on quitte le champ (après l'envoi du texte). */
  surQuitter?: () => void;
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
    autoFocus: props.autoFocus,
    value: brouillon ?? valeur,
    onFocus: () => setBrouillon(valeur),
    onBlur: () => {
      if (brouillon !== null) envoyer(brouillon);
      setBrouillon(null);
      props.surQuitter?.();
    },
  };

  return multiligne ? (
    <ZoneTexte {...commun} hauteur={props.hauteur} onChange={(e) => changer(e.target.value)} />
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

/**
 * Une pièce de la bourse : − montant + (clic : 1 pièce ; rester appuyé : de plus en plus vite,
 * comme les PS), montant aussi modifiable au clavier.
 */
function Piece(props: {
  nom: string;
  sigle: string;
  /** Couleur de la petite pièce dessinée (or, argent, cuivre) ; rien pour les rations. */
  classe: string | null;
  valeur: number;
  max?: number;
  unite?: string;
  modifiable: boolean;
  changer: (n: number) => void;
}) {
  const { nom, sigle, classe, valeur, modifiable, changer } = props;
  const max = props.max ?? PIECES_MAX;
  const { affiche, bouton } = useReglageAppuye({ actuels: valeur, max, changer, unite: props.unite ?? nom.replace(/^Pièces/, "pièce") });
  return (
    <span className="piece">
      <span className={modifiable ? "groupe-nombre" : undefined}>
      {modifiable && (
        <button {...bouton(-1)}>
          −
        </button>
      )}
      <ChampNombre
        label={nom}
        valeur={affiche}
        min={0}
        max={max}
        chiffres={max > 999 ? 5 : 3}
        desactive={!modifiable}
        surValider={(n) => changer(n ?? 0)}
      />
      {modifiable && (
        <button {...bouton(1)}>
          +
        </button>
      )}
      </span>
      {classe && <span className={`jeton-piece ${classe}`} aria-hidden="true" />}
      <span>{sigle}</span>
    </span>
  );
}

/** Initiales du médaillon : deux lettres au plus. */
function initiales(nom: string): string {
  const mots = nom.split(/[\s-]+/).filter(Boolean);
  return ((mots[0]?.[0] ?? "?") + (mots[1]?.[0] ?? "")).toUpperCase();
}

/** Envoie une image comme avatar de ce personnage (HTTP, comme la bibliothèque d'images). */
async function deposerAvatar(joueurId: number, fichier: File): Promise<Reponse> {
  if (fichier.size > AVATAR_TAILLE_MAX) {
    return { ok: false, erreur: `Image trop lourde : ${AVATAR_TAILLE_MAX / 1024 / 1024} Mo au plus.` };
  }
  try {
    const r = await fetch(`/api/avatar/${joueurId}`, {
      method: "POST",
      headers: { "X-Brumeland-Jeton": jeton ?? "" },
      body: fichier,
    });
    return (await r.json()) as Reponse;
  } catch {
    return { ok: false, erreur: "Envoi interrompu : vérifie la connexion." };
  }
}

/**
 * Médaillon de la fiche : l'avatar (image ou GIF) ou, à défaut, les initiales.
 * Qui peut modifier la fiche clique dessus : sans avatar, le choix d'une image s'ouvre ; avec un
 * avatar, un petit menu propose de changer l'image, de la recadrer ou de la retirer.
 */
function Medaillon(p: { fiche: Fiche; nom: string; modifiable: boolean; repondre: (r: Reponse) => void; modifier: (m: ModificationFiche) => void }) {
  const choix = useRef<HTMLInputElement>(null);
  const zone = useRef<HTMLDivElement>(null);
  const [envoi, setEnvoi] = useState(false);
  const [menu, setMenu] = useState(false);
  useEffect(() => {
    if (!menu) return;
    const dehors = (e: PointerEvent) => {
      if (!zone.current?.contains(e.target as Node)) setMenu(false);
    };
    const touche = (e: globalThis.KeyboardEvent) => e.key === "Escape" && setMenu(false);
    document.addEventListener("pointerdown", dehors);
    window.addEventListener("keydown", touche);
    return () => {
      document.removeEventListener("pointerdown", dehors);
      window.removeEventListener("keydown", touche);
    };
  }, [menu]);
  const contenu = p.fiche.avatar ? <ImageCadree id={p.fiche.avatar} className="remplit" /> : initiales(p.nom);
  if (!p.modifiable) {
    return (
      <div className="medaillon" aria-hidden="true">
        {contenu}
      </div>
    );
  }
  async function choisir(fichier: File | undefined) {
    if (!fichier) return;
    setEnvoi(true);
    const r = await deposerAvatar(p.fiche.joueurId, fichier);
    p.repondre(r);
    setEnvoi(false);
    // Juste après le dépôt : l'éditeur de cadrage s'ouvre.
    if (r.ok && r.id) recadrer(r.id);
  }
  const avatar = p.fiche.avatar;
  return (
    <div className="medaillon-zone" ref={zone}>
      <button
        type="button"
        className={envoi ? "medaillon modifiable envoi" : menu ? "medaillon modifiable actif" : "medaillon modifiable"}
        title={avatar ? "Avatar : changer, recadrer ou retirer" : "Choisir un avatar (JPG, PNG, WebP ou GIF)"}
        aria-label={avatar ? "Options de l'avatar" : "Choisir un avatar"}
        aria-haspopup={avatar ? "menu" : undefined}
        aria-expanded={avatar ? menu : undefined}
        disabled={envoi}
        onClick={() => (avatar ? setMenu((m) => !m) : choix.current?.click())}
      >
        {contenu}
        <span className="medaillon-indice" aria-hidden="true">
          {envoi ? "…" : "🖼️"}
        </span>
      </button>
      <input
        ref={choix}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        hidden
        onChange={(e) => {
          void choisir(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {avatar && menu && (
        <div className="menu-medaillon" role="menu" aria-label="Avatar">
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenu(false);
              choix.current?.click();
            }}
          >
            🖼️ Changer l'image
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenu(false);
              recadrer(avatar);
            }}
          >
            ✂️ Recadrer
          </button>
          <BoutonConfirmer
            variante="lien"
            classe="retirer-medaillon"
            confirmation="Retirer l'avatar ?"
            surConfirmer={() => {
              setMenu(false);
              p.modifier({ champ: "retirerAvatar" });
            }}
          >
            ✕ Retirer
          </BoutonConfirmer>
        </div>
      )}
    </div>
  );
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
  const equipement = fleauxEquipement(fiche, p.id);
  const raisons = [...(etat ? [`état ${nomEtat(ETATS.find((e) => e.id === etat)!, estFeminin(fiche))}`] : []), ...equipement];
  return (
    <li className={lancer ? "ligne-competence lancable" : "ligne-competence"}>
      <Progression
        actif={fiche.progression.includes(p.id)}
        nom={p.nom}
        modifiable={lancer !== null}
        surChangement={(actif) => p.modifier({ champ: "progression", id: p.id, actif })}
      />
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
      <BoutonJet cible={p.cible} titre={`Lancer ${p.nom} (${p.niveau})`} lancer={lancer}>
        {p.nom}
      </BoutonJet>
      <span className="carac-competence">{p.carac}</span>
      {raisons.length > 0 && (
        <span className="etiquette danger" title={`Fléau : ${raisons.join(", ")}`}>
          {raisons.length > 1 ? `${raisons.length} fléaux` : "fléau"}
        </span>
      )}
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
  /** PS temporaires : à droite de la barre, perdus en premier ; `surActuel` reçoit le total. */
  temporaires?: number;
  /** Habille le champ du maximum (PS temporaires du MJ). */
  autourDuMax?: (champ: ReactNode) => ReactNode;
  surActuel: (n: number) => void;
  surMax: (n: number | null) => void;
}) {
  const temporaires = p.temporaires ?? 0;
  const total = p.actuel + temporaires;
  // Avec des PS temporaires au-delà du maximum, toute la barre représente le total.
  const echelle = Math.max(p.max, total, 1);
  const champMax = (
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
  );
  return (
    <div className={p.sigle === "PS" ? "jauge ps" : "jauge pv"}>
      <span className="jauge-sigle" title={p.nom}>
        {p.sigle}
      </span>
      {p.modifiable && (
        <button type="button" className="secondaire" disabled={p.actuel <= 0} aria-label={`${p.nom} : moins 1`} onClick={() => p.surActuel(total - 1)}>
          −
        </button>
      )}
      <span className="jauge-barre" aria-hidden="true">
        <span style={{ width: `${(p.actuel / echelle) * 100}%` }} />
        {temporaires > 0 && <span className="temporaires" style={{ width: `${(temporaires / echelle) * 100}%` }} />}
      </span>
      {p.modifiable && (
        <button type="button" className="secondaire" disabled={p.actuel >= p.max} aria-label={`${p.nom} : plus 1`} onClick={() => p.surActuel(total + 1)}>
          +
        </button>
      )}
      <span className={p.actuel === 0 ? "jauge-chiffre vide" : "jauge-chiffre"}>
        {p.actuel}
        {temporaires > 0 && (
          <span className="ps-temporaires" title="PS temporaires, perdus en premier">
            +{temporaires}
          </span>
        )}{" "}
        /{" "}
        {p.autourDuMax ? p.autourDuMax(champMax) : champMax}
      </span>
    </div>
  );
}

/** Autour du maximum de PS (MJ) : y entrer ouvre un petit panneau pour donner ou retirer des PS temporaires. */
function PsTemporaires({ fiche, modifier, children }: { fiche: Fiche; modifier: (m: ModificationFiche) => void; children: ReactNode }) {
  const [ouvert, setOuvert] = useState(false);
  const [saisie, setSaisie] = useState("");
  const zone = useRef<HTMLSpanElement>(null);
  const panneau = useRef<HTMLFormElement>(null);
  // Fermé par un clic à côté ou Échap.
  useEffect(() => {
    if (!ouvert) return;
    const dehors = (e: Event) => {
      if (!zone.current?.contains(e.target as Node)) setOuvert(false);
    };
    const echap = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") setOuvert(false);
    };
    document.addEventListener("pointerdown", dehors);
    document.addEventListener("keydown", echap);
    return () => {
      document.removeEventListener("pointerdown", dehors);
      document.removeEventListener("keydown", echap);
    };
  }, [ouvert]);
  const regler = (valeur: number) => {
    modifier({ champ: "psTemporaires", valeur });
    setOuvert(false);
  };
  return (
    <span
      ref={zone}
      className="max-avec-options"
      onFocus={() => {
        if (ouvert || fiche.psActuels === 0) return;
        setSaisie("");
        setOuvert(true);
      }}
      onBlur={(e) => {
        // Au clavier : sortir du champ et du panneau ferme le panneau.
        if (e.relatedTarget && !zone.current?.contains(e.relatedTarget)) setOuvert(false);
      }}
      onKeyDown={(e) => {
        // Entrée dans le maximum : il est validé, on a fini.
        if (e.key === "Enter" && !panneau.current?.contains(e.target as Node)) setOuvert(false);
      }}
    >
      {children}
      {ouvert && (
        <form
          ref={panneau}
          className="panneau-temporaires"
          onSubmit={(e) => {
            e.preventDefault();
            if (Number(saisie) > 0) regler(Number(saisie));
          }}
        >
          <strong className="petit ps-temporaires">PS temporaires</strong>
          <div className="repos-options">
            <input
              className="champ-nombre"
              inputMode="numeric"
              value={saisie}
              maxLength={2}
              aria-label="Nombre de PS temporaires"
              onChange={(e) => setSaisie(e.target.value.replace(/\D/g, ""))}
            />
            <button type="submit" disabled={Number(saisie) === 0}>
              Donner
            </button>
            {fiche.psTemporaires > 0 && (
              <button type="button" className="lien" onClick={() => regler(0)}>
                Retirer les {fiche.psTemporaires}
              </button>
            )}
          </div>
          <span className="discret petit">Perdus en premier, jamais soignés, non cumulables.</span>
        </form>
      )}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Armes et armure (F3) : saisies à la main (le livre ne va pas dans le dépôt public)

const COMPETENCES_ARMES = COMPETENCES.filter((c) => c.arme);
/** Compétences gênées le plus souvent par les armures et heaumes du livre, proposées en premier. */
const FLEAUX_COURANTS = ["acrobatie", "discretion", "esquive", "intuition", FLEAU_DISTANCE];
const nomFleau = (id: string) => (id === FLEAU_DISTANCE ? "Attaques à distance" : COMPETENCES.find((c) => c.id === id)?.nom ?? id);

type BrouillonArme = Omit<Arme, "id" | "enMain"> & { id?: string };
const armeVide = (): BrouillonArme => ({
  nom: "",
  competence: "epees",
  degats: "",
  portee: "2",
  solidite: null,
  forRequise: null,
  mains: 1,
  traits: "",
  sansBonus: false,
});

/** Nombre facultatif tapé dans un champ : vide = null. */
const nombreOuNull = (texte: string): number | null => (texte.trim() === "" ? null : Number(texte));

function FormulaireArme(p: { depart: BrouillonArme; surEnregistrer: (a: BrouillonArme) => void; surAnnuler: () => void }) {
  const [a, setA] = useState(p.depart);
  const [solidite, setSolidite] = useState(a.solidite === null ? "" : String(a.solidite));
  const [forRequise, setForRequise] = useState(a.forRequise === null ? "" : String(a.forRequise));
  const champ = (cle: keyof BrouillonArme) => (e: { target: { value: string } }) => setA({ ...a, [cle]: e.target.value });
  const modeles = useEtat("armes");

  // Une arme de la liste remplit tout le formulaire (on garde l'arme en cours de modification).
  function choisirModele(nom: string) {
    const m = modeles.find((x) => x.nom === nom);
    if (!m) return;
    const { groupe: _groupe, ...arme } = m;
    setA({ ...arme, id: a.id });
    setSolidite(m.solidite === null ? "" : String(m.solidite));
    setForRequise(m.forRequise === null ? "" : String(m.forRequise));
  }

  return (
    <form
      className="formulaire-arme"
      onSubmit={(e) => {
        e.preventDefault();
        p.surEnregistrer({ ...a, solidite: nombreOuNull(solidite), forRequise: nombreOuNull(forRequise) });
      }}
    >
      {modeles.length > 0 && (
        <label className="champ-fiche large choix-modele-arme">
          <span>📖 Choisir dans la liste (remplit le formulaire)</span>
          <select value="" onChange={(e) => choisirModele(e.target.value)}>
            <option value="">Arme du livre…</option>
            {groupesArmes(modeles).map((g) => (
              <optgroup key={g.groupe} label={g.groupe}>
                {g.armes.map((m) => (
                  <option key={m.nom} value={m.nom}>
                    {m.nom} · {m.degats}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
      )}
      <label className="champ-fiche large">
        <span>Arme</span>
        <input value={a.nom} onChange={champ("nom")} maxLength={TEXTE_COURT_MAX} placeholder="ex. : Épée longue" autoFocus />
      </label>
      <label className="champ-fiche">
        <span>Compétence</span>
        <select value={a.competence} onChange={champ("competence")}>
          {COMPETENCES_ARMES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nom}
            </option>
          ))}
        </select>
      </label>
      <div className="champ-fiche">
        <span>Prise</span>
        <div className="choix-segments">
          {([1, 2] as const).map((n) => (
            <button key={n} type="button" className={a.mains === n ? "choix actif" : "choix"} aria-pressed={a.mains === n} onClick={() => setA({ ...a, mains: n })}>
              {n}M
            </button>
          ))}
        </div>
      </div>
      <label className="champ-fiche">
        <span>Dégâts</span>
        <input value={a.degats} onChange={champ("degats")} maxLength={8} placeholder="2D8" />
      </label>
      <label className="champ-fiche">
        <span>Portée</span>
        <input value={a.portee} onChange={champ("portee")} maxLength={10} placeholder="2, FOR, 30…" />
      </label>
      <label className="champ-fiche">
        <span>Solidité</span>
        <input value={solidite} onChange={(e) => setSolidite(e.target.value.replace(/\D/g, "").slice(0, 2))} inputMode="numeric" placeholder="—" />
      </label>
      <label className="champ-fiche">
        <span>FOR requise</span>
        <input value={forRequise} onChange={(e) => setForRequise(e.target.value.replace(/\D/g, "").slice(0, 2))} inputMode="numeric" placeholder="—" />
      </label>
      <label className="champ-fiche large">
        <span>Traits</span>
        <input value={a.traits} onChange={champ("traits")} maxLength={TEXTE_COURT_MAX} placeholder="ex. : perforante, tranchante, peut se lancer" />
      </label>
      <div className="actions-formulaire-arme">
        <Bascule petit actif={a.sansBonus} aide="Arbalètes : pas de bonus aux dégâts" surChangement={(v) => setA({ ...a, sansBonus: v })}>
          Pas de bonus aux dégâts
        </Bascule>
        <button type="button" className="lien" onClick={p.surAnnuler}>
          Annuler
        </button>
        <button type="submit" disabled={a.nom.trim() === "" || a.degats.trim() === ""}>
          Enregistrer
        </button>
      </div>
    </form>
  );
}

function LigneArme(p: {
  fiche: Fiche;
  arme: Arme;
  modifiable: boolean;
  modifier: (m: ModificationFiche) => void;
  surModifier: () => void;
  lancer: ((cible: CibleJetFiche) => void) | null;
  /** Poignée et flèches pour réordonner (null : pas de réordonnancement). */
  ordre: OrdreLigne | null;
}) {
  const { fiche, arme: a, modifiable, modifier, ordre } = p;
  const competence = COMPETENCES.find((c) => c.id === a.competence)!;
  // Compétences cachées par son joueur : le niveau n'est pas connu des autres (« ? »).
  const niveauCache = !modifiable && fiche.ongletsCaches.includes("competences");
  const niveau = niveauCache ? "?" : niveauCompetence(fiche, a.competence).niveau;
  const bonus = a.sansBonus ? null : bonusDegats(fiche.caracs[competence.carac]);
  const force = forceArme(fiche, a);
  const enMain = fiche.armes.filter((x) => x.enMain).length;
  // Une arme inutilisable (FOR trop faible) ne sert pas ; lancée sur l'ennemi, ses boutons sont grisés.
  const lancer = force === "inutilisable" ? null : p.lancer;
  const lancee = !!a.lancee;
  const pourquoiLancee = `${a.nom} : lancé. Décoche « lancé » quand l'arme est ramassée.`;
  const porteeJet = porteeEnMetres(fiche, a.portee);
  // Fléaux de ce jet, avec leur cause (affichée au survol de l'étiquette).
  const etat = etatGenant(fiche, competence.carac);
  const raisons = [
    ...(etat ? [`État : ${nomEtat(ETATS.find((e) => e.id === etat)!, estFeminin(fiche))} (${competence.carac})`] : []),
    ...fleauxEquipement(fiche, a.competence),
    ...(force === "fleau" ? [`FOR ${a.forRequise} requise (ta FOR : ${fiche.caracs.FOR})`] : []),
  ];
  const nbFleaux = raisons.length > 1 ? `${raisons.length} fléaux` : "1 fléau";
  const bonusCourt = bonus ? bonus.replace(/^1D/, "D") : null;
  const classes = ["ligne-arme"];
  if (!a.enMain || a.lancee) classes.push("au-sac");
  if (ordre) classes.push("ordonnable", ...ordre.classes);
  return (
    <li className={classes.join(" ")} onDragOver={ordre?.surDragOver} onDrop={ordre?.surDrop}>
      {ordre && <CommandesOrdre commandes={ordre.commandes} fleches={false} />}
      <BasculeIcone
        actif={a.enMain}
        icone="🗡️"
        libelle={a.enMain ? "En main" : "Au sac"}
        desactive={!modifiable || (!a.enMain && enMain >= ARMES_EN_MAIN_MAX)}
        aide={
          !modifiable
            ? a.enMain
              ? "À portée de main, hors encombrement."
              : "Compte dans l'encombrement."
            : a.enMain
              ? "À portée de main, hors encombrement. Clic pour la ranger au sac."
              : enMain >= ARMES_EN_MAIN_MAX
                ? `Compte dans l'encombrement. Déjà ${ARMES_EN_MAIN_MAX} armes en main : range-en une d'abord.`
                : `Compte dans l'encombrement. Clic pour l'avoir en main (${ARMES_EN_MAIN_MAX} au plus).`
        }
        surChangement={(v) => modifier({ champ: "armeEnMain", id: a.id, actif: v })}
      />
      {/* Nom, chiffres (détail au survol), fléaux, puis Attaquer et Parer ; les fléaux passent
          à la ligne quand la place manque (requête de conteneur « arme » dans style.css). */}
      <div className="arme-corps">
        <div className="arme-ligne">
          <strong className="arme-nom">{a.nom}</strong>
          <span className="arme-chiffres">
            <Infobulle
              className="arme-prise"
              libelle={a.mains === 2 ? "À deux mains" : "À une main"}
              bulle={<strong>{a.mains === 2 ? "À deux mains (2M)" : "À une main (1M)"}</strong>}
            >
              {a.mains}M
            </Infobulle>
            <Infobulle
              libelle={`${competence.nom} : ${niveau}`}
              bulle={
                <>
                  <strong>
                    {competence.nom} : {niveau}
                  </strong>
                  <span>{niveauCache ? "Niveau caché aux autres joueurs." : `Attaquer ou parer : le d20 doit faire ${niveau} ou moins.`}</span>
                </>
              }
            >
              <span aria-hidden="true">📖</span>
              {niveau}
            </Infobulle>
            <Infobulle
              libelle={`Dégâts : ${a.degats}${bonus ? ` + ${bonusCourt}` : ""}`}
              bulle={
                <>
                  <strong>
                    Dégâts : {a.degats}
                    {bonus && ` + ${bonusCourt}`}
                  </strong>
                  {bonus && (
                    <span>
                      {a.degats} de l'arme, +{bonusCourt} de bonus {competence.carac === "AGI" ? "d'AGI" : `de ${competence.carac}`}.
                    </span>
                  )}
                  {a.sansBonus && <span>Pas de bonus aux dégâts.</span>}
                </>
              }
            >
              <span aria-hidden="true">💥</span>
              {a.degats}
              {bonus && `+${bonusCourt}`}
            </Infobulle>
            {/* Case vide si la valeur manque : les colonnes restent alignées d'une arme à l'autre. */}
            {porteeJet ? (
              <Infobulle
                libelle={`Portée : ${porteeJet.metres} m`}
                bulle={
                  <>
                    <strong>Portée : {porteeJet.metres} m</strong>
                    <span>
                      Arme de jet : portée égale à la FOR en mètres{porteeJet.facteur > 1 ? `, ×${porteeJet.facteur} pour cette arme` : ""} (FOR{" "}
                      {fiche.caracs.FOR}{porteeJet.facteur > 1 ? ` × ${porteeJet.facteur}` : ""} = {porteeJet.metres} m).
                    </span>
                    <span>Attaque avec la compétence de l'arme ; la cible peut parer ou esquiver. L'arme atterrit à ses pieds.</span>
                  </>
                }
              >
                <span aria-hidden="true">📏</span>
                {porteeJet.metres} m
              </Infobulle>
            ) : a.portee ? (
              <Infobulle libelle={`Portée : ${a.portee}`} bulle={<strong>Portée : {a.portee}</strong>}>
                <span aria-hidden="true">📏</span>
                {a.portee}
              </Infobulle>
            ) : (
              <span />
            )}
            {a.solidite !== null ? (
              <Infobulle libelle={`Solidité : ${a.solidite}`} bulle={<strong>Solidité : {a.solidite}</strong>}>
                <span aria-hidden="true">🔨</span>
                {a.solidite}
              </Infobulle>
            ) : (
              <span />
            )}
          </span>
          {force === "inutilisable" ? (
            <Infobulle
              className="etiquette danger plein arme-fleaux"
              libelle={`FOR ${a.forRequise} requise : inutilisable`}
              bulle={
                <>
                  <strong>FOR {a.forRequise} requise</strong>
                  <span>Ta FOR ({fiche.caracs.FOR}) est sous la moitié : l'arme ne peut pas servir.</span>
                </>
              }
            >
              💪 {a.forRequise} : inutilisable
            </Infobulle>
          ) : (
            raisons.length > 0 && (
              <Infobulle
                className="etiquette danger arme-fleaux"
                libelle={`${nbFleaux} : ${raisons.join(", ")}`}
                bulle={
                  <>
                    <strong>{nbFleaux} sur ce jet</strong>
                    {raisons.map((r) => (
                      <span key={r}>{r}</span>
                    ))}
                  </>
                }
              >
                {nbFleaux}
              </Infobulle>
            )
          )}
          {/* Arme lancée (attaque spéciale « Lancer ») : on la récupère d'un clic. */}
          {lancee && (
            <button
              type="button"
              className="secondaire recuperer-arme"
              disabled={!modifiable}
              title="L'arme est aux pieds de la cible. Clic quand elle est récupérée : Attaquer et Parer reviennent."
              onClick={() => modifier({ champ: "armeLancee", id: a.id, actif: false })}
            >
              🎯 Récupérer
            </button>
          )}
          {lancer && (
            <span className="boutons-arme">
              <BoutonAttaque
                desactive={lancee}
                titre={lancee ? pourquoiLancee : `Attaquer avec ${a.nom} (${competence.nom} ${niveau})`}
                possibles={manoeuvresPossibles(a, COMPETENCES_DISTANCE.includes(a.competence))}
                traits={a.traits}
                precisions={porteeJet ? { lancer: `portée ${porteeJet.metres} m` } : undefined}
                surAttaque={(m) => lancer({ type: "attaque", armeId: a.id, manoeuvre: m })}
              >
                ⚔️ Attaquer
              </BoutonAttaque>
              <button
                type="button"
                className="secondaire"
                title={lancee ? pourquoiLancee : `Parer avec ${a.nom} (${competence.nom} ${niveau})`}
                disabled={lancee}
                onClick={() => lancer({ type: "parade", armeId: a.id })}
              >
                🛡️ Parer
              </button>
            </span>
          )}
        </div>
        {a.traits && <div className="arme-traits discret petit">{a.traits}</div>}
      </div>
      {modifiable && (
        <span className="actions-ligne">
          <button type="button" className="lien" aria-label={`Modifier ${a.nom}`} onClick={p.surModifier}>
            ✎
          </button>
          <BoutonConfirmer variante="lien" confirmation="Retirer ?" surConfirmer={() => modifier({ champ: "retirerArme", id: a.id })}>
            ✕
          </BoutonConfirmer>
        </span>
      )}
    </li>
  );
}

type BrouillonProtection = Omit<Protection, "id" | "portee"> & { id?: string };
const protectionVide = (): BrouillonProtection => ({ genre: "armure", nom: "", matiere: null, indice: 0, fleaux: [] });

function FormulaireProtection(p: { depart: BrouillonProtection; surEnregistrer: (x: BrouillonProtection) => void; surAnnuler: () => void }) {
  const [x, setX] = useState(p.depart);
  const [indice, setIndice] = useState(String(p.depart.indice));
  const autres = COMPETENCES.filter((c) => !FLEAUX_COURANTS.includes(c.id));
  const basculer = (id: string, actif: boolean) =>
    setX({ ...x, fleaux: actif ? [...x.fleaux.filter((f) => f !== id), id] : x.fleaux.filter((f) => f !== id) });
  const genres: { id: GenreProtection; nom: string }[] = [
    { id: "armure", nom: "Armure" },
    { id: "heaume", nom: "Heaume" },
  ];
  return (
    <form
      className="formulaire-arme"
      onSubmit={(e) => {
        e.preventDefault();
        p.surEnregistrer({ ...x, matiere: x.genre === "armure" ? x.matiere : null, indice: Number(indice || 0) });
      }}
    >
      <div className="champ-fiche large">
        <span>Type</span>
        <div className="choix-segments">
          {genres.map((g) => (
            <button key={g.id} type="button" className={x.genre === g.id ? "choix actif" : "choix"} aria-pressed={x.genre === g.id} onClick={() => setX({ ...x, genre: g.id })}>
              {g.nom}
            </button>
          ))}
        </div>
      </div>
      {x.genre === "armure" && (
        <div className="champ-fiche large">
          <span>Matière (si elle est connue)</span>
          <div className="choix-segments">
            {[{ id: null, nom: "Non précisée" }, ...MATIERES].map((m) => (
              <button
                key={m.id ?? "aucune"}
                type="button"
                className={x.matiere === m.id ? "choix actif" : "choix"}
                aria-pressed={x.matiere === m.id}
                onClick={() => setX({ ...x, matiere: m.id })}
              >
                {m.id === "plates" ? "Plates" : m.nom}
              </button>
            ))}
          </div>
        </div>
      )}
      <label className="champ-fiche double">
        <span>Nom</span>
        <input
          type="text"
          value={x.nom}
          onChange={(e) => setX({ ...x, nom: e.target.value })}
          maxLength={TEXTE_COURT_MAX}
          placeholder={x.genre === "armure" ? "ex. : Cotte de mailles" : "ex. : Heaume ouvert"}
          autoFocus
        />
      </label>
      <label className="champ-fiche">
        <span>Indice</span>
        <input value={indice} onChange={(e) => setIndice(e.target.value.replace(/\D/g, "").slice(0, 2))} inputMode="numeric" />
      </label>
      <div className="champ-fiche large">
        <span>Fléau sur…</span>
        <div className="choix-fleaux">
          {FLEAUX_COURANTS.map((id) => (
            <Bascule key={id} petit ton="danger" actif={x.fleaux.includes(id)} surChangement={(a) => basculer(id, a)}>
              {nomFleau(id)}
            </Bascule>
          ))}
          {x.fleaux
            .filter((id) => !FLEAUX_COURANTS.includes(id))
            .map((id) => (
              <Bascule key={id} petit ton="danger" actif surChangement={() => basculer(id, false)}>
                {nomFleau(id)}
              </Bascule>
            ))}
          <select value="" aria-label="Autre compétence gênée" onChange={(e) => e.target.value && basculer(e.target.value, true)}>
            <option value="">Autre…</option>
            {autres
              .filter((c) => !x.fleaux.includes(c.id))
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nom}
                </option>
              ))}
          </select>
        </div>
      </div>
      <div className="actions-formulaire-arme">
        <button type="button" className="lien" onClick={p.surAnnuler}>
          Annuler
        </button>
        <button type="submit" disabled={x.nom.trim() === ""}>
          Enregistrer
        </button>
      </div>
    </form>
  );
}

/** Matière d'une armure : étiquette en pointillés, ses règles dans une infobulle (survol ou clavier). */
function EtiquetteMatiere(p: { matiere: Protection["matiere"] }) {
  const m = MATIERES.find((x) => x.id === p.matiere);
  if (!m) return null;
  return (
    <Infobulle
      className="etiquette matiere"
      libelle={`${m.nom} : ${m.regles.join(" ")}`}
      bulle={
        <>
          <strong>{m.nom}</strong>
          {m.regles.map((r) => (
            <span key={r}>{r}</span>
          ))}
        </>
      }
    >
      {m.court}
    </Infobulle>
  );
}

function LigneProtection(p: {
  fiche: Fiche;
  protection: Protection;
  modifiable: boolean;
  modifier: (m: ModificationFiche) => void;
  surModifier: () => void;
  ordre: OrdreLigne | null;
}) {
  const { protection: x, modifiable, modifier, ordre } = p;
  const classes = ["ligne-arme"];
  if (!x.portee) classes.push("au-sac");
  if (ordre) classes.push("ordonnable", ...ordre.classes);
  const aide =
    `Indice d'armure : ${x.indice}` +
    (!x.portee ? " (au sac : ne protège pas)" : x.genre === "heaume" ? " (heaume : s'ajoute à l'armure)" : "");
  return (
    <li className={classes.join(" ")} onDragOver={ordre?.surDragOver} onDrop={ordre?.surDrop}>
      {ordre && <CommandesOrdre commandes={ordre.commandes} fleches={false} />}
      <BasculeIcone
        actif={x.portee}
        icone={x.genre === "heaume" ? "⛑️" : "🛡️"}
        libelle={x.portee ? "Porté" : "Au sac"}
        desactive={!modifiable}
        aide={
          x.portee
            ? `Protège, et gêne les compétences indiquées.${modifiable ? " Clic pour le ranger au sac." : ""}`
            : `Compte dans l'encombrement.${modifiable ? ` Clic pour le porter (${x.genre === "armure" ? "l'armure portée" : "le heaume porté"} part au sac).` : ""}`
        }
        surChangement={(v) => modifier({ champ: "protectionPortee", id: x.id, actif: v })}
      />
      {/* Même disposition qu'une arme : nom, chiffres en colonnes (indice, matière), puis les
          fléaux ; sur deux lignes quand la place manque. */}
      <div className="arme-corps corps-protection">
        <div className="arme-ligne">
          <strong className="arme-nom">{x.nom}</strong>
          <span className="arme-chiffres chiffres-protection">
            <Bouclier indice={x.indice} aide={aide} eteint={!x.portee} />
            {x.matiere ? <EtiquetteMatiere matiere={x.matiere} /> : <span />}
          </span>
          {x.fleaux.length > 0 && (
            <span className="arme-fleaux fleaux-protection">
              {x.fleaux.map((id) => (
                <span key={id} className={x.portee ? "etiquette danger" : "etiquette"}>
                  fléau {nomFleau(id)}
                </span>
              ))}
            </span>
          )}
        </div>
      </div>
      {modifiable && (
        <span className="actions-ligne">
          <button type="button" className="lien" aria-label={`Modifier ${x.nom}`} onClick={p.surModifier}>
            ✎
          </button>
          <BoutonConfirmer variante="lien" confirmation="Retirer ?" surConfirmer={() => modifier({ champ: "retirerProtection", id: x.id })}>
            ✕
          </BoutonConfirmer>
        </span>
      )}
    </li>
  );
}

function ArmesEtArmure(p: {
  fiche: Fiche;
  modifiable: boolean;
  modifier: (m: ModificationFiche) => void;
  repondre: (r: Reponse) => void;
  lancer: ((cible: CibleJetFiche) => void) | null;
}) {
  const { fiche, modifiable, modifier } = p;
  /** Arme en cours de modification : son id, « nouvelle », ou null. */
  const [edition, setEdition] = useState<string | null>(null);
  /** Armure ou heaume en cours de modification : son id, « nouvelle », ou null. */
  const [editionProtection, setEditionProtection] = useState<string | null>(null);
  const enMain = fiche.armes.filter((a) => a.enMain).length;
  const indice = indiceArmure(fiche);
  // Réordonner (glisser ou flèches) : seulement pour qui peut modifier, et à partir de deux lignes.
  const ordreArmes = useOrdre(fiche.armes, (ids) => modifier({ champ: "ordreArmes", ids }));
  const ordreProtections = useOrdre(fiche.protections, (ids) => modifier({ champ: "ordreProtections", ids }));
  const ordonnerArmes = modifiable && fiche.armes.length > 1;
  const ordonnerProtections = modifiable && fiche.protections.length > 1;

  function enregistrer(arme: BrouillonArme) {
    socket.emit("fiche:modifier", { joueurId: fiche.joueurId, modification: { champ: "arme", arme } }, (r: Reponse) => {
      p.repondre(r);
      if (r.ok) setEdition(null);
    });
  }

  function enregistrerProtection(protection: BrouillonProtection) {
    socket.emit("fiche:modifier", { joueurId: fiche.joueurId, modification: { champ: "protection", protection } }, (r: Reponse) => {
      p.repondre(r);
      if (r.ok) setEditionProtection(null);
    });
  }

  return (
    <section className="carte fiche-bloc">
      <div className="fiche-bloc-titre">
        <h3>Armes</h3>
        <span className="discret">
          {enMain} / {ARMES_EN_MAIN_MAX} à portée de main
        </span>
      </div>
      <ul className="liste-armes">
        {fiche.armes.map((a) =>
          edition === a.id ? (
            <li key={a.id}>
              <FormulaireArme depart={a} surEnregistrer={enregistrer} surAnnuler={() => setEdition(null)} />
            </li>
          ) : (
            <LigneArme
              key={a.id}
              fiche={fiche}
              arme={a}
              modifiable={modifiable}
              modifier={modifier}
              surModifier={() => setEdition(a.id)}
              lancer={p.lancer}
              ordre={ordonnerArmes ? ordreArmes(a, a.nom) : null}
            />
          ),
        )}
      </ul>
      {fiche.armes.length === 0 && edition !== "nouvelle" && <p className="discret petit">Aucune arme.</p>}
      {edition === "nouvelle" ? (
        <FormulaireArme depart={armeVide()} surEnregistrer={enregistrer} surAnnuler={() => setEdition(null)} />
      ) : (
        modifiable &&
        fiche.armes.length < ARMES_MAX && (
          <button type="button" className="lien ajouter-arme" onClick={() => setEdition("nouvelle")}>
            ＋ Ajouter une arme
          </button>
        )
      )}
      <div className="fiche-bloc-titre titre-armure">
        <h3>Armure</h3>
        <span className="titre-protection discret">
          indice total
          <Bouclier indice={indice} aide={`Indice d'armure total : ${indice} (armure et heaume portés)`} />
        </span>
      </div>
      <ul className="liste-armes">
        {fiche.protections.map((x) =>
          editionProtection === x.id ? (
            <li key={x.id}>
              <FormulaireProtection depart={x} surEnregistrer={enregistrerProtection} surAnnuler={() => setEditionProtection(null)} />
            </li>
          ) : (
            <LigneProtection
              key={x.id}
              fiche={fiche}
              protection={x}
              modifiable={modifiable}
              modifier={modifier}
              surModifier={() => setEditionProtection(x.id)}
              ordre={ordonnerProtections ? ordreProtections(x, x.nom) : null}
            />
          ),
        )}
      </ul>
      {fiche.protections.length === 0 && editionProtection !== "nouvelle" && <p className="discret petit">Ni armure ni heaume.</p>}
      {editionProtection === "nouvelle" ? (
        <FormulaireProtection depart={protectionVide()} surEnregistrer={enregistrerProtection} surAnnuler={() => setEditionProtection(null)} />
      ) : (
        modifiable &&
        fiche.protections.length < PROTECTIONS_MAX && (
          <button type="button" className="lien ajouter-arme" onClick={() => setEditionProtection("nouvelle")}>
            ＋ Ajouter une armure ou un heaume
          </button>
        )
      )}
      {fiche.textes.armes.trim() !== "" && (
        <label className="champ-fiche">
          <span>Notes d'équipement (ancien texte : à reporter dans les lignes ci-dessus, puis à vider)</span>
          <ChampTexte
            label="Notes d'équipement"
            valeur={fiche.textes.armes}
            max={TEXTE_LONG_MAX}
            multiligne
            desactive={!modifiable}
            surValider={(v) => modifier({ champ: "texte", id: "armes", valeur: v })}
          />
        </label>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Inventaire (F2) : objets et encombrement

function Inventaire(p: {
  fiche: Fiche;
  modifiable: boolean;
  modifier: (m: ModificationFiche) => void;
  repondre: (r: Reponse) => void;
  /** Ouvre l'onglet Armes et armure (où l'on range et sort l'équipement). */
  voirArmes: () => void;
}) {
  const { fiche, modifiable, modifier } = p;
  const [nom, setNom] = useState("");
  const [poids, setPoids] = useState(1);
  const e = encombrement(fiche);
  const totalPa = valeurBourse(fiche.bourse) / 10;
  const auSac = rangesAuSac(fiche);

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
          {e.surcharge && <span className="etiquette danger">{accorder(fiche, "surchargé", "surchargée")}</span>}
        </span>
      </div>
      {e.surcharge && (
        <p className="petit avertissement-encombrement">
          Surchargé : un jet de FOR à chaque déplacement en combat ou marche de voyage ; en cas d'échec, lâcher sa
          charge ou rester sur place.
        </p>
      )}
      <div className="champ-fiche">
        <div className="ligne-objet entete-objets">
          <span>Objets</span>
          {(fiche.inventaire.length > 0 || auSac.length > 0 || e.pieces > 0 || e.rations > 0) && (
            <span className="poids-fixe" title="Poids : 1 pour un objet ordinaire, plus pour un objet lourd">
              poids
            </span>
          )}
        </div>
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
              {modifiable ? (
                <button
                  type="button"
                  className="lien retirer-objet"
                  aria-label={`Retirer ${o.nom}`}
                  title="Retirer de l'inventaire"
                  onClick={() => modifier({ champ: "retirerObjet", id: o.id })}
                >
                  ✕
                </button>
              ) : (
                <span />
              )}
            </li>
          ))}
          {auSac.length > 0 && (
            <li className="ligne-objet discret" title="Armes, armures et heaumes rangés au sac : un objet chacun">
              <span className="nom-objet">⚔️ Armes et armures au sac : {auSac.join(", ")}</span>
              <span className="poids-fixe">{auSac.length}</span>
              <button type="button" className="lien voir-armes" title="Ouvrir l'onglet Armes et armure" onClick={p.voirArmes}>
                voir
              </button>
            </li>
          )}
          {e.rations > 0 && (
            <li className="ligne-objet discret" title="Quatre rations comptent pour un objet">
              <span className="nom-objet">🍖 Rations de nourriture ({fiche.rations})</span>
              <span className="poids-fixe">{e.rations}</span>
              <span />
            </li>
          )}
          {e.pieces > 0 && (
            <li className="ligne-objet discret" title="Les pièces comptent pour un objet par centaine">
              <span className="nom-objet">Pièces de la bourse</span>
              <span className="poids-fixe">{e.pieces}</span>
              <span />
            </li>
          )}
        </ul>
        {fiche.inventaire.length === 0 && e.pieces === 0 && e.rations === 0 && <p className="discret petit">Aucun objet.</p>}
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
      </div>
      <div className="ligne-heroique">
        <Bascule actif={fiche.sacADos} desactive={!modifiable} aide="Un sac à dos augmente de 2 la capacité (il ne compte pas lui-même)" surChangement={(a) => modifier({ champ: "sacADos", actif: a })}>
          Sac à dos (+2)
        </Bascule>
      </div>
      <label className="champ-fiche">
        <span>Objets minuscules et vêtements</span>
        <ChampTexte
          label="Objets minuscules et vêtements"
          valeur={fiche.minuscules}
          max={TEXTE_LONG_MAX}
          multiligne
          desactive={!modifiable}
          placeholder={modifiable ? "Ne comptent pas dans l'encombrement (ex. : clé, dé pipé, souvenir, cape, bottes)" : ""}
          surValider={(v) => modifier({ champ: "minuscules", valeur: v })}
        />
      </label>
      <div className="champ-fiche bourse-contenu">
        <span>Rations de nourriture</span>
        <div className="bourse">
          <Piece
            nom="Rations de nourriture"
            sigle="🍖 rations"
            classe={null}
            valeur={fiche.rations}
            max={RATIONS_MAX}
            unite="ration"
            modifiable={modifiable}
            changer={(n) => modifier({ champ: "rations", valeur: n })}
          />
        </div>
      </div>
      <div className="champ-fiche bourse-contenu">
        <span>Bourse</span>
        <div className="bourse">
          {(
            [
              ["or", "PO", "Pièces d'or"],
              ["argent", "PA", "Pièces d'argent"],
              ["cuivre", "PC", "Pièces de cuivre"],
            ] as const
          ).map(([piece, sigle, nomPiece]) => (
            <Piece
              key={piece}
              nom={nomPiece}
              sigle={sigle}
              classe={piece}
              valeur={fiche.bourse[piece]}
              modifiable={modifiable}
              changer={(n) => modifier({ champ: "bourse", piece, valeur: n })}
            />
          ))}
          <span className="discret total-bourse" title="Valeur totale en pièces d'argent (1 PO = 10 PA, 1 PA = 10 PC)">
            = {totalPa.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} PA
          </span>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// La fiche

/** Hauteur de départ du texte des onglets Portrait et Notes (px) : il prend la place de l'onglet. */
const ZONE_ONGLET = 420;
const CLE_ONGLET_FICHE = "brumeland.fiche.onglet";

function ongletFicheMemorise(): IdOngletFiche {
  try {
    const o = localStorage.getItem(CLE_ONGLET_FICHE);
    const trouve = ONGLETS_FICHE.find((x) => x.id === o);
    if (trouve) return trouve.id;
  } catch {
    // Stockage indisponible : premier onglet.
  }
  return "competences";
}

/** États posés sur le pion du personnage, au-delà des six états de la fiche (rien s'il n'en a pas). */
function EtatsPion({ fiche }: { fiche: Fiche }) {
  const situation = useEtat("situations")[fiche.joueurId];
  if (!situation) return null;
  const feminin = estFeminin(fiche);
  return (
    <div className="etats-pion">
      <span className="discret petit">Sur le pion :</span>
      {situation.aTerre && <span className="etiquette danger plein">à terre</span>}
      {MARQUEURS.filter((m) => situation.marqueurs.includes(m.id)).map((m) => {
        const nom = nomMarqueur(m, feminin);
        return (
          <Infobulle key={m.id} libelle={`${nom} : ${m.aide}`} bulle={m.aide}>
            <span className="etiquette attente">
              {m.icone} {nom}
            </span>
          </Infobulle>
        );
      })}
      {situation.statuts.map((s) => (
        <span key={s.texte} className="etiquette attente">
          {s.icone} {s.texte}
        </span>
      ))}
    </div>
  );
}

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
  const [ongletChoisi, setOnglet] = useState<IdOngletFiche>(ongletFicheMemorise);
  // Onglets cachés : absents pour les autres joueurs (leur contenu n'est pas envoyé).
  const onglets = ONGLETS_FICHE.filter((o) => modifiable || !fiche.ongletsCaches.includes(o.id));
  const onglet = (onglets.find((o) => o.id === ongletChoisi) ?? onglets.find((o) => o.id === "competences") ?? onglets[0])?.id ?? null;
  const ouvert = onglets.find((o) => o.id === onglet);
  const surcharge = encombrement(fiche).surcharge;

  function choisirOnglet(o: IdOngletFiche) {
    setOnglet(o);
    try {
      localStorage.setItem(CLE_ONGLET_FICHE, o);
    } catch {
      // Stockage indisponible : l'onglet ne sera pas retenu.
    }
  }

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
        // Attaque : cible à terre et attaque surprise, réglées au-dessus des armes.
        cible: cible.type === "attaque" ? { ...cible, cibleATerre: reglages.cibleATerre, surprise: reglages.surprise } : cible,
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
  const depCalcule = deplacementCalcule(fiche);
  const generales = COMPETENCES.filter((c) => !c.arme);
  const armes = COMPETENCES.filter((c) => c.arme);
  const nom = nomFiche(fiche, nomJoueur);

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

  return (
    <div className="fiche">
      {erreur && <p className="erreur">{erreur}</p>}
      {!modifiable && (
        <p className="discret petit">Fiche en lecture seule : seuls son joueur et le MJ peuvent la modifier.</p>
      )}

      {/* En-tête : médaillon, nom, identité, apparence et faiblesse ; jauges à droite. */}
      <section className="carte fiche-entete">
        <Medaillon fiche={fiche} nom={nom} modifiable={modifiable} repondre={repondre} modifier={modifier} />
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
            <MenuGenre
              libelle="Famille"
              vide="Famille ?"
              entrees={FORMES_FAMILLES}
              valeur={fiche.famille}
              desactive={!modifiable}
              changer={(v) => modifier({ champ: "famille", valeur: v })}
            />
            {/* Une profession tapée avant les menus reste affichée telle quelle. */}
            <MenuGenre
              libelle="Profession"
              vide="Profession ?"
              entrees={FORMES_PROFESSIONS}
              valeur={fiche.profession}
              desactive={!modifiable}
              changer={(v) => modifier({ champ: "profession", valeur: v })}
            />
            <select aria-label="Âge" value={fiche.age} disabled={!modifiable} onChange={(e) => modifier({ champ: "age", valeur: e.target.value })}>
              <option value="">Âge ?</option>
              {AGES.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
            {nomJoueur && <span className="discret petit">{accorder(fiche, "joué", "jouée")} par {nomJoueur}</span>}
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
            temporaires={fiche.psTemporaires}
            autourDuMax={
              estMjFiche
                ? (champ) => (
                    <PsTemporaires fiche={fiche} modifier={modifier}>
                      {champ}
                    </PsTemporaires>
                  )
                : undefined
            }
            surActuel={(n) => modifier({ champ: "psTotal", valeur: n })}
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
          {modifiable && <Repos fiche={fiche} estMj={estMjFiche} />}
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
                aide={`État ${nomEtat(etat, estFeminin(fiche))} : un fléau sur les jets de ${etat.carac}`}
                surChangement={(a) => modifier({ champ: "etat", etat: etat.id, actif: a })}
              >
                {nomEtat(etat, estFeminin(fiche))}
              </Bascule>
            </div>
          );
        })}
        <div
          className="carte-carac calculee"
          title={`Déplacement : famille, modifié par l'AGI${modifiable ? " ; tape une autre valeur si besoin (vide = calcul)" : ""}`}
        >
          <span className="nom-jet">Déplac.</span>
          {modifiable ? (
            <span className="valeur-calculee deplacement-saisi">
              <ChampNombre
                label="Déplacement en mètres"
                valeur={fiche.deplacementFixe}
                placeholder={depCalcule === null ? "—" : String(depCalcule)}
                min={DEPLACEMENT_MIN}
                max={DEPLACEMENT_MAX}
                videAutorise
                classe={fiche.deplacementFixe === null ? "grand base" : "grand"}
                surValider={(n) => modifier({ champ: "deplacement", valeur: n })}
              />
              <span className="unite">m</span>
            </span>
          ) : (
            <span className="valeur-calculee">{dep === null ? "—" : `${dep} m`}</span>
          )}
        </div>
        <div className="carte-carac calculee" title="Bonus aux dégâts des armes de FOR et des armes d'AGI">
          <span className="nom-jet">Bonus</span>
          <span className="bonus-degats">
            <span className="carac-bonus">FOR</span>
            <span className="valeur-bonus">{signe(bonusDegats(fiche.caracs.FOR))}</span>
            <span className="carac-bonus">AGI</span>
            <span className="valeur-bonus">{signe(bonusDegats(fiche.caracs.AGI))}</span>
          </span>
        </div>
      </section>

      <EtatsPion fiche={fiche} />

      <div className="onglets onglets-fiche" role="tablist">
        {onglets.map((o) => {
          // Caché aux autres joueurs : dit au survol ; l'œil est dans l'onglet ouvert.
          const cache = modifiable && fiche.ongletsCaches.includes(o.id);
          return (
            <button
              key={o.id}
              type="button"
              role="tab"
              aria-selected={onglet === o.id}
              className={onglet === o.id ? "onglet actif" : "onglet"}
              onClick={() => choisirOnglet(o.id)}
              title={cache ? `${o.titre} (caché aux autres joueurs)` : o.titre}
            >
              <span aria-hidden="true">{o.icone}</span>
              <span className="nom-onglet">{o.titre}</span>
              {o.id === "inventaire" && surcharge && <span className="etiquette danger">{accorder(fiche, "surchargé", "surchargée")}</span>}
            </button>
          );
        })}
      </div>
      {onglet === null && <p className="discret petit">Le reste de cette fiche est caché aux autres joueurs.</p>}

      <div className={modifiable ? "fiche-onglet avec-oeil" : "fiche-onglet"} role="tabpanel">
        {modifiable && ouvert && (
          <OeilOnglet
            titre={ouvert.titre}
            cache={fiche.ongletsCaches.includes(ouvert.id)}
            estMj={estMjFiche}
            basculer={() => modifier({ champ: "ongletCache", onglet: ouvert.id, actif: !fiche.ongletsCaches.includes(ouvert.id) })}
          />
        )}
        {lanceur && (onglet === "competences" || onglet === "armes" || (onglet === "capacites" && fiche.sorts.length > 0)) && <ProchainJet attaque={onglet === "armes"} />}
        {onglet === "competences" && (
          <section className="carte fiche-bloc fiche-competences">
            <div className="fiche-bloc-titre">
              <h3>Compétences</h3>
            </div>
            <ul className="liste-competences">
              {generales.map(ligneCompetence)}
            </ul>
            <h4>Compétences d'armes</h4>
            <ul className="liste-competences">
              {armes.map(ligneCompetence)}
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
        )}
        {onglet === "capacites" && (
          <section className="carte fiche-bloc">
            <h3>Capacités</h3>
            <ChampTexte
              label="Capacités"
              valeur={fiche.textes.capacites}
              max={TEXTE_LONG_MAX}
              multiligne
              desactive={!modifiable}
              placeholder={modifiable ? "Capacité innée, capacités héroïques…" : ""}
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
        )}
        {onglet === "capacites" && <SortsFiche fiche={fiche} modifiable={modifiable} modifier={modifier} repondre={repondre} />}
        {onglet === "armes" && (
          <ArmesEtArmure fiche={fiche} modifiable={modifiable} modifier={modifier} repondre={repondre} lancer={lanceur} />
        )}
        {onglet === "inventaire" && (
          <Inventaire fiche={fiche} modifiable={modifiable} modifier={modifier} repondre={repondre} voirArmes={() => choisirOnglet("armes")} />
        )}
        {/* Portrait et Notes : le texte seul, sur toute la place de l'onglet. */}
        {onglet === "histoire" && (
          <TexteMarkdown
            label="Apparence et histoire"
            valeur={fiche.textes.histoire}
            max={HISTOIRE_MAX}
            hauteur={ZONE_ONGLET}
            modifiable={modifiable}
            placeholder="Apparence en détail, origines, famille, ce qui l'a poussé à l'aventure, secrets…"
            surValider={(v) => modifier({ champ: "texte", id: "histoire", valeur: v })}
          />
        )}
        {onglet === "notes" && (
          <TexteMarkdown
            label="Notes"
            valeur={fiche.textes.notes}
            max={TEXTE_LONG_MAX}
            hauteur={ZONE_ONGLET}
            modifiable={modifiable}
            surValider={(v) => modifier({ champ: "texte", id: "notes", valeur: v })}
          />
        )}
      </div>
    </div>
  );
}

/** Œil dans un onglet de la fiche, en haut à droite : ouvert, tout le monde le voit ; barré, seulement son joueur et le MJ. */
function OeilOnglet(p: { titre: string; cache: boolean; estMj: boolean; basculer: () => void }) {
  const pourQui = p.cache ? (p.estMj ? "Visible de son joueur et de toi" : "Visible de toi et du MJ") : "Visible de tous";
  const action = p.cache ? "Clic pour le montrer à tous." : "Clic pour le cacher aux autres joueurs.";
  return (
    <Infobulle
      className="place-oeil"
      sansFocus
      libelle={pourQui}
      bulle={
        <>
          <strong>{pourQui}</strong>
          <span>{action}</span>
        </>
      }
    >
      <button
        type="button"
        className={p.cache ? "lien oeil-onglet cache" : "lien oeil-onglet"}
        aria-label={`${p.titre} : ${pourQui.toLowerCase()}. ${action}`}
        onClick={p.basculer}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" />
          <circle cx="12" cy="12" r="2.8" />
          {p.cache && <path d="M4 20L20 4" />}
        </svg>
      </button>
    </Infobulle>
  );
}

/** Place qu'il faut à un onglet pour qu'un nom, même coupé, reste lisible (en pixels). */
const ONGLET_LISIBLE = 104;
/** Un nom aussi court tient toujours dans cette place : il n'est jamais coupé. */
const NOM_COURT = 7;

/** Barre des personnages trop pleine pour des noms lisibles : on montre leurs photos à la place. */
function useBarreEnPhotos(nombre: number) {
  const [element, barre] = useState<HTMLDivElement | null>(null);
  const [largeur, setLargeur] = useState(Infinity);
  useEffect(() => {
    if (!element) return;
    const o = new ResizeObserver(() => setLargeur(element.clientWidth));
    o.observe(element);
    return () => o.disconnect();
  }, [element]);
  return { barre, photos: largeur < nombre * ONGLET_LISIBLE };
}

export function Fiches({ moiId, estMj }: { moiId: number; estMj: boolean }) {
  const fiches = useEtat("fiches");
  const presents = useEtat("presents");
  const [choisie, setChoisie] = useState<number | null>(null);
  const personnages = useEtat("personnages");
  const miens = useMiens(moiId);
  const nombre = fiches?.length ?? 0;
  const { barre, photos } = useBarreEnPhotos(nombre);

  if (fiches === null) return null;
  const present = (id: number) => presents?.find((p) => p.id === joueurDe(personnages, id));
  const nomJoueur = (id: number) => present(id)?.nom ?? null;
  const connecte = (id: number) => present(id)?.connecte === true;

  // Les personnages des joueurs connectés d'abord (à gauche), puis par nom.
  const ordonnees = [...fiches].sort(
    (a, b) =>
      Number(connecte(b.joueurId)) - Number(connecte(a.joueurId)) ||
      nomFiche(a, nomJoueur(a.joueurId)).localeCompare(nomFiche(b, nomJoueur(b.joueurId)), "fr"),
  );
  // Un joueur ouvre d'abord la fiche de son personnage actif.
  const miensVus = fiches.filter((f) => miens.includes(f.joueurId)).length;
  const monActif = personnages.find((p) => p.joueurId === moiId && p.actif)?.id ?? moiId;
  const active =
    ordonnees.find((f) => f.joueurId === choisie) ?? ordonnees.find((f) => f.joueurId === monActif) ?? ordonnees[0] ?? null;

  return (
    <div className="fiches defile">
      {ordonnees.length === 0 ? (
        <p className="discret">
          Aucun personnage pour l'instant : une fiche apparaît dès qu'un joueur a choisi son nom.
        </p>
      ) : (
        <>
          <div ref={barre} className={photos ? "onglets onglets-personnages photos" : "onglets onglets-personnages"} role="tablist">
            {ordonnees.map((f) => {
              const nom = nomFiche(f, nomJoueur(f.joueurId));
              const presence = connecte(f.joueurId) ? "joueur connecté" : "joueur absent";
              const aMoi = miens.includes(f.joueurId);
              // « (toi) » écrit sur un seul onglet ; avec plusieurs personnages, au survol seulement.
              const toiEcrit = aMoi && miensVus === 1;
              const classes = ["onglet"];
              if (f.joueurId === active?.joueurId) classes.push("actif");
              if (nom.length <= NOM_COURT && !toiEcrit) classes.push("court");
              const onglet = (
                <button
                  key={f.joueurId}
                  type="button"
                  role="tab"
                  aria-selected={f.joueurId === active?.joueurId}
                  aria-label={photos ? nom : undefined}
                  className={classes.join(" ")}
                  title={photos ? undefined : `${nom}${aMoi ? " (toi)" : ""} · ${presence}`}
                  onClick={() => setChoisie(f.joueurId)}
                >
                  <span className={connecte(f.joueurId) ? "pastille-presence connecte" : "pastille-presence"} aria-hidden="true" />
                  {photos ? <MedaillonPnj nom={nom} image={f.avatar} /> : <span className="nom-personnage-onglet">{nom}</span>}
                  {!photos && toiEcrit && <span className="discret"> (toi)</span>}
                </button>
              );
              return photos ? (
                <Infobulle
                  key={f.joueurId}
                  sansFocus
                  libelle={nom}
                  bulle={
                    <>
                      <strong>{nom}{aMoi && " (toi)"}</strong>
                      <span>{presence}</span>
                    </>
                  }
                >
                  {onglet}
                </Infobulle>
              ) : (
                onglet
              );
            })}
          </div>
          {active && (
            <FicheVue
              key={active.joueurId}
              fiche={active}
              nomJoueur={nomJoueur(active.joueurId)}
              modifiable={estMj || miens.includes(active.joueurId)}
              estMj={estMj}
            />
          )}
        </>
      )}
    </div>
  );
}

/**
 * Faveurs et fléaux du prochain jet lancé d'un clic depuis la fiche (compétence, attaque, parade).
 * Ce sont les mêmes que dans « Lancer les dés » › Options ; ils reviennent à zéro après le jet.
 */
function ProchainJet({ attaque = false }: { attaque?: boolean }) {
  const { faveurs, fleaux } = useEtat("reglages");
  return (
    <div className="prochain-jet" title="Valent pour le prochain jet lancé d'un clic, puis reviennent à zéro">
      <span className="discret petit">Prochain jet :</span>
      <Compteur nom="Faveurs" valeur={faveurs} surChangement={(n) => changerReglages({ faveurs: n })} classe="faveur" />
      <Compteur nom="Fléaux" valeur={fleaux} surChangement={(n) => changerReglages({ fleaux: n })} classe="fleau" />
      {(faveurs > 0 || fleaux > 0) && (
        <button type="button" className="lien" onClick={() => changerReglages({ faveurs: 0, fleaux: 0 })}>
          Remettre à zéro
        </button>
      )}
      {attaque && <SituationAttaque />}
    </div>
  );
}
