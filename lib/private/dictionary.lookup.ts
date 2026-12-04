// Discord's `/kills` and `/player` (issue 922, D169) in English, Brazilian Portuguese, French and Russian.
// Figures only, no reason given for any of them (D75); the words for Start, End, readings and kills are the
// event pages', and the kills rule's own lines (D173) come from the pages' dictionary (lookup-words.ts `page`).
// Times are ST. French puts a no-break space before : ; and ?.
export const lookupEn = {
  "lookup.kills.unpaired":
    "Not compared: {n} (missing from a reading, or kills unknown in at least one).",
  "lookup.player.missing": "no reading",
  "lookup.kills.now": "now {name}",
  "lookup.kills.whichDay":
    "{time} is on more than one day of this event. Pick a reading from the list, or type the day too, like “{example}”.",
  "lookup.player.was": "was {name}",
  "lookup.player.newest": "Newest name: {name}.",
  "lookup.post.old": "This answer is too old to post. Run the command again.",
  "lookup.post.taken": "This answer was already posted, or is being posted now. Check the channel.",
  "lookup.post.unsure":
    "Discord didn’t confirm the post. Check the channel before you run the command again.",
  "lookup.start": "Start",
  "lookup.end": "End",
  "lookup.event": "Event",
  "lookup.soFar": "so far",
  "lookup.kills.title": "Kills gained",
  "lookup.kills.all": "every alliance read at both times",
  "lookup.kills.range": "From {from} to {to}",
  "lookup.kills.more": "+{n} more",
  "lookup.kills.noPair":
    "There are not two usable readings for these times, so there is nothing to compare.",
  "lookup.kills.order": "Choose a “from” reading that is earlier than the “to” reading.",
  "lookup.kills.badTime":
    "That time is not in this event’s readings. They run from {from} to {to}. Pick one from the list.",
  "lookup.kills.few": "This event doesn’t have two readings yet.",
  "lookup.badEvent": "Event not found. Pick one from the list.",
  "lookup.badAlliance": "That alliance is not in this event. Pick one from the list.",
  "lookup.player.unknown":
    "No player with this name or ID. Pick one from the list: it has each player’s newest name.",
  "lookup.player.several":
    "More than one player has had this name. Run /player again and pick one from the list, or type the ID, like “ID 123”:",
  "lookup.player.noEvent": "There are no 15-minute readings of {name} in that event.",
  "lookup.player.noEvents": "There are no 15-minute readings of {name} yet.",
  "lookup.player.reading": "**{time}** · Kills {kills} · Might {might}",
  "lookup.player.since": "since {time}",
  "lookup.player.still": "no change",
  "lookup.player.stale": "stale",
  "lookup.player.staleNote":
    "Stale: the game’s data was more than 20 minutes old, so no change is worked out.",
  "lookup.player.more": "Lines left out here, on the page: {n}.",
  "lookup.causes": "Kills can come from attacking, defending or reinforcing. Times are ST.",
  "lookup.page": "See these figures on the page",
  "lookup.post": "Post to channel",
  "lookup.posted": "Posted in the channel.",
  "lookup.postFailed": "It couldn’t be posted. Try again.",
  "lookup.limited": "Up to {limit} lookups a minute. Try again in a minute.",
  "lookup.failed": "The figures couldn’t be read. Try again in a few minutes.",
  "lookup.kills.windows":
    "These readings are in different windows of the event. Kills gained are counted inside one window only: pick two readings of the same window.",
  "lookup.kills.notReadAll": "No alliance has a usable reading at {time}.",
  "lookup.player.biggest": "Largest rise: Kills {kills} between {from} and {to} ({minutes} min).",
  "lookup.player.killsSince": "kills since {time}",
  "lookup.paused": "Kills gained are paused while we check them, so they are not known right now.",
  "lookup.notKnown": "not known",
  "lookup.limitedServer":
    "This server has asked for many lookups this minute. Try again in a minute.",
  "lookup.kills.noPlaces":
    "No member list: an alliance has no usable row at one of these readings, so members can’t be placed against each other. Each alliance’s own list is on its page.",
};

