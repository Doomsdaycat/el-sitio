// MJ : actions sur un pion (marqueurs de situation, cacher, mort ou à terre, portrait, retirer),
// partagées par la liste des pions des réglages de la scène et le panneau qui s'ouvre quand on
// clique sur un pion de la carte.

import { useRef, useState } from "react";
import { BoutonConfirmer } from "./BoutonConfirmer.tsx";
import { AFFAIBLISSEMENTS, type Affaiblissement } from "../../shared/affaibli.ts";
import { ICONE_STATUT, MARQUEURS, nomMarqueur, rappelsPion, STATUT_TEXTE_MAX, STATUTS_MAX, type EtatPion, type Pion, type StatutLibre } from "../../shared/carte.ts";
import { pionsDuCombattant } from "../../shared/combat.ts";
import type { Reponse } from "../../shared/messages.ts";
import { FORMATS_IMAGE, urlImage } from "../../shared/scenes.ts";
import { AVATAR_TAILLE_MAX, estFeminin } from "../../shared/fiche.ts";
import { jeton, socket } from "./connexion.ts";
import { ouvrirFichePion, recadrer, useEtat } from "./etat.ts";
import { GrillePortraits } from "./GrillePortraits.tsx";
import { ChampEmoji } from "./ObjetLibre.tsx";
import { ImageCadree, VignettePortrait } from "./ImageCadree.tsx";

/** Ce qui est déplié sous les boutons d'un pion. */
export type ExtensionPion = "marqueurs" | "portrait" | null;

/** Dépose un portrait de PNJ et le pose sur ce pion (HTTP, comme l'avatar d'une fiche). */
async function deposerPortrait(pionId: string, fichier: File): Promise<Reponse> {
  if (fichier.size > AVATAR_TAILLE_MAX) {
    return { ok: false, erreur: `Image trop lourde : ${AVATAR_TAILLE_MAX / 1024 / 1024} Mo au plus.` };
  }
  try {
    const r = await fetch(`/api/portraits?pion=${encodeURIComponent(pionId)}`, {
      method: "POST",
      headers: { "X-Brumeland-Jeton": jeton ?? "", "X-Nom-Fichier": encodeURIComponent(fichier.name) },
      body: fichier,
    });
    return (await r.json()) as Reponse;
  } catch {
    return { ok: false, erreur: "Envoi interrompu : vérifie la connexion." };
  }
}

function modifierPion(
  id: string,
  changement: { etat?: EtatPion; cache?: boolean; image?: string | null; marqueurs?: string[]; statuts?: StatutLibre[]; affaibli?: Affaiblissement | null },
  repondre: (r: Reponse) => void,
) {
  socket.emit("mj:modifierPion", { id, ...changement }, repondre);
}

/** Le pion est-il celui d'un personnage joueur au féminin (pour accorder les marqueurs) ? */
function useFeminin(pion: Pion): boolean {
  const fiches = useEtat("fiches");
  const fiche = pion.type === "pj" ? fiches?.find((f) => f.joueurId === pion.joueurId) : undefined;
  return fiche ? estFeminin(fiche) : false;
}

/** Icônes des statuts libres et des marqueurs posés, avec leurs noms au survol. */
export function IconesMarqueurs({ pion }: { pion: Pion }) {
  const feminin = useFeminin(pion);
  const poses = rappelsPion(pion, feminin);
  if (poses.length === 0) return null;
  return <span title={poses.map((m) => m.nom).join(", ")}>{poses.map((m) => m.icone).join("")}</span>;
}

/** Pastille (ou portrait) d'un pion de PNJ : un clic ouvre le choix du portrait. */
export function BoutonImagePion({ pion, ouvert, basculer }: { pion: Pion; ouvert: boolean; basculer: () => void }) {
  return (
    <button
      type="button"
      className={ouvert ? "bouton-image-pion actif" : "bouton-image-pion"}
      title="Choisir l'image du pion"
      aria-label={`Image de ${pion.nom}`}
      aria-expanded={ouvert}
      onClick={basculer}
    >
      {pion.image ? (
        <ImageCadree id={pion.image} className="pastille-image" style={{ borderColor: pion.couleur }} />
      ) : (
        <span className="pastille-couleur" style={{ background: pion.couleur }} />
      )}
    </button>
  );
}

