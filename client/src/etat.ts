// Mémoire de l'interface : dernières données reçues du serveur.
// Elle écoute le serveur dès le chargement de la page, pour ne rien perdre
// même si un message arrive avant que l'écran correspondant soit affiché.

import type { IconesDeposees } from "../../shared/icones.ts";
import type { Article, GenreArticle, RefArticle } from "../../shared/articles.ts";
import type { CarteJeu } from "../../shared/cartes.ts";
import type { TableAleatoire } from "../../shared/tables.ts";
import type { ModeleArme } from "../../shared/fiche.ts";
import type { Cadrage } from "../../shared/cadrage.ts";
import type { Destinataire, PolicePresentation } from "../../shared/presentations.ts";
import type { EtatHorloge } from "../../shared/horloge.ts";
import type { EtatVoyage } from "../../shared/voyage.ts";
import type { PresentationPreparee } from "../../shared/presentations.ts";
import type { ModeleSort } from "../../shared/sorts.ts";
import type { PersonnageJoueur } from "../../shared/personnages.ts";
import type { FichePnj } from "../../shared/pnj.ts";
import { useSyncExternalStore } from "react";
import type { Case, Situation } from "../../shared/carte.ts";
import { idCombat, type Combat } from "../../shared/combat.ts";
import type { Fiche } from "../../shared/fiche.ts";
import type { EntreeJournal } from "../../shared/jets.ts";
import type { Invitation, PartieMj, Present } from "../../shared/messages.ts";
import type { ImageBibliotheque, PortraitPnj, Scene } from "../../shared/scenes.ts";
import { socket } from "./connexion.ts";

/** Onglets du panneau Gestion (MJ). */
export type OngletGestion = "personnages" | "invitations" | "scenes" | "images" | "tables" | "cartes" | "objets" | "sorts" | "pnj" | "parties" | "export";
const ONGLETS_GESTION: OngletGestion[] = ["personnages", "invitations", "scenes", "images", "tables", "cartes", "objets", "sorts", "pnj", "parties", "export"];
const CLE_ONGLET_GESTION = "brumeland.gestion.onglet";

function ongletGestionMemorise(): OngletGestion {
  try {
    const o = localStorage.getItem(CLE_ONGLET_GESTION) as OngletGestion | null;
    if (o && ONGLETS_GESTION.includes(o)) return o;
  } catch {
    // Stockage indisponible : onglet par défaut.
  }
  return "invitations";
}

/** Réglages du prochain jet, partagés entre le panneau de jet et la fiche. */
export interface ReglagesJet {
  faveurs: number;
  fleaux: number;
  /** MJ seulement. */
  secret: boolean;
  /** MJ seulement : la réponse en cours est une opposition ouverte. */
  ouverte: boolean;
  /** Prochaine attaque : la cible est à terre (faveur, +1D6 dégâts). */
  cibleATerre: boolean;
  /** Prochaine attaque : attaque surprise (faveur, ni parade ni esquive). */
  surprise: boolean;
}

/** Règle de mesure tenue par quelqu'un d'autre. */
export interface RegleDistante {
  sceneId: string;
  auteurId: number;
  auteur: string;
  de: Case;
  a: Case;
}

/** Signal « regardez ici » sur la carte. */
export interface Pointeur {
  cle: number;
  sceneId: string;
  auteur: string;
  x: number;
  y: number;
}

/** PNJ présenté par le MJ, ou présentation libre (fenêtre au centre de l'écran). */
export interface Presentation {
  id: number;
  nom: string;
  image: string | null;
  phrase: string | null;
  libre?: boolean;
  objet?: boolean;
  texte?: string | null;
  cadrage?: Cadrage | null;
  police?: PolicePresentation;
  /** Montrée seulement à ces joueurs (absent : à tous). */
  destinataires?: Destinataire[];
}

/** Jet en cours d'animation : il n'entre dans le journal qu'une fois les dés posés (`publie`). */
export interface LancerAnime {
  entree: EntreeJournal;
  publie: boolean;
}

const CLE_ANIMATION_DES = "brumeland.des.animation";
function lireAnimationDes(): boolean {
  try {
    return localStorage.getItem(CLE_ANIMATION_DES) !== "non";
  } catch {
    return true;
  }
}

