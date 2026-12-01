// Members → Recruit check (issue 833), in English, Brazilian Portuguese and French: one module the three
// workspace dictionaries spread. Facts only, no judging words (D75). Might and Kills are the game's words in
// every language. French puts a no-break space before : and ?.
export const recruitEn = {
  "members.view.recruit": "Recruit check",
  "recruit.lead":
    "Look up a player before you invite them: what our stores have seen of them in public. Nothing is posted and nobody is told.",
  "recruit.label": "Player name or ID",
  "recruit.search": "Look up",
  "recruit.matches": "Players with this name",
  "recruit.noMatch": "No stored player has this name. Try their player ID.",
  "recruit.unnamed": "Player {uid}",
  "recruit.allianceId": "alliance {id}",
  "recruit.alliance": "Alliance: {tag}",
  "recruit.asOf": "Newest in our stores: {time}",
  "recruit.month": "Last 30 days",
  "recruit.might": "Might: {from} → {to}",
  "recruit.mightOne": "Might: {value}",
  "recruit.kills": "Kills: {from} → {to}",
  "recruit.killsOne": "Kills: {value}",
  "recruit.between": "{from} – {to}",
  "recruit.moves": "Alliance moves",
  "recruit.renames": "Name changes",
  "recruit.change": "{date}: {from} → {to}",
  // Issue 974: what they did in the last scheduled events. "Seen" proves only a listing; 0 is not absence; an
  // unknown is "not known" with its reason, never 0; might is not activity. No ranking or judging words (D75).
  "recruit.recent": "Recent events",
  "recruit.recent.seen": "Seen in {seen} of the last {n} events we read.",
  "recruit.recent.notSeen":
    "Not seen in the last {n} events we read. We may not read their alliance.",
  "recruit.recent.gained": "Kills gained in {gained} of {known} events with known kills.",
  "recruit.recent.noneKnown": "Kills gained are not known for any event they were seen in.",
  "recruit.recent.paused": "Kills gained and might change are paused while we check the figures.",
  "recruit.recent.might": "Might goes up and down for many reasons, so it does not show activity.",
  "recruit.recent.notSeenRow": "Not seen in this event’s readings. We may not read their alliance.",
  "recruit.recent.in": "In {tag}",
  "recruit.recent.inMoved": "In {tag} (at Start: {start})",
  "recruit.recent.kills": "Kills gained: {kills}",
  "recruit.recent.killsUnknown": "Kills gained: not known, {why}",
  "recruit.recent.zeroRow":
    "Their kills did not go up between Start and End. That is not absence: help such as reinforcing gains no kills.",
  "recruit.recent.turnout": "{tag} members with kills gained: {n} of {m}",
  "recruit.why.paused": "paused",
  "recruit.why.range": "this event has no single Start-to-End figure",
  "recruit.why.not_ready": "the figures for this event are not ready",
  "recruit.why.not_read": "their alliance was not read at Start, at End or both",
  "recruit.why.lists": "they are not in both the Start and End lists",
  "recruit.why.figures": "the tracker’s figures give no single gain",
  "recruit.playerPage": "Their public player page",
  "recruit.notStored": "This player is not in our stores yet.",
  "recruit.readHelp":
    "One read from the tracker, on your alliance’s key: {left} of {cap} left today. They reset at 00:00 UTC.",
  "recruit.read": "Read from the tracker",
  "recruit.noKey": "A new read needs your alliance’s own tracker key. Add it in Alliance settings.",
  "recruit.capReached": "Today’s {cap} reads are used. They reset at 00:00 UTC.",
  "recruit.notFound": "The tracker does not know this player ID.",
  "recruit.failed": "The tracker did not answer. Try again later.",
};

