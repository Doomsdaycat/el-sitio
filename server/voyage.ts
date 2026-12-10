// Gestionnaire de voyage (MJ) : réglages gardés avec la partie (colonne partie.voyage), marche
// d'un intervalle (jet de l'éclaireur, horloge +6 h), camp, froid, se nourrir. Les jets sont
// tirés ici, depuis les fiches ; les pertes du froid et l'état Épuisé sont écrits sur les fiches.

import type { Reponse } from "../shared/messages.ts";
import {
  changerReglages,
  duJour,
  equipementDe,
  ErreurVoyage,
  formuleRations,
  KM_INTERVALLE,
  lireEtatVoyage,
  marcher,
  modsCamp,
  modsEclaireur,
  modsFroid,
  modsGlaner,
  PLACES_TENTE,
  type ActionVoyage,
  type EtatVoyage,
  type ResultatVoyage,
} from "../shared/voyage.ts";
import { ErreurFiche } from "../shared/fiche.ts";
import { base } from "./base.ts";
import { tirageSur } from "./des.ts";
import { diffuserFiche } from "./fiches-socket.ts";
import { enregistrerFiche, lireFiche } from "./fiches.ts";
import { changerHorloge, lireHorloge } from "./horloge.ts";
import { apresChanceForcee, diffuserEntree, jetDeVoyage, jetLibreDuMj } from "./jets-socket.ts";
import { enregistrerJet, majResultat } from "./journal.ts";
import { listerParticipants } from "./partie.ts";
import { salleMj } from "./salles.ts";
import { etatSelonPs } from "./scenes.ts";
import { proteger, type Io, type SocketBrumeland } from "./socket.ts";

const libelleRations = (quoi: ActionVoyage) => `Rations : ${quoi === "pecher" ? "pêche" : "glanage"}`;

/**
 * Chance forcée sur un jet de voyage raté qui réussit cette fois : la conséquence est rattrapée
 * (PS et PV du froid rendus, sommeil, rations, chemin trouvé ; Dragon de l'éclaireur : raccourci).
 */
apresChanceForcee.push((io, partieId, auteur, origine, tentative) => {
  const avant = origine.resultat;
  const apres = tentative.resultat;
  if (avant?.type !== "competence" || apres?.type !== "competence" || !avant.voyage || avant.reussi || !apres.reussi) return;
  const joueurId = origine.pourId;
  const nom = joueurId !== null ? personnages(partieId).find((p) => p.id === joueurId)?.nom ?? origine.pourNom ?? "?" : "?";
  let texte: string | null = null;
  if (avant.voyage === "froid" && avant.perteVoyage && joueurId !== null) {
    const f = lireFiche(partieId, joueurId);
    if (f) {
      const rendu = { ...f, psActuels: f.psActuels + avant.perteVoyage.ps, pvActuels: f.pvActuels + avant.perteVoyage.pv };
      enregistrerFiche(partieId, rendu);
      diffuserFiche(io, partieId, rendu);
      etatSelonPs(io, partieId, { joueurId }, f.psActuels, rendu.psActuels);
    }
    texte = `${nom} résiste finalement au froid : +${avant.perteVoyage.ps} PS, +${avant.perteVoyage.pv} PV rendus.`;
  } else if (avant.voyage === "camp") {
    texte = `${nom} trouve finalement où dormir : l'intervalle compte comme du sommeil.`;
  } else if (avant.voyage === "eclaireur") {
    texte = `L'éclaireur ${nom} retrouve le chemin : pas d'incident.`;
    if (apres.dragon) {
      const e = lireVoyage(partieId);
      const km = KM_INTERVALLE[e.mode];
      enregistrerVoyage(partieId, { ...e, kmJour: e.kmJour + km, kmTotal: e.kmTotal + km });
      io.to(salleMj(partieId)).emit("voyage", lireVoyage(partieId));
      texte = `L'éclaireur ${nom} trouve un raccourci : +${km} km, pas d'incident.`;
    }
  } else if (avant.rationsVoyage && joueurId !== null) {
    jetLibreDuMj(io, partieId, auteur, avant.rationsVoyage, libelleRations(avant.voyage), joueurId);
  }
  if (!texte) return;
  const entree = enregistrerJet({
    partieId,
    auteurId: auteur.id,
    auteurNom: auteur.nom ?? "Meneur de jeu",
    auteurRole: auteur.role,
    libelle: "Chance forcée",
    secret: false,
    resultat: { type: "voyage", sorte: "chance", texte },
  });
  diffuserEntree(io, partieId, entree);
});