const CLE_COLONNE = "brumeland.colonne.repliee";
function lireColonneRepliee(): boolean {
  try {
    return localStorage.getItem(CLE_COLONNE) === "oui";
  } catch {
    return false;
  }
}

/** Tirage d'initiative montré au centre : le combat n'est mis à jour qu'une fois les cartes retournées. */
export interface TirageAnime {
  combat: Combat;
  /** Participants qui ont gardé leur carte (Vétéran) : elle est déjà face visible. */
  gardes: string[];
  /** Cartes retournées par le MJ (leur valeur) ; `toutes` : il les a toutes montrées. */
  vues: number[];
  toutes: boolean;
  /** Le MJ a envoyé les cartes vers l'ordre du combat (« lecture » : après un instant). */
  depart: "maintenant" | "lecture" | null;
  publie: boolean;
}

interface Etat {
  tirage: TirageAnime | null;
  /** Jet dont les dés roulent à l'écran (null : aucun). */
  lancer: LancerAnime | null;
  /** Jets arrivés pendant qu'un autre roule : ils attendent leur tour (pas encore au journal). */
  fileLancers: EntreeJournal[];
  /** Ce navigateur montre l'animation des dés (réglage de chacun). */
  animationDes: boolean;
  /** Colonne de droite repliée en une bande d'icônes (choix de chacun, retenu par le navigateur). */
  colonneRepliee: boolean;
  /** PNJ présenté à l'instant (null : pas de fenêtre de présentation). */
  presentation: Presentation | null;
  /** Nombre de mes déplacements de pion que je peux annuler. */
  annulables: number;
  /** Pions révélés à l'instant (animation en cours). */
  revelations: { cle: number; sceneId: string; pionId: string }[];
  /** Combat en cours (null : pas de combat). */
  combat: Combat | null;
  /** Toutes les scènes (MJ seulement). */
  scenes: Scene[] | null;
  /** MJ : scène ouverte pour la préparer sans la montrer (sinon null). */
  scenePreparee: string | null;
  /** MJ : panneau Gestion ouvert, et son onglet. */
  gestionOuverte: boolean;
  ongletGestion: OngletGestion;
  /** MJ : panneau « Réglages de la scène » ouvert à droite de la scène. */
  reglagesOuverts: boolean;
  /** MJ : nouvelle scène à préremplir dans « Mes scènes » (depuis la bibliothèque d'images). */
  brouillonScene: { imageId: string; nom: string } | null;
  /** MJ : présentations préparées de la partie (onglet « Présentations »). */
  presentations: PresentationPreparee[];
  /** MJ : gestionnaire de voyage (réglages et compte du jour). */
  voyage: EtatVoyage | null;
  /** MJ : présentation à ouvrir dans l'onglet « Présentations » (créée depuis la bibliothèque). */
  presentationOuverte: string | null;
  reglesDistantes: RegleDistante[];
  pointeurs: Pointeur[];
  /** Scène montrée à tous par le MJ. */
  scene: Scene | null;
  /** Bibliothèque d'images (MJ seulement). */
  images: ImageBibliotheque[] | null;
  /** Portraits de PNJ (MJ seulement), à part de la bibliothèque. */
  portraits: PortraitPnj[];
  /** Tables aléatoires (communes à toutes les parties). */
  tables: TableAleatoire[];
  /** Liste d'armes importée par le MJ (préremplit le formulaire d'arme). */
  armes: ModeleArme[];
  /** Bibliothèque d'objets : MJ seulement. */
  articles: Article[];
  /** Sous-onglet de Gestion › Objets, et objet ou arme déplié. */
  sousOngletObjets: GenreArticle;
  articleEdite: RefArticle | null;
  /** Icônes du jeu déposées par le MJ (vide : emojis). */
  icones: IconesDeposees;
  /** Cartes du jeu (armes de fortune, trésors) : MJ seulement. */
  cartes: CarteJeu[];
  /** Liste des sorts importée par le MJ (on y choisit les sorts de la fiche). */
  sorts: ModeleSort[];
  /** Cadrage des avatars et portraits (identifiant d'image → zoom et centre). */
  cadrages: Record<string, Cadrage>;
  /** Horloge du jour (périodes depuis le jour 1 à 6 h 00), null avant de l'avoir reçue. */
  horloge: EtatHorloge | null;
  /** Image dont l'éditeur de cadrage est ouvert (avatar ou portrait), ou rien. */
  recadrage: string | null;
  /** Bibliothèque de PNJ et de monstres (MJ seulement). */
  pnj: FichePnj[];
  /** MJ : ids des fiches placées dans cette partie (onglet PNJ), dans l'ordre d'arrivée. */
  pnjPartie: string[];
  /** MJ : fiche de PNJ dépliée dans Gestion › PNJ. */
  pnjEdite: string | null;
  /** MJ : pion de PNJ dont la fiche est ouverte à côté de la carte. */
  pionFiche: string | null;
  reglages: ReglagesJet;
  /** Une fiche par joueur, dans l'ordre des invitations. */
  fiches: Fiche[] | null;
  /** Jet auquel on s'apprête à s'opposer (choisi dans le journal), sinon null. */
  cibleOpposition: EntreeJournal | null;
  presents: Present[] | null;
  /** Personnages des joueurs, avec leur joueur (cachés : les miens, ou tous pour le MJ). */
  personnages: PersonnageJoueur[];
  /** États des pions des personnages joueurs (marqueurs, à terre, statuts), par personnage. */
  situations: Record<number, Situation>;
  invitations: Invitation[] | null;
  /** Toutes les parties du serveur (MJ seulement). */
  parties: PartieMj[] | null;
  /** Du plus ancien au plus récent. */
  journal: EntreeJournal[] | null;
}

