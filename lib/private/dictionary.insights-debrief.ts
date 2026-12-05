// Insights → KvK → Debrief (issue 872) in English, Brazilian Portuguese and French; dictionary.insights.ts
// spreads them. Thanks first, nobody ranked: names in name order, and no word for who gained nothing (D75).
// The kills words are the KvK recap's (D159 post 5).
export const insightsDebriefEn = {
  "debrief.link": "KvK debrief",
  "debrief.head": "KvK debrief",
  "debrief.lead":
    "The KvK of {date} on one screen, for the meeting after it. Nobody is ranked: names are in name order.",
  "debrief.none":
    "No KvK debrief yet. It shows after a KvK’s End reading of the last 4 weeks. Origin of the Curse weeks have none.",
  "debrief.back": "Back to Insights",
  "debrief.fought.attack": "Attack on server {server}",
  "debrief.fought.defence": "Defence at home",
  "debrief.last.head": "Last KvKs",
  "debrief.last.lead":
    "This KvK and the ones before it, for the whole alliance. Attack and defence are not alike, so each row says which it was.",
  "debrief.last.this": "This KvK",
  "debrief.last.noSide": "Side not set",
  "debrief.last.noSideOn": "Side not set, server {server}",
  "debrief.last.kills": "Kills gained together: {kills}",
  "debrief.last.gainers": "Members with kills gained: {n}",
  "debrief.last.of": "{n} of {m}",
  "debrief.last.might": "Might change: {change}",
  // Shared with the member’s own page (issue 1035): an unknown figure (D173 point 5).
  "lastKvk.unknown": "not known",
  "debrief.thanks.head": "Thanks",
  "debrief.thanks.lead": "Members with kills gained: {n} of {m}. Kills gained together: {kills}.",
  "debrief.thanks.none": "No kills gained are known for this KvK.",
  "debrief.thanks.support":
    "Kills come from defending and reinforcing too, so everyone counts. Well done, all of you!",
  "debrief.thanks.might": "Might {change}",
  "debrief.thanks.switched": "changed alliance",
  "debrief.thanks.mightNote":
    "Under each member’s kills: their might change from Start to End. Kills count attacking and defending.",
  "debrief.thanks.top": "The 5 biggest gains made {share} of the kills gained together.",
  "debrief.when.head": "When the kills came",
  "debrief.when.lead":
    "The kills gained together, by time (ST). The KvK runs {open}–{close}; the war is often decided in the first hour.",
  "debrief.when.prep": "Before {open}, from the Start",
  "debrief.when.kvk": "{open}–{close}, the KvK",
  "debrief.when.kvkToEnd": "{open} to the End, the KvK",
  "debrief.when.after": "After {close}, to the End",
  "debrief.when.unsplit": "No clear time",
  "debrief.when.unsplitNote":
    "Gains with no clear time: a reading lacks the member’s kills, their kills go down between readings, or the readings don’t add up to their gain above. They are never split by guess.",
  "debrief.when.missing":
    "No reading of the alliance at {time}, so the kills are not split by time.",
  "debrief.slots.head": "By 15 minutes",
  "debrief.slots.busiest":
    "Busiest 30 minutes: {from}–{to} ST, {kills} kills, {share} of the kills gained together.",
  "debrief.slots.noBusiest": "Too few readings to name the busiest 30 minutes.",
  "debrief.slots.key":
    "Shaded: the KvK, {open}–{close} ST. A hollow box: no update from the game. A line: no reading.",
  "debrief.slots.rest":
    "These columns and {rest} kills with no clear 15 minutes add up to the bars above. The game updates an alliance every 10 to 13 minutes, so a 15-minute column can hold two updates or none.",
  "debrief.slots.kills": "{kills} kills",
  "debrief.slots.line": "{kills} kills · {n} members gained kills",
  "debrief.slots.noUpdate": "No update from the game",
  "debrief.slots.noReading": "No reading",
  "debrief.slots.who": "Who gained kills, {from}–{to} ST ({n})",
  "debrief.mud.head": "Fighting in the mud",
  "debrief.mud.lead":
    "At each 15-minute reading of the KvK event, {from}–{to} ST: members whose city stood inside the Royal City’s square around the castle (X and Y {lo}–{hi}), on any server, attacking or defending. Only fight readings count: a fight reading is one where at least one of us was in the mud. A member who has already left while others are still in the mud shows as not in the mud there. From each member’s tracker history. It shows where a city stood, not what anyone fought. Not seen never counts against anyone, and this is never a score.",
  "debrief.mud.row": "{n} in the mud · {seen} with data",
  "debrief.mud.at": "{time} ST",
  "debrief.mud.none": "No tracker history covers this KvK’s war, so there is no data.",
  "debrief.mud.member": "Fighting in the mud at {n} of {m} fight readings · Not seen {k}",
  "debrief.mud.nofight": "No member was in the mud at any reading, so no fight is seen.",
  "debrief.mud.nofight.member": "Fighting in the mud: no fight seen",
  "debrief.mud.atFight": "{time} ST · fight",
  "debrief.mud.nodata": "Fighting in the mud: no data",
  "debrief.mud.fighting": "{out} fighting outside · {unknown} fighting, place unknown",
  "debrief.mud.fighting.unknown": "kills in this step not known",
  "debrief.mud.fighting.lead":
    "Fighting outside: a known city outside the mud, and kills gained from this reading to the next. Fighting, place unknown: kills gained with no place at this reading. Kills count only known gains, never a fall; a member with a place and no kills is just outside.",
  "debrief.mud.open": "Open a reading to see who, in name order.",
  "debrief.mud.who.inMud": "In the mud ({n})",
  "debrief.mud.who.outside": "Fighting outside ({n})",
  "debrief.mud.who.unknownPlace": "Fighting, place unknown ({n})",
  "debrief.place.member": "City stood, by fight reading: {places}",
  "debrief.place.wall": "by the castle wall {n}",
  "debrief.place.north": "near the north turret {n}",
  "debrief.place.east": "near the east turret {n}",
  "debrief.place.south": "near the south turret {n}",
  "debrief.place.west": "near the west turret {n}",
  "debrief.place.mud": "in the mud, away from the castle {n}",
  "debrief.place.outside": "outside the mud {n}",
  "debrief.place.note":
    "City stood: near a turret means within {near} tiles of its 3 × 3 footprint; by the castle wall means within {near} tiles of the castle’s 21 × 21 square, away from the turrets. Both are inside the mud, so they count in the line above. The game shows the map as a diamond, so the north turret is at the top. It says where a city stood at each fight reading, not what anyone attacked or whether they were told to be there.",
  "debrief.roll.head": "Roll call",
  "debrief.roll.lead": "The ✓ marks of this KvK’s {kind}, in name order.",
  "debrief.roll.empty": "No ✓ mark.",
  "debrief.roll.none": "No {kind} roll call for this KvK.",
  "debrief.recovery.head": "Recovery",
  "debrief.recovery.none": "The recovery shows from the first daily update after the KvK.",
  "debrief.opponent.head": "Opponent",
  "debrief.opponent.lead":
    "Server {server}, Start to End: {us} of our alliances, {them} of theirs.",
  "debrief.raid.lead": "Raid opponent {tag} (S{server}), Start to End of the raid:",
  "debrief.opponent.kills": "Kills gained",
  "debrief.opponent.might": "Might change",
  "debrief.opponent.sides": "{us} us · {them} them",
  "debrief.opponent.none": "No opponent for this KvK, or its End is not read yet.",
  "debrief.card.head": "Card for the leaders’ channel",
  "debrief.card.lead":
    "One picture of this debrief. It names only members who gained kills; the roll call and the map are counts.",
  "debrief.card.download": "Download the card",
  // The lead to the debrief on Home and Insights in the days after the KvK (issue 912).
  "debrief.lead.head": "KvK of {date}",
};

