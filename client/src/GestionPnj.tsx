// Onglet « PNJ » de Gestion (MJ) : bibliothèque de PNJ et de monstres, commune à toutes les
// parties. Suppôts, champions, monstres ; création à la main, au hasard (tables du groupe PNJ)
// ou par l'import d'un bestiaire (fichier préparé dans regles/, jamais dans le dépôt).

import { useEffect, useMemo, useRef, useState } from "react";
import type { Reponse } from "../../shared/messages.ts";
import {
  ARMES_PNJ_MAX,
  aDesPv,
  CATEGORIES_PNJ,
  ETIQUETTE_MAX,
  ETIQUETTES_MAX,
  fichePnjVide,
  NOM_PNJ_MAX,
  TAILLES_PNJ,
  toutesEtiquettes,
  type ArmePnj,
  type CategoriePnj,
  type FichePnj,
  type SaisiePnj,
} from "../../shared/pnj.ts";
import { ecrireTable } from "../../shared/tables.ts";
import { COULEUR_PNJ } from "../../shared/carte.ts";
import { AVATAR_TAILLE_MAX, COMPETENCES, type ModeleArme } from "../../shared/fiche.ts";
import { groupesArmes } from "./GestionArmes.tsx";
import { FORMATS_IMAGE, urlImage } from "../../shared/scenes.ts";
import { BoutonConfirmer } from "./BoutonConfirmer.tsx";
import { Chevron } from "./Chevron.tsx";
import { initiales } from "./CarteDessins.tsx";
import { jeton, socket } from "./connexion.ts";
import { editerPnj, recadrer, useEtat } from "./etat.ts";
import { ImageCadree, VignettePortrait } from "./ImageCadree.tsx";
import { ZoneTexte } from "./ZoneTexte.tsx";

/**
 * Arme du PNJ tirée de la liste d'armes : nom, dégâts, portée et traits ; le niveau est celui de la
 * compétence de l'arme si elle est notée dans les compétences du PNJ (« Couteaux 14 »), sinon vide.
 */
function armeDuModele(m: ModeleArme, competences: string) {
  const nomCompetence = COMPETENCES.find((c) => c.id === m.competence)?.nom ?? "";
  const trouve = nomCompetence ? new RegExp(`(?:^|,)\\s*${nomCompetence}\\s+(\\d{1,2})`, "i").exec(competences) : null;
  return { nom: m.nom.slice(0, 30), niveau: trouve ? trouve[1] : "", degats: m.degats, portee: m.portee ?? "", traits: m.traits ?? "" };
}

/** Résumé d'une fiche sur une ligne : PS, armure, et ce qui compte selon la catégorie. */
export function resumePnj(f: FichePnj): string {
  const morceaux = [`PS ${f.ps}`];
  if (f.armure > 0) morceaux.push(`armure ${f.armure}`);
  if (aDesPv(f.categorie) && f.pv !== null) morceaux.push(`PV ${f.pv}`);
  if (f.categorie === "monstre") morceaux.push(`Férocité ${f.ferocite}`);
  const taille = TAILLES_PNJ.find((t) => t.id === f.taille);
  if (taille && f.taille !== "normale") morceaux.push(taille.nom.toLowerCase());
  return morceaux.join(" · ");
}

export function MedaillonPnj({ nom, image }: { nom: string; image: string | null }) {
  return image ? (
    <ImageCadree id={image} className="medaillon-pnj" />
  ) : (
    <span className="medaillon-pnj" aria-hidden="true">
      {initiales(nom)}
    </span>
  );
}

/** Compétences écrites « Discrétion 12, Esquive 10 » (comme dans le livre). */
function ecrireCompetences(c: SaisiePnj["competences"]): string {
  return c.map((x) => `${x.nom} ${x.niveau}`).join(", ");
}

