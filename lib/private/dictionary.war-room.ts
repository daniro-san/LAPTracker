// The war room's words (issue 1029, D187) in English, Brazilian Portuguese, French and Russian: one module the
// four workspace dictionaries spread. Alliances are named by their tag; nothing names a member. "Remove" is a
// vote of the alliances, never one alliance's act (D187: no creator powers). French puts a space before : ; ? !.
export const warRoomEn = {
  "warRoom.title": "War room",
  "warRoom.lead":
    "Plan with allied alliances in one room. Alliances in a room see each other’s tag, never a member’s name or base. Any alliance in the room can invite, and none has more say than another.",
  "warRoom.open": "War room: plan with allied alliances",
  "warRoom.back": "War room",
  "warRoom.none": "Your alliance is in no war room yet.",
  "warRoom.rooms.head": "Your rooms",
  "warRoom.room.with": "War room with {tags}",
  "warRoom.room.alone": "War room, only your alliance so far",
  "warRoom.room.waiting.one": "{n} invite waiting",
  "warRoom.room.waiting.other": "{n} invites waiting",
  "warRoom.room.open": "Open the room",
  "warRoom.invites.head": "Invites to your alliance",
  "warRoom.invite.from": "{by} invites your alliance to a war room.",
  "warRoom.invite.in": "In the room: {tags}",
  "warRoom.invite.note":
    "If you accept, every alliance in the room sees your alliance’s tag, its area on the room’s map (one centre of your members’ last known places, never one member’s place or name) and the plans you add. You can leave at any time.",
  "warRoom.accept": "Accept",
  "warRoom.decline": "Decline",
  "warRoom.start.head": "Start a war room",
  "warRoom.start.pick": "Alliance to invite",
  "warRoom.start.choose": "Choose an alliance",
  "warRoom.start.hint":
    "Only alliances read every day can be invited. They join once their officers accept on their own desk.",
  "warRoom.start.go": "Start the room",
  "warRoom.start.none": "No other alliance is read every day yet, so there is nobody to invite.",
  "warRoom.members.head": "Alliances in the room",
  "warRoom.you": "your alliance",
  "warRoom.pending.head": "Invited, not in yet",
  "warRoom.pending.by": "invited by {by}",
  "warRoom.pending.none": "No invites waiting.",
  "warRoom.invite.head": "Invite an alliance",
  "warRoom.invite.go": "Invite",
  "warRoom.invite.room": "Places left: {n} of {cap}, invites included.",
  "warRoom.invite.full": "The room is full: {cap} alliances, invites included.",
  "warRoom.vote.head": "Remove an alliance",
  "warRoom.vote.rule":
    "An alliance is removed when more than half of the other alliances in the room vote for it within 7 days. Invited alliances don’t vote.",
  "warRoom.vote.two": "With two alliances in the room, nobody can be removed. Either can leave.",
  "warRoom.vote.go": "Vote to remove {tag}",
  "warRoom.vote.count": "Votes to remove {tag}: {n} of {needed}, open until {when} ST",
  "warRoom.vote.mine": "Your alliance voted.",
  "warRoom.vote.removed": "Removed. The room no longer shows that alliance.",
  "warRoom.leave.head": "Leave the room",
  "warRoom.leave.note":
    "Your alliance leaves at once, and the others no longer see it here. When the last alliance leaves, the room is deleted.",
  "warRoom.leave.go": "Leave the room",
  "warRoom.kept": "A room is deleted 30 days after an alliance last joined or left it.",
  "warRoom.failed": "That didn’t go through. Try again.",
  "warRoom.taken": "That alliance is already invited or in the room.",
  "warRoom.gone": "This room or invite is no longer there. Reload the page.",
  "warRoom.board":
    "Your alliance is in the war room with {tags}. Other alliances see our area, never your base. Ask your officers.",
  "warRoom.invite.also": "Also invited: {tags}",
  "warRoom.decline.ask": "Decline this invite? To join later, your alliance needs a new invite.",
  "warRoom.leave.ask": "Leave this room? To come back, your alliance needs a new invite.",
  "warRoom.vote.ask": "Vote to remove {tag}? A vote can’t be taken back.",
  "warRoom.vote.onYou": "Votes to remove your alliance: {n} of {needed}, open until {when} ST",
  "warRoom.notNow": "Not now",
} as const;

type WarRoomKey = keyof typeof warRoomEn;
export type WarRoomWords = Record<WarRoomKey, string>;