let etat: Etat = {
  annulables: 0,
  revelations: [],
  combat: null,
  scenes: null,
  scenePreparee: null,
  brouillonScene: null,
  presentations: [],
  voyage: null,
  presentationOuverte: null,
  reglagesOuverts: false,
  gestionOuverte: false,
  ongletGestion: ongletGestionMemorise(),
  reglesDistantes: [],
  pointeurs: [],
  scene: null,
  images: null,
  portraits: [],
  tables: [],
  armes: [],
  articles: [],
  sousOngletObjets: "article",
  articleEdite: null,
  icones: {},
  cartes: [],
  sorts: [],
  cadrages: {},
  horloge: null,
  recadrage: null,
  pnj: [],
  pnjPartie: [],
  pnjEdite: null,
  pionFiche: null,
  presentation: null,
  tirage: null,
  lancer: null,
  fileLancers: [],
  animationDes: lireAnimationDes(),
  colonneRepliee: lireColonneRepliee(),
  reglages: { faveurs: 0, fleaux: 0, secret: false, ouverte: false, cibleATerre: false, surprise: false },
  fiches: null,
  cibleOpposition: null,
  presents: null,
  personnages: [],
  situations: {},
  invitations: null,
  parties: null,
  journal: null,
};
const abonnes = new Set<() => void>();

function modifier(changement: Partial<Etat>): void {
  etat = { ...etat, ...changement };
  abonnes.forEach((f) => f());
}

const TAILLE_MAX_JOURNAL = 200;

socket.on("presents", (presents) => modifier({ presents }));
socket.on("invitations", (invitations) => modifier({ invitations }));
socket.on("parties", (parties) => modifier({ parties }));
socket.on("journal", (journal) => modifier({ journal, lancer: null, fileLancers: [] }));
socket.on("fiches", (fiches) => modifier({ fiches }));
socket.on("personnages", (personnages) => modifier({ personnages }));
socket.on("scene", (scene) => modifier({ scene }));
socket.on("situations", (situations) => modifier({ situations }));
socket.on("combat", (combat) => {
  const attendu = etat.tirage && !etat.tirage.publie ? etat.tirage : null;
  const avant = attendu?.combat ?? etat.combat;
  const meme = combat !== null && avant !== null && idCombat(combat) === idCombat(avant);
  const nouveauTirage = meme && combat.phase === "round" && combat.round > avant.round;
  // MJ sans animation : personne ne retournerait les cartes chez les joueurs, elles se montrent toutes seules.
  if (nouveauTirage && !etat.animationDes && etat.parties) envoyerCartesTirage(true);
  // Nouveau tirage : les cartes se retournent d'abord au centre, l'ordre du combat suit.
  if (nouveauTirage && etat.animationDes) {
    modifier({ tirage: { combat, gardes: avant.gardes ?? [], vues: [], toutes: false, depart: null, publie: false } });
  } else if (meme && attendu && combat.round === avant.round) {
    modifier({ tirage: { ...attendu, combat } });
  } else {
    modifier(meme ? { combat } : { combat, tirage: null });
  }
});

