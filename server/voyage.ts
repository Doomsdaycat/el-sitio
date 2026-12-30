// Gestionnaire de voyage (MJ) : réglages gardés avec la partie (colonne partie.voyage), marche
// d'un intervalle (jet de l'éclaireur, horloge +6 h), camp, froid, se nourrir. Les jets sont
// tirés ici, depuis les fiches ; les pertes du froid et l'état Épuisé sont écrits sur les fiches.
// V2 : mode voyage, faim et sommeil suivis quand l'horloge avance (marqueurs sur les pions,
// dégâts annoncés au journal, retirés à la main par le MJ), repas, lumières.

import type { Reponse } from "../shared/messages.ts";
import {
  activerVoyage,
  aMangeAujourdhui,
  changerReglages,
  changerSuivi,
  endormir,
  faireLeTemps,
  LUMIERES,
  LUMIERES_MAX,
  manger,
  nomLumiere,
  PORTEUR_MAX,
  type SorteLumiere,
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
import { changerPs, ErreurFiche } from "../shared/fiche.ts";
import { base } from "./base.ts";
import { tirageSur } from "./des.ts";
import { diffuserFiche } from "./fiches-socket.ts";
import { enregistrerFiche, lireFiche } from "./fiches.ts";
import { apresHorloge, changerHorloge, lireHorloge } from "./horloge.ts";
import { apresChanceForcee, diffuserEntree, jetDeVoyage, jetLibreDuMj } from "./jets-socket.ts";
import { enregistrerJet, majResultat, trouverJet } from "./journal.ts";
import { listerParticipants } from "./partie.ts";
import { salleMj } from "./salles.ts";
import { diffuserScenes, etatSelonPs, marqueurPersonnage } from "./scenes.ts";
import { RATIONS_MAX } from "../shared/fiche.ts";
import { randomBytes } from "node:crypto";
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
      const rendu = { ...f, psActuels: f.psActuels + avant.perteVoyage.ps, psTemporaires: f.psTemporaires + (avant.perteVoyage.temporaires ?? 0), pvActuels: f.pvActuels + avant.perteVoyage.pv };
      enregistrerFiche(partieId, rendu);
      diffuserFiche(io, partieId, rendu);
      etatSelonPs(io, partieId, { joueurId }, f.psActuels, rendu.psActuels);
    }
    texte = `${nom} résiste finalement au froid : +${avant.perteVoyage.ps + (avant.perteVoyage.temporaires ?? 0)} PS, +${avant.perteVoyage.pv} PV rendus.`;
  } else if (avant.voyage === "camp") {
    texte = `${nom} trouve finalement où dormir : l'intervalle compte comme du sommeil.`;
    if (joueurId !== null) enregistrerVoyage(partieId, endormir(lireVoyage(partieId), [joueurId]));
    io.to(salleMj(partieId)).emit("voyage", lireVoyage(partieId));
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
    jetLibreDuMj(io, partieId, auteur, avant.rationsVoyage, libelleRations(avant.voyage), joueurId, true);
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

/**
 * L'horloge avance : lumières (dé après chaque période), et en mode voyage faim et sommeil du
 * groupe. Marqueurs posés ou retirés sur les pions ; une ligne au journal s'il y a du nouveau.
 */
apresHorloge.push((io, socket, partieId, avant, apres) => {
  const e = lireVoyage(partieId, avant);
  const groupe = personnages(partieId).filter((p) => equipementDe(e, p.id).present);
  const bilan = faireLeTemps(e, avant, apres, groupe, tirageSur);
  enregistrerVoyage(partieId, duJour(bilan.etat, apres));
  io.to(salleMj(partieId)).emit("voyage", lireVoyage(partieId));
  for (const m of bilan.marqueurs) marqueurPersonnage(partieId, m.joueurId, m.marqueur, m.actif);
  if (bilan.marqueurs.length > 0) diffuserScenes(io, partieId);
  if (bilan.faim.length + bilan.sommeil.length + bilan.reposes.length + bilan.eteintes.length === 0) return;
  const moi = socket.data.participant;
  const entree = enregistrerJet({
    partieId,
    auteurId: moi.id,
    auteurNom: moi.nom ?? "Meneur de jeu",
    auteurRole: moi.role,
    libelle: bilan.faim.length + bilan.sommeil.length + bilan.reposes.length > 0 ? "Faim et sommeil" : "Lumières",
    secret: false,
    resultat: {
      type: "voyage",
      sorte: "temps",
      faim: bilan.faim.map(({ nom, jours }) => ({ nom, jours })),
      sommeil: bilan.sommeil.map(({ nom, veille, des }) => ({ nom, veille, des })),
      reposes: bilan.reposes.map((r) => r.nom),
      eteintes: bilan.eteintes,
    },
  });
  diffuserEntree(io, partieId, entree);
});

/** État du voyage ; le compte du jour est celui du jour de l'horloge (ou de `horloge` si donnée). */
export function lireVoyage(partieId: number, horloge?: number): EtatVoyage {
  const ligne = base.prepare("SELECT voyage FROM partie WHERE id = ?").get(partieId) as { voyage: string | null } | undefined;
  let brut: unknown = null;
  try {
    brut = ligne?.voyage ? JSON.parse(ligne.voyage) : null;
  } catch {
    // valeur illisible : voyage remis à zéro
  }
  return duJour(lireEtatVoyage(brut), horloge ?? lireHorloge(partieId).valeur);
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
  /** Marche, camp, froid, repas : seulement en mode voyage. */
  const enVoyage = () => {
    const e = lireVoyage(partieId);
    if (!e.actif) throw new ErreurVoyage("Le mode voyage est coupé : active-le d'abord.");
    return e;
  };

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
      const e = enVoyage();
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
      // Le groupe a marché : personne n'a dormi pendant cet intervalle. Enregistré avant l'horloge,
      // qui fait le compte de la faim, du sommeil et des lumières.
      enregistrerVoyage(partieId, endormir(etat, Object.keys(etat.suivi).map(Number), false));
      changerHorloge(io, socket, partieId, "intervalle", 1);
      io.to(salleMj(partieId)).emit("voyage", lireVoyage(partieId));
      return { ok: true };
    }),
  );

  // Marche forcée : tout le groupe devient Épuisé.
  socket.on(
    "mj:voyage:epuiser",
    action(() => {
      const noms: string[] = [];
      for (const p of presents(enVoyage())) {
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
      const e = enVoyage();
      const groupe = presents(e);
      if (groupe.length === 0) throw new ErreurVoyage("Personne dans le groupe.");
      const dorment: string[] = [];
      const abrites: string[] = [];
      const eveilles: string[] = [];
      let aLancer = groupe;
      const monteur = e.tente !== "aucune" ? groupe.find((p) => p.id === e.tenteParId) : undefined;
      if (e.tente !== "aucune" && !monteur) throw new ErreurVoyage("Choisis qui monte la tente (ou « Pas de tente »).");
      const endormis: number[] = [];
      if (monteur) {
        const { r } = jetDeVoyage(io, partieId, moi(), monteur.id, "camp", modsCamp(equipementDe(e, monteur.id), true));
        (r.reussi ? dorment : eveilles).push(monteur.nom);
        if (r.reussi) endormis.push(monteur.id);
        aLancer = groupe.filter((p) => p !== monteur);
        if (r.reussi) {
          const places = PLACES_TENTE[e.tente] - 1;
          abrites.push(...aLancer.slice(0, places).map((p) => p.nom));
          endormis.push(...aLancer.slice(0, places).map((p) => p.id));
          aLancer = aLancer.slice(places);
        }
      }
      for (const p of aLancer) {
        const { r } = jetDeVoyage(io, partieId, moi(), p.id, "camp", modsCamp(equipementDe(e, p.id), false));
        (r.reussi ? dorment : eveilles).push(p.nom);
        if (r.reussi) endormis.push(p.id);
      }
      // Qui a réussi dort pendant l'intervalle qui vient (compté quand l'horloge avance).
      diffuser(endormir(lireVoyage(partieId), endormis));
      ligne({ type: "voyage", sorte: "camp", dorment, abrites, eveilles }, "Camp");
      return { ok: true };
    }),
  );

  // Froid : jet de SURVIE de chacun ; un échec coûte 1D6 PS et 1D6 PV, retirés de la fiche.
  socket.on(
    "mj:voyage:froid",
    action(() => {
      const e = enVoyage();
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
        const apres = { ...f, ...changerPs(f, Math.max(0, f.psActuels + f.psTemporaires - ps)), pvActuels: Math.max(0, f.pvActuels - pv) };
        enregistrerFiche(partieId, apres);
        diffuserFiche(io, partieId, apres);
        etatSelonPs(io, partieId, { joueurId: p.id }, f.psActuels, apres.psActuels);
        const perte = { ps: f.psActuels - apres.psActuels, pv: f.pvActuels - apres.pvActuels };
        const temporaires = f.psTemporaires - apres.psTemporaires;
        majResultat(partieId, id, { ...r, perteVoyage: { ...perte, temporaires } }); // rendue si la chance forcée réussit
        pertes.push({ nom: p.nom, ps: perte.ps + temporaires, pv: perte.pv });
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
      const e = enVoyage();
      const quoi = d?.action as ActionVoyage;
      if (!["chasser", "pecher", "glaner", "cuisiner"].includes(quoi)) throw new ErreurVoyage("Activité inconnue.");
      const p = personnages(partieId).find((x) => x.id === Number(d?.joueurId));
      if (!p) throw new ErreurVoyage("Choisis un personnage.");
      const mods =
        quoi === "glaner" ? modsGlaner(e.saison) : quoi === "cuisiner" && d?.cuisine === true ? { faveurs: 1, fleaux: [] } : { faveurs: 0, fleaux: [] };
      const formule = formuleRations(quoi, d?.filet === true);
      const { r } = jetDeVoyage(io, partieId, moi(), p.id, quoi, mods, formule);
      if (r.reussi && formule) jetLibreDuMj(io, partieId, moi(), formule, libelleRations(quoi), p.id, true);
      return { ok: true };
    }),
  );

  // Mode voyage : activé, le groupe part rassasié et reposé.
  socket.on(
    "mj:voyage:actif",
    action((d) => {
      diffuser(activerVoyage(lireVoyage(partieId), d?.actif === true, lireHorloge(partieId).valeur));
      return { ok: true };
    }),
  );

  // Suivi d'un personnage à la main : dort pendant cet intervalle, a mangé aujourd'hui.
  socket.on(
    "mj:voyage:suivi",
    action((d) => {
      const p = personnages(partieId).find((x) => x.id === Number(d?.joueurId));
      if (!p) throw new ErreurVoyage("Personnage inconnu.");
      const avant = lireVoyage(partieId);
      const apres = changerSuivi(avant, p.id, d ?? {});
      diffuser(apres);
      if (suiviAffame(avant, p.id) && !suiviAffame(apres, p.id)) {
        marqueurPersonnage(partieId, p.id, "affame", false);
        diffuserScenes(io, partieId);
      }
      return { ok: true };
    }),
  );

  // Repas du groupe : une ration retirée de chaque fiche, une fois par jour ; la faim est levée.
  socket.on(
    "mj:voyage:repas",
    action(() => {
      let e = enVoyage();
      const groupe = presents(e);
      if (groupe.length === 0) throw new ErreurVoyage("Personne dans le groupe.");
      const mangent: string[] = [];
      const dejaRassasies: string[] = [];
      const sansRation: string[] = [];
      let marqueurs = false;
      for (const p of groupe) {
        if (aMangeAujourdhui(e, p.id)) {
          dejaRassasies.push(p.nom);
          continue;
        }
        const f = lireFiche(partieId, p.id);
        if (!f || f.rations <= 0) {
          sansRation.push(p.nom);
          continue;
        }
        const apres = { ...f, rations: f.rations - 1 };
        enregistrerFiche(partieId, apres);
        diffuserFiche(io, partieId, apres);
        if (suiviAffame(e, p.id)) {
          marqueurPersonnage(partieId, p.id, "affame", false);
          marqueurs = true;
        }
        e = manger(e, p.id);
        mangent.push(p.nom);
      }
      diffuser(e);
      if (marqueurs) diffuserScenes(io, partieId);
      ligne({ type: "voyage", sorte: "repas", mangent, dejaRassasies, sansRation }, "Repas");
      return { ok: true };
    }),
  );

  // Sources de lumière (aussi hors mode voyage) : ajouter, éteindre ou rallumer, retirer, lancer le dé.
  socket.on(
    "mj:voyage:lumiere",
    action((d) => {
      const e = lireVoyage(partieId);
      if (d?.action === "ajouter") {
        if (e.lumieres.length >= LUMIERES_MAX) throw new ErreurVoyage(`${LUMIERES_MAX} lumières au plus.`);
        if (!(String(d.sorte) in LUMIERES)) throw new ErreurVoyage("Source de lumière inconnue.");
        const porteur = typeof d.porteur === "string" ? d.porteur.replace(/\s+/g, " ").trim().slice(0, PORTEUR_MAX) : "";
        diffuser({ ...e, lumieres: [...e.lumieres, { id: randomBytes(6).toString("hex"), sorte: d.sorte as SorteLumiere, porteur, allumee: true }] });
        return { ok: true };
      }
      const l = e.lumieres.find((x) => x.id === d?.id);
      if (!l) throw new ErreurVoyage("Cette lumière n'existe plus.");
      if (d?.action === "retirer") diffuser({ ...e, lumieres: e.lumieres.filter((x) => x !== l) });
      else if (d?.action === "basculer") diffuser({ ...e, lumieres: e.lumieres.map((x) => (x === l ? { ...x, allumee: !x.allumee } : x)) });
      else if (d?.action === "lancer") {
        if (!l.allumee) throw new ErreurVoyage("Cette lumière est éteinte.");
        const de = LUMIERES[l.sorte].de;
        const resultat = tirageSur(de);
        if (resultat === 1) diffuser({ ...e, lumieres: e.lumieres.map((x) => (x === l ? { ...x, allumee: false } : x)) });
        ligne({ type: "voyage", sorte: "lumiere", nom: nomLumiere(l), de, resultat }, "Lumière");
      } else throw new ErreurVoyage("Action inconnue.");
      return { ok: true };
    }),
  );

  // Rations trouvées (pêche, glanage) ajoutées à la fiche, une fois : le joueur concerné ou le MJ.
  socket.on(
    "voyage:rations",
    proteger(
      socket,
      (d: { id: number }): Reponse => {
        const id = Number(d?.id);
        const jet = Number.isInteger(id) ? trouverJet(partieId, id) : undefined;
        const r = jet?.resultat;
        if (!jet || r?.type !== "libre" || !r.rations) return { ok: false, erreur: "Ce jet n'existe plus." };
        if (r.rations.ajoutees) return { ok: false, erreur: "Ces rations sont déjà ajoutées." };
        if (moi().role !== "mj" && moi().id !== r.rations.joueurId) return { ok: false, erreur: "Seul le joueur concerné ou le MJ peut les ajouter." };
        const f = lireFiche(partieId, r.rations.joueurId);
        if (!f) return { ok: false, erreur: "Fiche introuvable." };
        const apres = { ...f, rations: Math.min(RATIONS_MAX, f.rations + r.total) };
        enregistrerFiche(partieId, apres);
        diffuserFiche(io, partieId, apres);
        majResultat(partieId, id, { ...r, rations: { ...r.rations, ajoutees: true } });
        const maj = trouverJet(partieId, id);
        if (maj) diffuserEntree(io, partieId, maj);
        return { ok: true };
      },
      { attendues: [ErreurVoyage] },
    ),
  );
}

const suiviAffame = (e: EtatVoyage, joueurId: number) => e.suivi[String(joueurId)]?.affame === true;