export const warRoomPt: WarRoomWords = {
  "warRoom.title": "Sala de guerra",
  "warRoom.lead":
    "Planeje com alianças aliadas numa mesma sala. Alianças numa sala veem a tag umas das outras, nunca o nome ou a base de um membro. Qualquer aliança da sala pode convidar, e nenhuma tem mais poder que outra.",
  "warRoom.open": "Sala de guerra: planeje com alianças aliadas",
  "warRoom.back": "Sala de guerra",
  "warRoom.none": "Sua aliança ainda não está em nenhuma sala de guerra.",
  "warRoom.rooms.head": "Suas salas",
  "warRoom.room.with": "Sala de guerra com {tags}",
  "warRoom.room.alone": "Sala de guerra, só sua aliança até agora",
  "warRoom.room.waiting.one": "{n} convite pendente",
  "warRoom.room.waiting.other": "{n} convites pendentes",
  "warRoom.room.open": "Abrir a sala",
  "warRoom.invites.head": "Convites para sua aliança",
  "warRoom.invite.from": "{by} convida sua aliança para uma sala de guerra.",
  "warRoom.invite.in": "Na sala: {tags}",
  "warRoom.invite.note":
    "Se aceitar, todas as alianças da sala veem a tag da sua aliança, a área dela no mapa da sala (um só centro entre as últimas posições conhecidas dos seus membros, nunca a posição ou o nome de um membro) e os planos que ela acrescentar. Você pode sair a qualquer momento.",
  "warRoom.accept": "Aceitar",
  "warRoom.decline": "Recusar",
  "warRoom.start.head": "Iniciar uma sala de guerra",
  "warRoom.start.pick": "Aliança a convidar",
  "warRoom.start.choose": "Escolha uma aliança",
  "warRoom.start.hint":
    "Só alianças com atualização diária podem ser convidadas. Elas entram quando os oficiais aceitarem na própria mesa.",
  "warRoom.start.go": "Iniciar a sala",
  "warRoom.start.none":
    "Nenhuma outra aliança tem atualização diária ainda, então não há ninguém a convidar.",
  "warRoom.members.head": "Alianças na sala",
  "warRoom.you": "sua aliança",
  "warRoom.pending.head": "Convidadas, ainda não entraram",
  "warRoom.pending.by": "convidada por {by}",
  "warRoom.pending.none": "Nenhum convite pendente.",
  "warRoom.invite.head": "Convidar uma aliança",
  "warRoom.invite.go": "Convidar",
  "warRoom.invite.room": "Vagas restantes: {n} de {cap}, convites incluídos.",
  "warRoom.invite.full": "A sala está cheia: {cap} alianças, convites incluídos.",
  "warRoom.vote.head": "Remover uma aliança",
  "warRoom.vote.rule":
    "Uma aliança é removida quando mais da metade das outras alianças da sala votam por ela em até 7 dias. Alianças convidadas não votam.",
  "warRoom.vote.two":
    "Com duas alianças na sala, nenhuma pode ser removida. Qualquer uma pode sair.",
  "warRoom.vote.go": "Votar para remover {tag}",
  "warRoom.vote.count": "Votos para remover {tag}: {n} de {needed}, aberto até {when} ST",
  "warRoom.vote.mine": "Sua aliança votou.",
  "warRoom.vote.removed": "Removida. A sala não mostra mais essa aliança.",
  "warRoom.leave.head": "Sair da sala",
  "warRoom.leave.note":
    "Sua aliança sai na hora, e as outras não a veem mais aqui. Quando a última aliança sair, a sala é apagada.",
  "warRoom.leave.go": "Sair da sala",
  "warRoom.kept":
    "Uma sala é apagada 30 dias depois que uma aliança entrou ou saiu dela pela última vez.",
  "warRoom.failed": "Não deu certo. Tente de novo.",
  "warRoom.taken": "Essa aliança já foi convidada ou já está na sala.",
  "warRoom.gone": "Esta sala ou convite não existe mais. Recarregue a página.",
  "warRoom.board":
    "Sua aliança está na sala de guerra com {tags}. As outras alianças veem nossa área, nunca a sua base. Pergunte aos seus oficiais.",
  "warRoom.invite.also": "Também convidadas: {tags}",
  "warRoom.decline.ask":
    "Recusar este convite? Para entrar depois, sua aliança precisa de um novo convite.",
  "warRoom.leave.ask": "Sair desta sala? Para voltar, sua aliança precisa de um novo convite.",
  "warRoom.vote.ask": "Votar para remover {tag}? Um voto não pode ser desfeito.",
  "warRoom.vote.onYou": "Votos para remover sua aliança: {n} de {needed}, aberto até {when} ST",
  "warRoom.notNow": "Agora não",
};