socket.on("tirage:retourner", ({ valeur }) => {
  const t = etat.tirage;
  if (!t) return;
  modifier({ tirage: valeur === null ? { ...t, toutes: true } : { ...t, vues: [...t.vues, valeur] } });
});

socket.on("tirage:partir", ({ lecture }) => {
  if (etat.tirage) modifier({ tirage: { ...etat.tirage, toutes: true, depart: lecture ? "lecture" : "maintenant" } });
});

/** MJ : les cartes rejoignent l'ordre du combat chez tous (`lecture` : montrées d'abord un instant). */
export function envoyerCartesTirage(lecture: boolean): void {
  socket.emit("mj:tirage:partir", { lecture }, () => {});
}

/** MJ : montre une carte du tirage chez tous (null : toutes). */
export function retournerCarteTirage(valeur: number | null): void {
  socket.emit("mj:tirage:retourner", { valeur }, () => {});
}

/** Les cartes sont retournées : le nouvel ordre s'affiche dans le combat. */
export function publierTirage(): void {
  const t = etat.tirage;
  if (t && !t.publie) modifier({ combat: t.combat, tirage: { ...t, publie: true } });
}

export function fermerTirage(): void {
  publierTirage();
  modifier({ tirage: null });
}
socket.on("carte:annulables", (annulables) => modifier({ annulables }));
socket.on("presentation", (presentation) => modifier({ presentation }));
socket.on("presentation:fermer", () => modifier({ presentation: null }));

/** Ouvre (après un dépôt, ou par « Recadrer ») ou ferme l'éditeur de cadrage d'un avatar ou portrait. */
export function recadrer(id: string | null): void {
  modifier({ recadrage: id });
}

/** Ouvre (depuis le journal : « Revoir ») ou ferme chez soi la fenêtre de présentation. */
export function montrerPresentation(presentation: Presentation | null): void {
  modifier({ presentation });
}

/** MJ : ouvre une présentation dans l'onglet « Présentations » (null une fois ouverte). */
export function ouvrirPresentation(id: string | null): void {
  modifier({ presentationOuverte: id });
}

let cleRevelation = 1;
socket.on("carte:revelation", ({ sceneId, pionId }) => {
  const cle = cleRevelation++;
  modifier({ revelations: [...etat.revelations, { cle, sceneId, pionId }] });
  window.setTimeout(() => modifier({ revelations: etat.revelations.filter((r) => r.cle !== cle) }), 1200);
});
socket.on("images", (images) => modifier({ images }));
socket.on("portraits", (portraits) => modifier({ portraits }));
socket.on("tables", (tables) => modifier({ tables }));
socket.on("armes", (armes) => modifier({ armes }));
socket.on("articles", (articles) => modifier({ articles }));
socket.on("icones", (icones) => modifier({ icones }));
socket.on("cartes", (cartes) => modifier({ cartes }));
socket.on("sorts", (sorts) => modifier({ sorts }));
socket.on("cadrages", (cadrages) => modifier({ cadrages }));
socket.on("horloge", (horloge) => modifier({ horloge }));
socket.on("pnj", (pnj) => modifier({ pnj }));
socket.on("presentations", (presentations) => modifier({ presentations }));
socket.on("voyage", (voyage) => modifier({ voyage }));
socket.on("pnj:partie", (pnjPartie) => modifier({ pnjPartie }));
socket.on("scenes", (scenes) => {
  // Si la scène en préparation a été supprimée, on la ferme.
  const preparee = etat.scenePreparee && scenes.some((s) => s.id === etat.scenePreparee) ? etat.scenePreparee : null;
  modifier({ scenes, scenePreparee: preparee });
});
socket.on("carte:regle", ({ sceneId, auteurId, auteur, mesure }) => {
  const autres = etat.reglesDistantes.filter((r) => r.auteurId !== auteurId);
  modifier({ reglesDistantes: mesure ? [...autres, { sceneId, auteurId, auteur, ...mesure }] : autres });
});
socket.on("carte:pointeur", ({ sceneId, auteur, x, y }) => ajouterPointeur(sceneId, auteur, x, y));

/** MJ : ouvre le panneau Gestion (sur un onglet donné, sinon le dernier utilisé). */
export function ouvrirGestion(onglet?: OngletGestion): void {
  if (onglet) choisirOngletGestion(onglet);
  modifier({ gestionOuverte: true });
}