type DebriefWords = Record<keyof typeof insightsDebriefEn, string>;

export const insightsDebriefPt: DebriefWords = {
  "debrief.link": "Resumo da KvK",
  "debrief.head": "Resumo da KvK",
  "debrief.lead":
    "A KvK de {date} numa tela só, para a reunião depois dela. Ninguém é classificado: os nomes estão em ordem alfabética.",
  "debrief.none":
    "Ainda não há resumo da KvK. Ele aparece depois da leitura do Fim de uma KvK das últimas 4 semanas. Semanas de Origin of the Curse não têm resumo.",
  "debrief.back": "Voltar para Análises",
  "debrief.fought.attack": "Ataque no servidor {server}",
  "debrief.fought.defence": "Defesa em casa",
  "debrief.last.head": "Últimos KvKs",
  "debrief.last.lead":
    "Este KvK e os anteriores, da aliança inteira. Ataque e defesa não são iguais, então cada linha diz qual foi.",
  "debrief.last.this": "Este KvK",
  "debrief.last.noSide": "Lado não definido",
  "debrief.last.noSideOn": "Lado não definido, servidor {server}",
  "debrief.last.kills": "Kills ganhos juntos: {kills}",
  "debrief.last.gainers": "Membros com kills ganhos: {n}",
  "debrief.last.of": "{n} de {m}",
  "debrief.last.might": "Mudança de Might: {change}",
  "lastKvk.unknown": "não conhecido",
  "debrief.thanks.head": "Obrigado",
  "debrief.thanks.lead": "Membros com kills ganhos: {n} de {m}. Kills ganhos juntos: {kills}.",
  "debrief.thanks.none": "Nenhum kill ganho é conhecido nesta KvK.",
  "debrief.thanks.support":
    "Kills também vêm de defender e de reforçar, então todo mundo conta. Muito bem, todos vocês!",
  "debrief.thanks.might": "Might {change}",
  "debrief.thanks.switched": "trocou aliança",
  "debrief.thanks.mightNote":
    "Abaixo dos kills de cada membro: a mudança de Might do Início ao Fim. Kills contam ao atacar e ao defender.",
  "debrief.thanks.top": "Os 5 maiores ganhos somaram {share} dos kills ganhos juntos.",
  "debrief.when.head": "Quando vieram os kills",
  "debrief.when.lead":
    "Os kills ganhos juntos, por horário (ST). A KvK vai das {open} às {close}; a guerra costuma ser decidida na primeira hora.",
  "debrief.when.prep": "Antes das {open}, desde o Início",
  "debrief.when.kvk": "{open}–{close}, a KvK",
  "debrief.when.kvkToEnd": "Das {open} ao Fim, a KvK",
  "debrief.when.after": "Depois das {close}, até o Fim",
  "debrief.when.unsplit": "Sem horário claro",
  "debrief.when.unsplitNote":
    "Ganhos sem horário claro: uma leitura não tem os kills do membro, os kills dele caem entre leituras, ou as leituras não somam o ganho mostrado acima. Eles nunca são divididos por palpite.",
  "debrief.when.missing":
    "Nenhuma leitura da aliança às {time}, então os kills não são divididos por horário.",
  "debrief.slots.head": "A cada 15 minutos",
  "debrief.slots.busiest":
    "30 minutos mais movimentados: {from}–{to} ST, {kills} kills, {share} dos kills ganhos juntos.",
  "debrief.slots.noBusiest": "Leituras de menos para apontar os 30 minutos mais movimentados.",
  "debrief.slots.key":
    "Sombreado: a KvK, {open}–{close} ST. Caixa vazada: sem atualização do jogo. Linha: sem leitura.",
  "debrief.slots.rest":
    "Estas colunas e {rest} kills sem 15 minutos claros somam as barras acima. O jogo atualiza uma aliança a cada 10 a 13 minutos, então uma coluna de 15 minutos pode ter duas atualizações ou nenhuma.",
  "debrief.slots.kills": "{kills} kills",
  "debrief.slots.line": "{kills} kills · {n} membros ganharam kills",
  "debrief.slots.noUpdate": "Sem atualização do jogo",
  "debrief.slots.noReading": "Sem leitura",
  "debrief.slots.who": "Quem ganhou kills, {from}–{to} ST ({n})",
  "debrief.mud.head": "Fighting in the mud",
  "debrief.mud.lead":
    "Em cada leitura de 15 minutos do evento da KvK, {from}–{to} ST: membros cuja cidade estava dentro do quadrado da Cidade Real em volta do castelo (X e Y {lo}–{hi}), em qualquer servidor, atacando ou defendendo. Só as leituras de luta contam: uma leitura de luta é aquela em que pelo menos um dos nossos aparece em Fighting in the mud. Um membro que já saiu enquanto outros ainda estão lá aparece como fora nessa leitura. Vem do histórico de cada membro no tracker. Mostra onde a cidade estava, não contra o que alguém lutou. Não visto nunca conta contra ninguém, e isto nunca é uma pontuação.",
  "debrief.mud.row": "{n} em Fighting in the mud · {seen} com dados",
  "debrief.mud.at": "{time} ST",
  "debrief.mud.none": "Nenhum histórico do tracker cobre a guerra desta KvK, então não há dados.",
  "debrief.mud.member": "Fighting in the mud em {n} de {m} leituras de luta · Não visto {k}",
  "debrief.mud.nofight":
    "Nenhum membro aparece em Fighting in the mud em nenhuma leitura, então nenhuma luta foi vista.",
  "debrief.mud.nofight.member": "Fighting in the mud: nenhuma luta vista",
  "debrief.mud.atFight": "{time} ST · luta",
  "debrief.mud.nodata": "Fighting in the mud: sem dados",
  "debrief.mud.fighting": "{out} lutando fora · {unknown} lutando, lugar desconhecido",
  "debrief.mud.fighting.unknown": "kills deste intervalo desconhecidos",
  "debrief.mud.fighting.lead":
    "Lutando fora: cidade conhecida fora de Fighting in the mud, com kills ganhos desta leitura até a próxima. Lutando, lugar desconhecido: kills ganhos sem lugar nesta leitura. Só contam ganhos conhecidos, nunca uma queda; um membro com lugar e sem kills está apenas fora.",
  "debrief.mud.open": "Abra uma leitura para ver quem, em ordem de nome.",
  "debrief.mud.who.inMud": "Em Fighting in the mud ({n})",
  "debrief.mud.who.outside": "Lutando fora ({n})",
  "debrief.mud.who.unknownPlace": "Lutando, lugar desconhecido ({n})",
  "debrief.place.member": "Cidade estava, por leitura de luta: {places}",
  "debrief.place.wall": "junto à muralha do castelo {n}",
  "debrief.place.north": "perto da torre norte {n}",
  "debrief.place.east": "perto da torre leste {n}",
  "debrief.place.south": "perto da torre sul {n}",
  "debrief.place.west": "perto da torre oeste {n}",
  "debrief.place.mud": "em Fighting in the mud, longe do castelo {n}",
  "debrief.place.outside": "fora de Fighting in the mud {n}",
  "debrief.place.note":
    "Cidade estava: perto de uma torre quer dizer a até {near} casas da área 3 × 3 dela; junto à muralha do castelo quer dizer a até {near} casas do quadrado 21 × 21 do castelo, longe das torres. Os dois ficam dentro de Fighting in the mud, então contam na linha acima. O jogo mostra o mapa como um losango, então a torre norte fica no alto. Diz onde uma cidade estava em cada leitura de luta, não o que alguém atacou nem se mandaram a pessoa ficar ali.",
  "debrief.roll.head": "Chamada",
  "debrief.roll.lead": "As marcas ✓ da {kind} desta KvK, em ordem alfabética.",
  "debrief.roll.empty": "Nenhuma marca ✓.",
  "debrief.roll.none": "Nenhuma chamada de {kind} nesta KvK.",
  "debrief.recovery.head": "Recuperação",
  "debrief.recovery.none":
    "A recuperação aparece a partir da primeira atualização diária depois da KvK.",
  "debrief.opponent.head": "Adversário",
  "debrief.opponent.lead":
    "Servidor {server}, do Início ao Fim: {us} das nossas alianças, {them} das deles.",
  "debrief.raid.lead": "Adversário do ataque {tag} (S{server}), do Início ao Fim do ataque:",
  "debrief.opponent.kills": "Kills ganhos",
  "debrief.opponent.might": "Mudança de Might",
  "debrief.opponent.sides": "{us} nós · {them} eles",
  "debrief.opponent.none": "Nenhum adversário nesta KvK, ou o Fim dela ainda não foi lido.",
  "debrief.card.head": "Cartão para o canal dos líderes",
  "debrief.card.lead":
    "Uma imagem deste resumo. Ela só nomeia membros que ganharam kills; a chamada e o mapa são contagens.",
  "debrief.card.download": "Baixar o cartão",
  "debrief.lead.head": "KvK de {date}",
};

