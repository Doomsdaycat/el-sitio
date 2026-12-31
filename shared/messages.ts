// Messages échangés entre le serveur et l'interface.
// Ce fichier est partagé : le serveur et l'interface utilisent les mêmes définitions.

import type { IconesDeposees } from "./icones.ts";
import type { IdDecor } from "./decors.ts";
import type { DestinationPersonnage, PersonnageJoueur } from "./personnages.ts";
import type { GenreObjet } from "./objets.ts";
import type { Article, RefArticle, SaisieArticle } from "./articles.ts";
import type { CarteJeu } from "./cartes.ts";
import type { TableAleatoire } from "./tables.ts";
import type { ActionHorloge, EtatHorloge, Meteo } from "./horloge.ts";
import type { SorteRepos } from "./repos.ts";
import type { PresentationPreparee } from "./presentations.ts";
import type { ChoixCritique, IdManoeuvre } from "./manoeuvres.ts";
import type { EtatVoyage, SorteLumiere } from "./voyage.ts";
import type { ModeleSort } from "./sorts.ts";
import type { Cadrage } from "./cadrage.ts";
import type { Destinataire, PolicePresentation } from "./presentations.ts";
import type { FichePnj, SaisiePnj } from "./pnj.ts";
import type { TraitDessin } from "./dessin.ts";
import type { TraitBrouillard } from "./brouillard.ts";
import type { Affaiblissement } from "./affaibli.ts";
import type { Case, EtatPion, Grille, Situation, StatutLibre } from "./carte.ts";
import type { Combat } from "./combat.ts";
import type { CibleJetFiche, Fiche, ModeleArme, ModificationFiche } from "./fiche.ts";
import type { EntreeJournal, IdEtat } from "./jets.ts";
import type { ImageBibliotheque, PortraitPnj, Scene, TypeScene } from "./scenes.ts";

export type Role = "mj" | "joueur";

/** Ce que le serveur dit à un navigateur sur lui-même, juste après la connexion. */
export interface Identite {
  version: string;
  partie: { nom: string };
  moi: { id: number; role: Role; nom: string | null };
}

/** Une invitation de joueur, telle que le MJ la voit (lien compris). Réservé au MJ. */
export interface Invitation {
  id: number;
  /** Note privée du MJ, par exemple « pour Julien ». */
  etiquette: string | null;
  /** Nom choisi par le joueur (null tant qu'il n'est pas venu). */
  nom: string | null;
  lien: string;
  dejaVenu: boolean;
}

/** Une partie du serveur, telle que le MJ la voit dans son menu des parties. Réservé au MJ. */
export interface PartieMj {
  id: number;
  nom: string;
  /** La plus ancienne : toujours en tête de liste. */
  principale: boolean;
  /** Celle que ce navigateur a ouverte. */
  actuelle: boolean;
  /** Lien MJ de cette partie. */
  lien: string;
  /** Nombre d'invitations de joueurs. */
  joueurs: number;
}

/** Longueur maximale du nom d'une partie. */
export const PARTIE_NOM_MAX = 40;

/** Une personne de la partie, telle que tout le monde la voit (liste des présents). */
export interface Present {
  id: number;
  role: Role;
  /** null : joueur arrivé, qui n'a pas encore choisi son nom. */
  nom: string | null;
  connecte: boolean;
}

/** Réponse du serveur à une demande : soit c'est bon, soit un message d'erreur en français. */
/** Réponse du serveur : c'est bon (avec parfois l'identifiant créé), ou un message d'erreur. */
export type Reponse = { ok: true; id?: string; ids?: string[] } | { ok: false; erreur: string };

/** Longueur maximale de l'étiquette d'une invitation. */
export const ETIQUETTE_MAX = 40;

/** Longueur maximale du nom choisi par un joueur. */
export const NOM_MAX = 24;

