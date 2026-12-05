// The workspace dictionary in French (D71), split from dictionary.ts for its size; the keys follow `en`.
// French puts a no-break space before : ? and !, and inside « ».
import type { WorkspaceDictionary } from "./dictionary";
import { activityFr } from "./dictionary.activity";
import { boardFr } from "./dictionary.board";
import { calendarFr } from "./dictionary.calendar.fr";
import { dataFr } from "./dictionary.data";
import { featuresFr } from "./dictionary.features";
import { feedbackFr } from "./dictionary.feedback";
import { followUpFr } from "./dictionary.followup";
import { followUpHelpFr } from "./dictionary.followup-help";
import { garrisonFr } from "./dictionary.garrison";
import { importFr } from "./dictionary.import";
import { insightsFr } from "./dictionary.insights";
import { kvkPlanFr } from "./dictionary.kvk-plan";
import { lifecycleFr } from "./dictionary.lifecycle";
import { mapPlanFr } from "./dictionary.map-plan";
import { membersFr } from "./dictionary.members.fr";
import { noticesFr } from "./dictionary.notices";
import { recruitFr } from "./dictionary.recruit";
import { rollFr } from "./dictionary.rollcall.fr";
import { seatFr } from "./dictionary.seat";
import { settingsFr } from "./dictionary.settings";
import { shareFr } from "./dictionary.share";
import { shotsFr } from "./dictionary.shots.fr";
import { squadsFr } from "./dictionary.squads";
import { theftsFr } from "./dictionary.thefts";
import { translateFr } from "./dictionary.translate";
import { warRoomFr } from "./dictionary.war-room";