export const insightsDebriefFr: DebriefWords = {
  "debrief.link": "Bilan de la KvK",
  "debrief.head": "Bilan de la KvK",
  "debrief.lead":
    "La KvK du {date} sur un seul écran, pour la réunion qui la suit. Personne n’est classé : les noms sont dans l’ordre alphabétique.",
  "debrief.none":
    "Pas encore de bilan de la KvK. Il s’affiche après le relevé de fin d’une KvK des 4 dernières semaines. Les semaines d’Origin of the Curse n’en ont pas.",
  "debrief.back": "Retour aux Analyses",
  "debrief.fought.attack": "Attaque sur le serveur {server}",
  "debrief.fought.defence": "Défense à domicile",
  "debrief.last.head": "Dernières KvK",
  "debrief.last.lead":
    "Cette KvK et les précédentes, pour toute l’alliance. L’attaque et la défense ne sont pas pareilles : chaque ligne indique laquelle c’était.",
  "debrief.last.this": "Cette KvK",
  "debrief.last.noSide": "Camp non défini",
  "debrief.last.noSideOn": "Camp non défini, serveur {server}",
  "debrief.last.kills": "Kills gagnés ensemble : {kills}",
  "debrief.last.gainers": "Membres ayant gagné des Kills : {n}",
  "debrief.last.of": "{n} sur {m}",
  "debrief.last.might": "Variation de Might : {change}",
  "lastKvk.unknown": "inconnu",
  "debrief.thanks.head": "Merci",
  "debrief.thanks.lead":
    "Membres ayant gagné des Kills : {n} sur {m}. Kills gagnés ensemble : {kills}.",
  "debrief.thanks.none": "Aucun Kill gagné n’est connu pour cette KvK.",
  "debrief.thanks.support":
    "Les Kills viennent aussi de la défense et du renfort, donc tout le monde compte. Bravo à tous !",
  "debrief.thanks.might": "Might {change}",
  "debrief.thanks.switched": "changé d’alliance",
  "debrief.thanks.mightNote":
    "Sous les Kills de chaque membre : sa variation de Might du début à la fin. Les Kills comptent en attaque et en défense.",
  "debrief.thanks.top": "Les 5 plus grands gains font {share} des Kills gagnés ensemble.",
  "debrief.when.head": "Quand les Kills sont venus",
  "debrief.when.lead":
    "Les Kills gagnés ensemble, par heure (ST). La KvK dure de {open} à {close} ; la guerre se décide souvent dans la première heure.",
  "debrief.when.prep": "Avant {open}, depuis le début",
  "debrief.when.kvk": "{open}–{close}, la KvK",
  "debrief.when.kvkToEnd": "De {open} à la fin, la KvK",
  "debrief.when.after": "Après {close}, jusqu’à la fin",
  "debrief.when.unsplit": "Sans heure claire",
  "debrief.when.unsplitNote":
    "Gains sans heure claire : un relevé n’a pas les Kills du membre, ses Kills baissent entre deux relevés, ou les relevés ne donnent pas son gain ci-dessus. Ils ne sont jamais répartis par estimation.",
  "debrief.when.missing":
    "Aucun relevé de l’alliance à {time}, donc les Kills ne sont pas répartis par heure.",
  "debrief.slots.head": "Par 15 minutes",
  "debrief.slots.busiest":
    "Les 30 minutes les plus chargées : {from}–{to} ST, {kills} Kills, {share} des Kills gagnés ensemble.",
  "debrief.slots.noBusiest": "Trop peu de relevés pour nommer les 30 minutes les plus chargées.",
  "debrief.slots.key":
    "En grisé : la KvK, {open}–{close} ST. Une case creuse : pas de mise à jour du jeu. Un trait : aucun relevé.",
  "debrief.slots.rest":
    "Ces colonnes et {rest} Kills sans quart d’heure clair donnent les barres ci-dessus. Le jeu met à jour une alliance toutes les 10 à 13 minutes, donc une colonne de 15 minutes peut contenir deux mises à jour ou aucune.",
  "debrief.slots.kills": "{kills} Kills",
  "debrief.slots.line": "{kills} Kills · {n} membres ont gagné des Kills",
  "debrief.slots.noUpdate": "Pas de mise à jour du jeu",
  "debrief.slots.noReading": "Aucun relevé",
  "debrief.slots.who": "Qui a gagné des Kills, {from}–{to} ST ({n})",
  "debrief.mud.head": "Fighting in the mud",
  "debrief.mud.lead":
    "À chaque relevé de 15 minutes de l’événement KvK, {from}–{to} ST : les membres dont la ville se trouvait dans le carré de la Cité royale autour du château (X et Y {lo}–{hi}), sur n’importe quel serveur, en attaque ou en défense. Seuls les relevés de combat comptent : un relevé de combat est un relevé où au moins l’un des nôtres était en Fighting in the mud. Un membre déjà parti alors que d’autres y sont encore apparaît comme absent de la zone à ce relevé. D’après l’historique de chaque membre dans le tracker. Cela montre où se trouvait une ville, pas contre quoi quelqu’un s’est battu. Non vu ne compte jamais contre personne, et ce n’est jamais un score.",
  "debrief.mud.row": "{n} en Fighting in the mud · {seen} avec données",
  "debrief.mud.at": "{time} ST",
  "debrief.mud.none":
    "Aucun historique du tracker ne couvre la guerre de cette KvK : pas de données.",
  "debrief.mud.member": "Fighting in the mud à {n} relevés de combat sur {m} · Non vu {k}",
  "debrief.mud.nofight":
    "Aucun membre n’était en Fighting in the mud à aucun relevé : aucun combat n’est vu.",
  "debrief.mud.nofight.member": "Fighting in the mud : aucun combat vu",
  "debrief.mud.atFight": "{time} ST · combat",
  "debrief.mud.nodata": "Fighting in the mud : pas de données",
  "debrief.mud.fighting": "{out} combattent dehors · {unknown} combattent, lieu inconnu",
  "debrief.mud.fighting.unknown": "Kills de cet intervalle inconnus",
  "debrief.mud.fighting.lead":
    "Combattent dehors : une ville connue hors de Fighting in the mud, avec des Kills gagnés de ce relevé au suivant. Combattent, lieu inconnu : des Kills gagnés sans lieu à ce relevé. Seuls les gains connus comptent, jamais une baisse ; un membre avec un lieu et sans Kills est seulement dehors.",
  "debrief.mud.open": "Ouvrez un relevé pour voir qui, par ordre de nom.",
  "debrief.mud.who.inMud": "En Fighting in the mud ({n})",
  "debrief.mud.who.outside": "Combattent dehors ({n})",
  "debrief.mud.who.unknownPlace": "Combattent, lieu inconnu ({n})",
  "debrief.place.member": "Ville, par relevé de combat : {places}",
  "debrief.place.wall": "au pied du mur du château {n}",
  "debrief.place.north": "près de la tourelle nord {n}",
  "debrief.place.east": "près de la tourelle est {n}",
  "debrief.place.south": "près de la tourelle sud {n}",
  "debrief.place.west": "près de la tourelle ouest {n}",
  "debrief.place.mud": "en Fighting in the mud, loin du château {n}",
  "debrief.place.outside": "hors de Fighting in the mud {n}",
  "debrief.place.note":
    "Ville : près d’une tourelle veut dire à {near} cases ou moins de son emprise 3 × 3 ; au pied du mur du château veut dire à {near} cases ou moins du carré 21 × 21 du château, loin des tourelles. Les deux sont dans Fighting in the mud, donc ils comptent dans la ligne au-dessus. Le jeu montre la carte en losange, donc la tourelle nord est en haut. Cela dit où se trouvait une ville à chaque relevé de combat, pas ce que quelqu’un a attaqué ni si on lui avait demandé d’être là.",
  "debrief.roll.head": "Appel",
  "debrief.roll.lead": "Les marques ✓ de la {kind} de cette KvK, dans l’ordre alphabétique.",
  "debrief.roll.empty": "Aucune marque ✓.",
  "debrief.roll.none": "Pas d’appel de {kind} pour cette KvK.",
  "debrief.recovery.head": "Reprise",
  "debrief.recovery.none":
    "La reprise s’affiche dès la première mise à jour quotidienne après la KvK.",
  "debrief.opponent.head": "Adversaire",
  "debrief.opponent.lead":
    "Serveur {server}, du début à la fin : {us} de nos alliances, {them} des leurs.",
  "debrief.raid.lead": "Adversaire du raid {tag} (S{server}), du début à la fin du raid :",
  "debrief.opponent.kills": "Kills gagnés",
  "debrief.opponent.might": "Variation de Might",
  "debrief.opponent.sides": "{us} nous · {them} eux",
  "debrief.opponent.none": "Pas d’adversaire pour cette KvK, ou sa fin n’est pas encore lue.",
  "debrief.card.head": "Carte pour le salon des chefs",
  "debrief.card.lead":
    "Une image de ce bilan. Elle ne nomme que les membres qui ont gagné des Kills ; l’appel et la carte sont des nombres.",
  "debrief.card.download": "Télécharger la carte",
  "debrief.lead.head": "KvK du {date}",
};