function lireCompetences(texte: string): SaisiePnj["competences"] | string {
  const liste: SaisiePnj["competences"] = [];
  for (const morceau of texte.split(/[,;\n]/)) {
    const m = morceau.trim();
    if (m === "") continue;
    const r = /^(.+?)\s+(\d{1,2})$/.exec(m);
    if (!r) return `Compétence « ${m.slice(0, 20)} » : son nom puis son niveau (ex. : Esquive 10).`;
    liste.push({ nom: r[1], niveau: Number(r[2]) });
  }
  return liste;
}

async function deposerPortrait(fichier: File): Promise<Reponse> {
  if (fichier.size > AVATAR_TAILLE_MAX) return { ok: false, erreur: `Image trop lourde : ${AVATAR_TAILLE_MAX / 1024 / 1024} Mo au plus.` };
  try {
    const r = await fetch("/api/portraits", {
      method: "POST",
      headers: { "X-Brumeland-Jeton": jeton ?? "", "X-Nom-Fichier": encodeURIComponent(fichier.name) },
      body: fichier,
    });
    return (await r.json()) as Reponse;
  } catch {
    return { ok: false, erreur: "Envoi interrompu : vérifie la connexion." };
  }
}

/** Brouillon du formulaire : les nombres restent du texte tant qu'on tape. */
interface Brouillon {
  nom: string;
  categorie: CategoriePnj;
  image: string | null;
  ps: string;
  pv: string;
  armure: string;
  deplacement: string;
  bonusDegats: SaisiePnj["bonusDegats"];
  competences: string;
  armes: (Omit<ArmePnj, "niveau"> & { niveau: string })[];
  capacites: string;
  ferocite: string;
  taille: SaisiePnj["taille"];
  attaques: string;
  notes: string;
  etiquettes: string[];
}

function versBrouillon(f: SaisiePnj): Brouillon {
  return {
    ...f,
    ps: String(f.ps),
    pv: f.pv === null ? "" : String(f.pv),
    armure: String(f.armure),
    deplacement: String(f.deplacement),
    competences: ecrireCompetences(f.competences),
    armes: f.armes.map((a) => ({ ...a, niveau: String(a.niveau) })),
    ferocite: String(f.ferocite),
  };
}

function saisieDe(f: FichePnj): SaisiePnj {
  const { id: _id, attaques, ...reste } = f;
  return { ...reste, attaques: ecrireTable(attaques) };
}

const nombre = (t: string) => t.replace(/\D/g, "").slice(0, 3);

function Champ(props: { libelle: string; large?: boolean; children: React.ReactNode }) {
  return (
    <label className={props.large ? "champ-pnj large" : "champ-pnj"}>
      <span className="discret petit">{props.libelle}</span>
      {props.children}
    </label>
  );
}

/**
 * Étiquettes d'une fiche : pastilles retirables, et un champ pour en ajouter (Entrée ou
 * virgule) ; les étiquettes déjà utilisées dans la bibliothèque sont proposées.
 */
