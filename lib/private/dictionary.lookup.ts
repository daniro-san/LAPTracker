// Discord's `/kills` and `/player` (issue 922, D169) in English, Brazilian Portuguese and French. Figures
// only, no reason given for any of them (D75); the words for Start, End, readings and kills are the event
// pages'. Times are ST. French puts a no-break space before : ; and ?.
export const lookupEn = {
  // The kills rule's words (#929 may change them): which readings and members an answer counts, and why not.
  // Only `swapLine` (lookup-words.ts) and the "Not compared" and "Not counted" lines use them.
  "lookup.swap.none": "There is no reading at {time}.",
  "lookup.swap.notRead": "{who} was not read at {time}.",
  "lookup.swap.notReadAll": "No alliance was read at {time}.",
  "lookup.swap.stale":
    "{who} was read at {time}, but the game’s data was more than 20 minutes old.",
  "lookup.swap.staleAll":
    "At {time}, the game’s data was more than 20 minutes old for every alliance read.",
  "lookup.swap.used": "Used instead: {time}, the nearest usable reading.",
  "lookup.kills.unpaired":
    "Not compared: {n} (missing from a reading, or kills unknown in at least one).",
  "lookup.kills.unread": "Not counted, no usable reading at one of these times: {list}.",
  "lookup.player.missing": "no reading",
  // Everything else.
  "lookup.choice.notRead": "{time} · not read",
  "lookup.choice.stale": "{time} · stale",
  "lookup.kills.now": "now {name}",
  "lookup.kills.whichDay":
    "{time} is on more than one day of this event. Pick a reading from the list, or type the day too, like “{example}”.",
  "lookup.player.was": "was {name}",
  "lookup.player.newest": "Newest name: {name}.",
  "lookup.endBeingRead": "The End is being read now. Try again in a few minutes.",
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
  "lookup.kills.compared.one": "Compared: {n} member in both readings.",
  "lookup.kills.compared.other": "Compared: {n} members in both readings.",
  "lookup.kills.none": "None of the members compared gained kills between these readings.",
  "lookup.kills.more": "+{n} more",
  "lookup.kills.windows":
    "This range covers {n} event windows; the time between them is not counted.",
  "lookup.kills.noPair":
    "There are not two usable readings for these times, so there is nothing to compare.",
  "lookup.kills.gap":
    "A reading between this event’s windows is missing, so this range has no figures.",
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
  "lookup.player.biggest":
    "Biggest change: kills {kills} and might {might} between {from} and {to}.",
  "lookup.player.more": "Lines left out here, on the page: {n}.",
  "lookup.causes": "Kills can come from attacking, defending or reinforcing. Times are ST.",
  "lookup.page": "See these figures on the page",
  "lookup.post": "Post to channel",
  "lookup.posted": "Posted in the channel.",
  "lookup.postFailed": "It couldn’t be posted. Try again.",
  "lookup.limited": "Up to {limit} lookups a minute. Try again in a minute.",
  "lookup.failed": "The figures couldn’t be read. Try again in a few minutes.",
};

export const lookupPt: typeof lookupEn = {
  // The kills rule's words: see the English block.
  "lookup.swap.none": "Não há leitura neste horário: {time}.",
  "lookup.swap.notRead": "{who} não foi lida neste horário: {time}.",
  "lookup.swap.notReadAll": "Nenhuma aliança foi lida neste horário: {time}.",
  "lookup.swap.stale":
    "{who} foi lida, mas com dados do jogo de mais de 20 minutos, neste horário: {time}.",
  "lookup.swap.staleAll":
    "Todas as alianças lidas tinham dados do jogo de mais de 20 minutos neste horário: {time}.",
  "lookup.swap.used": "No lugar, foi usada a leitura utilizável mais próxima: {time}.",
  "lookup.kills.unpaired":
    "Não comparados: {n} (fora de uma das leituras, ou com kills desconhecidos em pelo menos uma).",
  "lookup.kills.unread": "Fora da conta, sem leitura utilizável em um destes horários: {list}.",
  "lookup.player.missing": "sem leitura",
  // Everything else.
  "lookup.choice.notRead": "{time} · não lida",
  "lookup.choice.stale": "{time} · desatualizada",
  "lookup.kills.now": "agora {name}",
  "lookup.kills.whichDay":
    "{time} aparece em mais de um dia deste evento. Escolha na lista uma leitura ou digite também o dia, como “{example}”.",
  "lookup.player.was": "antes {name}",
  "lookup.player.newest": "Nome mais recente: {name}.",
  "lookup.endBeingRead": "O Fim está sendo lido agora. Tente de novo em alguns minutos.",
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
  "lookup.kills.compared.one": "Comparado: {n} membro presente nas duas leituras.",
  "lookup.kills.compared.other": "Comparados: {n} membros presentes nas duas leituras.",
  "lookup.kills.none": "Nenhum dos membros comparados ganhou kills entre estas leituras.",
  "lookup.kills.more": "mais {n}",
  "lookup.kills.windows":
    "Este intervalo cobre {n} janelas do evento; o tempo entre elas não é contado.",
  "lookup.kills.noPair":
    "Não há duas leituras utilizáveis para estes horários, então não há o que comparar.",
  "lookup.kills.gap":
    "Falta uma leitura entre as janelas deste evento, então este intervalo não tem números.",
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
  "lookup.player.biggest": "Maior mudança: kills {kills} e might {might} entre {from} e {to}.",
  "lookup.player.more": "Linhas que ficaram de fora aqui e estão na página: {n}.",
  "lookup.causes": "Os kills podem vir de ataque, defesa ou reforço. Os horários estão em ST.",
  "lookup.page": "Ver estes números na página",
  "lookup.post": "Publicar no canal",
  "lookup.posted": "Publicado no canal.",
  "lookup.postFailed": "Não foi possível publicar. Tente de novo.",
  "lookup.limited": "Até {limit} consultas por minuto. Tente de novo em um minuto.",
  "lookup.failed": "Não foi possível ler os números. Tente de novo em alguns minutos.",
};