export function lireVoyage(partieId: number): EtatVoyage {
  const ligne = base.prepare("SELECT voyage FROM partie WHERE id = ?").get(partieId) as { voyage: string | null } | undefined;
  let brut: unknown = null;
  try {
    brut = ligne?.voyage ? JSON.parse(ligne.voyage) : null;
  } catch {
    // valeur illisible : voyage remis à zéro
  }
  return duJour(lireEtatVoyage(brut), lireHorloge(partieId).valeur);
}

function enregistrerVoyage(partieId: number, e: EtatVoyage): void {
  base.prepare("UPDATE partie SET voyage = ? WHERE id = ?").run(JSON.stringify(e), partieId);
}

export function envoyerVoyage(socket: SocketBrumeland, partieId: number): void {
  if (socket.data.participant.role === "mj") socket.emit("voyage", lireVoyage(partieId));
}

/** Personnages joueurs de la partie (avec une fiche), dans l'ordre des invitations. */
function personnages(partieId: number): { id: number; nom: string }[] {
  return listerParticipants(partieId)
    .filter((p) => p.role === "joueur" && p.nom !== null)
    .flatMap((p) => {
      const f = lireFiche(partieId, p.id);
      return f ? [{ id: p.id, nom: f.nomPersonnage.trim() || p.nom! }] : [];
    });
}