export const lookupPt: typeof lookupEn = {
  "lookup.kills.unpaired":
    "Não comparados: {n} (fora de uma das leituras, ou com kills desconhecidos em pelo menos uma).",
  "lookup.player.missing": "sem leitura",
  "lookup.kills.now": "agora {name}",
  "lookup.kills.whichDay":
    "{time} aparece em mais de um dia deste evento. Escolha na lista uma leitura ou digite também o dia, como “{example}”.",
  "lookup.player.was": "antes {name}",
  "lookup.player.newest": "Nome mais recente: {name}.",
  "lookup.post.old": "Esta resposta é antiga demais para publicar. Use o comando de novo.",
  "lookup.post.taken":
    "Esta resposta já foi publicada ou está sendo publicada agora. Confira o canal.",
  "lookup.post.unsure":
    "O Discord não confirmou a publicação. Confira o canal antes de usar o comando de novo.",
  "lookup.start": "Início",
  "lookup.end": "Fim",
  "lookup.event": "Evento",
  "lookup.soFar": "até agora",
  "lookup.kills.title": "Kills ganhos",
  "lookup.kills.all": "todas as alianças lidas nos dois horários",
  "lookup.kills.range": "De {from} até {to}",
  "lookup.kills.more": "mais {n}",
  "lookup.kills.noPair":
    "Não há duas leituras utilizáveis para estes horários, então não há o que comparar.",
  "lookup.kills.order": "Em “from”, escolha uma leitura anterior à de “to”.",
  "lookup.kills.badTime":
    "Esse horário não está nas leituras deste evento. Elas vão de {from} até {to}. Escolha uma da lista.",
  "lookup.kills.few": "Este evento ainda não tem duas leituras.",
  "lookup.badEvent": "Evento não encontrado. Escolha um da lista.",
  "lookup.badAlliance": "Essa aliança não está neste evento. Escolha uma da lista.",
  "lookup.player.unknown":
    "Nenhum jogador com esse nome ou ID. Escolha um da lista: ela tem o nome mais recente de cada jogador.",
  "lookup.player.several":
    "Mais de um jogador já teve esse nome. Use /player de novo e escolha um da lista, ou digite o ID, como “ID 123”:",
  "lookup.player.noEvent": "Não há leituras de 15 minutos de {name} nesse evento.",
  "lookup.player.noEvents": "Ainda não há leituras de 15 minutos de {name}.",
  "lookup.player.reading": "**{time}** · Kills {kills} · Might {might}",
  "lookup.player.since": "desde {time}",
  "lookup.player.still": "sem mudança",
  "lookup.player.stale": "desatualizado",
  "lookup.player.staleNote":
    "Desatualizado: os dados do jogo estavam com mais de 20 minutos, então a mudança não é calculada.",
  "lookup.player.more": "Linhas que ficaram de fora aqui e estão na página: {n}.",
  "lookup.causes": "Os kills podem vir de ataque, defesa ou reforço. Os horários estão em ST.",
  "lookup.page": "Ver estes números na página",
  "lookup.post": "Publicar no canal",
  "lookup.posted": "Publicado no canal.",
  "lookup.postFailed": "Não foi possível publicar. Tente de novo.",
  "lookup.limited": "Até {limit} consultas por minuto. Tente de novo em um minuto.",
  "lookup.failed": "Não foi possível ler os números. Tente de novo em alguns minutos.",
  "lookup.kills.windows":
    "Estas leituras estão em janelas diferentes do evento. Os kills ganhos só são contados dentro de uma janela: escolha duas leituras da mesma janela.",
  "lookup.kills.notReadAll": "Nenhuma aliança tem leitura utilizável neste horário: {time}.",
  "lookup.player.biggest": "Maior alta: Kills {kills} entre {from} e {to} ({minutes} min).",
  "lookup.player.killsSince": "kills desde {time}",
  "lookup.paused":
    "Os kills ganhos estão pausados enquanto os conferimos, então não são conhecidos agora.",
  "lookup.notKnown": "desconhecido",
  "lookup.limitedServer":
    "Este servidor fez muitas consultas neste minuto. Tente de novo em um minuto.",
  "lookup.kills.noPlaces":
    "Sem lista de membros: uma aliança não tem linha utilizável em uma destas leituras, então os membros não podem ser comparados entre si. A lista de cada aliança está na página dela.",
};