export const lookupFr: typeof lookupEn = {
  // The kills rule's words: see the English block.
  "lookup.swap.none": "Il n’y a aucun relevé à {time}.",
  "lookup.swap.notRead": "{who} : alliance non relevée à {time}.",
  "lookup.swap.notReadAll": "Aucune alliance n’a été relevée à {time}.",
  "lookup.swap.stale":
    "{who} : alliance relevée à {time}, mais les données du jeu dataient de plus de 20 minutes.",
  "lookup.swap.staleAll":
    "À {time}, les données du jeu dataient de plus de 20 minutes pour toutes les alliances relevées.",
  "lookup.swap.used": "Relevé utilisable le plus proche, utilisé à la place : {time}.",
  "lookup.kills.unpaired":
    "Non comparés : {n} (absents d’un relevé, ou Kills inconnus dans au moins un).",
  "lookup.kills.unread": "Non comptées, aucun relevé utilisable à l’une de ces heures : {list}.",
  "lookup.player.missing": "aucun relevé",
  // Everything else.
  "lookup.choice.notRead": "{time} · non relevé",
  "lookup.choice.stale": "{time} · périmé",
  "lookup.kills.now": "maintenant {name}",
  "lookup.kills.whichDay":
    "{time} tombe sur plusieurs jours de cet événement. Choisissez un relevé dans la liste ou tapez aussi le jour, comme « {example} ».",
  "lookup.player.was": "avant {name}",
  "lookup.player.newest": "Dernier nom : {name}.",
  "lookup.endBeingRead": "La Fin est en cours de relevé. Réessayez dans quelques minutes.",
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
  "lookup.kills.compared.one": "Comparé : {n} membre présent dans les deux relevés.",
  "lookup.kills.compared.other": "Comparés : {n} membres présents dans les deux relevés.",
  "lookup.kills.none": "Aucun des membres comparés n’a gagné de Kills entre ces relevés.",
  "lookup.kills.more": "{n} de plus",
  "lookup.kills.windows":
    "Cette plage couvre {n} fenêtres de l’événement ; le temps entre elles n’est pas compté.",
  "lookup.kills.noPair":
    "Il n’y a pas deux relevés utilisables pour ces heures, donc rien à comparer.",
  "lookup.kills.gap":
    "Il manque un relevé entre les fenêtres de cet événement, donc cette plage n’a pas de chiffres.",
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
  "lookup.player.biggest":
    "Plus forte évolution : Kills {kills} et Might {might} entre {from} et {to}.",
  "lookup.player.more": "Lignes omises ici, visibles sur la page : {n}.",
  "lookup.causes":
    "Les Kills peuvent venir d’une attaque, d’une défense ou d’un renfort. Les heures sont en ST.",
  "lookup.page": "Voir ces chiffres sur la page",
  "lookup.post": "Publier dans le salon",
  "lookup.posted": "Publié dans le salon.",
  "lookup.postFailed": "La publication a échoué. Réessayez.",
  "lookup.limited": "{limit} recherches par minute au maximum. Réessayez dans une minute.",
  "lookup.failed": "Impossible de lire les chiffres. Réessayez dans quelques minutes.",
};