function SaisieEtiquettes(props: { valeur: string[]; changer: (v: string[]) => void }) {
  const [saisie, setSaisie] = useState("");
  const proposees = toutesEtiquettes(useEtat("pnj")).filter((e) => !props.valeur.some((v) => v.toLowerCase() === e.toLowerCase()));
  const ajouter = (texte: string) => {
    const t = texte.trim().replace(/\s+/g, " ").slice(0, ETIQUETTE_MAX);
    setSaisie("");
    if (t === "" || props.valeur.length >= ETIQUETTES_MAX || props.valeur.some((v) => v.toLowerCase() === t.toLowerCase())) return;
    // Même écriture que l'étiquette existante (« Modèle » plutôt que « modèle »).
    props.changer([...props.valeur, proposees.find((e) => e.toLowerCase() === t.toLowerCase()) ?? t]);
  };
  return (
    <div className="saisie-etiquettes">
      {props.valeur.map((e) => (
        <span key={e} className="etiquette accent">
          {e}
          <button type="button" className="retirer-etiquette" aria-label={`Retirer l'étiquette ${e}`} onClick={() => props.changer(props.valeur.filter((x) => x !== e))}>
            ✕
          </button>
        </span>
      ))}
      {props.valeur.length < ETIQUETTES_MAX && (
        <>
          <input
            value={saisie}
            list="etiquettes-pnj"
            maxLength={ETIQUETTE_MAX}
            placeholder={props.valeur.length === 0 ? "modèle, campagne, en jeu… (Entrée pour ajouter)" : "＋ étiquette"}
            aria-label="Ajouter une étiquette"
            onChange={(e) => {
              const v = e.target.value;
              // Une virgule, ou un choix dans la liste proposée, ajoute l'étiquette tout de suite.
              if (v.includes(",")) return v.split(",").forEach(ajouter);
              if (proposees.includes(v)) return ajouter(v);
              setSaisie(v);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                ajouter(saisie);
              } else if (e.key === "Backspace" && saisie === "" && props.valeur.length > 0) {
                props.changer(props.valeur.slice(0, -1));
              }
            }}
            onBlur={() => ajouter(saisie)}
          />
          <datalist id="etiquettes-pnj">
            {proposees.map((e) => (
              <option key={e} value={e} />
            ))}
          </datalist>
        </>
      )}
    </div>
  );
}

/** Fiche prête à envoyer au serveur, ou le message d'erreur des compétences. */
function versSaisie(b: Brouillon): SaisiePnj | string {
  const competences = lireCompetences(b.competences);
  if (typeof competences === "string") return competences;
  return {
    ...b,
    ps: Number(b.ps || 0),
    pv: b.pv === "" ? null : Number(b.pv),
    armure: Number(b.armure || 0),
    deplacement: Number(b.deplacement || 0),
    ferocite: Number(b.ferocite || 1),
    competences,
    armes: b.armes.filter((a) => a.nom.trim() !== "").map((a) => ({ ...a, niveau: Number(a.niveau || 0) })),
  };
}

/** Formulaire d'une fiche (nouvelle : `id` null). */
/**
 * Choix du portrait d'une fiche de PNJ : sans portrait, un des portraits déposés, ou ＋ pour en
 * déposer un nouveau (aussi dans l'onglet PNJ, au clic sur le médaillon).
 */
export function ChoixPortrait(props: { valeur: string | null; changer: (image: string | null) => void; surErreur: (e: string) => void }) {
  const portraits = useEtat("portraits");
  const [envoi, setEnvoi] = useState(false);
  const choixFichier = useRef<HTMLInputElement>(null);
  async function ajouter(f: File) {
    setEnvoi(true);
    const r = await deposerPortrait(f);
    setEnvoi(false);
    if (r.ok && r.id) {
      props.changer(r.id);
      // Juste après le dépôt : l'éditeur de cadrage s'ouvre.
      recadrer(r.id);
    } else if (!r.ok) props.surErreur(r.erreur);
  }
  return (
    <>
      <div className="vignettes-pion defile">
        <button
          type="button"
          className={props.valeur === null ? "vignette-pion sans actif" : "vignette-pion sans"}
          title="Sans portrait (pastille de couleur)"
          onClick={() => props.changer(null)}
        >
          <span style={{ background: COULEUR_PNJ }} />
        </button>
        {portraits.map((i) => (
          <VignettePortrait key={i.id} id={i.id} nom={i.nom} actif={props.valeur === i.id} choisir={() => props.changer(i.id)} />
        ))}
        <button
          type="button"
          className="vignette-pion ajouter"
          title={`Ajouter un portrait (${FORMATS_IMAGE}, ${AVATAR_TAILLE_MAX / 1024 / 1024} Mo au plus)`}
          aria-label="Ajouter un portrait"
          disabled={envoi}
          onClick={() => choixFichier.current?.click()}
        >
          {envoi ? "…" : "＋"}
        </button>
      </div>
      {props.valeur && (
        <button type="button" className="lien petit recadrer-portrait" onClick={() => recadrer(props.valeur)}>
          ✂️ Recadrer ce portrait
        </button>
      )}
      <input
        ref={choixFichier}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void ajouter(f);
        }}
      />
    </>
  );
}

