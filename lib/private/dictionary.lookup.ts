// Discord's `/kills` and `/player` (issue 922, D169) in English, Brazilian Portuguese and French. Figures
// only, no reason given for any of them (D75); the words for Start, End, readings and kills are the event
// pages'. Times are ST. French puts a no-break space before : ; and ?.
export const lookupEn = {
  "lookup.start": "Start",
  "lookup.end": "End",
  "lookup.event": "Event",
  "lookup.soFar": "so far",
  "lookup.notRead": "{time} · not read",
  "lookup.kills.title": "Kills gained",
  "lookup.kills.all": "every alliance read at both times",
  "lookup.kills.range": "From {from} to {to}",
  "lookup.kills.compared.one": "Compared: {n} member in both readings.",
  "lookup.kills.compared.other": "Compared: {n} members in both readings.",
  "lookup.kills.unpaired": "Not compared, no kills figure in both readings: {n}.",
  "lookup.kills.none": "None of the members compared gained kills between these readings.",
  "lookup.kills.swapped":
    "{who} wasn’t read at {asked}. Used instead: {used}, the nearest reading.",
  "lookup.kills.swappedAll":
    "No alliance was read at {asked}. Used instead: {used}, the nearest reading.",
  "lookup.kills.unread": "Not counted, not read at one of these times: {list}.",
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
  "lookup.player.several": "More than one player has this name. Run /player again with the ID:",
  "lookup.player.noEvent": "There are no 15-minute readings of {name} in that event.",
  "lookup.player.noEvents": "There are no 15-minute readings of {name} yet.",
  "lookup.player.reading": "**{time}** · Kills {kills} · Might {might}",
  "lookup.player.since": "since {time}",
  "lookup.player.still": "no change",
  "lookup.player.missing": "not read",
  "lookup.player.stale": "stale",
  "lookup.player.staleNote":
    "Stale: the game’s data was more than 20 minutes old, so no change is worked out.",
  "lookup.player.biggest":
    "Biggest change: kills {kills} and might {might} between {from} and {to}.",
  "lookup.player.more": "Lines left out here, on the page: {n}.",
  "lookup.causes": "Kills can come from attacking, defending or reinforcing. Times are ST.",
  "lookup.page": "See these figures on the page",
  "lookup.post": "Post to channel",
  "lookup.posting": "Posting…",
  "lookup.posted": "Posted in the channel.",
  "lookup.postFailed": "It couldn’t be posted. Try again.",
  "lookup.limited": "Up to {limit} lookups a minute. Try again in a minute.",
  "lookup.failed": "The figures couldn’t be read. Try again in a few minutes.",
};

export const lookupPt: typeof lookupEn = {
  "lookup.start": "Início",
  "lookup.end": "Fim",
  "lookup.event": "Evento",
  "lookup.soFar": "até agora",
  "lookup.notRead": "{time} · sem leitura",
  "lookup.kills.title": "Kills ganhos",
  "lookup.kills.all": "todas as alianças lidas nos dois horários",
  "lookup.kills.range": "De {from} até {to}",
  "lookup.kills.compared.one": "Comparado: {n} membro presente nas duas leituras.",
  "lookup.kills.compared.other": "Comparados: {n} membros presentes nas duas leituras.",
  "lookup.kills.unpaired": "Não comparados, sem número de kills nas duas leituras: {n}.",
  "lookup.kills.none": "Nenhum dos membros comparados ganhou kills entre estas leituras.",
  "lookup.kills.swapped":
    "{who} não teve leitura em {asked}. No lugar, foi usada a leitura mais próxima: {used}.",
  "lookup.kills.swappedAll":
    "Nenhuma aliança teve leitura em {asked}. No lugar, foi usada a leitura mais próxima: {used}.",
  "lookup.kills.unread": "Fora da conta, porque falta a leitura de um destes horários: {list}.",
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
  "lookup.player.several": "Mais de um jogador tem esse nome. Use /player de novo com o ID:",
  "lookup.player.noEvent": "Não há leituras de 15 minutos de {name} nesse evento.",
  "lookup.player.noEvents": "Ainda não há leituras de 15 minutos de {name}.",
  "lookup.player.reading": "**{time}** · Kills {kills} · Might {might}",
  "lookup.player.since": "desde {time}",
  "lookup.player.still": "sem mudança",
  "lookup.player.missing": "sem leitura",
  "lookup.player.stale": "desatualizado",
  "lookup.player.staleNote":
    "Desatualizado: os dados do jogo estavam com mais de 20 minutos, então a mudança não é calculada.",
  "lookup.player.biggest": "Maior mudança: kills {kills} e might {might} entre {from} e {to}.",
  "lookup.player.more": "Linhas que ficaram de fora aqui e estão na página: {n}.",
  "lookup.causes": "Os kills podem vir de ataque, defesa ou reforço. Os horários estão em ST.",
  "lookup.page": "Ver estes números na página",
  "lookup.post": "Publicar no canal",
  "lookup.posting": "Publicando…",
  "lookup.posted": "Publicado no canal.",
  "lookup.postFailed": "Não foi possível publicar. Tente de novo.",
  "lookup.limited": "Até {limit} consultas por minuto. Tente de novo em um minuto.",
  "lookup.failed": "Não foi possível ler os números. Tente de novo em alguns minutos.",
};

export const lookupFr: typeof lookupEn = {
  "lookup.start": "Début",
  "lookup.end": "Fin",
  "lookup.event": "Événement",
  "lookup.soFar": "jusqu’ici",
  "lookup.notRead": "{time} · non relevé",
  "lookup.kills.title": "Kills gagnés",
  "lookup.kills.all": "toutes les alliances relevées aux deux heures",
  "lookup.kills.range": "De {from} à {to}",
  "lookup.kills.compared.one": "Comparé : {n} membre présent dans les deux relevés.",
  "lookup.kills.compared.other": "Comparés : {n} membres présents dans les deux relevés.",
  "lookup.kills.unpaired": "Non comparés, sans nombre de Kills dans les deux relevés : {n}.",
  "lookup.kills.none": "Aucun des membres comparés n’a gagné de Kills entre ces relevés.",
  "lookup.kills.swapped":
    "{who} : alliance non relevée à {asked}. Relevé le plus proche, utilisé à la place : {used}.",
  "lookup.kills.swappedAll":
    "Aucune alliance relevée à {asked}. Relevé le plus proche, utilisé à la place : {used}.",
  "lookup.kills.unread": "Non comptées, non relevées à l’une de ces heures : {list}.",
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
  "lookup.player.several": "Plusieurs joueurs portent ce nom. Relancez /player avec l’ID :",
  "lookup.player.noEvent": "Aucun relevé toutes les 15 minutes de {name} pendant cet événement.",
  "lookup.player.noEvents": "Aucun relevé toutes les 15 minutes de {name} pour l’instant.",
  "lookup.player.reading": "**{time}** · Kills {kills} · Might {might}",
  "lookup.player.since": "depuis {time}",
  "lookup.player.still": "aucun changement",
  "lookup.player.missing": "non relevé",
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
  "lookup.posting": "Publication…",
  "lookup.posted": "Publié dans le salon.",
  "lookup.postFailed": "La publication a échoué. Réessayez.",
  "lookup.limited": "{limit} recherches par minute au maximum. Réessayez dans une minute.",
  "lookup.failed": "Impossible de lire les chiffres. Réessayez dans quelques minutes.",
};