export const lookupFr: typeof lookupEn = {
  "lookup.kills.unpaired":
    "Non comparés : {n} (absents d’un relevé, ou Kills inconnus dans au moins un).",
  "lookup.player.missing": "aucun relevé",
  "lookup.kills.now": "maintenant {name}",
  "lookup.kills.whichDay":
    "{time} tombe sur plusieurs jours de cet événement. Choisissez un relevé dans la liste ou tapez aussi le jour, comme « {example} ».",
  "lookup.player.was": "avant {name}",
  "lookup.player.newest": "Dernier nom : {name}.",
  "lookup.post.old": "Cette réponse est trop ancienne pour être publiée. Relancez la commande.",
  "lookup.post.taken":
    "Cette réponse a déjà été publiée ou est en cours de publication. Vérifiez le salon.",
  "lookup.post.unsure":
    "Discord n’a pas confirmé la publication. Vérifiez le salon avant de relancer la commande.",
  "lookup.start": "Début",
  "lookup.end": "Fin",
  "lookup.event": "Événement",
  "lookup.soFar": "jusqu’ici",
  "lookup.kills.title": "Kills gagnés",
  "lookup.kills.all": "toutes les alliances relevées aux deux heures",
  "lookup.kills.range": "De {from} à {to}",
  "lookup.kills.more": "{n} de plus",
  "lookup.kills.noPair":
    "Il n’y a pas deux relevés utilisables pour ces heures, donc rien à comparer.",
  "lookup.kills.order": "Pour « from », choisissez un relevé antérieur à celui de « to ».",
  "lookup.kills.badTime":
    "Cette heure n’est pas dans les relevés de cet événement. Ils vont de {from} à {to}. Choisissez-en un dans la liste.",
  "lookup.kills.few": "Cet événement n’a pas encore deux relevés.",
  "lookup.badEvent": "Événement introuvable. Choisissez-en un dans la liste.",
  "lookup.badAlliance":
    "Cette alliance n’est pas dans cet événement. Choisissez-en une dans la liste.",
  "lookup.player.unknown":
    "Aucun joueur avec ce nom ou cet ID. Choisissez-en un dans la liste : elle donne le dernier nom de chaque joueur.",
  "lookup.player.several":
    "Plusieurs joueurs ont porté ce nom. Relancez /player et choisissez-en un dans la liste, ou tapez l’ID, comme « ID 123 » :",
  "lookup.player.noEvent": "Aucun relevé toutes les 15 minutes de {name} pendant cet événement.",
  "lookup.player.noEvents": "Aucun relevé toutes les 15 minutes de {name} pour l’instant.",
  "lookup.player.reading": "**{time}** · Kills {kills} · Might {might}",
  "lookup.player.since": "depuis {time}",
  "lookup.player.still": "aucun changement",
  "lookup.player.stale": "périmé",
  "lookup.player.staleNote":
    "Périmé : les données du jeu dataient de plus de 20 minutes, donc l’évolution n’est pas calculée.",
  "lookup.player.more": "Lignes omises ici, visibles sur la page : {n}.",
  "lookup.causes":
    "Les Kills peuvent venir d’une attaque, d’une défense ou d’un renfort. Les heures sont en ST.",
  "lookup.page": "Voir ces chiffres sur la page",
  "lookup.post": "Publier dans le salon",
  "lookup.posted": "Publié dans le salon.",
  "lookup.postFailed": "La publication a échoué. Réessayez.",
  "lookup.limited": "{limit} recherches par minute au maximum. Réessayez dans une minute.",
  "lookup.failed": "Impossible de lire les chiffres. Réessayez dans quelques minutes.",
  "lookup.kills.windows":
    "Ces relevés sont dans des fenêtres différentes de l’événement. Les Kills gagnés ne se comptent qu’à l’intérieur d’une fenêtre : choisissez deux relevés de la même fenêtre.",
  "lookup.kills.notReadAll": "Aucune alliance n’a de relevé utilisable à {time}.",
  "lookup.player.biggest":
    "Plus forte hausse : Kills {kills} entre {from} et {to} ({minutes} min).",
  "lookup.player.killsSince": "Kills depuis {time}",
  "lookup.paused":
    "Les Kills gagnés sont en pause pendant que nous les vérifions, donc inconnus pour l’instant.",
  "lookup.notKnown": "inconnu",
  "lookup.limitedServer":
    "Ce serveur a fait beaucoup de recherches cette minute. Réessayez dans une minute.",
  "lookup.kills.noPlaces":
    "Pas de liste des membres : une alliance n’a pas de ligne utilisable à l’un de ces relevés, donc les membres ne peuvent pas être classés entre eux. La liste de chaque alliance est sur sa page.",
};