export const warRoomFr: WarRoomWords = {
  "warRoom.title": "Salle de guerre",
  "warRoom.lead":
    "Organisez-vous avec les alliances alliées dans une même salle. Les alliances d’une salle voient le tag de chacune, jamais le nom ou la base d’un membre. Toute alliance de la salle peut inviter, et aucune n’a plus de poids qu’une autre.",
  "warRoom.open": "Salle de guerre : organiser avec des alliances alliées",
  "warRoom.back": "Salle de guerre",
  "warRoom.none": "Votre alliance n’est dans aucune salle de guerre pour l’instant.",
  "warRoom.rooms.head": "Vos salles",
  "warRoom.room.with": "Salle de guerre avec {tags}",
  "warRoom.room.alone": "Salle de guerre, seule votre alliance pour l’instant",
  "warRoom.room.waiting.one": "{n} invitation en attente",
  "warRoom.room.waiting.other": "{n} invitations en attente",
  "warRoom.room.open": "Ouvrir la salle",
  "warRoom.invites.head": "Invitations à votre alliance",
  "warRoom.invite.from": "{by} invite votre alliance à une salle de guerre.",
  "warRoom.invite.in": "Dans la salle : {tags}",
  "warRoom.invite.note":
    "Si vous acceptez, chaque alliance de la salle voit le tag de votre alliance, sa zone sur la carte de la salle (un seul centre des derniers lieux connus de vos membres, jamais le lieu ni le nom d’un membre) et les plans que vous ajoutez. Vous pouvez partir à tout moment.",
  "warRoom.accept": "Accepter",
  "warRoom.decline": "Refuser",
  "warRoom.start.head": "Lancer une salle de guerre",
  "warRoom.start.pick": "Alliance à inviter",
  "warRoom.start.choose": "Choisissez une alliance",
  "warRoom.start.hint":
    "Seules les alliances lues chaque jour peuvent être invitées. Elles rejoignent dès que leurs officiers ont accepté sur leur propre bureau.",
  "warRoom.start.go": "Lancer la salle",
  "warRoom.start.none":
    "Aucune autre alliance n’est encore lue chaque jour, donc personne à inviter.",
  "warRoom.members.head": "Alliances dans la salle",
  "warRoom.you": "votre alliance",
  "warRoom.pending.head": "Invitées, pas encore entrées",
  "warRoom.pending.by": "invitée par {by}",
  "warRoom.pending.none": "Aucune invitation en attente.",
  "warRoom.invite.head": "Inviter une alliance",
  "warRoom.invite.go": "Inviter",
  "warRoom.invite.room": "Places restantes : {n} sur {cap}, invitations comprises.",
  "warRoom.invite.full": "La salle est pleine : {cap} alliances, invitations comprises.",
  "warRoom.vote.head": "Retirer une alliance",
  "warRoom.vote.rule":
    "Une alliance est retirée quand plus de la moitié des autres alliances de la salle votent pour elle dans les 7 jours. Les alliances invitées ne votent pas.",
  "warRoom.vote.two":
    "Avec deux alliances dans la salle, personne ne peut être retiré. Chacune peut partir.",
  "warRoom.vote.go": "Voter pour retirer {tag}",
  "warRoom.vote.count": "Votes pour retirer {tag} : {n} sur {needed}, ouvert jusqu’à {when} ST",
  "warRoom.vote.mine": "Votre alliance a voté.",
  "warRoom.vote.removed": "Retirée. La salle n’affiche plus cette alliance.",
  "warRoom.leave.head": "Quitter la salle",
  "warRoom.leave.note":
    "Votre alliance part tout de suite, et les autres ne la voient plus ici. Quand la dernière alliance part, la salle est supprimée.",
  "warRoom.leave.go": "Quitter la salle",
  "warRoom.kept":
    "Une salle est supprimée 30 jours après la dernière arrivée ou le dernier départ d’une alliance.",
  "warRoom.failed": "Ça n’a pas abouti. Réessayez.",
  "warRoom.taken": "Cette alliance est déjà invitée ou dans la salle.",
  "warRoom.gone": "Cette salle ou invitation n’est plus là. Rechargez la page.",
  "warRoom.board":
    "Votre alliance est dans la salle de guerre avec {tags}. Les autres alliances voient notre zone, jamais votre base. Demandez à vos officiers.",
  "warRoom.invite.also": "Aussi invitées : {tags}",
  "warRoom.decline.ask":
    "Refuser cette invitation ? Pour entrer plus tard, votre alliance a besoin d’une nouvelle invitation.",
  "warRoom.leave.ask":
    "Quitter la salle ? Pour revenir, votre alliance a besoin d’une nouvelle invitation.",
  "warRoom.vote.ask": "Voter pour retirer {tag} ? Un vote ne peut pas être annulé.",
  "warRoom.vote.onYou":
    "Votes pour retirer votre alliance : {n} sur {needed}, ouvert jusqu’à {when} ST",
  "warRoom.notNow": "Pas maintenant",
};