export function fermerGestion(): void {
  modifier({ gestionOuverte: false });
}

export function choisirOngletGestion(onglet: OngletGestion): void {
  modifier({ ongletGestion: onglet });
  try {
    localStorage.setItem(CLE_ONGLET_GESTION, onglet);
  } catch {
    // Sans gravité.
  }
}

/** MJ : ouvre ou ferme le panneau « Réglages de la scène ». */
export function ouvrirReglages(ouverts: boolean): void {
  modifier({ reglagesOuverts: ouverts, ...(ouverts ? { pionFiche: null } : {}) });
}

/** MJ : déplie une fiche de PNJ dans Gestion › PNJ (null : tout replier). */
export function editerPnj(id: string | null): void {
  modifier({ pnjEdite: id });
}

/** MJ : déplie un objet ou une arme dans Gestion › Objets, sur son sous-onglet (null : tout replier). */
export function editerArticle(ref: RefArticle | null): void {
  modifier(ref ? { articleEdite: ref, sousOngletObjets: ref.genre } : { articleEdite: null });
}

export function choisirSousOngletObjets(genre: GenreArticle): void {
  modifier({ sousOngletObjets: genre, articleEdite: null });
}

/** MJ : ouvre la fiche d'un pion de PNJ à côté de la carte (null : la ferme). */
export function ouvrirFichePion(pionId: string | null): void {
  modifier({ pionFiche: pionId });
}

/** MJ : prépare la création d'une scène avec cette image (ou null une fois le formulaire rempli). */
export function proposerScene(brouillon: { imageId: string; nom: string } | null): void {
  modifier({ brouillonScene: brouillon });
}

/** MJ : ouvre une scène pour la préparer (ou null pour revenir à la scène montrée). */
export function preparerScene(id: string | null): void {
  modifier({ scenePreparee: id });
}

let prochaineCle = 1;
/** Affiche un pointeur pendant quelques secondes (le sien ou celui de quelqu'un d'autre). */
export function ajouterPointeur(sceneId: string, auteur: string, x: number, y: number): void {
  const cle = prochaineCle++;
  modifier({ pointeurs: [...etat.pointeurs, { cle, sceneId, auteur, x, y }] });
  window.setTimeout(() => modifier({ pointeurs: etat.pointeurs.filter((p) => p.cle !== cle) }), 3000);
}
socket.on("fiche", (fiche) => {
  const avant = etat.fiches ?? [];
  const existe = avant.some((f) => f.joueurId === fiche.joueurId);
  const fiches = existe
    ? avant.map((f) => (f.joueurId === fiche.joueurId ? fiche : f))
    : [...avant, fiche].sort((a, b) => a.joueurId - b.joueurId);
  modifier({ fiches });
});
socket.on("fiche:supprimee", (joueurId) =>
  modifier({ fiches: (etat.fiches ?? []).filter((f) => f.joueurId !== joueurId) }),
);
socket.on("journal:vide", () => modifier({ journal: [], cibleOpposition: null, lancer: null, fileLancers: [] }));
socket.on("journal:retirer", (ids) => {
  const file = etat.fileLancers.filter((e) => !ids.includes(e.id));
  // Le jet qui roulait est supprimé : le suivant de la file prend sa place (sinon elle resterait bloquée).
  const retire = etat.lancer !== null && ids.includes(etat.lancer.entree.id);
  const [suivant, ...reste] = retire ? file : [];
  modifier({
    journal: (etat.journal ?? []).filter((e) => !ids.includes(e.id)),
    cibleOpposition: etat.cibleOpposition && ids.includes(etat.cibleOpposition.id) ? null : etat.cibleOpposition,
    lancer: retire ? (suivant ? { entree: suivant, publie: false } : null) : etat.lancer,
    fileLancers: retire ? reste : file,
  });
});

/** Ajoute (ou remplace) une ligne du journal. */
function verserAuJournal(entree: EntreeJournal): void {
  const avant = etat.journal ?? [];
  const existe = avant.some((e) => e.id === entree.id);
  const journal = existe ? avant.map((e) => (e.id === entree.id ? entree : e)) : [...avant, entree].slice(-TAILLE_MAX_JOURNAL);
  modifier({ journal });
}