export const lookupRu: typeof lookupEn = {
  "lookup.kills.unpaired":
    "Не сравнивались: {n} (нет в одном из чтений или Убийства неизвестны хотя бы в одном).",
  "lookup.player.missing": "нет чтения",
  "lookup.kills.now": "сейчас {name}",
  "lookup.kills.whichDay":
    "{time} есть в нескольких днях этого события. Выберите чтение из списка или укажите и день, например «{example}».",
  "lookup.player.was": "раньше {name}",
  "lookup.player.newest": "Последнее имя: {name}.",
  "lookup.post.old": "Этот ответ слишком старый, чтобы его опубликовать. Запустите команду снова.",
  "lookup.post.taken": "Этот ответ уже опубликован или публикуется сейчас. Проверьте канал.",
  "lookup.post.unsure":
    "Discord не подтвердил публикацию. Проверьте канал, прежде чем запускать команду снова.",
  "lookup.start": "Начало",
  "lookup.end": "Конец",
  "lookup.event": "Событие",
  "lookup.soFar": "пока",
  "lookup.kills.title": "Прирост Убийств",
  "lookup.kills.all": "все альянсы, прочитанные в оба момента",
  "lookup.kills.range": "С {from} до {to}",
  "lookup.kills.more": "ещё {n}",
  "lookup.kills.noPair": "Для этих моментов нет двух пригодных чтений, поэтому сравнивать нечего.",
  "lookup.kills.order": "Выберите в «from» чтение раньше, чем в «to».",
  "lookup.kills.badTime":
    "Этого времени нет среди чтений события. Они идут с {from} до {to}. Выберите одно из списка.",
  "lookup.kills.few": "У этого события пока нет двух чтений.",
  "lookup.badEvent": "Событие не найдено. Выберите его из списка.",
  "lookup.badAlliance": "Этого альянса нет в событии. Выберите альянс из списка.",
  "lookup.player.unknown":
    "Нет игрока с таким именем или ID. Выберите его из списка: там последнее имя каждого игрока.",
  "lookup.player.several":
    "Это имя было у нескольких игроков. Запустите /player снова и выберите игрока из списка или введите ID, например «ID 123»:",
  "lookup.player.noEvent": "В этом событии нет 15-минутных чтений игрока {name}.",
  "lookup.player.noEvents": "Пока нет 15-минутных чтений игрока {name}.",
  "lookup.player.reading": "**{time}** · Убийства {kills} · Мощь {might}",
  "lookup.player.since": "с {time}",
  "lookup.player.still": "без изменений",
  "lookup.player.stale": "устарело",
  "lookup.player.staleNote":
    "Устарело: данным игры было больше 20 минут, поэтому изменение не считается.",
  "lookup.player.more": "Строк, которых здесь нет, но есть на странице: {n}.",
  "lookup.causes": "Убийства могут быть от атаки, обороны или подкрепления. Время указано в ST.",
  "lookup.page": "Посмотреть эти числа на странице",
  "lookup.post": "Опубликовать в канале",
  "lookup.posted": "Опубликовано в канале.",
  "lookup.postFailed": "Не удалось опубликовать. Попробуйте снова.",
  "lookup.limited": "Не больше {limit} запросов в минуту. Попробуйте через минуту.",
  "lookup.failed": "Не удалось прочитать числа. Попробуйте через несколько минут.",
  "lookup.kills.windows":
    "Эти чтения в разных окнах события. Прирост Убийств считается только внутри одного окна: выберите два чтения одного окна.",
  "lookup.kills.notReadAll": "Ни у одного альянса нет пригодного чтения на {time}.",
  "lookup.player.biggest": "Самый большой рост: Убийства {kills} с {from} до {to} ({minutes} мин).",
  "lookup.player.killsSince": "Убийства с {time}",
  "lookup.paused": "Прирост Убийств на паузе, пока мы его проверяем, поэтому сейчас он неизвестен.",
  "lookup.notKnown": "неизвестно",
  "lookup.limitedServer":
    "С этого сервера в эту минуту пришло много запросов. Попробуйте через минуту.",
  "lookup.kills.noPlaces":
    "Без списка участников: у одного альянса нет пригодной строки в одном из этих чтений, поэтому участников нельзя расставить по местам. Список каждого альянса есть на его странице.",
};
