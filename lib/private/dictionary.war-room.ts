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
  "warRoom.kept":
    "A room is deleted 30 days after its last change: an alliance joining or leaving, or a city planned or taken off a plan.",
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
  "warRoom.map.head": "The room’s map",
  "warRoom.map.noteShort": "Last known areas, may be hours or days old",
  "warRoom.map.note":
    "Each alliance’s area is the centre of its members’ last known places in its newest daily update, drawn when at least 3 of them have a place. A place may be hours or days old. An area is not a member’s base and not where anyone is now.",
  "warRoom.map.plot":
    "Map of the room’s alliances’ last known areas. Arrow keys move it, + and − zoom, 0 fits. Every area is also in the list under it.",
  "warRoom.map.area": "Last known area: X {x}, Y {y} · {n} members",
  "warRoom.map.noArea": "No area: fewer than 3 members with a place in the newest daily update",
  "warRoom.map.at": "Tracker data of {date}, newest {time} ST; some alliances’ data may be older.",
  "warRoom.map.legend.area":
    "TAG · n: an alliance of this room, at the centre of its members’ last known places",
  "warRoom.map.legend.city":
    "A city, 13 × 13 map squares, to scale; lighter while no alliance of this room plans it",
  "warRoom.map.inView": "Alliances in view: {list}",
  "warRoom.map.hidden": "Our members are hidden on this map.",
  "warRoom.map.shown": "Our members are shown. Only your alliance sees them.",
  "warRoom.map.show": "Show our members",
  "warRoom.map.hide": "Hide our members",
  "warRoom.map.only":
    "Only your alliance sees its members here, each at their last known place. The other alliances see your area, never a member.",
  "warRoom.map.legend.planned":
    "[TAG]: a city planned for an alliance of this room, not who holds it; your alliance’s tag is ruled in plum",
  "warRoom.map.legend.contested": "[TAG] / [TAG]: contested, planned for two or more alliances",
  "warRoom.cities.head": "Cities planned",
  "warRoom.cities.lead":
    "Mark the cities your alliance plans to take. Every alliance in the room sees each plan with its tag. A plan never says who holds a city.",
  "warRoom.cities.none": "No city is planned in this room yet.",
  "warRoom.cities.city": "Lv{level} · X {x}, Y {y}",
  "warRoom.cities.for": "Planned for {tags}",
  "warRoom.cities.contested": "Contested: planned for {tags}",
  "warRoom.cities.pick": "City to plan",
  "warRoom.cities.choose": "Choose a city",
  "warRoom.cities.level": "Lv{level} cities",
  "warRoom.cities.option": "{city} · planned for {tags}",
  "warRoom.cities.go": "Plan this city",
  "warRoom.cities.drop": "Take off our plan",
  "warRoom.cities.dropAsk": "Take {city} off your alliance’s plan?",
  "warRoom.cities.flag.over":
    "Your alliance plans more than {limit} cities. In the game, an alliance holds at most {limit}.",
  "warRoom.cities.flag.first":
    "None of your alliance’s planned cities is Lv1. In the game, an alliance that holds no city yet starts with a Lv1 city.",
  "warRoom.cities.flag.apart":
    "{city}: its region doesn’t touch the region of another city your alliance plans (borders measured in the game). In the game, a new city’s region must touch the region of a city the alliance holds.",
  "warRoom.cities.flag.note": "These are the game’s rules, to help the plan. Nothing is blocked.",
  "warRoom.cities.talk":
    "A contested city is planned by more than one alliance. Agree in the room who takes it; each alliance can take only its own plan off.",
  "warRoom.png.export": "Save the city plan as a picture",
  "warRoom.png.hint":
    "A PNG to post in Discord: the cities planned with the alliances’ tags, the castle and the mud. No member and no alliance’s area is in it.",
  "warRoom.png.title": "City plan · {tags}",
  "warRoom.png.date": "{date}, {time} ST",
  "warRoom.png.note":
    "Planned, not held: the plan of the alliances in this room, not who holds a city.",
  "warRoom.png.axes": "X, Y = a city’s middle tile. The game shows the map turned; go by X and Y.",
  "warRoom.png.planned": "Planned city, with its alliance’s tag",
  "warRoom.png.contested": "Contested: planned for two or more alliances",
  "warRoom.png.stamp": "Planned, not held",
  "warRoom.png.tag": "{tags} · Lv{level}",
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
    "Uma sala é apagada 30 dias depois da sua última mudança: uma aliança entrando ou saindo, ou uma cidade planejada ou retirada de um plano.",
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
  "warRoom.map.head": "O mapa da sala",
  "warRoom.map.noteShort": "Últimas áreas conhecidas, podem ter horas ou dias",
  "warRoom.map.note":
    "A área de cada aliança é o centro dos últimos lugares conhecidos dos seus membros na atualização diária mais recente, desenhada quando pelo menos 3 deles têm um lugar. Um lugar pode ter horas ou dias. Uma área não é a base de um membro nem onde alguém está agora.",
  "warRoom.map.plot":
    "Mapa das últimas áreas conhecidas das alianças da sala. As setas movem, + e − dão zoom, 0 enquadra. Toda área também está na lista abaixo.",
  "warRoom.map.area": "Última área conhecida: X {x}, Y {y} · {n} membros",
  "warRoom.map.noArea": "Sem área: menos de 3 membros com lugar na atualização diária mais recente",
  "warRoom.map.at":
    "Dados do rastreador de {date}, o mais recente às {time} ST; os de algumas alianças podem ser mais antigos.",
  "warRoom.map.legend.area":
    "TAG · n: uma aliança desta sala, no centro dos últimos lugares conhecidos dos seus membros",
  "warRoom.map.legend.city":
    "Uma cidade, 13 × 13 quadrados do mapa, em escala; mais clara enquanto nenhuma aliança desta sala a planeja",
  "warRoom.map.inView": "Alianças à vista: {list}",
  "warRoom.map.hidden": "Nossos membros estão ocultos neste mapa.",
  "warRoom.map.shown": "Nossos membros estão à mostra. Só a sua aliança os vê.",
  "warRoom.map.show": "Mostrar nossos membros",
  "warRoom.map.hide": "Ocultar nossos membros",
  "warRoom.map.only":
    "Só a sua aliança vê os seus membros aqui, cada um no último lugar conhecido. As outras alianças veem a sua área, nunca um membro.",
  "warRoom.map.legend.planned":
    "[TAG]: uma cidade planejada para uma aliança desta sala, não quem a detém; a tag da sua aliança aparece em ameixa",
  "warRoom.map.legend.contested": "[TAG] / [TAG]: disputada, planejada para duas ou mais alianças",
  "warRoom.cities.head": "Cidades planejadas",
  "warRoom.cities.lead":
    "Marque as cidades que sua aliança planeja tomar. Toda aliança da sala vê cada plano com a tag dela. Um plano nunca diz quem tem uma cidade.",
  "warRoom.cities.none": "Nenhuma cidade está planejada nesta sala ainda.",
  "warRoom.cities.city": "Lv{level} · X {x}, Y {y}",
  "warRoom.cities.for": "Planejada para {tags}",
  "warRoom.cities.contested": "Disputada: planejada para {tags}",
  "warRoom.cities.pick": "Cidade a planejar",
  "warRoom.cities.choose": "Escolha uma cidade",
  "warRoom.cities.level": "Cidades Lv{level}",
  "warRoom.cities.option": "{city} · planejada para {tags}",
  "warRoom.cities.go": "Planejar esta cidade",
  "warRoom.cities.drop": "Tirar do nosso plano",
  "warRoom.cities.dropAsk": "Tirar {city} do plano da sua aliança?",
  "warRoom.cities.flag.over":
    "Sua aliança planeja mais de {limit} cidades. No jogo, uma aliança tem no máximo {limit}.",
  "warRoom.cities.flag.first":
    "Nenhuma cidade planejada da sua aliança é Lv1. No jogo, uma aliança que ainda não tem cidade começa com uma cidade Lv1.",
  "warRoom.cities.flag.apart":
    "{city}: a região dela não faz fronteira com a região de outra cidade que sua aliança planeja (fronteiras medidas no jogo). No jogo, a região de uma cidade nova precisa fazer fronteira com a de uma cidade que a aliança tem.",
  "warRoom.cities.flag.note": "São as regras do jogo, para ajudar o plano. Nada é bloqueado.",
  "warRoom.cities.talk":
    "Uma cidade disputada é planejada por mais de uma aliança. Combine na sala quem a toma; cada aliança só pode tirar o próprio plano.",
  "warRoom.png.export": "Salvar o plano de cidades como imagem",
  "warRoom.png.hint":
    "Um PNG para postar no Discord: as cidades planejadas com as tags das alianças, o castelo e o mud. Nenhum membro e nenhuma área de aliança aparecem nele.",
  "warRoom.png.title": "Plano de cidades · {tags}",
  "warRoom.png.date": "{date}, {time} ST",
  "warRoom.png.note":
    "Planejada, não detida: o plano das alianças desta sala, não quem detém uma cidade.",
  "warRoom.png.axes":
    "X, Y = o quadrado central de uma cidade. O jogo mostra o mapa girado; use X e Y.",
  "warRoom.png.planned": "Cidade planejada, com a tag da aliança",
  "warRoom.png.contested": "Disputada: planejada para duas ou mais alianças",
  "warRoom.png.stamp": "Planejada, não detida",
  "warRoom.png.tag": "{tags} · Lv{level}",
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
    "Une salle est supprimée 30 jours après sa dernière modification : arrivée ou départ d’une alliance, ou ville prévue ou retirée d’un plan.",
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
  "warRoom.map.head": "La carte de la salle",
  "warRoom.map.noteShort": "Dernières zones connues, parfois vieilles de plusieurs heures ou jours",
  "warRoom.map.note":
    "La zone de chaque alliance est le centre des dernières positions connues de ses membres dans sa mise à jour quotidienne la plus récente, tracée quand au moins 3 d’entre eux ont une position. Une position peut dater de plusieurs heures ou jours. Une zone n’est pas la base d’un membre, ni l’endroit où quelqu’un se trouve maintenant.",
  "warRoom.map.plot":
    "Carte des dernières zones connues des alliances de la salle. Les flèches la déplacent, + et − zooment, 0 recadre. Chaque zone est aussi dans la liste dessous.",
  "warRoom.map.area": "Dernière zone connue : X {x}, Y {y} · {n} membres",
  "warRoom.map.noArea":
    "Pas de zone : moins de 3 membres avec une position dans la mise à jour quotidienne la plus récente",
  "warRoom.map.at":
    "Données du tracker du {date}, la plus récente à {time} ST ; celles de certaines alliances peuvent être plus anciennes.",
  "warRoom.map.legend.area":
    "TAG · n : une alliance de cette salle, au centre des dernières positions connues de ses membres",
  "warRoom.map.legend.city":
    "Une ville, 13 × 13 cases de la carte, à l’échelle ; plus pâle tant qu’aucune alliance de cette salle ne la prévoit",
  "warRoom.map.inView": "Alliances visibles : {list}",
  "warRoom.map.hidden": "Nos membres sont masqués sur cette carte.",
  "warRoom.map.shown": "Nos membres sont affichés. Seule votre alliance les voit.",
  "warRoom.map.show": "Afficher nos membres",
  "warRoom.map.hide": "Masquer nos membres",
  "warRoom.map.only":
    "Seule votre alliance voit ses membres ici, chacun à sa dernière position connue. Les autres alliances voient votre zone, jamais un membre.",
  "warRoom.map.legend.planned":
    "[TAG] : une ville prévue pour une alliance de cette salle, sans dire qui la tient ; le tag de votre alliance est souligné en prune",
  "warRoom.map.legend.contested": "[TAG] / [TAG] : disputée, prévue pour deux alliances ou plus",
  "warRoom.cities.head": "Villes prévues",
  "warRoom.cities.lead":
    "Marquez les villes que votre alliance prévoit de prendre. Chaque alliance de la salle voit chaque plan avec son tag. Un plan ne dit jamais qui tient une ville.",
  "warRoom.cities.none": "Aucune ville n’est encore prévue dans cette salle.",
  "warRoom.cities.city": "Lv{level} · X {x}, Y {y}",
  "warRoom.cities.for": "Prévue pour {tags}",
  "warRoom.cities.contested": "Disputée : prévue pour {tags}",
  "warRoom.cities.pick": "Ville à prévoir",
  "warRoom.cities.choose": "Choisissez une ville",
  "warRoom.cities.level": "Villes Lv{level}",
  "warRoom.cities.option": "{city} · prévue pour {tags}",
  "warRoom.cities.go": "Prévoir cette ville",
  "warRoom.cities.drop": "Retirer de notre plan",
  "warRoom.cities.dropAsk": "Retirer {city} du plan de votre alliance ?",
  "warRoom.cities.flag.over":
    "Votre alliance prévoit plus de {limit} villes. Dans le jeu, une alliance en tient au plus {limit}.",
  "warRoom.cities.flag.first":
    "Aucune ville prévue par votre alliance n’est Lv1. Dans le jeu, une alliance qui ne tient encore aucune ville commence par une ville Lv1.",
  "warRoom.cities.flag.apart":
    "{city} : sa région ne touche celle d’aucune autre ville que votre alliance prévoit (bordures mesurées dans le jeu). Dans le jeu, la région d’une nouvelle ville doit toucher celle d’une ville que l’alliance tient.",
  "warRoom.cities.flag.note": "Ce sont les règles du jeu, pour aider le plan. Rien n’est bloqué.",
  "warRoom.cities.talk":
    "Une ville disputée est prévue par plus d’une alliance. Convenez dans la salle qui la prend ; chaque alliance ne peut retirer que son propre plan.",
  "warRoom.png.export": "Enregistrer le plan des villes en image",
  "warRoom.png.hint":
    "Un PNG à publier sur Discord : les villes prévues avec les tags des alliances, le château et le mud. Aucun membre et aucune zone d’alliance n’y figure.",
  "warRoom.png.title": "Plan des villes · {tags}",
  "warRoom.png.date": "{date}, {time} ST",
  "warRoom.png.note":
    "Prévu, pas tenu : le plan des alliances de cette salle, pas qui tient une ville.",
  "warRoom.png.axes":
    "X, Y = la case centrale d’une ville. Le jeu montre la carte tournée ; repérez-vous avec X et Y.",
  "warRoom.png.planned": "Ville prévue, avec le tag de son alliance",
  "warRoom.png.contested": "Disputée : prévue pour deux alliances ou plus",
  "warRoom.png.stamp": "Prévu, pas tenu",
  "warRoom.png.tag": "{tags} · Lv{level}",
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
    "Комната удаляется через 30 дней после её последнего изменения: альянс вошёл или вышел, город запланирован или снят с плана.",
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
  "warRoom.map.head": "Карта комнаты",
  "warRoom.map.noteShort": "Последние известные зоны, могут быть давностью в часы или дни",
  "warRoom.map.note":
    "Зона альянса — это центр последних известных мест его участников в самом новом ежедневном обновлении; она рисуется, когда место есть хотя бы у 3 из них. Место может быть давностью в часы или дни. Зона — не база участника и не то, где кто-то находится сейчас.",
  "warRoom.map.plot":
    "Карта последних известных зон альянсов комнаты. Стрелки двигают её, + и − меняют масштаб, 0 показывает всё. Каждая зона есть и в списке под картой.",
  "warRoom.map.area": "Последняя известная зона: X {x}, Y {y} · участников: {n}",
  "warRoom.map.noArea":
    "Зоны нет: меньше 3 участников с местом в самом новом ежедневном обновлении",
  "warRoom.map.at":
    "Данные трекера за {date}, самые новые в {time} ST; данные некоторых альянсов могут быть старше.",
  "warRoom.map.legend.area":
    "TAG · n: альянс этой комнаты, в центре последних известных мест его участников",
  "warRoom.map.legend.city":
    "Город, 13 × 13 клеток карты, в масштабе; светлее, пока ни один альянс этой комнаты его не планирует",
  "warRoom.map.inView": "Альянсы в поле зрения: {list}",
  "warRoom.map.hidden": "Наши участники скрыты на этой карте.",
  "warRoom.map.shown": "Наши участники показаны. Их видит только ваш альянс.",
  "warRoom.map.show": "Показать наших участников",
  "warRoom.map.hide": "Скрыть наших участников",
  "warRoom.map.only":
    "Только ваш альянс видит здесь своих участников, каждого в последнем известном месте. Другие альянсы видят вашу зону, но никогда не участника.",
  "warRoom.map.legend.planned":
    "[TAG]: город, запланированный для альянса этой комнаты, без указания, кто его держит; тег вашего альянса выделен сливовым цветом",
  "warRoom.map.legend.contested": "[TAG] / [TAG]: спорный, запланирован для двух и более альянсов",
  "warRoom.cities.head": "Запланированные города",
  "warRoom.cities.lead":
    "Отметьте города, которые ваш альянс планирует взять. Каждый альянс в комнате видит каждый план с его тегом. План никогда не говорит, кто держит город.",
  "warRoom.cities.none": "В этой комнате пока ни один город не запланирован.",
  "warRoom.cities.city": "Lv{level} · X {x}, Y {y}",
  "warRoom.cities.for": "Запланирован для {tags}",
  "warRoom.cities.contested": "Спорный: запланирован для {tags}",
  "warRoom.cities.pick": "Город для плана",
  "warRoom.cities.choose": "Выберите город",
  "warRoom.cities.level": "Города Lv{level}",
  "warRoom.cities.option": "{city} · запланирован для {tags}",
  "warRoom.cities.go": "Запланировать город",
  "warRoom.cities.drop": "Снять с нашего плана",
  "warRoom.cities.dropAsk": "Снять {city} с плана вашего альянса?",
  "warRoom.cities.flag.over":
    "Ваш альянс планирует больше {limit} городов. В игре у альянса может быть не больше {limit}.",
  "warRoom.cities.flag.first":
    "Ни один из запланированных городов вашего альянса не Lv1. В игре альянс, у которого пока нет ни одного города, начинает с города Lv1.",
  "warRoom.cities.flag.apart":
    "{city}: его территория не граничит с территорией другого города из плана вашего альянса (границы измерены в игре). В игре территория нового города должна граничить с территорией города, который держит альянс.",
  "warRoom.cities.flag.note": "Это правила игры, для помощи в плане. Ничего не блокируется.",
  "warRoom.cities.talk":
    "Спорный город планируют сразу несколько альянсов. Договоритесь в комнате, кто его возьмёт; каждый альянс может снять только свой план.",
  "warRoom.png.export": "Сохранить план городов как картинку",
  "warRoom.png.hint":
    "PNG для публикации в Discord: запланированные города с тегами альянсов, замок и mud. Ни участников, ни зон альянсов на ней нет.",
  "warRoom.png.title": "План городов · {tags}",
  "warRoom.png.date": "{date}, {time} ST",
  "warRoom.png.note":
    "Запланировано, не занято: план альянсов этой комнаты, а не то, кто держит город.",
  "warRoom.png.axes":
    "X, Y = средняя клетка города. Игра показывает карту повёрнутой; ориентируйтесь по X и Y.",
  "warRoom.png.planned": "Запланированный город, с тегом его альянса",
  "warRoom.png.contested": "Спорный: запланирован для двух и более альянсов",
  "warRoom.png.stamp": "Запланировано, не занято",
  "warRoom.png.tag": "{tags} · Lv{level}",
};