/** Messages envoyés par le serveur vers l'interface. */
export interface MessagesServeur {
  bienvenue: (identite: Identite) => void;
  /** Liste complète des invitations, envoyée au MJ à chaque changement. */
  invitations: (liste: Invitation[]) => void;
  /** Liste des participants et de leur statut, envoyée à tous à chaque changement. */
  presents: (liste: Present[]) => void;
  /** Les derniers jets (du plus ancien au plus récent), envoyés à l'arrivée. */
  journal: (entrees: EntreeJournal[]) => void;
  /** Un jet nouveau ou modifié (révélé, chance forcée) : remplace celui de même id. */
  "journal:entree": (entree: EntreeJournal) => void;
  /** Le MJ a vidé le journal. */
  "journal:vide": () => void;
  /** Cartes supprimées du journal par le MJ. */
  "journal:retirer": (ids: number[]) => void;
  /** Toutes les fiches de personnage, envoyées à l'arrivée. */
  fiches: (fiches: Fiche[]) => void;
  /** Personnages des joueurs : à qui ils sont, lequel est actif ; les cachés, à leur joueur et au MJ seulement. */
  personnages: (liste: PersonnageJoueur[]) => void;
  /** Une fiche nouvelle ou modifiée : remplace celle du même personnage. */
  fiche: (fiche: Fiche) => void;
  /** Cette fiche a disparu (personnage caché ou supprimé, invitation supprimée). */
  "fiche:supprimee": (joueurId: number) => void;
  /** Bibliothèque d'images (MJ seulement). */
  images: (images: ImageBibliotheque[]) => void;
  /** Portraits de PNJ (MJ seulement), à part de la bibliothèque. */
  portraits: (portraits: PortraitPnj[]) => void;
  /** Tables aléatoires (communes à toutes les parties), envoyées à tous à l'arrivée et à chaque changement. */
  tables: (tables: TableAleatoire[]) => void;
  /** Liste d'armes importée par le MJ (préremplit le formulaire d'arme de la fiche). */
  armes: (armes: ModeleArme[]) => void;
  /** Bibliothèque d'objets du MJ : au MJ seul. */
  articles: (articles: Article[]) => void;
  /** Icônes du jeu déposées par le MJ (clé et version) : à tous. */
  icones: (icones: IconesDeposees) => void;
  /** Cartes du jeu (armes de fortune, trésors) : au MJ seul. */
  cartes: (cartes: CarteJeu[]) => void;
  /** Cadrage des avatars et portraits dans leur cadre rond, par identifiant d'image. */
  cadrages: (cadrages: Record<string, Cadrage>) => void;
  /** Liste des sorts du livre (importée par le MJ), commune à toutes les parties. */
  sorts: (sorts: ModeleSort[]) => void;
  /** Horloge du jour de la partie (périodes depuis le jour 1 à 6 h 00). */
  /** États des pions des personnages joueurs (par personnage), pour leurs fiches. */
  situations: (situations: Record<number, Situation>) => void;
  horloge: (horloge: EtatHorloge) => void;
  /** MJ : réglages et compte du jour du gestionnaire de voyage. */
  voyage: (etat: EtatVoyage) => void;
  /** Bibliothèque de PNJ et de monstres (MJ seulement, commune à toutes les parties). */
  pnj: (pnj: FichePnj[]) => void;
  /** MJ : les fiches de la bibliothèque placées dans cette partie (onglet PNJ), dans l'ordre d'arrivée. */
  "pnj:partie": (ids: string[]) => void;
  /** MJ : présentations préparées de la partie (onglet « Présentations »). */
  presentations: (liste: PresentationPreparee[]) => void;
  /** Scène montrée à tous (ou aucune). */
  scene: (scene: Scene | null) => void;
  /** Toutes les scènes (MJ seulement). */
  scenes: (scenes: Scene[]) => void;
  /** Règle de mesure tenue par quelqu'un d'autre dans une scène (mesure null : il l'a lâchée). */
  "carte:regle": (r: {
    sceneId: string;
    auteurId: number;
    auteur: string;
    mesure: { de: Case; a: Case } | null;
  }) => void;
  /** Nombre de ses propres déplacements que cette personne peut encore annuler. */
  "carte:annulables": (nombre: number) => void;
  /** Le MJ vient de révéler un pion caché : animation sur la carte. */
  "carte:revelation": (r: { sceneId: string; pionId: string }) => void;
  /** Quelqu'un montre un endroit d'une scène (en pixels de l'image). */
  "carte:pointeur": (p: { sceneId: string; auteurId: number; auteur: string; x: number; y: number }) => void;
  /** Le MJ présente un PNJ : fenêtre au centre de l'écran (id : sa ligne du journal). */
  presentation: (p: {
    id: number;
    nom: string;
    image: string | null;
    phrase: string | null;
    libre?: boolean;
    objet?: boolean;
    texte?: string | null;
    cadrage?: Cadrage | null;
    police?: PolicePresentation;
    destinataires?: Destinataire[];
  }) => void;
  /** Le MJ ferme la présentation chez tous. */
  "presentation:fermer": () => void;
  /** Tirage d'initiative : le MJ retourne une carte chez tous (null : toutes). */
  "tirage:retourner": (d: { valeur: number | null }) => void;
  /** Le MJ envoie les cartes du tirage vers l'ordre du combat ; `lecture` : les montrer d'abord un instant. */
  "tirage:partir": (d: { lecture: boolean }) => void;
  /** Combat en cours (null : pas de combat). Les joueurs reçoivent une version sans secrets. */
  combat: (combat: Combat | null) => void;
  /** Le lien de ce navigateur vient d'être supprimé par le MJ. */
  exclu: () => void;
  /** Toutes les parties du serveur (MJ seulement), la principale en tête. */
  parties: (liste: PartieMj[]) => void;
  /** La partie vient d'être renommée par le MJ. */
  "partie:nom": (nom: string) => void;
}