/**
 * Pendant un combat, sur la scène montrée : ⚔️ ajoute ce pion au combat (en plein round, il attend
 * le prochain) ; allumé, il y est déjà, et deux clics l'en retirent.
 */
function BoutonCombat({ pion: p, nom, sceneId, repondre }: { pion: Pion; nom: string; sceneId: string; repondre: (r: Reponse) => void }) {
  const combat = useEtat("combat");
  const montree = useEtat("scene");
  if (!combat || montree?.id !== sceneId) return null;
  const dedans = combat.combattants.some((x) => (p.type === "pj" ? x.joueurId === p.joueurId : pionsDuCombattant(x).includes(p.id)));
  if (dedans) {
    return (
      <BoutonConfirmer classe="actif" aide={`${nom} est dans le combat : l'en retirer`} confirmation="Retirer ?" surConfirmer={() => socket.emit("mj:combat:retirerPion", { id: p.id }, repondre)}>
        ⚔️
      </BoutonConfirmer>
    );
  }
  if (p.etat === "mort") return null;
  return (
    <button
      type="button"
      className="secondaire"
      title={combat.phase === "round" ? "Ajouter au combat (il jouera au prochain round)" : "Ajouter au combat"}
      aria-label={`Ajouter ${nom} au combat`}
      onClick={() => socket.emit("mj:combat:ajouterPion", { id: p.id }, repondre)}
    >
      ⚔️
    </button>
  );
}

/**
 * Boutons d'un pion. `fiche` : bouton 📜 qui ouvre sa fiche (liste des réglages). Le choix du
 * portrait s'ouvre d'un clic sur la pastille (réglages) ou sur le médaillon (panneau du pion).
 */
export function ActionsPion(props: {
  pion: Pion;
  nom: string;
  sceneId: string;
  extension: ExtensionPion;
  changerExtension: (e: ExtensionPion) => void;
  repondre: (r: Reponse) => void;
  fiche?: boolean;
}) {
  const { pion: p, nom, sceneId, extension, changerExtension, repondre } = props;
  const basculer = (e: Exclude<ExtensionPion, null>) => changerExtension(extension === e ? null : e);
  const marqueurs = (
    <button
      type="button"
      className={extension === "marqueurs" || p.marqueurs.length + p.statuts.length > 0 ? "secondaire actif" : "secondaire"}
      title="Marqueurs (empoisonné, endormi…) et statut libre"
      aria-label={`Marqueurs de ${nom}`}
      aria-expanded={extension === "marqueurs"}
      onClick={() => basculer("marqueurs")}
    >
      🌀
    </button>
  );

  // À terre / Relever : même bouton pour un personnage joueur et pour un PNJ.
  const aTerre = (
    <button
      type="button"
      className={p.etat === "a-terre" ? "secondaire actif" : "secondaire"}
      title={p.etat === "a-terre" ? `Relever ${nom}` : `Mettre ${nom} à terre (renversé, agrippé…)`}
      onClick={() => modifierPion(p.id, { etat: p.etat === "a-terre" ? "normal" : "a-terre" }, repondre)}
    >
      {p.etat === "a-terre" ? "Relever" : "À terre"}
    </button>
  );

  if (p.type === "pj") {
    return (
      <span className="actions-pion">
        {marqueurs}
        {aTerre}
        <BoutonCombat pion={p} nom={nom} sceneId={sceneId} repondre={repondre} />
        <button
          type="button"
          className="secondaire"
          title="Retirer ce personnage de la scène (il n'est pas dans ce lieu)"
          aria-label={`Retirer ${nom} de la scène`}
          onClick={() => socket.emit("mj:presenceJoueur", { sceneId, joueurId: p.joueurId!, present: false }, repondre)}
        >
          ✕
        </button>
      </span>
    );
  }

  return (
    <span className="actions-pion">
      {props.fiche && p.pnjId && (
        <button type="button" className="secondaire" title="Ouvrir sa fiche (ou clic sur le pion)" aria-label={`Fiche de ${nom}`} onClick={() => ouvrirFichePion(p.id)}>
          📜
        </button>
      )}
      {marqueurs}
      <button
        type="button"
        className={p.cache ? "secondaire actif" : "secondaire"}
        title={p.cache ? "Révéler aux joueurs" : "Cacher aux joueurs"}
        aria-label={p.cache ? `Révéler ${nom}` : `Cacher ${nom}`}
        onClick={() => modifierPion(p.id, { cache: !p.cache }, repondre)}
      >
        🙈
      </button>
      {aTerre}
      <button
        type="button"
        className={p.etat === "mort" ? "secondaire actif" : "secondaire"}
        title={p.etat === "mort" ? "Pas mort" : "Mort"}
        aria-label={p.etat === "mort" ? `${nom} : pas mort` : `${nom} : mort`}
        onClick={() => modifierPion(p.id, { etat: p.etat === "mort" ? "normal" : "mort" }, repondre)}
      >
        💀
      </button>
      <BoutonCombat pion={p} nom={nom} sceneId={sceneId} repondre={repondre} />
      <button
        type="button"
        className="secondaire"
        title="Retirer le pion de la scène"
        aria-label={`Retirer ${nom}`}
        onClick={() => socket.emit("mj:retirerPion", { id: p.id }, repondre)}
      >
        ✕
      </button>
    </span>
  );
}

