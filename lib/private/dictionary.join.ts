// Join requests (issue 868) in English, Brazilian Portuguese and French: the `/join` replies in Discord, the
// leaders' channel note, Members → Requests on the desk, and Alliance settings → Discord → Member role. French
// puts a no-break space before : and ?.
export const joinEn = {
  // Discord: only the person who sent /join sees these.
  "join.discord.sent": "Sent to your officers.",
  "join.discord.empty": "Type your name or ID in the game after /join.",
  "join.discord.limited": "You sent several requests just now. Try again in an hour.",
  // The leaders' channel: only the typed name, never anything else about the person.
  "join.note.title": "Join request",
  "join.note.text":
    "Someone asked to join as “{typed}”. Answer it on the Officers’ Desk, Members → Requests: {link}",
  // Members → Requests.
  "join.view": "Requests",
  "join.badge": "{n} requests waiting",
  "desk.notFound.title": "This page is not on the desk",
  "desk.notFound.body": "The link may be mistyped or out of date.",
  "desk.notFound.home": "Back to Home",
  "join.lead":
    "People who typed /join in your Discord server. Approve gives them the member role, links their Discord to their player so their own page works at once, and posts the welcome if that post is on. Decline posts nothing. A request closes after 7 days.",
  "join.how":
    "To send one, a player types /join and their name or ID in the game in your Discord server.",
  "join.none": "No requests right now.",
  "join.asked": "{who} asks to join as “{typed}”",
  "join.when": "Sent {day}",
  "join.notInRoster": "Not in the roster yet. Approve once a daily update lists them, or decline.",
  "join.approveAs": "Approve as {player}",
  "join.decline": "Decline",
  "join.approved": "Approved. Their own page is open.",
  "join.declined": "Declined. Nothing was posted.",
  "join.given": "Member role given.",
  "join.giveFailed":
    "The member role was not given. In Alliance settings → Discord, tap Choose a role to check it. Give it by hand only if it is still the right role for members.",
  "join.noRole": "No member role is chosen in Alliance settings → Discord, so none was given.",
  "join.welcomed": "Welcome posted.",
  "join.welcomeFailed": "The welcome was not posted.",
  "join.gone": "This request changed since you opened the page. Look again.",
  "join.taken": "Another Discord account is already linked to this player.",
  "join.failed": "Could not save. Try again.",
  // Alliance settings → Discord → Member role.
  "join.role.head": "Member role",
  "join.role.lead":
    "When an officer approves a /join request, the bot gives this role. Discord lets the bot give only roles below its own, and only with the Manage Roles permission.",
  "join.role.reinstall":
    "Added the bot before this setting existed? Tap Add LAPTracker to Discord again so it can manage roles.",
  "join.role.set": "Set · @{name}",
  "join.role.unset": "Not set yet. Approved members get no role.",
  "join.role.choose": "Choose a role",
  "join.role.loading": "Asking Discord…",
  "join.role.pick": "Role",
  "join.role.save": "Check and save",
  "join.role.remove": "Remove",
  "join.role.cancel": "Cancel",
  "join.role.saved": "Member role saved.",
  "join.role.removed": "Member role removed.",
  "join.role.empty":
    "No role is below the bot’s role. In Discord: Server Settings → Roles, drag LAPTracker above the member role.",
  // Issue 976: each line says only what Discord's answer proves.
  "join.role.none": "LAPTracker found no role it can give.",
  "join.role.missing": "Is a role missing from the list?",
  "join.role.above":
    "LAPTracker can’t give roles at or above its own. If the member role is one of them, in Discord: Server Settings → Roles, drag LAPTracker just above the member role.",
  "join.role.powerful":
    "Not offered, because they carry a permission an ordinary member doesn’t need: {names}. If one of them is the member role, turn these off on it in Discord: Administrator, every permission that starts with Manage, Kick Members, Ban Members, Timeout Members, Mention @everyone, @here and All Roles, View Audit Log, View Server Insights, View Creator Monetization Analytics, Mute Members, Deafen Members, Move Members, Priority Speaker, Pin Messages and Bypass Slowmode.",
  "join.role.leadership": "Leadership roles are never offered: they open the Officers’ Desk.",
  "join.role.managed": "Roles that Discord, a bot or another app manages can’t be given.",
  "join.role.create":
    "In Discord, create a member role below LAPTracker, without admin or moderation permissions, then try again.",
  "join.role.notBelow":
    "LAPTracker can’t give this role any more: something changed in Discord or in your leadership roles. Choose a role again.",
  "join.role.noAccess":
    "Discord says LAPTracker has no access to your server, so the bot may not be in it. Tap Add LAPTracker to Discord in step 1, then try again.",
  "join.role.noManage":
    "LAPTracker is in your server but can’t manage roles. Tap Add LAPTracker to Discord in step 1 again and allow Manage Roles, then try again.",
  "join.role.timedOut":
    "LAPTracker is timed out in your server, so it can’t give roles. Remove its timeout in Discord, then try again.",
  "join.role.token": "Discord did not accept this site’s bot. Ask the site’s owner to check it.",
  "join.role.busy": "Discord is busy or has a problem. Try again in a few minutes.",
  "join.role.unexpected":
    "Discord answered, but LAPTracker could not use the answer. Try again. If it happens again, tell the site’s owner.",
  "join.role.failed": "This did not work. Try again.",
};

