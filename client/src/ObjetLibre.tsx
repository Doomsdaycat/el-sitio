// Objet libre de la grille (MJ) : emoji, nom et description, choisis avant de le poser (barre de
// l'outil Objets) puis modifiables dans le menu de l'objet posé. Il n'a pas d'action : tout le
// monde lit sa description au survol.

import { useEffect, useState } from "react";
import { ICONES_OBJETS, TEXTE_LIBRE_MAX, TITRE_LIBRE_MAX } from "../../shared/objets.ts";
import { ChoixIconeJeu } from "./IconesJeu.tsx";
import { ZoneTexte } from "./ZoneTexte.tsx";

export interface ObjetLibre {
  icone: string;
  titre: string;
  texte: string;
}

/** Champ de l'emoji : étroit, on y tape (ou colle) l'emoji de son choix. */
export function ChampEmoji(props: { valeur: string; defaut?: string; nom?: string; surChangement: (v: string) => void; surFin?: () => void }) {
  return (
    <input
      className="emoji-objet"
      value={props.valeur.startsWith("@") ? "" : props.valeur}
      placeholder={props.defaut ?? ICONES_OBJETS.libre}
      maxLength={16}
      aria-label={props.nom ?? "Emoji de l'objet"}
      title="Tape ou colle l'emoji de ton choix (Windows + . ouvre le choix des emojis)"
      onChange={(e) => props.surChangement(e.target.value)}
      onBlur={props.surFin}
    />
  );
}

/** Barre de l'outil Objets : ce que sera le prochain objet libre posé. */
export function ChoixObjetLibre({ valeur, surChangement }: { valeur: ObjetLibre; surChangement: (v: ObjetLibre) => void }) {
  return (
    <>
      <ChampEmoji valeur={valeur.icone} surChangement={(icone) => surChangement({ ...valeur, icone })} />
      <ChoixIconeJeu valeur={valeur.icone} choisir={(icone) => surChangement({ ...valeur, icone })} />
      <input
        className="nom-objet-libre"
        value={valeur.titre}
        placeholder="Nom"
        maxLength={TITRE_LIBRE_MAX}
        aria-label="Nom de l'objet"
        onChange={(e) => surChangement({ ...valeur, titre: e.target.value })}
      />
      <input
        className="texte-objet-libre"
        value={valeur.texte}
        placeholder="Description (facultatif)"
        maxLength={TEXTE_LIBRE_MAX}
        aria-label="Description de l'objet"
        onChange={(e) => surChangement({ ...valeur, texte: e.target.value })}
      />
    </>
  );
}

/** Menu d'un objet libre posé : ses trois champs, enregistrés en quittant chacun. */
export function EditeurObjetLibre({ valeur, enregistrer }: { valeur: ObjetLibre; enregistrer: (v: ObjetLibre) => void }) {
  const [brouillon, setBrouillon] = useState(valeur);
  useEffect(() => setBrouillon(valeur), [valeur.icone, valeur.titre, valeur.texte]);
  const finir = () => {
    if (brouillon.icone !== valeur.icone || brouillon.titre !== valeur.titre || brouillon.texte !== valeur.texte) enregistrer(brouillon);
  };
  return (
    <div className="contenu-objet">
      <div className="ligne-objet-libre">
        <ChampEmoji valeur={brouillon.icone} surChangement={(icone) => setBrouillon({ ...brouillon, icone })} surFin={finir} />
        <ChoixIconeJeu
          valeur={brouillon.icone}
          choisir={(icone) => {
            setBrouillon({ ...brouillon, icone });
            enregistrer({ ...brouillon, icone });
          }}
        />
        <input
          className="nom-objet-libre"
          value={brouillon.titre}
          placeholder="Nom"
          maxLength={TITRE_LIBRE_MAX}
          aria-label="Nom de l'objet"
          onChange={(e) => setBrouillon({ ...brouillon, titre: e.target.value })}
          onBlur={finir}
        />
      </div>
      <ZoneTexte
        hauteur={64}
        value={brouillon.texte}
        placeholder="Description, lue par tous au survol"
        maxLength={TEXTE_LIBRE_MAX}
        aria-label="Description de l'objet"
        onChange={(e) => setBrouillon({ ...brouillon, texte: e.target.value })}
        onBlur={finir}
      />
    </div>
  );
}