/** Un jet qui fait rouler des dés (pas la présentation d'un PNJ). */
function aDesDes(entree: EntreeJournal): boolean {
  const r = entree.resultat;
  if (r === null) return !entree.indice; // jet secret vu par un joueur : les dés roulent sans résultat
  if (r.type === "libre") return r.termes.some((t) => t.nombre > 0);
  return r.type === "competence" || (r.type === "table" && !r.choisie);
}

socket.on("journal:entree", (entree) => {
  const enCours = etat.lancer;
  // Le jet qui roule a changé (révélé, chance forcée…) avant d'entrer au journal : on garde la nouvelle version.
  if (enCours && !enCours.publie && enCours.entree.id === entree.id) {
    modifier({ lancer: { ...enCours, entree } });
    return;
  }
  // Un jet qui attend son tour a changé : on garde la nouvelle version dans la file.
  if (etat.fileLancers.some((e) => e.id === entree.id)) {
    modifier({ fileLancers: etat.fileLancers.map((e) => (e.id === entree.id ? entree : e)) });
    return;
  }
  const nouveau = !(etat.journal ?? []).some((e) => e.id === entree.id);
  if (nouveau && etat.animationDes && etat.journal !== null && aDesDes(entree)) {
    if (!enCours) modifier({ lancer: { entree, publie: false } });
    // Un autre roule : celui-ci attend son tour (on passe les jets d'un clic ou avec Échap).
    else modifier({ fileLancers: [...etat.fileLancers, entree] });
    return;
  }
  verserAuJournal(entree);
});

/** Les dés sont posés : le jet entre au journal (la fenêtre reste encore un instant). */
export function publierLancer(): void {
  const l = etat.lancer;
  if (!l || l.publie) return;
  verserAuJournal(l.entree);
  modifier({ lancer: { ...l, publie: true } });
}

/** Ferme la fenêtre des dés (le jet entre au journal s'il n'y était pas encore) ; le suivant de la file roule. */
export function fermerLancer(): void {
  publierLancer();
  const [suivant, ...reste] = etat.fileLancers;
  modifier({ lancer: suivant ? { entree: suivant, publie: false } : null, fileLancers: reste });
}

/** Replie la colonne de droite en une bande d'icônes, ou la rouvre. */
export function replierColonne(repliee: boolean): void {
  try {
    localStorage.setItem(CLE_COLONNE, repliee ? "oui" : "non");
  } catch {
    // Navigation privée : le réglage vaut pour cette visite seulement.
  }
  modifier({ colonneRepliee: repliee });
}

/** Réglage de chacun : montrer ou non l'animation des dés. */
export function changerAnimationDes(actif: boolean): void {
  try {
    localStorage.setItem(CLE_ANIMATION_DES, actif ? "oui" : "non");
  } catch {
    // Navigation privée : le réglage vaut pour cette visite seulement.
  }
  if (!actif) {
    // Plus d'animation : le jet en cours et ceux qui attendent entrent tout de suite au journal.
    publierLancer();
    etat.fileLancers.forEach(verserAuJournal);
    modifier({ lancer: null, fileLancers: [] });
    if (etat.tirage && etat.parties) envoyerCartesTirage(true);
    fermerTirage();
  }
  modifier({ animationDes: actif });
}

/** Choisit le jet auquel s'opposer (ou null pour annuler). */
export function choisirCibleOpposition(cible: EntreeJournal | null): void {
  modifier({ cibleOpposition: cible, reglages: { ...etat.reglages, ouverte: false } });
}

export function changerReglages(changement: Partial<ReglagesJet>): void {
  modifier({ reglages: { ...etat.reglages, ...changement } });
}

/** Après un jet réussi : faveurs et fléaux valent pour un seul jet, l'opposition est faite. */
export function apresJet(): void {
  modifier({
    reglages: { ...etat.reglages, faveurs: 0, fleaux: 0, ouverte: false, cibleATerre: false, surprise: false },
    cibleOpposition: null,
  });
}

function sAbonner(f: () => void): () => void {
  abonnes.add(f);
  return () => abonnes.delete(f);
}

/** Lit une partie de la mémoire et réaffiche le composant quand elle change. */
export function useEtat<K extends keyof Etat>(cle: K): Etat[K] {
  return useSyncExternalStore(sAbonner, () => etat[cle]);
}