export const joinPt: typeof joinEn = {
  "join.discord.sent": "Enviado aos seus oficiais.",
  "join.discord.empty": "Digite seu nome ou ID no jogo depois de /join.",
  "join.discord.limited": "Você enviou vários pedidos agora há pouco. Tente de novo em uma hora.",
  "join.note.title": "Pedido para entrar",
  "join.note.text":
    "Alguém pediu para entrar como “{typed}”. Responda na Mesa dos oficiais, Membros → Pedidos: {link}",
  "join.view": "Pedidos",
  "join.badge": "{n} pedidos esperando",
  "desk.notFound.title": "Esta página não existe na mesa",
  "desk.notFound.body": "O link pode estar errado ou desatualizado.",
  "desk.notFound.home": "Voltar ao Início",
  "join.lead":
    "Pessoas que digitaram /join no servidor do Discord da aliança. Aprovar dá a elas o cargo de membro, liga o Discord delas ao jogador para que a própria página funcione na hora e posta as boas-vindas se esse post estiver ligado. Recusar não posta nada. Um pedido fecha depois de 7 dias.",
  "join.how":
    "Para enviar um, o jogador digita /join e o nome ou ID dele no jogo no servidor do Discord da aliança.",
  "join.none": "Nenhum pedido agora.",
  "join.asked": "{who} pede para entrar como “{typed}”",
  "join.when": "Enviado {day}",
  "join.notInRoster":
    "Ainda não está na lista. Aprove quando uma atualização diária mostrar o jogador, ou recuse.",
  "join.approveAs": "Aprovar como {player}",
  "join.decline": "Recusar",
  "join.approved": "Aprovado. A própria página dele está aberta.",
  "join.declined": "Recusado. Nada foi postado.",
  "join.given": "Cargo de membro dado.",
  "join.giveFailed":
    "O cargo de membro não foi dado. Em Configurações da aliança → Discord, toque em Escolher um cargo para verificar. Dê o cargo à mão só se ele ainda for o certo para os membros.",
  "join.noRole":
    "Nenhum cargo de membro foi escolhido em Configurações da aliança → Discord, então nenhum foi dado.",
  "join.welcomed": "Boas-vindas postadas.",
  "join.welcomeFailed": "As boas-vindas não foram postadas.",
  "join.gone": "Este pedido mudou desde que você abriu a página. Veja de novo.",
  "join.taken": "Outra conta do Discord já está ligada a este jogador.",
  "join.failed": "Não foi possível salvar. Tente de novo.",
  "join.role.head": "Cargo de membro",
  "join.role.lead":
    "Quando um oficial aprova um pedido /join, o bot dá este cargo. O Discord só deixa o bot dar cargos abaixo do dele, e só com a permissão Gerenciar cargos.",
  "join.role.reinstall":
    "Adicionou o bot antes desta opção existir? Toque em Adicionar o LAPTracker ao Discord de novo para que ele possa gerenciar cargos.",
  "join.role.set": "Definido · @{name}",
  "join.role.unset": "Ainda não definido. Membros aprovados não ganham cargo.",
  "join.role.choose": "Escolher um cargo",
  "join.role.loading": "Perguntando ao Discord…",
  "join.role.pick": "Cargo",
  "join.role.save": "Verificar e salvar",
  "join.role.remove": "Remover",
  "join.role.cancel": "Cancelar",
  "join.role.saved": "Cargo de membro salvo.",
  "join.role.removed": "Cargo de membro removido.",
  "join.role.empty":
    "Nenhum cargo está abaixo do cargo do bot. No Discord: Configurações do servidor → Cargos, arraste o LAPTracker para cima do cargo de membro.",
  // Issue 976: not yet checked by a fluent speaker.
  "join.role.none": "O LAPTracker não encontrou nenhum cargo que possa dar.",
  "join.role.missing": "Falta um cargo na lista?",
  "join.role.above":
    "O LAPTracker não pode dar cargos no nível do dele ou acima. Se o cargo de membro for um deles, no Discord: Configurações do servidor → Cargos, arraste o LAPTracker para logo acima do cargo de membro.",
  "join.role.powerful":
    "Fora da lista, porque têm uma permissão de que um membro comum não precisa: {names}. Se um deles for o cargo de membro, desligue nele no Discord: Administrador, toda permissão que começa com Gerenciar, Expulsar membros, Banir membros, Castigar membros, Mencionar @everyone, @here e todos os cargos, Ver registro de auditoria, Ver análises do servidor, Ver análises de monetização do criador, Silenciar membros, Ensurdecer membros, Mover membros, Voz prioritária, Fixar mensagens e Ignorar o modo lento.",
  "join.role.leadership":
    "Cargos da liderança nunca entram na lista: eles abrem a Mesa dos oficiais.",
  "join.role.managed":
    "Cargos gerenciados pelo Discord, por um bot ou por outro app não podem ser dados.",
  "join.role.create":
    "No Discord, crie um cargo de membro abaixo do LAPTracker, sem permissões de administração ou moderação, e tente de novo.",
  "join.role.notBelow":
    "O LAPTracker não pode mais dar este cargo: algo mudou no Discord ou nos cargos da liderança. Escolha um cargo de novo.",
  "join.role.noAccess":
    "O Discord diz que o LAPTracker não tem acesso ao seu servidor, então o bot pode não estar nele. Toque em Adicionar o LAPTracker ao Discord, no passo 1, e tente de novo.",
  "join.role.noManage":
    "O LAPTracker está no seu servidor, mas não pode gerenciar cargos. Toque de novo em Adicionar o LAPTracker ao Discord, no passo 1, permita Gerenciar cargos e tente de novo.",
  "join.role.timedOut":
    "O LAPTracker está de castigo no seu servidor e não pode dar cargos. Tire o castigo dele no Discord e tente de novo.",
  "join.role.token":
    "O Discord não aceitou o bot deste site. Peça ao dono do site para verificar o bot.",
  "join.role.busy": "O Discord está ocupado ou com problema. Tente de novo em alguns minutos.",
  "join.role.unexpected":
    "O Discord respondeu, mas o LAPTracker não conseguiu usar a resposta. Tente de novo. Se acontecer outra vez, avise o dono do site.",
  "join.role.failed": "Não deu certo. Tente de novo.",
};