/** Enregistre une fiche de la bibliothèque avec un changement (notes, portrait…). */
export function modifierFichePnj(fiche: FichePnj, changement: Partial<SaisiePnj>, repondre: (r: Reponse) => void): void {
  socket.emit("mj:pnj:enregistrer", { id: fiche.id, fiche: { ...saisieDe(fiche), ...changement } }, repondre);
}

function EditeurPnj(props: { id: string | null; depart: SaisiePnj; surFin: (id: string | null) => void }) {
  const [b, setB] = useState<Brouillon>(() => versBrouillon(props.depart));
  const [erreur, setErreur] = useState<string | null>(null);
  // Modifications en cours d'une fiche existante : enregistrées d'office si l'éditeur se ferme
  // autrement que par « Annuler » (Gestion fermée, autre fiche ouverte, ligne repliée).
  const suivi = useRef({ b, modifie: false, termine: false });
  suivi.current.b = b;
  const maj = (c: Partial<Brouillon>) => {
    setB((x) => ({ ...x, ...c }));
    suivi.current.modifie = true;
    setErreur(null);
  };
  const { categorie } = b;
  const monstre = categorie === "monstre";
  const modelesArmes = useEtat("armes");
  useEffect(
    () => () => {
      const { b: dernier, modifie, termine } = suivi.current;
      if (props.id === null || !modifie || termine || dernier.nom.trim() === "") return;
      const fiche = versSaisie(dernier);
      if (typeof fiche !== "string") socket.emit("mj:pnj:enregistrer", { id: props.id, fiche }, () => undefined);
    },
    [], // eslint-disable-line react-hooks/exhaustive-deps
  );

  function enregistrer() {
    const fiche = versSaisie(b);
    if (typeof fiche === "string") return setErreur(fiche);
    socket.emit("mj:pnj:enregistrer", { id: props.id, fiche }, (r: Reponse) => {
      if (r.ok) {
        suivi.current.termine = true;
        props.surFin(r.id ?? props.id);
      } else setErreur(r.erreur);
    });
  }

  return (
    <form
      className="editeur-pnj"
      onSubmit={(e) => {
        e.preventDefault();
        enregistrer();
      }}
    >
      <div className="choix-segments" role="group" aria-label="Catégorie">
        {CATEGORIES_PNJ.map((c) => (
          <button
            key={c.id}
            type="button"
            className={categorie === c.id ? "choix actif" : "choix"}
            title={c.aide}
            aria-pressed={categorie === c.id}
            onClick={() => maj({ categorie: c.id, pv: aDesPv(c.id) && b.pv === "" ? "10" : b.pv })}
          >
            {c.nom}
          </button>
        ))}
      </div>
      <p className="discret petit">{CATEGORIES_PNJ.find((c) => c.id === categorie)?.aide}</p>

      <div className="grille-pnj">
        <Champ libelle="Nom" large>
          <input value={b.nom} maxLength={NOM_PNJ_MAX} onChange={(e) => maj({ nom: e.target.value })} autoFocus={props.id === null} />
        </Champ>
        <div className="champ-pnj large">
          <span className="discret petit">Étiquettes (pour ranger et retrouver tes PNJ)</span>
          <SaisieEtiquettes valeur={b.etiquettes} changer={(etiquettes) => maj({ etiquettes })} />
        </div>
        <Champ libelle="PS">
          <input className="champ-nombre" inputMode="numeric" value={b.ps} onChange={(e) => maj({ ps: nombre(e.target.value) })} />
        </Champ>
        {aDesPv(categorie) && (
          <Champ libelle="PV">
            <input className="champ-nombre" inputMode="numeric" value={b.pv} onChange={(e) => maj({ pv: nombre(e.target.value) })} />
          </Champ>
        )}
        <Champ libelle="Armure">
          <input className="champ-nombre" inputMode="numeric" value={b.armure} onChange={(e) => maj({ armure: nombre(e.target.value) })} />
        </Champ>
        <Champ libelle={monstre ? "Déplacement (par tour)" : "Déplacement"}>
          <input className="champ-nombre" inputMode="numeric" value={b.deplacement} onChange={(e) => maj({ deplacement: nombre(e.target.value) })} />
        </Champ>
        {monstre && (
          <Champ libelle="Férocité">
            <input
              className="champ-nombre"
              inputMode="numeric"
              title="Cartes d'initiative par round"
              value={b.ferocite}
              onChange={(e) => maj({ ferocite: nombre(e.target.value).slice(0, 1) })}
            />
          </Champ>
        )}
        <Champ libelle="Taille">
          <select value={b.taille} onChange={(e) => maj({ taille: e.target.value as Brouillon["taille"] })}>
            {TAILLES_PNJ.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nom} ({t.cases === 1 ? "1 case" : `${t.cases} × ${t.cases} cases`})
              </option>
            ))}
          </select>
        </Champ>
        {!monstre && (
          <Champ libelle="Bonus aux dégâts">
            <div className="choix-segments">
              {(["", "D4", "D6"] as const).map((x) => (
                <button key={x} type="button" className={b.bonusDegats === x ? "choix actif" : "choix"} onClick={() => maj({ bonusDegats: x })}>
                  {x === "" ? "—" : `+${x}`}
                </button>
              ))}
            </div>
          </Champ>
        )}
      </div>

      <div className="bloc-pnj">
        <span className="discret petit">Portrait (repris par ses pions)</span>
        <ChoixPortrait valeur={b.image} changer={(image) => maj({ image })} surErreur={setErreur} />
      </div>

      <Champ libelle="Compétences (nom et niveau, séparés par des virgules ; une compétence non notée vaut 5)" large>
        <input value={b.competences} placeholder="Discrétion 12, Esquive 10, Intuition 10" onChange={(e) => maj({ competences: e.target.value })} />
      </Champ>

      {!monstre && (
        <div className="bloc-pnj">
          <span className="discret petit">Armes</span>
          {b.armes.map((a, i) => {
            const majArme = (c: Partial<Brouillon["armes"][number]>) => maj({ armes: b.armes.map((x, j) => (j === i ? { ...x, ...c } : x)) });
            return (
              <div key={i} className="arme-pnj-saisie">
                <input value={a.nom} placeholder="Arme" aria-label="Nom de l'arme" maxLength={30} onChange={(e) => majArme({ nom: e.target.value })} />
                <input
                  className="champ-nombre"
                  inputMode="numeric"
                  value={a.niveau}
                  placeholder="niv."
                  aria-label="Niveau de compétence"
                  title="Niveau de compétence"
                  onChange={(e) => majArme({ niveau: nombre(e.target.value).slice(0, 2) })}
                />
                <input className="champ-degats" value={a.degats} placeholder="2D8" aria-label="Dégâts" maxLength={12} onChange={(e) => majArme({ degats: e.target.value })} />
                <input className="champ-portee" value={a.portee} placeholder="portée" aria-label="Portée" maxLength={12} onChange={(e) => majArme({ portee: e.target.value })} />
                <button type="button" className="lien" aria-label={`Retirer ${a.nom || "cette arme"}`} onClick={() => maj({ armes: b.armes.filter((_, j) => j !== i) })}>
                  ✕
                </button>
                <input className="traits-pnj" value={a.traits} placeholder="Traits (facultatif)" aria-label="Traits" maxLength={120} onChange={(e) => majArme({ traits: e.target.value })} />
              </div>
            );
          })}
          {b.armes.length < ARMES_PNJ_MAX && (
            <div className="ajout-arme-pnj">
              <button
                type="button"
                className="secondaire"
                onClick={() => maj({ armes: [...b.armes, { nom: "", niveau: "", degats: "", portee: "", traits: "" }] })}
              >
                ＋ Arme
              </button>
              {modelesArmes.length > 0 && (
                <select
                  value=""
                  aria-label="Ajouter une arme de la liste"
                  onChange={(e) => {
                    const m = modelesArmes.find((x) => x.nom === e.target.value);
                    if (m) maj({ armes: [...b.armes.filter((a) => a.nom.trim() !== ""), armeDuModele(m, b.competences)] });
                  }}
                >
                  <option value="">📖 Arme de la liste…</option>
                  {groupesArmes(modelesArmes).map((g) => (
                    <optgroup key={g.groupe} label={g.groupe}>
                      {g.armes.map((m) => (
                        <option key={m.nom} value={m.nom}>
                          {m.nom} · {m.degats}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              )}
            </div>
          )}
        </div>
      )}

      {monstre && (
        <Champ libelle="Attaques monstrueuses (D6) : « 1 Titre : effet », une ligne par résultat" large>
          <ZoneTexte
            className="texte-table"
            hauteur={150}
            value={b.attaques}
            spellCheck={false}
            placeholder={"1 Morsure : …\n2 Griffes : …\n…\n6 Rugissement : …"}
            onChange={(e) => maj({ attaques: e.target.value })}
          />
        </Champ>
      )}

      <Champ libelle={aDesPv(categorie) ? "Capacités héroïques" : "Capacités et particularités"} large>
        <ZoneTexte hauteur={64} value={b.capacites} onChange={(e) => maj({ capacites: e.target.value })} />
      </Champ>
      <Champ libelle="Notes (équipement, apparence, tactique…)" large>
        <ZoneTexte hauteur={88} value={b.notes} onChange={(e) => maj({ notes: e.target.value })} />
      </Champ>

      {erreur && <p className="erreur">{erreur}</p>}
      <div className="actions-pnj">
        {props.id !== null && (
          <>
            <button
              type="button"
              className="lien"
              onClick={() => socket.emit("mj:pnj:dupliquer", { id: props.id! }, (r: Reponse) => (r.ok ? editerPnj(r.id ?? null) : setErreur(r.erreur)))}
            >
              📑 Dupliquer
            </button>
            <BoutonConfirmer
              variante="lien"
              confirmation="Confirmer : supprimer"
              aide="Supprimer cette fiche (les pions déjà posés restent, sans fiche)"
              surConfirmer={() => {
                suivi.current.termine = true;
                socket.emit("mj:pnj:supprimer", { id: props.id! }, (r: Reponse) => (r.ok ? props.surFin(null) : setErreur(r.erreur)));
              }}
            >
              Supprimer
            </BoutonConfirmer>
          </>
        )}
        <span className="a-droite" />
        <button
          type="button"
          className="lien"
          onClick={() => {
            suivi.current.termine = true;
            props.surFin(props.id);
          }}
        >
          Annuler
        </button>
        <button type="submit" disabled={b.nom.trim() === ""}>
          Enregistrer
        </button>
      </div>
    </form>
  );
}

/** Fiches qui portent toutes les étiquettes demandées (la casse ne compte pas). */
export function avecEtiquettes(f: FichePnj, etiquettes: string[]): boolean {
  const siennes = f.etiquettes.map((e) => e.toLowerCase());
  return etiquettes.every((e) => siennes.includes(e.toLowerCase()));
}

/**
 * Les étiquettes existantes, chacune avec son nombre de fiches : un clic filtre la liste sur
 * cette étiquette (plusieurs se cumulent), « Tout afficher » enlève les filtres.
 */
/**
 * Filtres par étiquette : les plus utilisées d'abord. Au-delà de `limite`, les autres sont
 * repliées derrière « +N » (une étiquette active reste toujours visible).
 */
export function FiltresEtiquettes(props: { fiches: FichePnj[]; actifs: string[]; changer: (actifs: string[]) => void; limite?: number }) {
  const [toutes, setToutes] = useState(false);
  const limite = props.limite ?? 8;
  const comptees = toutesEtiquettes(props.fiches)
    .map((e) => ({ e, nombre: props.fiches.filter((f) => avecEtiquettes(f, [e])).length }))
    .sort((x, y) => y.nombre - x.nombre || x.e.localeCompare(y.e, "fr"));
  if (comptees.length === 0) return null;
  const visibles = toutes ? comptees : comptees.filter((c, i) => i < limite || props.actifs.includes(c.e));
  const cachees = comptees.length - visibles.length;
  return (
    <div className="filtres-etiquettes" role="group" aria-label="Filtrer par étiquette">
      <span className="discret petit">🏷️ Étiquettes :</span>
      {visibles.map(({ e, nombre }) => {
        const actif = props.actifs.includes(e);
        return (
          <button
            key={e}
            type="button"
            className={actif ? "filtre-etiquette actif" : "filtre-etiquette"}
            aria-pressed={actif}
            title={actif ? "Ne plus filtrer sur cette étiquette" : `Afficher seulement les PNJ « ${e} »`}
            onClick={() => props.changer(actif ? props.actifs.filter((x) => x !== e) : [...props.actifs, e])}
          >
            {e} <span className="nombre-etiquette">{nombre}</span>
          </button>
        );
      })}
      {(cachees > 0 || toutes) && comptees.length > limite && (
        <button type="button" className="lien" aria-expanded={toutes} onClick={() => setToutes((t) => !t)}>
          <Chevron petit ouvert={toutes} /> {toutes ? "Moins" : `${cachees} autre${cachees > 1 ? "s" : ""}`}
        </button>
      )}
      {props.actifs.length > 0 && (
        <button type="button" className="lien" onClick={() => props.changer([])}>
          Tout afficher
        </button>
      )}
    </div>
  );
}

export function GestionPnj() {
  const pnj = useEtat("pnj");
  const edite = useEtat("pnjEdite");
  const [nouveau, setNouveau] = useState<CategoriePnj | null>(null);
  const [recherche, setRecherche] = useState("");
  const [filtresEtiquettes, setFiltresEtiquettes] = useState<string[]>([]);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  const fichier = useRef<HTMLInputElement>(null);
  // Recherche dans le nom, les étiquettes et les notes ; filtres d'étiquettes cumulés (toutes requises).
  const filtres = useMemo(() => {
    const r = recherche.trim().toLowerCase();
    const minuscules = (f: FichePnj) => f.etiquettes.map((e) => e.toLowerCase());
    return pnj.filter(
      (f) =>
        avecEtiquettes(f, filtresEtiquettes) &&
        (r === "" || f.nom.toLowerCase().includes(r) || minuscules(f).some((e) => e.includes(r)) || f.notes.toLowerCase().includes(r)),
    );
  }, [pnj, recherche, filtresEtiquettes]);

  // Fiche ouverte (bouton « Modifier » d'un pion, copie, nouvelle fiche) : on lève les filtres qui
  // la cacheraient, puis l'ascenseur l'amène au milieu de la fenêtre (ou en haut si elle est plus
  // haute que la fenêtre).
  const racine = useRef<HTMLDivElement>(null);
  const visible = edite !== null && filtres.some((f) => f.id === edite);
  const existe = edite !== null && pnj.some((f) => f.id === edite);
  useEffect(() => {
    if (existe && !visible) {
      setRecherche("");
      setFiltresEtiquettes([]);
    }
  }, [existe, visible]);
  useEffect(() => {
    if (!visible) return;
    const image = requestAnimationFrame(() => {
      const li = racine.current?.querySelector<HTMLElement>(`[data-pnj="${edite}"]`);
      const defile = li?.closest<HTMLElement>(".defile");
      if (!li || !defile) return;
      const haute = li.offsetHeight > defile.clientHeight - 32;
      li.scrollIntoView({ behavior: "smooth", block: haute ? "start" : "center" });
    });
    return () => cancelAnimationFrame(image);
  }, [edite, visible]);

  async function importer(f: File) {
    const contenu = await f.text();
    socket.emit("mj:pnj:importer", { contenu }, (r: Reponse) => {
      const n = r.ok ? (r.ids?.length ?? 0) : 0;
      setMessage(r.ok ? { ok: true, texte: `${n} PNJ importé${n > 1 ? "s" : ""}.` } : { ok: false, texte: r.erreur });
    });
  }

  return (
    <div className="gestion-pnj" ref={racine}>
      <p className="discret petit">
        Communs à toutes les parties, visibles de toi seul. Place-les dans une scène depuis ses réglages (« Pions de PNJ et de
        monstres »), puis clique sur un pion pour ouvrir sa fiche.
      </p>
      <div className="barre-pnj">
        {CATEGORIES_PNJ.map((c) => (
          <button
            key={c.id}
            type="button"
            className="secondaire"
            onClick={() => {
              setNouveau(c.id);
              editerPnj(null);
            }}
          >
            ＋ {c.nom}
          </button>
        ))}
        <button
          type="button"
          className="secondaire"
          title="Lance les six tables de création (groupe PNJ de l'onglet Tables) et crée une fiche de suppôt à compléter"
          onClick={() =>
            socket.emit("mj:pnj:auHasard", {}, (r: Reponse) => {
              if (r.ok) {
                setNouveau(null);
                setRecherche("");
                editerPnj(r.id ?? null);
                setMessage(null);
              } else setMessage({ ok: false, texte: r.erreur });
            })
          }
        >
          🎲 PNJ au hasard
        </button>
        <button type="button" className="secondaire" onClick={() => fichier.current?.click()}>
          📥 Importer un bestiaire
        </button>
        <input
          ref={fichier}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void importer(f);
          }}
        />
      </div>
      {message && <p className={message.ok ? "discret petit" : "erreur"}>{message.texte}</p>}

      {nouveau && (
        <div className="encadre accent">
          <EditeurPnj
            id={null}
            depart={fichePnjVide(nouveau)}
            surFin={(id) => {
              setNouveau(null);
              if (id) editerPnj(id);
            }}
          />
        </div>
      )}

      {pnj.length > 6 && (
        <input
          className="recherche-pnj"
          type="search"
          value={recherche}
          placeholder="Chercher un PNJ (nom, étiquette, notes)…"
          aria-label="Chercher un PNJ"
          onChange={(e) => setRecherche(e.target.value)}
        />
      )}
      <FiltresEtiquettes fiches={pnj} actifs={filtresEtiquettes} changer={setFiltresEtiquettes} />
      {pnj.length > 0 && filtres.length === 0 && <p className="discret">Aucun PNJ ne correspond.</p>}

      {pnj.length === 0 && !nouveau && <p className="discret">La bibliothèque est vide : crée un PNJ ou importe un bestiaire.</p>}

      {CATEGORIES_PNJ.map((c) => {
        const liste = filtres.filter((f) => f.categorie === c.id);
        if (liste.length === 0) return null;
        return (
          <section key={c.id} className="groupe-pnj">
            <h3>
              {c.pluriel} <span className="discret petit">{liste.length}</span>
            </h3>
            <ul className="liste-pnj">
              {liste.map((f) => {
                const ouvert = edite === f.id;
                return (
                  <li key={f.id} data-pnj={f.id} className={ouvert ? "ouvert" : undefined}>
                    <button type="button" className="ligne-pnj" aria-expanded={ouvert} onClick={() => editerPnj(ouvert ? null : f.id)}>
                      <Chevron ouvert={ouvert} />
                      <MedaillonPnj nom={f.nom} image={f.image} />
                      <span className="nom-pnj">{f.nom}</span>
                      {f.etiquettes.map((e) => (
                        <span key={e} className="etiquette">
                          {e}
                        </span>
                      ))}
                      <span className="discret petit">{resumePnj(f)}</span>
                    </button>
                    {ouvert && <EditeurPnj key={f.id} id={f.id} depart={saisieDe(f)} surFin={() => editerPnj(null)} />}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