export const recruitPt: typeof recruitEn = {
  "members.view.recruit": "Consulta de recruta",
  "recruit.lead":
    "Consulte um jogador antes de convidar: o que os nossos registros viram dele em público. Nada é postado e ninguém é avisado.",
  "recruit.label": "Nome ou ID do jogador",
  "recruit.search": "Consultar",
  "recruit.matches": "Jogadores com este nome",
  "recruit.noMatch": "Nenhum jogador guardado tem este nome. Tente o ID do jogador.",
  "recruit.unnamed": "Jogador {uid}",
  "recruit.allianceId": "aliança {id}",
  "recruit.alliance": "Aliança: {tag}",
  "recruit.asOf": "Mais recente nos nossos registros: {time}",
  "recruit.month": "Últimos 30 dias",
  "recruit.might": "Might: {from} → {to}",
  "recruit.mightOne": "Might: {value}",
  "recruit.kills": "Kills: {from} → {to}",
  "recruit.killsOne": "Kills: {value}",
  "recruit.between": "{from} – {to}",
  "recruit.moves": "Mudanças de aliança",
  "recruit.renames": "Mudanças de nome",
  "recruit.change": "{date}: {from} → {to}",
  "recruit.recent": "Eventos recentes",
  "recruit.recent.seen": "Aparece em {seen} dos últimos {n} eventos que lemos.",
  "recruit.recent.notSeen":
    "Não aparece nos últimos {n} eventos que lemos. Talvez não tenhamos lido a aliança deste jogador.",
  "recruit.recent.gained": "Kills ganhos em {gained} de {known} eventos com Kills conhecidos.",
  "recruit.recent.noneKnown":
    "Os Kills ganhos não são conhecidos em nenhum evento em que apareceu.",
  "recruit.recent.paused":
    "Os Kills ganhos e a mudança de Might estão pausados enquanto conferimos os números.",
  "recruit.recent.might":
    "Might sobe e desce por muitos motivos, então não serve para medir participação.",
  "recruit.recent.notSeenRow":
    "Não aparece nas leituras deste evento. Talvez não tenhamos lido a aliança deste jogador.",
  "recruit.recent.in": "Em {tag}",
  "recruit.recent.inMoved": "Em {tag} (no Início: {start})",
  "recruit.recent.kills": "Kills ganhos: {kills}",
  "recruit.recent.killsUnknown": "Kills ganhos: não conhecidos, {why}",
  "recruit.recent.zeroRow":
    "Os Kills deste jogador não subiram entre o Início e o Fim. Isso não é ausência: ajuda, como reforçar, não gera Kills.",
  "recruit.recent.turnout": "Membros de {tag} com Kills ganhos: {n} de {m}",
  "recruit.why.paused": "pausado",
  "recruit.why.range": "este evento não tem um número único do Início ao Fim",
  "recruit.why.not_ready": "os números deste evento ainda não estão prontos",
  "recruit.why.not_read": "a aliança deste jogador não foi lida no Início, no Fim ou nos dois",
  "recruit.why.lists": "o jogador não está nas duas listas, do Início e do Fim",
  "recruit.why.figures": "os números do tracker não dão um ganho único",
  "recruit.playerPage": "Página pública do jogador",
  "recruit.notStored": "Este jogador ainda não está nos nossos registros.",
  "recruit.readHelp":
    "Uma leitura do tracker, na chave da sua aliança: restam {left} de {cap} hoje. Elas voltam às 00:00 UTC.",
  "recruit.read": "Ler do tracker",
  "recruit.noKey":
    "Uma nova leitura precisa da chave do tracker da própria aliança. Adicione em Configurações da aliança.",
  "recruit.capReached": "As {cap} leituras de hoje acabaram. Elas voltam às 00:00 UTC.",
  "recruit.notFound": "O tracker não conhece este ID de jogador.",
  "recruit.failed": "O tracker não respondeu. Tente de novo mais tarde.",
};