/** Dégâts d'un PNJ : normaux, un dé de moins ou moitié (vu du MJ seul). */
export function ReglageDegats({ pion: p }: { pion: Pion }) {
  const [erreur, setErreur] = useState<string | null>(null);
  return (
    <div className="reglage-degats">
      <span className="discret petit">Dégâts :</span>
      {AFFAIBLISSEMENTS.map((a) => {
        const actif = (p.affaibli ?? null) === a.id;
        return (
          <button
            key={a.nom}
            type="button"
            className={actif ? "marqueur actif" : "marqueur"}
            title={`${a.aide} Les joueurs ne voient pas ce réglage.`}
            aria-pressed={actif}
            onClick={() => modifierPion(p.id, { affaibli: a.id }, (r) => setErreur(r.ok ? null : r.erreur))}
          >
            {a.nom}
          </button>
        );
      })}
      {erreur && <p className="erreur">{erreur}</p>}
    </div>
  );
}

/**
 * Statuts libres d'un pion : ceux déjà posés (un clic les retire), puis de quoi en écrire un autre
 * (emoji et texte court). Tous ceux qui voient le pion les lisent au survol.
 */
function StatutsLibres({ pion: p, repondre }: { pion: Pion; repondre: (r: Reponse) => void }) {
  const [icone, setIcone] = useState("");
  const [texte, setTexte] = useState("");
  const plein = p.statuts.length >= STATUTS_MAX;
  return (
    <>
      {p.statuts.length > 0 && (
        <div className="marqueurs-pion">
          {p.statuts.map((s) => (
            <button
              key={s.texte}
              type="button"
              className="marqueur actif"
              title="Retirer ce statut"
              aria-label={`Retirer le statut ${s.texte}`}
              onClick={() => modifierPion(p.id, { statuts: p.statuts.filter((x) => x.texte !== s.texte) }, repondre)}
            >
              {s.icone} {s.texte} ✕
            </button>
          ))}
        </div>
      )}
      {!plein && (
        <form
          className="statut-libre"
          onSubmit={(e) => {
            e.preventDefault();
            if (texte.trim() === "") return;
            modifierPion(p.id, { statuts: [...p.statuts, { icone, texte }] }, (r) => {
              repondre(r);
              if (!r.ok) return;
              setIcone("");
              setTexte("");
            });
          }}
        >
          <ChampEmoji valeur={icone} defaut={ICONE_STATUT} nom="Emoji du statut" surChangement={setIcone} />
          <input
            value={texte}
            placeholder="Statut libre : perché…"
            maxLength={STATUT_TEXTE_MAX}
            aria-label="Texte du statut libre"
            onChange={(e) => setTexte(e.target.value)}
          />
          <button type="submit" className="secondaire" disabled={texte.trim() === ""}>
            Ajouter
          </button>
        </form>
      )}
    </>
  );
}