export const fr: WorkspaceDictionary = {
  ...calendarFr,
  ...membersFr,
  ...rollFr,
  "app.name": "Bureau des officiers",
  "tab.aria": "Sections",
  "tab.home": "Accueil",
  "tab.members": "Membres",
  "desk.more": "Plus",
  "tab.mark": "Appel",
  "tab.days": "Agenda",
  "tab.soon": "Bientôt",
  "lang.aria": "Langue",
  "signin.title": "Connexion",
  "signin.lead":
    "Connectez-vous avec le compte Discord que vous utilisez sur le serveur de l’alliance. Les membres voient le plan de la semaine, les annonces et Pour commencer ; les officiers ont aussi le Bureau des officiers.",
  "signin.button": "Se connecter avec Discord",
  "signin.note": "Discord ne partage que votre nom et vos rôles sur ce serveur. Rien n’est publié.",
  "signin.e.denied": "Discord n’a pas confirmé la connexion. Réessayez.",
  "signin.e.discord": "Discord n’a pas répondu. Réessayez dans une minute.",
  "signin.e.not_configured":
    "La connexion n’est pas encore configurée. Le propriétaire du site doit d’abord la terminer.",
  "signin.e.browser":
    "Votre connexion est revenue dans un autre navigateur, elle n’a donc pas abouti. Appuyez sur « Se connecter avec Discord » pour recommencer ici.",
  "noaccess.title": "Pas d’accès",
  "noaccess.not_member":
    "Ce compte Discord n’est pas sur le serveur Discord de l’alliance. Rejoignez le serveur, ou connectez-vous avec le compte que vous y utilisez.",
  "noaccess.no_role":
    "Ce compte Discord n’a pas encore le rôle de membre de l’alliance. Quand un officier vous l’aura donné, reconnectez-vous.",
  "noaccess.board_closed":
    "Le tableau des membres n’est pas encore ouvert. Vos officiers le diront sur Discord quand il le sera.",
  "noaccess.allowlist_expired":
    "Votre accès était limité dans le temps, et ce temps est écoulé. Demandez au propriétaire du site de le prolonger.",
  "noaccess.blocked":
    "Ce compte Discord n’a plus accès aux pages de l’alliance ici : le tableau des membres et le Bureau des officiers. Demandez à un R5 si c’est une erreur.",
  "noaccess.retry": "Se reconnecter",
  "noaccess.public": "Aller au Registre des événements public",
  "shell.signedIn": "Connecté en tant que {name}",
  "shell.signOut": "Se déconnecter",
  "shell.signOutAsk": "Se déconnecter ? Le texte non enregistré sur cette page sera perdu.",
  "shell.stay": "Rester connecté",
  "signedOut.text": "Vous avez été déconnecté. Votre texte est toujours là.",
  "signedOut.link": "Se reconnecter (ouvre un nouvel onglet), puis réessayer ici.",
  "home.title": "Accueil",
  "home.next.head": "Aujourd’hui et demain",
  "home.today": "Aujourd’hui",
  "home.tomorrow": "Demain",
  "home.next.none": "Rien à l’agenda aujourd’hui ni demain.",
  "home.calendar": "Ouvrir l’agenda",
  "home.members.head": "Membres cette semaine",
  "home.notYet":
    "Rien pour l’instant. Les remerciements et les membres à contacter apparaissent après la première mise à jour quotidienne.",
  "home.open": "Ouvrir Membres",
  "home.whatsNew": "Nouveau : {title}",
  "whatsnew.title": "Nouveautés",
  "whatsnew.lead":
    "Ce qui a changé sur le Bureau ces derniers temps, du plus récent au plus ancien. Seulement ce que votre alliance a.",
  "whatsnew.none": "Rien de nouveau pour l’instant.",
  "whatsnew.back": "Accueil",
  "shell.help": "Comment ça marche",
  "signin.howto": "Comment l’avoir sur votre téléphone",
  "members.none":
    "Pas encore de données. Les membres apparaissent après la première mise à jour quotidienne, juste avant le changement de jour du serveur.",
  "thanks.head": "Les meilleurs de la semaine",
  "thanks.intro": "Remerciez-les dans le jeu.",
  "thanks.donors": "Plus gros donateurs",
  "members.search.ph": "Nom (sans les émojis)",
  "members.search.aria": "Chercher un membre",
  "members.filter.aria": "Filtre",
  "members.filter.r4": "R4 et R5",
  "members.count": "{n} sur {total} membres",
  "members.empty": "Personne ne correspond à ces filtres.",
  "members.copy": "Copier pour un tableur",
  "members.copied": "Copié",
  "members.copyFailed": "Impossible de copier. Réessayez.",
  "members.new": "Nouveau",
  "members.firstSeen": "vu pour la première fois le {date}",
  "members.meta.level": "Sanctuary {n}",
  "members.meta.might": "Might {v}",
  "members.don.none": "pas de données",
  "members.don.nothing": "rien",
  "members.nodata": "Pas de données : {list}",
  "nodata.might": "might",
  "nodata.sanctuary": "Sanctuary",
  "members.noQuests": "Pas de quêtes du jour le {day}",
  "members.noDonations": "Pas de dons le {day}",
  "members.noQuestsOrDonations": "Ni quêtes ni dons le {day}",
  "status.fine": "Bien",
  "status.checkin": "À contacter",
  "reason.kvk": "aucun kill gagné en Kingdom War (KvK) le {date}",
  "sheet.name": "Nom",
  "sheet.rank": "Rang",
  "sheet.might": "Might",
  "sheet.sanctuary": "Sanctuary",
  "sheet.total": "Total de la semaine",
  "sheet.activity": "Points de quêtes du jour",
  "sheet.honor": "Pièces d’Aide d’alliance aujourd’hui (max 1 000)",
  "sheet.joined": "Arrivée",
  "sheet.seen": "Vu depuis",
  "sheet.status": "Situation",
  "sheet.map": "Position sur la carte",
  "sheet.mapValue": "X {x} · Y {y}",
  "day.mon": "lun",
  "day.tue": "mar",
  "day.wed": "mer",
  "day.thu": "jeu",
  "day.fri": "ven",
  "day.sat": "sam",
  "day.sun": "dim",
  "intro.step": "{n} sur {total}",
  "intro.skip": "Passer",
  "intro.next": "Suivant",
  "intro.back": "Retour",
  "intro.done": "Commencer",
  "intro.1.title": "Bienvenue au Bureau des officiers",
  "intro.2.title": "D’où viennent les chiffres",
  "intro.2.body": "Une petite étiquette à côté d’un chiffre dit d’où il vient :",
  "src.game": "du jeu",
  "src.photo": "d’une capture",
  "src.officer": "saisi par un officier",
  "howto.title": "Comment ouvrir le Bureau des officiers",
  "howto.lead": "Pour les R4 et R5 de l’alliance. Épinglez cette page sur votre Discord.",
  "howto.after":
    "Ensuite, ouvrez-le depuis l’icône, comme une appli. Vous restez connecté une journée. Après, Discord vérifie de nouveau votre rôle.",
  "howto.tools": "Autres outils de la communauté",
  "howto.tools.body":
    "Plusieurs sites de la communauté couvrent des données de jeu que le tracker choisit de ne pas construire : bases de données de héros, de bâtiments et de recherches, calculateurs, constructeurs d’équipe et codes cadeaux. Ils ne sont pas affiliés à LAPTracker, et cette liste n’est ni un classement ni une recommandation. Ajouté le 2026-11-28.",
  "howto.open": "Ouvrir le Bureau des officiers",
  "time.server": "{time} ST",
  "asOf.at": "Données de {time}",
  "asOf.span": "Données du suivi : de {from} à {to}",
  "lateStart.line":
    "La KvK a commencé à {start} ; les données du début datent de {time}, {minutes} min plus tard. Les Kills d’avant ne sont pas comptés.",
  "tab.review": "À suivre",
  "members.lead": "Mis à jour une fois par jour, juste avant le changement de jour du serveur.",
  "members.week": "Semaine : {from} – {to}",
  "members.more": "Ce que veulent dire les étiquettes",
  "members.checkinHelp":
    "« À contacter » : demandez comment va la personne. Vous décidez quoi faire.",
  "members.nodataHelp":
    "Pas encore de données. Les données manquantes ne comptent jamais contre personne.",
  "nodata.mark": "Pas de données",
  // A long list's fold (#975): every row's count, then its open state.
  "fold.showAll": "Tout afficher ({n})",
  "fold.showLess": "Réduire",
  "members.checkinCount.one": "{n} membre à contacter ou à aider",
  "members.checkinCount.other": "{n} membres à contacter ou à aider",
  "members.checkinNone": "Tout le monde a l’air bien cette semaine.",
  "reason.might.one": "might inchangé depuis {n} jour",
  "reason.might.other": "might inchangé depuis {n} jours",
  "reason.seen": "pas vu en jeu depuis le {date}",
  "reason.idle.one": "ni dons ni activité depuis {n} jour",
  "reason.idle.other": "ni dons ni activité depuis {n} jours",
  "nodata.donations.one": "dons sur {n} jour",
  "nodata.donations.other": "dons sur {n} jours",
  "howto.address": "1. Ouvrez cette adresse",
  "howto.where": "Ouvrez-la dans Safari ou Chrome, pas dans Discord.",
  "howto.copy": "Copier l’adresse",
  "howto.copied": "Copié",
  "howto.copyFailed": "Impossible de copier. Réessayez.",
  "howto.signin": "2. Connectez-vous avec Discord",
  "howto.home": "3. Ajoutez-la à l’écran d’accueil",
  "howto.iphone": "Sur iPhone",
  "howto.android": "Sur Android",
  "intro.1.body":
    "Qui est dans l’alliance, avec le Might, les dons et l’activité de chaque membre, tirés du jeu. Utilisez-le à la place des tableurs.",
  "intro.1.settings": "Touchez Compte (la personne en haut) pour vos réglages.",
  "intro.only": "R4 · R5 uniquement",
  "intro.2.more":
    "Un cercle en pointillés veut dire pas encore de données. Les données manquantes ne comptent jamais contre personne.",
  "intro.desk.title": "Agenda, captures et Discord",
  "intro.desk.calendar":
    "Agenda : ce qui est prévu, à l’heure du serveur (ST) et à votre heure. Annonces et Vols sont des onglets de l’agenda.",
  "intro.desk.shots":
    "Accueil : Envoyer des captures d’un classement ou d’un rapport du jeu. Vérifiez chacune, puis enregistrez-la.",
  "intro.desk.discord":
    "Dans Discord, sur un message avec des captures : Applications → Send to LAPTracker. Elles attendent dans l’accueil.",
  "intro.3.title": "Chaque semaine",
  "intro.3.body":
    "Ouvrez Membres et commencez par le haut : remerciez ceux qui en ont fait le plus cette semaine.",
  "intro.3.more":
    "Regardez ensuite qui est marqué « À contacter ». La raison est sous le nom. Un court message dans le jeu suffit souvent.",
  "intro.3.note": "Le bureau n’envoie jamais de message. Vous décidez à qui parler.",
  "intro.3.last": "Pour changer la langue, ouvrez Compte en haut. Le ? fait revenir ces cartes.",
  "intro.replay": "Revoir les conseils",
  "intro.close": "Fermer",
  "sheet.close": "Fermer",
  "sheet.cancel": "Annuler",
  "sheet.ask": "Abandonner vos modifications ?",
  "sheet.keep": "Continuer à modifier",
  "sheet.discard": "Abandonner",
  "howto.signin.body":
    "Touchez « Se connecter avec Discord ». Discord demande si LAPTracker (ce bureau) peut voir votre nom et vos rôles sur le serveur de l’alliance : touchez Autoriser.",
  "howto.help": "Vous n’arrivez pas à entrer ? Demandez à un R5 sur Discord.",
  "howto.iphone.body":
    "Dans Safari, touchez l’icône de partage (un carré avec une flèche vers le haut). Dans la liste, touchez l’élément avec un + dans un carré, puis confirmez.",
  "howto.android.body":
    "Dans Chrome, touchez ⋮ en haut à droite. Dans le menu, touchez l’élément qui ajoute la page à l’écran d’accueil (un téléphone avec une flèche), puis confirmez.",
  "howto.share":
    "Partager des captures : sur Android, ajoutez le bureau à l’écran d’accueil depuis une page du bureau (cette adresse, pas le site public), pour que l’icône s’appelle « Bureau des officiers ». Ouvrez ensuite une capture dans la galerie, touchez Partager et choisissez « Bureau des officiers ». Le bureau s’ouvre sur les brouillons à vérifier. Un partage contient environ 4 Mo au total, 2 ou 3 captures ; pour plus, utilisez Envoyer des captures dans le bureau. Si le bureau n’apparaît pas dans la liste Partager, retirez son icône et ajoutez-la à nouveau depuis ici. Sur iPhone, le partage vers le bureau n’est pas possible : utilisez Envoyer des captures dans le bureau ou la commande Discord « Send to LAPTracker ».",
  "status.break": "En pause",
  "status.breakUntil": "En pause jusqu’au {date}",
  "status.help": "Besoin d’aide",
  "members.early":
    "Liste du {when} · dons et activité arrivent avec la première mise à jour quotidienne, après {time} ST.",
  "members.import": "Importer les anciens tableurs",
  "src.message": "d’un message",
  "src.sheet": "du tableur",
  "facts.head": "Infos du membre",
  "facts.squadMight": "Might de l’escouade principale",
  "facts.adTech": "AD Tech",
  "facts.troopTier": "Troupes",
  "facts.timeZone": "Fuseau horaire",
  "facts.languages": "Langues",
  "facts.status": "Statut",
  "facts.away": "Absence",
  "facts.notes": "Notes",
  "facts.until": "jusqu’au {date}",
  "facts.awayRange": "{from} – {to}",
  "facts.awayOrder": "Le premier jour doit être le même que le dernier ou avant.",
  "facts.edit": "Modifier les infos",
  "facts.paste": "Coller ce qu’on vous a dit",
  "facts.title": "Infos : {name}",
  "facts.save": "Enregistrer",
  "facts.failed": "Impossible d’enregistrer. Réessayez.",
  "facts.computed": "Automatique (actuellement : {status})",
  "facts.awayText": "Ce qui a été dit",
  "facts.awayFrom": "Premier jour d’absence",
  "facts.awayDay": "Dernier jour d’absence",
  "facts.adHint": "De 0 à 100",
  "facts.mightHint": "12,3 ou 12 300 000",
  "facts.theirs": "Garder {theirs}",
  "facts.mine": "Utiliser {mine}",
  "paste.help":
    "Collez la conversation ici, puis touchez Remplir les champs. Rien n’est enregistré avant que vous touchiez Enregistrer.",
  "paste.read": "Remplir les champs",
  "paste.nothing": "Rien trouvé. Saisissez les valeurs ci-dessous.",
  "paste.zones": "Autres possibilités",
  "tz.choose": "Choisir",
  "tz.search": "Ville, pays, PST, ST +3…",
  "tz.searchAria": "Chercher un fuseau horaire",
  "tz.theirTime": "Son heure actuelle",
  "tz.st": "ST est l’heure du serveur ({offset}).",
  "tz.more": "{n} de plus : continuez à taper.",
  "tz.none": "Aucun fuseau horaire ne correspond.",
  "tz.now": "maintenant {time}",
  "facts.conflictBar":
    "Un autre officier a modifié {field} pendant que vous modifiiez. Répondez sous {field}, puis enregistrez.",
  "facts.conflictField": "Un autre officier a enregistré {theirs}. Vous avez saisi {mine}.",
  "facts.mergedLine": "Combiné avec la modification d’un autre officier : {fields}.",
  "src.unsaved": "de ce message · non enregistré",
  "paste.found.one": "{n} valeur trouvée. Vérifiez-la, puis enregistrez.",
  "paste.found.other": "{n} valeurs trouvées. Vérifiez-les, puis enregistrez.",
  "account.title": "Compte",
  "profile.title": "Vos réglages",
  "profile.name": "Votre nom",
  "profile.nameHelp": "Affiché dans Compte, en haut du bureau (32 caractères au plus).",
  "profile.save": "Enregistrer",
  "profile.saved": "Enregistré.",
  "profile.invalid": "Écrivez de 1 à 32 caractères.",
  "profile.failed": "Impossible d’enregistrer. Réessayez.",
  "profile.loadFailed": "Impossible de charger. Fermez et réessayez.",
  "profile.me": "C’est moi",
  "profile.me.lead": "Facultatif : dites au bureau quel joueur de l’alliance vous êtes.",
  "profile.me.loading": "Recherche de votre nom dans l’alliance…",
  "profile.me.linked": "Dans le jeu, vous êtes {name}.",
  "profile.me.pending":
    "En attente qu’un autre officier confirme que vous êtes {name}, le R5 de l’alliance. Il apparaît sur l’Accueil, sous À vérifier. Sans autre officier, demandez au propriétaire du site.",
  "profile.me.gone": "Votre joueur n’est plus dans l’alliance.",
  "profile.me.unlink": "Ce n’est pas moi",
  "profile.me.undo": "Vous pourrez retirer ce lien à tout moment.",
  "profile.me.ask": "Est-ce vous ?",
  "profile.me.confirm": "C’est moi",
  "profile.me.none": "Aucun joueur n’a un nom proche du vôtre. Cherchez votre nom ci-dessous.",
  "profile.me.find": "Chercher dans l’alliance",
  "profile.me.noResult": "Personne dans l’alliance n’a un nom comme celui-ci.",
  "profile.theme": "Thème",
  "profile.theme.light": "Clair",
  "profile.theme.dark": "Sombre",
  "profile.theme.system": "Comme l’appareil",
  ...noticesFr,
  ...importFr,
  ...lifecycleFr,
  ...theftsFr,
  ...shotsFr,
  ...translateFr,
  ...boardFr,
  ...followUpFr,
  ...followUpHelpFr,
  ...insightsFr,
  ...activityFr,
  ...shareFr,
  ...squadsFr,
  ...garrisonFr,
  ...kvkPlanFr,
  ...mapPlanFr,
  ...settingsFr,
  ...dataFr,
  ...featuresFr,
  ...feedbackFr,
  ...recruitFr,
  // D177: the alliance link and the how-to's Discord and link sections.
  "alink.head": "Lien de l’alliance",
  "alink.lead":
    "Un lien pour les membres sans Discord. Il ouvre une page en lecture seule avec les événements de cette semaine et les annonces marquées pour les membres, sans connexion. Collez-le dans le chat de l’alliance dans le jeu.",
  "alink.never":
    "Il n’affiche jamais la carte, la position de quelqu’un, les chiffres personnels ni la page personnelle d’un membre.",
  "alink.on": "Un lien fonctionne actuellement",
  "alink.off": "Aucun lien ne fonctionne actuellement",
  "alink.changed": "Dernière modification : {when}",
  "alink.make": "Créer un lien",
  "alink.replace": "Créer un nouveau lien",
  "alink.turnOff": "Désactiver",
  "alink.new": "Votre nouveau lien",
  "alink.once":
    "Copiez-le maintenant : il n’est affiché qu’une seule fois. Pour obtenir de nouveau un lien, créez-en un nouveau.",
  "alink.copy": "Copier le lien",
  "alink.ask.replace": "Créer un nouveau lien ?",
  "alink.ask.off": "Désactiver le lien de l’alliance ?",
  "alink.ask.stops": "Le lien des membres cesse de fonctionner tout de suite.",
  "alink.keep": "Garder le lien",
  "alink.failed": "Impossible de modifier le lien. Réessayez.",
  "alink.rateLimited": "Trop de modifications. Réessayez dans 15 minutes.",
  "alink.page.lead": "Lecture seule. Vos officiers gardent cette page.",
  "howto.discord": "Créer un serveur Discord pour votre alliance en 5 minutes",
  "howto.discord.1":
    "1. Dans Discord, touchez + (Ajouter un serveur), puis Créer le mien. Donnez-lui le nom de l’alliance.",
  "howto.discord.2":
    "2. Dans Paramètres du serveur → Rôles, créez deux rôles : un pour les R4 et R5, un pour les membres.",
  "howto.discord.3":
    "3. Créez un salon des annonces où seuls les officiers peuvent écrire, et un salon de discussion pour tout le monde.",
  "howto.discord.4":
    "4. Touchez Inviter des personnes, réglez l’invitation pour qu’elle n’expire jamais, et collez-la dans le chat de l’alliance dans le jeu.",
  "howto.discord.5":
    "5. Donnez à chaque membre qui arrive le rôle que votre bureau utilise pour les membres. Avec ce rôle, il se connecte au tableau des membres ici.",
  "howto.link": "Le lien de l’alliance, pour les membres sans Discord",
  "howto.link.body":
    "Dans Réglages de l’alliance → Lien de l’alliance, touchez Créer un lien, copiez-le et collez-le dans le chat de l’alliance dans le jeu. Il ouvre les événements de cette semaine et les annonces marquées pour les membres, en lecture seule, sans connexion.",
  "howto.link.never":
    "Il n’affiche jamais la carte, la position de quelqu’un, les chiffres personnels ni la page personnelle d’un membre. Ceux-ci restent derrière la connexion Discord.",
  "howto.link.when":
    "Utilisez-le pour les membres qui ne peuvent pas utiliser Discord. Si le lien atteint quelqu’un hors de l’alliance, ou si un membre part en mauvais termes, créez un nouveau lien : l’ancien cesse aussitôt.",
  "howto.link.open": "Ouvrir les Réglages de l’alliance",
  ...seatFr,
  ...warRoomFr,
};