export const recruitFr: typeof recruitEn = {
  "members.view.recruit": "Vérifier une recrue",
  "recruit.lead":
    "Consultez un joueur avant de l’inviter : ce que nos données ont vu de lui en public. Rien n’est publié et personne n’est prévenu.",
  "recruit.label": "Nom ou ID du joueur",
  "recruit.search": "Chercher",
  "recruit.matches": "Joueurs avec ce nom",
  "recruit.noMatch": "Aucun joueur enregistré n’a ce nom. Essayez son ID de joueur.",
  "recruit.unnamed": "Joueur {uid}",
  "recruit.allianceId": "alliance {id}",
  "recruit.alliance": "Alliance : {tag}",
  "recruit.asOf": "Le plus récent dans nos données : {time}",
  "recruit.month": "30 derniers jours",
  "recruit.might": "Might : {from} → {to}",
  "recruit.mightOne": "Might : {value}",
  "recruit.kills": "Kills : {from} → {to}",
  "recruit.killsOne": "Kills : {value}",
  "recruit.between": "{from} – {to}",
  "recruit.moves": "Changements d’alliance",
  "recruit.renames": "Changements de nom",
  "recruit.change": "{date} : {from} → {to}",
  "recruit.recent": "Événements récents",
  "recruit.recent.seen": "Vu dans {seen} des {n} derniers événements relevés.",
  "recruit.recent.notSeen":
    "Non vu dans les {n} derniers événements relevés. Nous ne lisons peut-être pas son alliance.",
  "recruit.recent.gained":
    "Kills gagnés dans {gained} des {known} événements où les Kills sont connus.",
  "recruit.recent.noneKnown":
    "Les Kills gagnés ne sont connus pour aucun événement où ce joueur a été vu.",
  "recruit.recent.paused":
    "Les Kills gagnés et l’évolution du Might sont suspendus pendant que nous vérifions les chiffres.",
  "recruit.recent.might":
    "Le Might monte et descend pour bien des raisons, donc il ne montre pas la participation.",
  "recruit.recent.notSeenRow":
    "Non vu dans les relevés de cet événement. Nous ne lisons peut-être pas son alliance.",
  "recruit.recent.in": "Dans {tag}",
  "recruit.recent.inMoved": "Dans {tag} (au Début : {start})",
  "recruit.recent.kills": "Kills gagnés : {kills}",
  "recruit.recent.killsUnknown": "Kills gagnés : non connus, {why}",
  "recruit.recent.zeroRow":
    "Ses Kills n’ont pas augmenté entre le Début et la Fin. Cela ne veut pas dire une absence : une aide comme le renfort ne rapporte aucun Kill.",
  "recruit.recent.turnout": "Membres de {tag} avec des Kills gagnés : {n} sur {m}",
  "recruit.why.paused": "en pause",
  "recruit.why.range": "cet événement n’a pas de chiffre unique du Début à la Fin",
  "recruit.why.not_ready": "les chiffres de cet événement ne sont pas encore prêts",
  "recruit.why.not_read":
    "l’alliance de ce joueur n’a pas été relevée au Début, à la Fin ou aux deux",
  "recruit.why.lists": "ce joueur ne figure pas dans les listes du Début et de la Fin",
  "recruit.why.figures": "les chiffres du tracker ne donnent aucun gain unique",
  "recruit.playerPage": "Page publique du joueur",
  "recruit.notStored": "Ce joueur n’est pas encore dans nos données.",
  "recruit.readHelp":
    "Une lecture du tracker, sur la clé de votre alliance : il en reste {left} sur {cap} aujourd’hui. Elles repartent à 00:00 UTC.",
  "recruit.read": "Lire depuis le tracker",
  "recruit.noKey":
    "Une nouvelle lecture demande la clé du tracker de votre alliance. Ajoutez-la dans Réglages de l’alliance.",
  "recruit.capReached": "Les {cap} lectures du jour sont utilisées. Elles repartent à 00:00 UTC.",
  "recruit.notFound": "Le tracker ne connaît pas cet ID de joueur.",
  "recruit.failed": "Le tracker n’a pas répondu. Réessayez plus tard.",
};