/** Ce qui se déplie sous les boutons : la liste des marqueurs ou le choix du portrait. */
export function DetailActionsPion({ pion: p, extension, repondre }: { pion: Pion; extension: ExtensionPion; repondre: (r: Reponse) => void }) {
  const portraits = useEtat("portraits");
  const feminin = useFeminin(p);
  const [envoi, setEnvoi] = useState(false);
  const choixFichier = useRef<HTMLInputElement>(null);

  if (extension === "marqueurs") {
    return (
      <div className="choix-marqueurs">
        {p.type === "pj" && <p className="discret petit">Les marqueurs suivent le personnage dans toutes les scènes ; un statut libre reste dans celle-ci.</p>}
        <div className="marqueurs-pion">
          {MARQUEURS.map((m) => {
            const actif = p.marqueurs.includes(m.id);
            return (
              <button
                key={m.id}
                type="button"
                className={actif ? "marqueur actif" : "marqueur"}
                title={m.aide}
                aria-pressed={actif}
                onClick={() => modifierPion(p.id, { marqueurs: actif ? p.marqueurs.filter((x) => x !== m.id) : [...p.marqueurs, m.id] }, repondre)}
              >
                {m.icone} {nomMarqueur(m, feminin)}
              </button>
            );
          })}
        </div>
        <StatutsLibres pion={p} repondre={repondre} />
      </div>
    );
  }

  if (extension !== "portrait") return null;
  return (
    <div className="choix-image-pion">
      <p className="discret petit">Portrait de « {p.nom} » (les portraits sont à part de la bibliothèque des cartes) :</p>
      <GrillePortraits valeur={p.image} couleur={p.couleur} choisir={(image) => modifierPion(p.id, { image }, repondre)} envoi={envoi} ajouter={() => choixFichier.current?.click()} />
      <input
        ref={choixFichier}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        hidden
        onChange={async (e) => {
          const fichier = e.target.files?.[0];
          e.target.value = "";
          if (!fichier) return;
          setEnvoi(true);
          const r = await deposerPortrait(p.id, fichier);
          repondre(r);
          setEnvoi(false);
          // Juste après le dépôt : l'éditeur de cadrage s'ouvre.
          if (r.ok && r.id) recadrer(r.id);
        }}
      />
      {p.image && (
        <button type="button" className="lien petit recadrer-portrait" onClick={() => recadrer(p.image)}>
          ✂️ Recadrer ce portrait
        </button>
      )}
      {p.image && portraits.some((i) => i.id === p.image) && (
        <BoutonConfirmer
          variante="lien"
          classe="a-droite"
          confirmation="Confirmer : supprimer ce portrait"
          aide="Supprimer ce portrait pour de bon (les pions qui l'utilisent reprennent leur couleur)"
          surConfirmer={() => socket.emit("mj:supprimerImage", { id: p.image! }, repondre)}
        >
          Supprimer ce portrait
          {(() => {
            const n = portraits.find((i) => i.id === p.image)?.pions ?? 0;
            return n > 1 ? ` (utilisé par ${n} pions)` : "";
          })()}
        </BoutonConfirmer>
      )}
    </div>
  );
}
