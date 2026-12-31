// Sorts de la fiche (onglet « Capacités et sorts ») : sorts et tours choisis dans la liste du
// livre (Gestion › Sorts), préparés ou non, lancés d'un clic. Le serveur dépense les PV, lance le
// jet sur l'école et l'écrit au journal ; Dragon et Démon se règlent depuis le journal.

import { useState } from "react";
import { armureMetallique, sortsPrepares, sortsPreparesMax, type Fiche, type ModificationFiche } from "../../shared/fiche.ts";
import type { Reponse } from "../../shared/messages.ts";
import { coutSort, ecolePourSort, estTour, formuleSort, NIVEAU_PUISSANCE_MAX, nomEcole, SORTS_MAX, type SortFiche } from "../../shared/sorts.ts";
import { BasculeIcone } from "./Bascule.tsx";
import { BoutonConfirmer } from "./BoutonConfirmer.tsx";
import { socket } from "./connexion.ts";
import { apresJet, useEtat } from "./etat.ts";
import { groupesSorts, rangSort } from "./GestionSorts.tsx";
import { Infobulle } from "./Infobulle.tsx";
import { CommandesOrdre, useOrdre, type OrdreLigne } from "./Ordre.tsx";

export function SortsFiche(p: {
  fiche: Fiche;
  modifiable: boolean;
  modifier: (m: ModificationFiche) => void;
  repondre: (r: Reponse) => void;
}) {
  const { fiche, modifiable, modifier, repondre } = p;
  const modeles = useEtat("sorts");
  const reglages = useEtat("reglages");
  const max = sortsPreparesMax(fiche);
  // Dans l'ordre de la fiche (réordonnable à la poignée), les tours de magie à part.
  const tours = fiche.sorts.filter(estTour);
  const sorts = fiche.sorts.filter((s) => !estTour(s));
  const ordreSorts = useOrdre(sorts, (ids) => modifier({ champ: "ordreSorts", ids: [...ids, ...tours.map((t) => t.id)] }));
  const ordreTours = useOrdre(tours, (ids) => modifier({ champ: "ordreSorts", ids: [...sorts.map((x) => x.id), ...ids] }));
  const dejaLa = new Set(fiche.sorts.map((s) => s.nom.toLowerCase()));
  const disponibles = modeles.filter((m) => !dejaLa.has(m.nom.toLowerCase()));

  function lancer(s: SortFiche, niveau: number) {
    socket.emit(
      "jet:sort",
      { joueurId: fiche.joueurId, sortId: s.id, niveau, faveurs: reglages.faveurs, fleaux: reglages.fleaux, secret: reglages.secret },
      (r: Reponse) => {
        repondre(r);
        if (r.ok) apresJet();
      },
    );
  }

  const ligne = (s: SortFiche) => {
    const groupe = estTour(s) ? tours : sorts;
    const ordre = modifiable && groupe.length > 1 ? (estTour(s) ? ordreTours : ordreSorts)(s, s.nom) : null;
    return <LigneSort key={s.id} fiche={fiche} sort={s} modifiable={modifiable} modifier={modifier} lancer={modifiable ? lancer : null} ordre={ordre} />;
  };

  return (
    <section className="carte fiche-bloc">
      <div className="fiche-bloc-titre">
        <h3>Sorts</h3>
        <span className="discret" title="Sorts préparés au plus : la chance de base de l'INT. Les tours de magie sont toujours préparés.">
          {sortsPrepares(fiche)} / {max} préparés
        </span>
      </div>
      {armureMetallique(fiche) && fiche.sorts.length > 0 && (
        <p className="note-jet attention">⚠️ Armure métallique portée : le métal empêche la magie (le MJ juge).</p>
      )}
      {modifiable && fiche.ecoles.length === 0 && sorts.length > 0 && (
        <p className="discret petit">Ajoute l'école de magie dans l'onglet Compétences pour lancer ces sorts.</p>
      )}
      {sorts.length > 0 && <ul className="liste-armes">{sorts.map(ligne)}</ul>}
      {tours.length > 0 && (
        <>
          <h4 className="discret petit">Tours de magie</h4>
          <ul className="liste-armes">{tours.map(ligne)}</ul>
        </>
      )}
      {fiche.sorts.length === 0 && <p className="discret petit">Aucun sort.</p>}
      {modifiable && fiche.sorts.length < SORTS_MAX && (
        modeles.length === 0 ? (
          <p className="discret petit">La liste des sorts n'est pas encore importée (Gestion › Sorts, MJ).</p>
        ) : (
          <label className="champ-fiche large choix-modele-arme">
            <span>＋ Ajouter un sort de la liste</span>
            <select
              value=""
              onChange={(e) => {
                const m = modeles.find((x) => x.nom === e.target.value);
                if (m) modifier({ champ: "ajouterSort", sort: m });
              }}
            >
              <option value="">Sort ou tour de magie…</option>
              {groupesSorts(disponibles).map((g) => (
                <optgroup key={g.ecole} label={g.nom}>
                  {g.sorts.map((m) => (
                    <option key={m.nom} value={m.nom}>
                      {m.nom} · {rangSort(m)}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
        )
      )}
    </section>
  );
}

function LigneSort(p: {
  fiche: Fiche;
  sort: SortFiche;
  modifiable: boolean;
  modifier: (m: ModificationFiche) => void;
  lancer: ((s: SortFiche, niveau: number) => void) | null;
  /** Poignée pour réordonner (null : pas de réordonnancement). */
  ordre: OrdreLigne | null;
}) {
  const { fiche, sort: s, modifiable, modifier, lancer, ordre } = p;
  const [niveau, setNiveau] = useState(1);
  const tour = estTour(s);
  const ecole = ecolePourSort(fiche.ecoles, s.ecole);
  // Compétences cachées par son joueur : le niveau de l'école n'est pas connu des autres (« ? »).
  const ecoleCachee = !modifiable && fiche.ongletsCaches.includes("competences");
  const cout = coutSort(s, niveau);
  const formule = formuleSort(s, niveau);
  const plein = !tour && !s.prepare && sortsPrepares(fiche) >= sortsPreparesMax(fiche);
  const classes = ["ligne-arme"];
  if (!tour && !s.prepare) classes.push("au-sac");
  if (ordre) classes.push("ordonnable", ...ordre.classes);
  const details = [s.prerequis && `Prérequis : ${s.prerequis}`, s.temps && `Temps : ${s.temps}`, s.duree && `Durée : ${s.duree}`].filter(Boolean) as string[];

  return (
    <li className={classes.join(" ")} onDragOver={ordre?.surDragOver} onDrop={ordre?.surDrop}>
      {ordre && <CommandesOrdre commandes={ordre.commandes} fleches={false} />}
      {tour ? (
        <BasculeIcone actif icone="🪄" libelle="Tour de magie" aide="Toujours préparé, réussi d'office pour 1 PV." desactive surChangement={() => undefined} />
      ) : (
        <BasculeIcone
          actif={s.prepare}
          icone="✨"
          libelle={s.prepare ? "Préparé" : "Au grimoire"}
          desactive={!modifiable || plein}
          aide={
            s.prepare
              ? `Prêt à lancer.${modifiable ? " Clic pour le laisser au grimoire." : ""}`
              : plein
                ? "Temps d'incantation doublé. Plus de place : retire d'abord la préparation d'un autre sort."
                : `Temps d'incantation doublé.${modifiable ? " Clic pour le préparer." : ""}`
          }
          surChangement={(v) => modifier({ champ: "preparerSort", id: s.id, prepare: v })}
        />
      )}
      <div className="arme-corps corps-sort">
        <div className="arme-ligne">
          <Infobulle
            className="arme-nom"
            libelle={s.nom}
            bulle={
              <>
                <strong>
                  {s.nom} · {nomEcole(s.ecole)} · {rangSort(s)}
                </strong>
                {details.map((d) => (
                  <span key={d}>{d}</span>
                ))}
                {s.texte && <span>{s.texte}</span>}
              </>
            }
          >
            <strong>{s.nom}</strong>
          </Infobulle>
          <span className="arme-chiffres chiffres-sort">
            {tour ? (
              <span />
            ) : (
              <Infobulle
                libelle={ecoleCachee ? "Niveau caché" : ecole ? `${ecole.nom} : ${ecole.niveau}` : "Pas d'école"}
                bulle={<strong>{ecoleCachee ? "Niveau caché aux autres joueurs." : ecole ? `${ecole.nom} : le d20 doit faire ${ecole.niveau} ou moins.` : `Pas d'école pour ${nomEcole(s.ecole)} sur la fiche.`}</strong>}
              >
                <span aria-hidden="true">📖</span>
                {ecoleCachee ? "?" : (ecole?.niveau ?? "—")}
              </Infobulle>
            )}
            <Infobulle libelle={`Coût : ${cout} PV`} bulle={<strong>{tour ? "Tour : 1 PV, réussi d'office" : s.puissance ? "2 PV par niveau de puissance, même en cas d'échec" : "2 PV, même en cas d'échec"}</strong>}>
              <span aria-hidden="true">💧</span>
              {cout} PV
            </Infobulle>
            {!formule ? (
              <span />
            ) : (
              <Infobulle libelle={`${s.effet === "soins" ? "Soins" : "Dégâts"} : ${formule}`} bulle={<strong>{s.effet === "soins" ? "Soins" : "Dégâts"} : {formule}{s.parNiveau ? ` (+${s.parNiveau} par niveau au-delà du 1er)` : ""}</strong>}>
                <span aria-hidden="true">{s.effet === "soins" ? "❤️" : "💥"}</span>
                {formule}
              </Infobulle>
            )}
            {s.portee ? (
              <Infobulle libelle={`Portée : ${s.portee}`} bulle={<strong>Portée : {s.portee}</strong>}>
                <span aria-hidden="true">📏</span>
                {s.portee}
              </Infobulle>
            ) : (
              <span />
            )}
          </span>
          {lancer && (
            <span className="boutons-arme">
              {s.puissance && !tour && (
                <span className="choix-segments" role="group" aria-label="Niveau de puissance">
                  {Array.from({ length: NIVEAU_PUISSANCE_MAX }, (_, i) => i + 1).map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={`choix${n === niveau ? " actif" : ""}`}
                      title={`Niveau de puissance ${n} : ${coutSort(s, n)} PV`}
                      onClick={() => setNiveau(n)}
                    >
                      {n}
                    </button>
                  ))}
                </span>
              )}
              <button
                type="button"
                className="secondaire"
                disabled={fiche.pvActuels < cout || (!tour && !ecole)}
                title={fiche.pvActuels < cout ? `Pas assez de PV (${cout} requis)` : `Lancer ${s.nom} (${cout} PV)`}
                onClick={() => lancer(s, niveau)}
              >
                ✨ Lancer
              </button>
            </span>
          )}
        </div>
      </div>
      {modifiable && (
        <span className="actions-ligne">
          <BoutonConfirmer variante="lien" confirmation="Retirer ?" surConfirmer={() => modifier({ champ: "retirerSort", id: s.id })}>
            ✕
          </BoutonConfirmer>
        </span>
      )}
    </li>
  );
}