export const warRoomRu: WarRoomWords = {
  "warRoom.title": "War room",
  "warRoom.lead":
    "Планируйте вместе с союзными альянсами в одной War room. Альянсы в комнате видят теги друг друга, но никогда имя участника или его базу. Любой альянс в комнате может пригласить, и ни у одного нет больше прав, чем у другого.",
  "warRoom.open": "War room: планируйте с союзными альянсами",
  "warRoom.back": "War room",
  "warRoom.none": "Ваш альянс пока ни в одной War room.",
  "warRoom.rooms.head": "Ваши комнаты",
  "warRoom.room.with": "War room с {tags}",
  "warRoom.room.alone": "War room, пока только ваш альянс",
  "warRoom.room.waiting.one": "Приглашений в ожидании: {n}",
  "warRoom.room.waiting.other": "Приглашений в ожидании: {n}",
  "warRoom.room.open": "Открыть комнату",
  "warRoom.invites.head": "Приглашения вашему альянсу",
  "warRoom.invite.from": "{by} приглашает ваш альянс в War room.",
  "warRoom.invite.in": "В комнате: {tags}",
  "warRoom.invite.note":
    "Если вы примете, каждый альянс в комнате увидит тег вашего альянса, его зону на карте комнаты (один центр по последним известным местам участников, никогда место или имя одного участника) и планы, которые вы добавите. Выйти можно в любой момент.",
  "warRoom.accept": "Принять",
  "warRoom.decline": "Отклонить",
  "warRoom.start.head": "Начать War room",
  "warRoom.start.pick": "Альянс для приглашения",
  "warRoom.start.choose": "Выберите альянс",
  "warRoom.start.hint":
    "Приглашать можно только альянсы, которые читаются каждый день. Они войдут, как только их офицеры примут приглашение в своём Штабе офицеров.",
  "warRoom.start.go": "Начать комнату",
  "warRoom.start.none":
    "Ни один другой альянс пока не читается каждый день, так что пригласить некого.",
  "warRoom.members.head": "Альянсы в комнате",
  "warRoom.you": "ваш альянс",
  "warRoom.pending.head": "Приглашены, но ещё не вошли",
  "warRoom.pending.by": "пригласил {by}",
  "warRoom.pending.none": "Приглашений в ожидании нет.",
  "warRoom.invite.head": "Пригласить альянс",
  "warRoom.invite.go": "Пригласить",
  "warRoom.invite.room": "Свободных мест: {n} из {cap}, с учётом приглашений.",
  "warRoom.invite.full": "Комната заполнена: {cap} альянсов, с учётом приглашений.",
  "warRoom.vote.head": "Удалить альянс",
  "warRoom.vote.rule":
    "Альянс удаляется, когда за него проголосует больше половины других альянсов в комнате в течение 7 дней. Приглашённые альянсы не голосуют.",
  "warRoom.vote.two":
    "Если в комнате два альянса, никого нельзя удалить. Любой из них может выйти.",
  "warRoom.vote.go": "Голосовать за удаление {tag}",
  "warRoom.vote.count": "Голосов за удаление {tag}: {n} из {needed}, открыто до {when} ST",
  "warRoom.vote.mine": "Ваш альянс проголосовал.",
  "warRoom.vote.removed": "Удалено. Комната больше не показывает этот альянс.",
  "warRoom.leave.head": "Выйти из комнаты",
  "warRoom.leave.note":
    "Ваш альянс выходит сразу, и другие больше не видят его здесь. Когда выйдет последний альянс, комната удаляется.",
  "warRoom.leave.go": "Выйти из комнаты",
  "warRoom.kept":
    "Комната удаляется через 30 дней после того, как альянс в последний раз вошёл в неё или вышел из неё.",
  "warRoom.failed": "Не получилось. Попробуйте ещё раз.",
  "warRoom.taken": "Этот альянс уже приглашён или находится в комнате.",
  "warRoom.gone": "Этой комнаты или приглашения больше нет. Обновите страницу.",
  "warRoom.board":
    "Ваш альянс в War room с {tags}. Другие альянсы видят нашу зону, но никогда вашу базу. Спросите у офицеров.",
  "warRoom.invite.also": "Также приглашены: {tags}",
  "warRoom.decline.ask":
    "Отклонить это приглашение? Чтобы войти позже, вашему альянсу нужно новое приглашение.",
  "warRoom.leave.ask":
    "Выйти из этой комнаты? Чтобы вернуться, вашему альянсу нужно новое приглашение.",
  "warRoom.vote.ask": "Проголосовать за удаление {tag}? Голос нельзя отозвать.",
  "warRoom.vote.onYou": "Голосов за удаление вашего альянса: {n} из {needed}, открыто до {when} ST",
  "warRoom.notNow": "Не сейчас",
};