export const joinFr: typeof joinEn = {
  "join.discord.sent": "Envoyé à vos officiers.",
  "join.discord.empty": "Tapez votre nom ou ID en jeu après /join.",
  "join.discord.limited":
    "Vous avez envoyé plusieurs demandes à l’instant. Réessayez dans une heure.",
  "join.note.title": "Demande pour rejoindre",
  "join.note.text":
    "Quelqu’un demande à rejoindre sous le nom « {typed} ». Répondez sur le Bureau des officiers, Membres → Demandes : {link}",
  "join.view": "Demandes",
  "join.badge": "{n} demandes en attente",
  "desk.notFound.title": "Cette page n’est pas sur le bureau",
  "desk.notFound.body": "Le lien est peut-être erroné ou périmé.",
  "desk.notFound.home": "Retour à l’Accueil",
  "join.lead":
    "Les personnes qui ont tapé /join sur le serveur Discord de l’alliance. Accepter leur donne le rôle de membre, relie leur Discord à leur joueur pour que leur propre page marche tout de suite, et publie la bienvenue si cette publication est activée. Refuser ne publie rien. Une demande se ferme après 7 jours.",
  "join.how":
    "Pour en envoyer une, le joueur tape /join et son nom ou ID en jeu sur le serveur Discord de l’alliance.",
  "join.none": "Aucune demande pour l’instant.",
  "join.asked": "{who} demande à rejoindre sous le nom « {typed} »",
  "join.when": "Envoyée {day}",
  "join.notInRoster":
    "Pas encore dans la liste. Acceptez quand une mise à jour quotidienne l’affiche, ou refusez.",
  "join.approveAs": "Accepter comme {player}",
  "join.decline": "Refuser",
  "join.approved": "Acceptée. Sa propre page est ouverte.",
  "join.declined": "Refusée. Rien n’a été publié.",
  "join.given": "Rôle de membre donné.",
  "join.giveFailed":
    "Le rôle de membre n’a pas été donné. Dans Réglages de l’alliance → Discord, touchez Choisir un rôle pour le vérifier. Donnez-le à la main seulement s’il convient toujours aux membres.",
  "join.noRole":
    "Aucun rôle de membre n’est choisi dans Réglages de l’alliance → Discord, donc aucun n’a été donné.",
  "join.welcomed": "Bienvenue publiée.",
  "join.welcomeFailed": "La bienvenue n’a pas été publiée.",
  "join.gone": "Cette demande a changé depuis l’ouverture de la page. Regardez à nouveau.",
  "join.taken": "Un autre compte Discord est déjà relié à ce joueur.",
  "join.failed": "Impossible d’enregistrer. Réessayez.",
  "join.role.head": "Rôle de membre",
  "join.role.lead":
    "Quand un officier accepte une demande /join, le bot donne ce rôle. Discord ne laisse le bot donner que des rôles sous le sien, et seulement avec la permission Gérer les rôles.",
  "join.role.reinstall":
    "Vous avez ajouté le bot avant ce réglage ? Touchez à nouveau Ajouter LAPTracker à Discord pour qu’il puisse gérer les rôles.",
  "join.role.set": "Choisi · @{name}",
  "join.role.unset": "Pas encore choisi. Les membres acceptés ne reçoivent aucun rôle.",
  "join.role.choose": "Choisir un rôle",
  "join.role.loading": "Question à Discord…",
  "join.role.pick": "Rôle",
  "join.role.save": "Vérifier et enregistrer",
  "join.role.remove": "Retirer",
  "join.role.cancel": "Annuler",
  "join.role.saved": "Rôle de membre enregistré.",
  "join.role.removed": "Rôle de membre retiré.",
  "join.role.empty":
    "Aucun rôle n’est sous le rôle du bot. Sur Discord : Paramètres du serveur → Rôles, glissez LAPTracker au-dessus du rôle de membre.",
  // Issue 976: not yet checked by a fluent speaker.
  "join.role.none": "LAPTracker n’a trouvé aucun rôle qu’il peut donner.",
  "join.role.missing": "Un rôle manque dans la liste ?",
  "join.role.above":
    "LAPTracker ne peut pas donner un rôle au niveau du sien ou au-dessus. Si c’est le cas du rôle de membre, sur Discord : Paramètres du serveur → Rôles, glissez LAPTracker juste au-dessus du rôle de membre.",
  "join.role.powerful":
    "Absents de la liste, car ils ont une permission dont un membre ordinaire n’a pas besoin : {names}. Si l’un d’eux est le rôle de membre, désactivez sur Discord pour ce rôle : Administrateur, toute permission qui commence par Gérer, Expulser des membres, Bannir des membres, Exclure temporairement des membres, Mentionner @everyone, @here et tous les rôles, Voir les logs du serveur, Voir les analyses du serveur, Voir les analyses de monétisation du créateur, Rendre les membres muets, Mettre en sourdine des membres, Déplacer des membres, Voix prioritaire, Épingler des messages et Contourner le mode lent.",
  "join.role.leadership":
    "Les rôles de la direction ne sont jamais proposés : ils ouvrent le Bureau des officiers.",
  "join.role.managed":
    "Les rôles gérés par Discord, un bot ou une autre application ne peuvent pas être donnés.",
  "join.role.create":
    "Sur Discord, créez un rôle de membre sous LAPTracker, sans permission d’administration ou de modération, puis réessayez.",
  "join.role.notBelow":
    "LAPTracker ne peut plus donner ce rôle : quelque chose a changé sur Discord ou dans les rôles de la direction. Choisissez à nouveau un rôle.",
  "join.role.noAccess":
    "Discord indique que LAPTracker n’a pas accès à votre serveur : le bot n’y est peut-être pas. Touchez Ajouter LAPTracker à Discord, à l’étape 1, puis réessayez.",
  "join.role.noManage":
    "LAPTracker est sur votre serveur, mais ne peut pas gérer les rôles. Touchez à nouveau Ajouter LAPTracker à Discord, à l’étape 1, autorisez Gérer les rôles, puis réessayez.",
  "join.role.timedOut":
    "LAPTracker est exclu temporairement sur votre serveur et ne peut pas donner de rôle. Retirez cette exclusion sur Discord, puis réessayez.",
  "join.role.token":
    "Discord n’a pas accepté le bot de ce site. Demandez au propriétaire du site de le vérifier.",
  "join.role.busy": "Discord est occupé ou a un problème. Réessayez dans quelques minutes.",
  "join.role.unexpected":
    "Discord a répondu, mais LAPTracker n’a pas pu utiliser la réponse. Réessayez. Si cela se reproduit, prévenez le propriétaire du site.",
  "join.role.failed": "Cela n’a pas marché. Réessayez.",
};