/** Messages envoyés par l'interface vers le serveur. */
export interface MessagesClient {
  ping: (reponse: (heureServeur: string) => void) => void;
  /** Nouvelle partie : la réponse donne son numéro (id), son lien est dans la liste des parties. */
  "mj:creerPartie": (demande: { nom: string }, reponse: (r: Reponse) => void) => void;
  "mj:renommerPartie": (demande: { id: number; nom: string }, reponse: (r: Reponse) => void) => void;
  /** Copie complète d'une partie, avec de nouveaux liens : la réponse donne son numéro (id). */
  "mj:dupliquerPartie": (demande: { id: number }, reponse: (r: Reponse) => void) => void;
  /** Supprime une autre partie que celle qu'on a ouverte (jamais la dernière). */
  "mj:supprimerPartie": (demande: { id: number }, reponse: (r: Reponse) => void) => void;
  "mj:creerInvitation": (demande: { etiquette: string }, reponse: (r: Reponse) => void) => void;
  "mj:supprimerInvitation": (demande: { id: number }, reponse: (r: Reponse) => void) => void;
  /** Nouvel ordre des invitations : tous les identifiants de joueurs, du haut vers le bas. */
  "mj:ordonnerInvitations": (demande: { ids: number[] }, reponse: (r: Reponse) => void) => void;
  "jet:competence": (
    demande: {
      libelle: string;
      valeur: number;
      faveurs: number;
      fleaux: number;
      secret: boolean;
      /** MJ seulement : id du joueur pour qui il lance (null ou absent : PNJ ou monstre). */
      pourId?: number | null;
      /** Jet en opposition : id du jet auquel on s'oppose. */
      opposeA?: number | null;
      /** MJ seulement : opposition ouverte (personne n'agit). */
      ouverte?: boolean;
    },
    reponse: (r: Reponse) => void,
  ) => void;
  "jet:libre": (
    demande: { libelle: string; formule: string; secret: boolean; pourId?: number | null; faveurs?: number; fleaux?: number },
    reponse: (r: Reponse) => void,
  ) => void;
  /** Forcer la chance sur un de ses jets ratés, en choisissant un état. */
  /** Jet contre la mort (personnage à 0 PS) : le joueur pour lui, ou le MJ. */
  "jet:mort": (demande: { joueurId: number }, reponse: (r: Reponse) => void) => void;
  /** Personnage à 0 PS sauvé par des SOINS réussis (ou la magie) : 1D6 PS rendus. */
  "mort:sauver": (demande: { joueurId: number }, reponse: (r: Reponse) => void) => void;
  "jet:forcer": (demande: { id: number; etat: IdEtat }, reponse: (r: Reponse) => void) => void;
  /** Dégâts d'une attaque réussie lancée depuis la fiche ; `double` : coup critique (Dragon). */
  "jet:degats": (demande: { id: number; double?: boolean; critique?: ChoixCritique | null }, reponse: (r: Reponse) => void) => void;
  "fiche:modifier": (
    demande: { joueurId: number; modification: ModificationFiche },
    reponse: (r: Reponse) => void,
  ) => void;
  /** Jet en un clic depuis une fiche : le serveur lit la valeur et les états sur la fiche. */
  /** Lancer un sort ou un tour de magie de la fiche (niveau de puissance de 1 à 3 si le sort en a). */
  "jet:sort": (
    demande: { joueurId: number; sortId: string; niveau?: number; faveurs: number; fleaux: number; secret: boolean },
    reponse: (r: Reponse) => void,
  ) => void;
  /** Dragon sur un sort : reprendre les PV dépensés (un des trois effets au choix). */
  "sort:rendrePv": (demande: { id: number }, reponse: (r: Reponse) => void) => void;
  /** Le MJ importe la liste des sorts du livre (remplace toute la liste). */
  "mj:importerSorts": (demande: { contenu: string }, reponse: (r: Reponse) => void) => void;
  "mj:viderSorts": (demande: Record<string, never>, reponse: (r: Reponse) => void) => void;
  "jet:fiche": (
    demande: {
      joueurId: number;
      cible: CibleJetFiche;
      faveurs: number;
      fleaux: number;
      secret: boolean;
      opposeA?: number | null;
      ouverte?: boolean;
    },
    reponse: (r: Reponse) => void,
  ) => void;
  "mj:creerScene": (
    demande: { nom: string; type: TypeScene; imageId: string },
    reponse: (r: Reponse) => void,
  ) => void;
  "mj:modifierScene": (
    demande: { id: string; nom?: string; type?: TypeScene; imageId?: string },
    reponse: (r: Reponse) => void,
  ) => void;
  "mj:supprimerScene": (demande: { id: string }, reponse: (r: Reponse) => void) => void;
  /** Nouvel ordre de « Mes scènes » : tous les identifiants, du haut vers le bas. */
  "mj:ordonnerScenes": (demande: { ids: string[] }, reponse: (r: Reponse) => void) => void;
  /** Montrer une scène à tous (id), ou ne plus rien montrer (null). */
  "mj:montrerScene": (demande: { id: string | null }, reponse: (r: Reponse) => void) => void;
  "mj:renommerImage": (demande: { id: string; nom: string }, reponse: (r: Reponse) => void) => void;
  "mj:image:etiquettes": (demande: { id: string; etiquettes: string[] }, reponse: (r: Reponse) => void) => void;
  "mj:supprimerImage": (demande: { id: string }, reponse: (r: Reponse) => void) => void;
  /** Grille d'une image (partagée par toutes les scènes qui l'utilisent). */
  "mj:grille": (demande: { imageId: string; grille: Grille }, reponse: (r: Reponse) => void) => void;
  "mj:ajouterPion": (
    demande: {
      sceneId: string;
      nom: string;
      couleur: string;
      taille: number;
      col: number;
      lig: number;
      /** Ajouter le pion caché aux joueurs. */
      cache?: boolean;
    },
    reponse: (r: Reponse) => void,
  ) => void;
  /** État d'un pion (mort, à terre), pion caché aux joueurs, image d'un pion de PNJ (null : aucune). */
  "mj:modifierPion": (
    demande: { id: string; nom?: string; etat?: EtatPion; cache?: boolean; image?: string | null; marqueurs?: string[]; statuts?: StatutLibre[]; affaibli?: Affaiblissement | null },
    reponse: (r: Reponse) => void,
  ) => void;
  "mj:retirerPion": (demande: { id: string }, reponse: (r: Reponse) => void) => void;
  /** Retirer un joueur d'une scène immersive (present: false), ou l'y remettre. */
  "mj:presenceJoueur": (demande: { sceneId: string; joueurId: number; present: boolean }, reponse: (r: Reponse) => void) => void;
  "carte:deplacerPion": (demande: { id: string; col: number; lig: number }, reponse: (r: Reponse) => void) => void;
  // --- Brouillard de guerre (MJ)
  "mj:brouillard:activer": (d: { sceneId: string; actif: boolean }, reponse: (r: Reponse) => void) => void;
  "mj:brouillard:modifier": (
    d: { sceneId: string; cases: Case[]; reveler: boolean },
    reponse: (r: Reponse) => void,
  ) => void;
  "mj:brouillard:toutCacher": (d: { sceneId: string }, reponse: (r: Reponse) => void) => void;
  /** Illustration : coups de pinceau rond (en pixels de l'image). */
  "mj:brouillard:peindre": (d: { sceneId: string; traits: TraitBrouillard[] }, reponse: (r: Reponse) => void) => void;
  /** Dessin à main levée (tout le monde sur la scène montrée ; le MJ partout). */
  "dessin:ajouter": (d: { sceneId: string; trait: Omit<TraitDessin, "id" | "auteurId"> }, reponse: (r: Reponse) => void) => void;
  "dessin:deplacer": (d: { sceneId: string; ids: string[]; dx: number; dy: number }, reponse: (r: Reponse) => void) => void;
  "dessin:dupliquer": (d: { sceneId: string; ids: string[]; dx: number; dy: number }, reponse: (r: Reponse) => void) => void;
  "dessin:couleur": (d: { sceneId: string; ids: string[]; couleur: string }, reponse: (r: Reponse) => void) => void;
  "dessin:effacer": (d: { sceneId: string; ids: string[] }, reponse: (r: Reponse) => void) => void;
  "dessin:annuler": (d: { sceneId: string }, reponse: (r: Reponse) => void) => void;
  "mj:dessin:toutEffacer": (d: { sceneId: string }, reponse: (r: Reponse) => void) => void;
  /** Annuler son dernier déplacement de pion (puis le précédent…). */
  "carte:annulerDeplacement": (d: Record<string, never>, reponse: (r: Reponse) => void) => void;
  /** Règle de mesure en cours dans une scène (null quand on la lâche). Pas de réponse : envoi fréquent. */
  "carte:regle": (d: { sceneId: string; mesure: { de: Case; a: Case } | null }) => void;
  "carte:pointeur": (point: { sceneId: string; x: number; y: number }) => void;
  // --- Combat (MJ)
  "mj:combat:commencer": (d: Record<string, never>, reponse: (r: Reponse) => void) => void;
  /** Tirage d'initiative : montrer la face d'une carte chez tous (null : de toutes). Rien n'est enregistré. */
  "mj:tirage:retourner": (d: { valeur: number | null }, reponse: (r: Reponse) => void) => void;
  /** Tirage d'initiative : les cartes rejoignent l'ordre du combat chez tous. */
  "mj:tirage:partir": (d: { lecture?: boolean }, reponse: (r: Reponse) => void) => void;
  "mj:combat:finir": (d: Record<string, never>, reponse: (r: Reponse) => void) => void;
  "mj:combat:ajouterJoueurs": (d: Record<string, never>, reponse: (r: Reponse) => void) => void;
  "mj:combat:ajouterPnj": (
    d: { nom: string; nbCartes: number; psMax: number | null },
    reponse: (r: Reponse) => void,
  ) => void;
  /** Les pions de PNJ de la scène montrée rejoignent le combat ; `grouper` : un suppôt de même fiche par carte. */
  "mj:combat:ajouterPionsScene": (d: { grouper?: boolean }, reponse: (r: Reponse) => void) => void;
  /** Suppôts de la même fiche sur une seule carte d'initiative, ou de nouveau chacun la sienne. */
  "mj:combat:grouper": (d: { pnjId: string }, reponse: (r: Reponse) => void) => void;
  "mj:combat:separer": (d: { id: string }, reponse: (r: Reponse) => void) => void;
  /** Un pion de la scène montrée (PNJ ou personnage joueur) rejoint le combat, ou le quitte. */
  "mj:combat:ajouterPion": (d: { id: string }, reponse: (r: Reponse) => void) => void;
  "mj:combat:retirerPion": (d: { id: string }, reponse: (r: Reponse) => void) => void;
  "mj:combat:retirer": (d: { id: string }, reponse: (r: Reponse) => void) => void;
  "mj:combat:modifier": (
    d: { id: string; nbCartes?: number; surprise?: boolean; ps?: { actuels: number; max: number } | null },
    reponse: (r: Reponse) => void,
  ) => void;
  /** Tirer l'initiative (premier round, ou round suivant). */
  "mj:combat:tirer": (d: Record<string, never>, reponse: (r: Reponse) => void) => void;
  "mj:combat:retourner": (d: { valeur: number; jouee: boolean }, reponse: (r: Reponse) => void) => void;
  // --- Combat (joueur pour son personnage, ou MJ)
  "combat:choisirCarte": (d: { combattantId: string; valeur: number }, reponse: (r: Reponse) => void) => void;
  "combat:terminerTour": (d: Record<string, never>, reponse: (r: Reponse) => void) => void;
  "combat:attendre": (d: { valeur: number }, reponse: (r: Reponse) => void) => void;
  /** Vétéran : garder sa carte au prochain tirage (1 PV, retiré au tirage). */
  "combat:garderCarte": (d: { combattantId: string; garder: boolean }, reponse: (r: Reponse) => void) => void;
  "combat:reaction": (d: { combattantId: string }, reponse: (r: Reponse) => void) => void;
  "combat:course": (d: { combattantId: string; course: boolean }, reponse: (r: Reponse) => void) => void;
  "mj:revelerJet": (demande: { id: number }, reponse: (r: Reponse) => void) => void;
  /** Pose sur les pions l'effet d'une attaque spéciale résolue (id : le jet de l'attaquant). */
  "mj:manoeuvre:appliquer": (demande: { id: number }, reponse: (r: Reponse) => void) => void;
  /** Le MJ remplace le texte d'une table aléatoire (vide = table vidée). */
  "mj:table": (demande: { cle: string; texte: string }, reponse: (r: Reponse) => void) => void;
  /** Le MJ importe un fichier de tables (JSON : liste de { cle, texte }). */
  "mj:importerTables": (demande: { contenu: string }, reponse: (r: Reponse) => void) => void;
  /** Le MJ retire les icônes du jeu : les emojis reviennent. */
  "mj:viderIcones": (d: Record<string, never>, reponse: (r: Reponse) => void) => void;
  /** Bibliothèque d'objets (MJ) ; `id` null : nouvel objet. Un import met à jour les objets du même nom. */
  "mj:article:enregistrer": (demande: { id: string | null; article: SaisieArticle }, reponse: (r: Reponse) => void) => void;
  "mj:article:dupliquer": (demande: { id: string }, reponse: (r: Reponse) => void) => void;
  "mj:article:supprimer": (demande: { id: string }, reponse: (r: Reponse) => void) => void;
  "mj:article:importer": (demande: { contenu: string }, reponse: (r: Reponse) => void) => void;
  /** Présenter un objet ou une arme (avec son effet ou non), ou le donner à un personnage. */
  "mj:article:presenter": (
    demande: RefArticle & { phrase: string; effet: boolean; destinataires: number[] | null },
    reponse: (r: Reponse) => void,
  ) => void;
  "mj:article:donner": (demande: RefArticle & { joueurId: number }, reponse: (r: Reponse) => void) => void;
  /** Arme de la liste (MJ) ; `id` null : nouvelle arme. */
  "mj:arme:enregistrer": (demande: { id: string | null; arme: Omit<ModeleArme, "id"> }, reponse: (r: Reponse) => void) => void;
  "mj:arme:supprimer": (demande: { id: string }, reponse: (r: Reponse) => void) => void;
  /** Le MJ importe la liste d'armes (JSON) : même nom = mise à jour, les autres sont ajoutées. */
  "mj:importerArmes": (demande: { contenu: string }, reponse: (r: Reponse) => void) => void;
  "mj:importerCartes": (demande: { contenu: string }, reponse: (r: Reponse) => void) => void;
  "mj:viderCartes": (demande: Record<string, never>, reponse: (r: Reponse) => void) => void;
  /** Objets de la grille (MJ) : arme de fortune (carte choisie, ou au hasard si carteId est vide), coffre ou objet libre. */
  "mj:objet:poser": (
    demande: {
      sceneId: string;
      genre: GenreObjet;
      carteId?: string | null;
      tresorId?: string | null;
      contenu?: string;
      /** Objet libre : nom, description et emoji. */
      titre?: string;
      texte?: string;
      icone?: string;
      col: number;
      lig: number;
      mystere?: boolean;
    },
    reponse: (r: Reponse) => void,
  ) => void;
  "mj:objet:deplacer": (demande: { sceneId: string; id: string; col: number; lig: number }, reponse: (r: Reponse) => void) => void;
  "mj:objet:mystere": (d: { sceneId: string; id: string; mystere: boolean }, repondre: (r: Reponse) => void) => void;
  "mj:objet:contenu": (
    demande: { sceneId: string; id: string; tresorId: string | null; contenu: string },
    reponse: (r: Reponse) => void,
  ) => void;
  /** Objet libre déjà posé : nom, description et emoji. */
  "mj:objet:modifier": (
    demande: { sceneId: string; id: string; titre: string; texte: string; icone: string },
    reponse: (r: Reponse) => void,
  ) => void;
  "mj:objet:cacher": (demande: { sceneId: string; id: string; cache: boolean }, reponse: (r: Reponse) => void) => void;
  "mj:objet:retirer": (demande: { sceneId: string; id: string }, reponse: (r: Reponse) => void) => void;
  /** Arme de fortune utilisée (au journal) ou coffre ouvert : l'objet quitte la grille. */
  "mj:objet:utiliser": (demande: { sceneId: string; id: string }, reponse: (r: Reponse) => void) => void;
  /** Décors (MJ) : poser un décor sur des cases, ou gommer (`decor` null) ; `cache` : le MJ seul le voit. */
  "mj:decor:peindre": (demande: { sceneId: string; cases: Case[]; decor: IdDecor | null; cache?: boolean }, reponse: (r: Reponse) => void) => void;
  "mj:decor:vider": (demande: { sceneId: string }, reponse: (r: Reponse) => void) => void;
  /** Trésor au hasard (carte tirée, dés lancés), au journal. */
  "mj:tresor:tirer": (demande: { secret?: boolean }, reponse: (r: Reponse) => void) => void;
  /** Donner un trésor du journal à un personnage : bourse ou inventaire, une seule fois. */
  "mj:tresor:donner": (demande: { id: number; joueurId: number }, reponse: (r: Reponse) => void) => void;
  "mj:viderArmes": (demande: Record<string, never>, reponse: (r: Reponse) => void) => void;
  /** Recadrer un avatar (joueur de la fiche ou MJ) ou un portrait de PNJ (MJ). */
  /** Le MJ avance (sens 1) ou recule (sens −1) l'horloge du jour. */
  "mj:horloge": (demande: { action: ActionHorloge; sens: 1 | -1 }, reponse: (r: Reponse) => void) => void;
  /** Round, période ou intervalle de repos d'un personnage (son joueur ou le MJ). */
  "repos:prendre": (
    demande: { joueurId: number; sorte: SorteRepos; soigne?: boolean; meditation?: boolean; etats?: IdEtat[] },
    reponse: (r: Reponse) => void,
  ) => void;
  /** Le MJ choisit la météo du ciel de l'horloge. */
  "mj:meteo": (demande: { meteo: Meteo }, reponse: (r: Reponse) => void) => void;
  /** Gestionnaire de voyage (MJ) : réglages, marche d'un intervalle, groupe épuisé, camp, froid, se nourrir. */
  "mj:voyage:reglages": (demande: Partial<EtatVoyage> & { remettreTotal?: boolean }, reponse: (r: Reponse) => void) => void;
  "mj:voyage:avancer": (demande: Record<string, never>, reponse: (r: Reponse) => void) => void;
  /** V2 : mode voyage, suivi d'un personnage (dort, a mangé), repas du groupe, lumières. */
  "mj:voyage:actif": (demande: { actif: boolean }, reponse: (r: Reponse) => void) => void;
  "mj:voyage:suivi": (demande: { joueurId: number; dort?: boolean; mange?: boolean }, reponse: (r: Reponse) => void) => void;
  "mj:voyage:repas": (demande: Record<string, never>, reponse: (r: Reponse) => void) => void;
  "mj:voyage:lumiere": (
    demande:
      | { action: "ajouter"; sorte: SorteLumiere; porteur: string }
      | { action: "basculer" | "retirer" | "lancer"; id: string },
    reponse: (r: Reponse) => void,
  ) => void;
  /** Rations trouvées (jet du journal) ajoutées à la fiche : le joueur concerné ou le MJ. */
  "voyage:rations": (demande: { id: number }, reponse: (r: Reponse) => void) => void;
  "mj:voyage:epuiser": (demande: Record<string, never>, reponse: (r: Reponse) => void) => void;
  "mj:voyage:camp": (demande: Record<string, never>, reponse: (r: Reponse) => void) => void;
  "mj:voyage:froid": (demande: Record<string, never>, reponse: (r: Reponse) => void) => void;
  "mj:voyage:nourrir": (
    demande: { joueurId: number; action: "chasser" | "pecher" | "glaner" | "cuisiner"; filet?: boolean; cuisine?: boolean },
    reponse: (r: Reponse) => void,
  ) => void;
  "image:cadrer": (demande: { id: string; cadrage: Cadrage }, reponse: (r: Reponse) => void) => void;
  /**
   * Tirage sur une table aléatoire. `depuis` : le jet du journal dont on suit la proposition
   * (incident après un Démon, terreur après un jet de VOL raté) ; le tirage prend alors son camp.
   */
  "jet:table": (
    demande: { cle: string; secret?: boolean; pourId?: number | null; depuis?: number | null },
    reponse: (r: Reponse) => void,
  ) => void;
  "mj:viderJournal": (demande: Record<string, never>, reponse: (r: Reponse) => void) => void;
  "mj:journal:supprimer": (demande: { id: number }, reponse: (r: Reponse) => void) => void;
  // --- Bibliothèque de PNJ (MJ)
  /** Enregistre une fiche (id absent : nouvelle fiche ; la réponse donne son id). */
  "mj:pnj:enregistrer": (d: { id?: string | null; fiche: SaisiePnj }, reponse: (r: Reponse) => void) => void;
  "mj:pnj:dupliquer": (d: { id: string }, reponse: (r: Reponse) => void) => void;
  "mj:pnj:supprimer": (d: { id: string }, reponse: (r: Reponse) => void) => void;
  /** Retire un PNJ de la liste de la partie (onglet PNJ) ; sa fiche reste dans la bibliothèque. */
  "mj:pnj:oublier": (d: { id: string }, reponse: (r: Reponse) => void) => void;
  /** « Ce pion seulement » : copie de la fiche (étiquette « en jeu ») rattachée au pion ; renvoie son id. */
  "mj:pnj:fichePropre": (d: { pionId: string }, reponse: (r: Reponse) => void) => void;
  /** Crée un PNJ en lançant les six tables de création (groupe PNJ). */
  "mj:pnj:auHasard": (d: Record<string, never>, reponse: (r: Reponse) => void) => void;
  /** Importe un bestiaire (JSON : liste de fiches) ; une fiche du même nom est remplacée. */
  "mj:pnj:importer": (d: { contenu: string }, reponse: (r: Reponse) => void) => void;
  /** Table des illustrations (JSON) : rattache à chaque PNJ nommé le nom de son image. */
  "mj:pnj:illustrations": (d: { contenu: string }, reponse: (r: Reponse) => void) => void;
  /** Place des pions d'un PNJ de la bibliothèque dans une scène immersive (numérotés s'ils sont plusieurs). */
  "mj:pnj:placer": (
    d: { sceneId: string; pnjId: string; nombre: number; cache?: boolean; col: number; lig: number },
    reponse: (r: Reponse) => void,
  ) => void;
  /** PS d'un pion de PNJ placé depuis la bibliothèque. */
  "mj:pion:ps": (d: { id: string; actuels: number }, reponse: (r: Reponse) => void) => void;
  /**
   * Jet d'un PNJ de la bibliothèque (MJ) : compétence (son niveau, 5 si elle n'est pas notée),
   * attaque ou parade avec une de ses armes, esquive d'un monstre (15).
   */
  /**
   * MJ : présente un PNJ aux joueurs (son pion, ou sa fiche de la bibliothèque). Nom et portrait
   * du pion s'il y en a un, sinon ceux de la fiche ; phrase d'accroche facultative.
   */
  "mj:presenter": (demande: { pionId?: string | null; pnjId?: string | null; phrase: string; destinataires?: number[] | null }, reponse: (r: Reponse) => void) => void;
  "mj:presentation:creer": (demande: { image?: string | null }, reponse: (r: Reponse) => void) => void;
  "mj:presentation:modifier": (
    demande: { id: string; titre?: string; image?: string | null; texte?: string; cadrage?: Cadrage | null; police?: PolicePresentation; destinataires?: number[] | null },
    reponse: (r: Reponse) => void,
  ) => void;
  "mj:presentation:supprimer": (demande: { id: string }, reponse: (r: Reponse) => void) => void;
  "mj:presentation:ordre": (demande: { ids: string[] }, reponse: (r: Reponse) => void) => void;
  "mj:presentation:montrer": (demande: { id: string }, reponse: (r: Reponse) => void) => void;
  "mj:presentation:fermer": (demande: Record<string, never>, reponse: (r: Reponse) => void) => void;
  "jet:pnj": (
    d: {
      pionId?: string | null;
      pnjId?: string | null;
      cible:
        | { type: "competence"; nom: string }
        | { type: "attaque"; index: number; manoeuvre?: IdManoeuvre | null; cibleATerre?: boolean; surprise?: boolean }
        | { type: "parade"; index: number }
        | { type: "esquive" };
      /** Jet en opposition (résister à une attaque spéciale, par exemple). */
      opposeA?: number | null;
      ouverte?: boolean;
      secret?: boolean;
      faveurs?: number;
      fleaux?: number;
    },
    reponse: (r: Reponse) => void,
  ) => void;
  /**
   * Attaque monstrueuse : D6 dans la table du monstre, jamais deux fois de suite la même.
   * `choix` (premier numéro d'une ligne de la table) : cette attaque-là, sans lancer de dé.
   */
  "jet:attaqueMonstre": (
    d: { pionId?: string | null; pnjId?: string | null; secret?: boolean; choix?: number | null },
    reponse: (r: Reponse) => void,
  ) => void;
  // --- Plusieurs personnages par joueur : le joueur pour les siens, le MJ pour tous
  /** Nouveau personnage (caché au départ) ; `joueurId` : le joueur, quand c'est le MJ qui crée. */
  "personnage:creer": (d: { nom: string; joueurId?: number }, reponse: (r: Reponse) => void) => void;
  /** Devient l'actif de son joueur, et se montre s'il était caché. */
  "personnage:jouer": (d: { id: number }, reponse: (r: Reponse) => void) => void;
  "personnage:montrer": (d: { id: number; visible: boolean }, reponse: (r: Reponse) => void) => void;
  "personnage:supprimer": (d: { id: number }, reponse: (r: Reponse) => void) => void;
  /** Autres parties où dupliquer ; `jetons` : liens de joueur que ce navigateur a déjà ouverts. */
  "personnage:destinations": (d: { jetons: string[] }, reponse: (liste: DestinationPersonnage[]) => void) => void;
  /** Copie indépendante dans une autre partie ; `vers` : la clé d'une destination. */
  "personnage:dupliquer": (d: { id: number; vers: string }, reponse: (r: Reponse) => void) => void;
  /** Le joueur choisit (ou change) son nom. */
  "joueur:choisirNom": (demande: { nom: string }, reponse: (r: Reponse) => void) => void;
}

/** Données jointes par l'interface à chaque connexion. */
export interface AuthClient {
  jeton?: string;
}

/** Message d'erreur renvoyé quand le lien n'est pas reconnu. */
export const ERREUR_LIEN_INCONNU = "lien-inconnu";