export function brancherVoyage(io: Io, socket: SocketBrumeland, partieId: number): void {
  const moi = () => socket.data.participant;
  const diffuser = (e: EtatVoyage) => {
    enregistrerVoyage(partieId, e);
    io.to(salleMj(partieId)).emit("voyage", e);
  };
  const ligne = (resultat: ResultatVoyage, libelle: string) => {
    const entree = enregistrerJet({
      partieId,
      auteurId: moi().id,
      auteurNom: moi().nom ?? "Meneur de jeu",
      auteurRole: moi().role,
      libelle,
      secret: false,
      resultat,
    });
    diffuserEntree(io, partieId, entree);
  };
  const action = (fn: (d: Record<string, unknown>) => Reponse) =>
    proteger(socket, fn, { mj: true, attendues: [ErreurVoyage, ErreurFiche] });
  const presents = (e: EtatVoyage) => personnages(partieId).filter((p) => equipementDe(e, p.id).present);

  socket.on(
    "mj:voyage:reglages",
    action((d) => {
      diffuser(changerReglages(lireVoyage(partieId), d ?? {}));
      return { ok: true };
    }),
  );

  // Un intervalle de marche : jet de SURVIE de l'éclaireur hors sentier (Dragon : raccourci,
  // échec : incident proposé sous le jet), distance du jour, horloge +6 h.
  socket.on(
    "mj:voyage:avancer",
    action(() => {
      const e = lireVoyage(partieId);
      marcher(e, lireHorloge(partieId).valeur, false); // refus au-delà de trois intervalles, avant tout jet
      let raccourci = false;
      if (!e.sentier) {
        const eclaireur = personnages(partieId).find((p) => p.id === e.eclaireurId);
        if (!eclaireur) throw new ErreurVoyage("Choisis l'éclaireur (ou coche « Sur un sentier »).");
        raccourci = jetDeVoyage(io, partieId, moi(), eclaireur.id, "eclaireur", modsEclaireur(e)).r.dragon;
      }
      const { etat, km, forcee } = marcher(e, lireHorloge(partieId).valeur, raccourci);
      ligne(
        { type: "voyage", sorte: "etape", km, kmJour: etat.kmJour, intervalle: etat.intervallesJour, mode: e.mode, raccourci, forcee },
        "Voyage",
      );
      changerHorloge(io, socket, partieId, "intervalle", 1);
      // L'horloge a pu passer au jour suivant : le compte de l'étape reste celui du jour de la marche.
      enregistrerVoyage(partieId, etat);
      io.to(salleMj(partieId)).emit("voyage", lireVoyage(partieId));
      return { ok: true };
    }),
  );

  // Marche forcée : tout le groupe devient Épuisé.
  socket.on(
    "mj:voyage:epuiser",
    action(() => {
      const noms: string[] = [];
      for (const p of presents(lireVoyage(partieId))) {
        const f = lireFiche(partieId, p.id);
        if (!f || f.etats.includes("epuise")) continue;
        const apres = { ...f, etats: [...f.etats, "epuise" as const] };
        enregistrerFiche(partieId, apres);
        diffuserFiche(io, partieId, apres);
        noms.push(p.nom);
      }
      if (noms.length === 0) throw new ErreurVoyage("Tout le groupe est déjà Épuisé.");
      ligne({ type: "voyage", sorte: "epuise", noms }, "Marche forcée");
      return { ok: true };
    }),
  );

  // Camp : jet de SURVIE de chacun (fléau sans fourrure) ; la tente donne une faveur à qui la
  // monte, et s'il réussit, elle abrite les suivants sans jet (2 ou 6 places en tout).
  socket.on(
    "mj:voyage:camp",
    action(() => {
      const e = lireVoyage(partieId);
      const groupe = presents(e);
      if (groupe.length === 0) throw new ErreurVoyage("Personne dans le groupe.");
      const dorment: string[] = [];
      const abrites: string[] = [];
      const eveilles: string[] = [];
      let aLancer = groupe;
      const monteur = e.tente !== "aucune" ? groupe.find((p) => p.id === e.tenteParId) : undefined;
      if (e.tente !== "aucune" && !monteur) throw new ErreurVoyage("Choisis qui monte la tente (ou « Pas de tente »).");
      if (monteur) {
        const { r } = jetDeVoyage(io, partieId, moi(), monteur.id, "camp", modsCamp(equipementDe(e, monteur.id), true));
        (r.reussi ? dorment : eveilles).push(monteur.nom);
        aLancer = groupe.filter((p) => p !== monteur);
        if (r.reussi) {
          const places = PLACES_TENTE[e.tente] - 1;
          abrites.push(...aLancer.slice(0, places).map((p) => p.nom));
          aLancer = aLancer.slice(places);
        }
      }
      for (const p of aLancer) {
        const { r } = jetDeVoyage(io, partieId, moi(), p.id, "camp", modsCamp(equipementDe(e, p.id), false));
        (r.reussi ? dorment : eveilles).push(p.nom);
      }
      ligne({ type: "voyage", sorte: "camp", dorment, abrites, eveilles }, "Camp");
      return { ok: true };
    }),
  );

  // Froid : jet de SURVIE de chacun ; un échec coûte 1D6 PS et 1D6 PV, retirés de la fiche.
  socket.on(
    "mj:voyage:froid",
    action(() => {
      const e = lireVoyage(partieId);
      const groupe = presents(e);
      if (groupe.length === 0) throw new ErreurVoyage("Personne dans le groupe.");
      const resistent: string[] = [];
      const pertes: { nom: string; ps: number; pv: number }[] = [];
      for (const p of groupe) {
        const { r, id } = jetDeVoyage(io, partieId, moi(), p.id, "froid", modsFroid(equipementDe(e, p.id)));
        if (r.reussi) {
          resistent.push(p.nom);
          continue;
        }
        const f = lireFiche(partieId, p.id);
        if (!f) continue;
        const ps = tirageSur(6);
        const pv = tirageSur(6);
        const apres = { ...f, psActuels: Math.max(0, f.psActuels - ps), pvActuels: Math.max(0, f.pvActuels - pv) };
        enregistrerFiche(partieId, apres);
        diffuserFiche(io, partieId, apres);
        etatSelonPs(io, partieId, { joueurId: p.id }, f.psActuels, apres.psActuels);
        const perte = { ps: f.psActuels - apres.psActuels, pv: f.pvActuels - apres.pvActuels };
        majResultat(partieId, id, { ...r, perteVoyage: perte }); // rendue si la chance forcée réussit
        pertes.push({ nom: p.nom, ...perte });
      }
      ligne({ type: "voyage", sorte: "froid", resistent, pertes }, "Froid");
      return { ok: true };
    }),
  );

  // Se nourrir : chasser (traque, puis la table de chasse proposée sous le jet), pêcher, glaner
  // (rations lancées d'office sur une réussite), cuisiner.
  socket.on(
    "mj:voyage:nourrir",
    action((d) => {
      const e = lireVoyage(partieId);
      const quoi = d?.action as ActionVoyage;
      if (!["chasser", "pecher", "glaner", "cuisiner"].includes(quoi)) throw new ErreurVoyage("Activité inconnue.");
      const p = personnages(partieId).find((x) => x.id === Number(d?.joueurId));
      if (!p) throw new ErreurVoyage("Choisis un personnage.");
      const mods =
        quoi === "glaner" ? modsGlaner(e.saison) : quoi === "cuisiner" && d?.cuisine === true ? { faveurs: 1, fleaux: [] } : { faveurs: 0, fleaux: [] };
      const formule = formuleRations(quoi, d?.filet === true);
      const { r } = jetDeVoyage(io, partieId, moi(), p.id, quoi, mods, formule);
      if (r.reussi && formule) jetLibreDuMj(io, partieId, moi(), formule, libelleRations(quoi), p.id);
      return { ok: true };
    }),
  );
}
