// The desk's map plans (issue 1029, D176) in English, Brazilian Portuguese and French: one module the three
// workspace dictionaries spread. A spot is "kept for" a member, never assigned as a rank (D75); members do not
// see plans yet. French puts a space before : ; ? !.
export const mapPlanEn = {
  "mapPlan.title": "Map plans",
  "mapPlan.lead":
    "Plan where the alliance places its sanctuaries. Every officer sees and edits these plans. Members don’t see them yet.",
  "mapPlan.open": "Map plans: plan placements on the map",
  "mapPlan.back": "Map plans",
  "mapPlan.none": "No plans yet.",
  "mapPlan.spots.one": "{n} spot",
  "mapPlan.spots.other": "{n} spots",
  "mapPlan.edited": "Last edited by {who}, {when}",
  "mapPlan.editedNobody": "Last edited {when}",
  "mapPlan.kind": "Type",
  "mapPlan.kind.day": "Day-to-day",
  "mapPlan.kind.kvk": "KvK",
  "mapPlan.name": "Name",
  "mapPlan.new.head": "New plan",
  "mapPlan.new.create": "Create plan",
  "mapPlan.new.creating": "Creating…",
  "mapPlan.new.failed": "Couldn’t create the plan. Try again.",
  "mapPlan.start": "Start",
  "mapPlan.start.empty": "Start empty",
  "mapPlan.start.places": "Start from last known places",
  "mapPlan.start.placesHint":
    "Each member gets a spot at their newest last known place from the tracker, kept for them. Places can be hours or days old. One server is copied, never a mix: on a KvK plan, the server set for the next KvK; otherwise, or when none is set, the server where most members’ newest places are. Anyone with no place, on another server, or on a place the game refuses is listed for you to place by hand.",
  "mapPlan.start.line":
    "Started from members’ last known places, seen {from} to {to}. Later reads never change this plan.",
  "mapPlan.start.none":
    "Started from members’ last known places: nobody had one in the last {days} days.",
  "mapPlan.start.noneOn":
    "Started from members’ last known places on server {server}: nobody had one there in the last {days} days.",
  "mapPlan.start.server.set": "Copied server {server} only: the server set for the next KvK.",
  "mapPlan.start.server.most":
    "Copied server {server} only: the server where most members’ newest places were.",
  "mapPlan.start.server.chosen":
    "Copied server {server} only, as the officer chose: members’ newest places were split evenly between servers.",
  "mapPlan.start.server.unnamed": "No member’s newest place named a server, so none was checked.",
  "mapPlan.server.tie":
    "Members’ newest places are split evenly between servers, so the planner won’t guess. Choose the server to copy:",
  "mapPlan.server.option": "Server {server} · members: {n}",
  "mapPlan.server.unnamed":
    "No member’s newest place in the last {days} days names a server, so there is none to copy. Start anyway to list everyone for you to place by hand, or choose Start empty.",
  "mapPlan.server.startAnyway": "Start and list everyone",
  "mapPlan.left": "Not placed: {names} ({why})",
  "mapPlan.left.none": "no known place in the last {days} days",
  "mapPlan.left.away": "on another server",
  "mapPlan.left.spot": "on the same tiles as a newer place",
  "mapPlan.left.castle": "on the castle",
  "mapPlan.left.city": "on a city",
  "mapPlan.left.off": "off the map",
  "mapPlan.left.hint": "Place them with Add member.",
  "mapPlan.others": "Other alliances",
  "mapPlan.others.asOf":
    "Other alliances: the centre of their members’ last known places, newest tracker update {date}, {time} ST; some may be older. They never block a spot.",
  "mapPlan.png.part": "Part {n} of {total}",
  "mapPlan.png.castle": "Castle {place} · about {n} tiles away",
  "mapPlan.png.far": "Far from the formation, not on the map",
  "mapPlan.png.byName": "Find your name",
  "mapPlan.png.index": "Find your name: part {n}",
  "mapPlan.png.axes": "X, Y = a spot’s middle tile. The game shows the map turned; go by X and Y.",
  "mapPlan.png.indexMany": "Find your name: parts {from}–{to}",
  "mapPlan.png.many":
    "This plan made {n} pictures. Discord takes 10 a message: post them in more than one message.",
  "mapPlan.png.locator": "Where the parts are",
  "mapPlan.png.otherAlphabets": "Other alphabets",
  "mapPlan.add": "Add spots",
  "mapPlan.addHint":
    "To move a building, tap it, then drag it to its new place, or tap its new place twice. Tap a numbered ring to zoom in. With Add spots on, a tap on the map places a free spot. Two fingers move and zoom the map; one finger scrolls the page.",
  "mapPlan.rules":
    "Spots follow the game’s rules: not on another spot, the castle or a city (the hatched squares), and not off the map. The mud is allowed.",
  "mapPlan.why.spot": "On another spot",
  "mapPlan.why.castle": "On the castle",
  "mapPlan.why.city": "On a city",
  "mapPlan.why.off": "Off the map",
  "mapPlan.notAllowed.spot": "Not allowed here: on another spot.",
  "mapPlan.notAllowed.castle": "Not allowed here: on the castle.",
  "mapPlan.notAllowed.city": "Not allowed here: on a city.",
  "mapPlan.notAllowed.off": "Not allowed here: off the map.",
  "mapPlan.moveHere": "Tap again to move it here",
  "mapPlan.dropHere": "Let go to move it here",
  "mapPlan.addMember": "Add member",
  "mapPlan.addMember.hint":
    "Members on no spot. Pick one to place them in the middle of what the map shows now, then drag them where they go.",
  "mapPlan.addMember.find": "Find a member",
  "mapPlan.dragHint": "Drag it on the map to move it, or tap its new place twice.",
  "mapPlan.addMember.none": "Every member is on the map.",
  "mapPlan.noRoom": "No free place near here.",
  "mapPlan.fix.one":
    "{n} spot breaks the game’s placement rules (marked in red). Move it, then save.",
  "mapPlan.fix.other":
    "{n} spots break the game’s placement rules (marked in red). Move them, then save.",
  "mapPlan.full": "This plan holds the most spots it can ({n}).",
  "mapPlan.spot.head": "Spot at X {x}, Y {y}",
  "mapPlan.spot.x": "X",
  "mapPlan.spot.y": "Y",
  "mapPlan.spot.left": "Move left",
  "mapPlan.spot.right": "Move right",
  "mapPlan.spot.up": "Move up",
  "mapPlan.spot.down": "Move down",
  "mapPlan.spot.member": "Kept for",
  "mapPlan.spot.free": "Free spot",
  "mapPlan.spot.next": "Add a spot next to it",
  "mapPlan.spot.remove": "Remove spot",
  "mapPlan.spots.head": "Spots",
  "mapPlan.spots.none": "No spots yet. Turn on Add spots, then tap the map.",
  "mapPlan.spots.item": "X {x}, Y {y}",
  "mapPlan.spots.free": "Free",
  "mapPlan.renumber": "Renumber spots",
  "mapPlan.renumber.gaps":
    "Spots keep their numbers when moved or removed. Not in use: {list}. Renumber closes the gaps in the same order, so numbers already given in orders change.",
  "mapPlan.save": "Save plan",
  "mapPlan.saving": "Saving…",
  "mapPlan.saved": "Saved.",
  "mapPlan.unsaved": "Unsaved changes.",
  "mapPlan.stale":
    "Another officer saved this plan first. Reload to see their version; your changes here will be lost.",
  "mapPlan.invalid":
    "A spot is kept for someone who is no longer in the alliance. Reload and check the spots.",
  "mapPlan.failed": "Couldn’t save. Try again.",
  "mapPlan.outdated":
    "This page is out of date: the app was updated after it opened, so it can’t save. Reload the page and make your changes again.",
  "mapPlan.renumber.more": "{list} and {n} more",
  "mapPlan.export": "Export PNG",
  "mapPlan.exportHint":
    "Pictures of the plan to post in the game, made to read on a phone: each spot’s number, who it is kept for, and its X and Y, on the map and in a list by number. A big plan is saved as several pictures, one part of the formation each, then the names in order: post them together. Spots far from the formation are listed, not drawn. A plan started from last known places shows where those members were then, next to their names.",
  "mapPlan.delete": "Delete plan",
  "mapPlan.delete.ask": "Delete this plan?",
  "mapPlan.delete.confirm": "Delete",
  "mapPlan.delete.deleting": "Deleting…",
  "mapPlan.delete.keep": "Keep it",
  "mapPlan.delete.failed": "Couldn’t delete the plan. Try again.",
  "mapPlan.deleted": "Plan deleted.",
  "mapPlan.undo": "Undo",
  "mapPlan.undoFailed": "Couldn’t bring the plan back.",
};

export type MapPlanWords = typeof mapPlanEn;
export type MapPlanKey = keyof MapPlanWords;

export const mapPlanPt: MapPlanWords = {
  "mapPlan.title": "Planos do mapa",
  "mapPlan.lead":
    "Planeje onde a aliança coloca os santuários. Todos os oficiais veem e editam estes planos. Os membros ainda não os veem.",
  "mapPlan.open": "Planos do mapa: planeje posições no mapa",
  "mapPlan.back": "Planos do mapa",
  "mapPlan.none": "Nenhum plano ainda.",
  "mapPlan.spots.one": "{n} lugar",
  "mapPlan.spots.other": "{n} lugares",
  "mapPlan.edited": "Editado por último por {who}, {when}",
  "mapPlan.editedNobody": "Editado por último {when}",
  "mapPlan.kind": "Tipo",
  "mapPlan.kind.day": "Dia a dia",
  "mapPlan.kind.kvk": "KvK",
  "mapPlan.name": "Nome",
  "mapPlan.new.head": "Novo plano",
  "mapPlan.new.create": "Criar plano",
  "mapPlan.new.creating": "Criando…",
  "mapPlan.new.failed": "Não foi possível criar o plano. Tente de novo.",
  "mapPlan.start": "Começar",
  "mapPlan.start.empty": "Começar vazio",
  "mapPlan.start.places": "Começar das últimas posições conhecidas",
  "mapPlan.start.placesHint":
    "Cada membro ganha um lugar na sua última posição conhecida no rastreador, reservado para ele. As posições podem ter horas ou dias. Copia-se um servidor só, nunca uma mistura: num plano de KvK, o servidor definido para a próxima KvK; nos outros casos, ou quando nenhum foi definido, o servidor onde está a maioria das posições mais novas dos membros. Quem não tiver posição, estiver em outro servidor ou em uma posição que o jogo recusa fica na lista para você posicionar à mão.",
  "mapPlan.start.line":
    "Começou a partir das últimas posições conhecidas dos membros, vistas de {from} a {to}. Leituras posteriores nunca mudam este plano.",
  "mapPlan.start.none":
    "Começou a partir das últimas posições conhecidas dos membros: ninguém tinha uma nos últimos {days} dias.",
  "mapPlan.start.noneOn":
    "Começou a partir das últimas posições conhecidas dos membros no servidor {server}: ninguém tinha uma lá nos últimos {days} dias.",
  "mapPlan.start.server.set":
    "Copiou só o servidor {server}: o servidor definido para a próxima KvK.",
  "mapPlan.start.server.most":
    "Copiou só o servidor {server}: o servidor onde estava a maioria das posições mais novas dos membros.",
  "mapPlan.start.server.chosen":
    "Copiou só o servidor {server}, como o oficial escolheu: as posições mais novas dos membros estavam divididas igualmente entre servidores.",
  "mapPlan.start.server.unnamed":
    "Nenhuma posição mais nova de membro indicava um servidor, então nenhum foi conferido.",
  "mapPlan.server.tie":
    "As posições mais novas dos membros estão divididas igualmente entre servidores, então o planejador não vai adivinhar. Escolha o servidor a copiar:",
  "mapPlan.server.option": "Servidor {server} · membros: {n}",
  "mapPlan.server.unnamed":
    "Nenhuma posição mais nova de membro nos últimos {days} dias indica um servidor, então não há nenhum para copiar. Comece mesmo assim para listar todos para você posicionar à mão, ou escolha Começar vazio.",
  "mapPlan.server.startAnyway": "Começar e listar todos",
  "mapPlan.left": "Não posicionados: {names} ({why})",
  "mapPlan.left.none": "nenhuma posição conhecida nos últimos {days} dias",
  "mapPlan.left.away": "em outro servidor",
  "mapPlan.left.spot": "nos mesmos quadrados de uma posição mais nova",
  "mapPlan.left.castle": "no castelo",
  "mapPlan.left.city": "em uma cidade",
  "mapPlan.left.off": "fora do mapa",
  "mapPlan.left.hint": "Posicione-os com Adicionar membro.",
  "mapPlan.others": "Outras alianças",
  "mapPlan.others.asOf":
    "Outras alianças: o centro das últimas posições conhecidas dos seus membros, com a atualização mais recente do rastreador em {date}, {time} ST; algumas podem ser mais antigas. Elas nunca bloqueiam um lugar.",
  "mapPlan.png.part": "Parte {n} de {total}",
  "mapPlan.png.castle": "Castelo {place} · a cerca de {n} casas",
  "mapPlan.png.far": "Longe da formação, fora do mapa",
  "mapPlan.png.byName": "Ache seu nome",
  "mapPlan.png.index": "Ache seu nome: parte {n}",
  "mapPlan.png.axes":
    "X, Y = a casa do meio do lugar. O jogo mostra o mapa girado; guie-se por X e Y.",
  "mapPlan.png.indexMany": "Ache seu nome: partes {from}–{to}",
  "mapPlan.png.many":
    "Este plano gerou {n} imagens. O Discord aceita 10 por mensagem: poste em mais de uma mensagem.",
  "mapPlan.png.locator": "Onde ficam as partes",
  "mapPlan.png.otherAlphabets": "Outros alfabetos",
  "mapPlan.add": "Adicionar lugares",
  "mapPlan.addHint":
    "Para mover um santuário, toque nele e depois arraste até o novo lugar, ou toque duas vezes no novo lugar. Toque em um círculo numerado para aproximar. Com Adicionar lugares ativo, um toque no mapa coloca um lugar livre. Dois dedos movem e aproximam o mapa; um dedo rola a página.",
  "mapPlan.rules":
    "Os lugares seguem as regras do jogo: não em outro lugar, no castelo ou em uma cidade (os quadrados hachurados), nem fora do mapa. O Mud é permitido.",
  "mapPlan.why.spot": "Em outro lugar",
  "mapPlan.why.castle": "No castelo",
  "mapPlan.why.city": "Em uma cidade",
  "mapPlan.why.off": "Fora do mapa",
  "mapPlan.notAllowed.spot": "Não permitido aqui: em outro lugar.",
  "mapPlan.notAllowed.castle": "Não permitido aqui: no castelo.",
  "mapPlan.notAllowed.city": "Não permitido aqui: em uma cidade.",
  "mapPlan.notAllowed.off": "Não permitido aqui: fora do mapa.",
  "mapPlan.moveHere": "Toque de novo para mover para cá",
  "mapPlan.dropHere": "Solte para mover para cá",
  "mapPlan.addMember": "Adicionar membro",
  "mapPlan.addMember.hint":
    "Membros sem lugar. Escolha um para colocá-lo no centro do que o mapa mostra agora e depois arraste-o até onde ele deve ficar.",
  "mapPlan.addMember.find": "Buscar membro",
  "mapPlan.dragHint": "Arraste-o no mapa para movê-lo, ou toque duas vezes no novo lugar.",
  "mapPlan.addMember.none": "Todos os membros estão no mapa.",
  "mapPlan.noRoom": "Nenhum lugar livre perto daqui.",
  "mapPlan.fix.one":
    "{n} lugar quebra as regras de posicionamento do jogo (marcado em vermelho). Mova-o e depois salve.",
  "mapPlan.fix.other":
    "{n} lugares quebram as regras de posicionamento do jogo (marcados em vermelho). Mova-os e depois salve.",
  "mapPlan.full": "Este plano já tem o máximo de lugares ({n}).",
  "mapPlan.spot.head": "Lugar em X {x}, Y {y}",
  "mapPlan.spot.x": "X",
  "mapPlan.spot.y": "Y",
  "mapPlan.spot.left": "Mover para a esquerda",
  "mapPlan.spot.right": "Mover para a direita",
  "mapPlan.spot.up": "Mover para cima",
  "mapPlan.spot.down": "Mover para baixo",
  "mapPlan.spot.member": "Reservado para",
  "mapPlan.spot.free": "Lugar livre",
  "mapPlan.spot.next": "Adicionar um lugar ao lado",
  "mapPlan.spot.remove": "Remover lugar",
  "mapPlan.spots.head": "Lugares",
  "mapPlan.spots.none": "Nenhum lugar ainda. Ative Adicionar lugares e toque no mapa.",
  "mapPlan.spots.item": "X {x}, Y {y}",
  "mapPlan.spots.free": "Livre",
  "mapPlan.renumber": "Renumerar lugares",
  "mapPlan.renumber.gaps":
    "Os lugares mantêm o número ao serem movidos ou removidos. Sem uso: {list}. Renumerar fecha as lacunas na mesma ordem, então os números já dados nas ordens mudam.",
  "mapPlan.save": "Salvar plano",
  "mapPlan.saving": "Salvando…",
  "mapPlan.saved": "Salvo.",
  "mapPlan.unsaved": "Alterações não salvas.",
  "mapPlan.stale":
    "Outro oficial salvou este plano antes. Recarregue para ver a versão dele; as suas alterações aqui serão perdidas.",
  "mapPlan.invalid":
    "Um lugar está reservado para alguém que não está mais na aliança. Recarregue e confira os lugares.",
  "mapPlan.failed": "Não foi possível salvar. Tente de novo.",
  "mapPlan.outdated":
    "Esta página está desatualizada: o app foi atualizado depois que ela abriu, então não consegue salvar. Recarregue a página e faça suas alterações de novo.",
  "mapPlan.renumber.more": "{list} e mais {n}",
  "mapPlan.export": "Exportar PNG",
  "mapPlan.exportHint":
    "Imagens do plano para postar no jogo, feitas para ler no celular: o número de cada lugar, para quem está reservado e seu X e Y, no mapa e numa lista por número. Um plano grande é salvo em várias imagens, uma parte da formação em cada, e depois os nomes em ordem: poste todas juntas. Lugares longe da formação ficam na lista, fora do desenho. Um plano começado das últimas posições conhecidas mostra onde esses membros estavam, ao lado dos nomes.",
  "mapPlan.delete": "Excluir plano",
  "mapPlan.delete.ask": "Excluir este plano?",
  "mapPlan.delete.confirm": "Excluir",
  "mapPlan.delete.deleting": "Excluindo…",
  "mapPlan.delete.keep": "Manter",
  "mapPlan.delete.failed": "Não foi possível excluir o plano. Tente de novo.",
  "mapPlan.deleted": "Plano excluído.",
  "mapPlan.undo": "Desfazer",
  "mapPlan.undoFailed": "Não foi possível trazer o plano de volta.",
};

export const mapPlanFr: MapPlanWords = {
  "mapPlan.title": "Plans de la carte",
  "mapPlan.lead":
    "Planifiez où l’alliance place ses sanctuaires. Tous les officiers voient et modifient ces plans. Les membres ne les voient pas encore.",
  "mapPlan.open": "Plans de la carte : planifier les places sur la carte",
  "mapPlan.back": "Plans de la carte",
  "mapPlan.none": "Aucun plan pour l’instant.",
  "mapPlan.spots.one": "{n} place",
  "mapPlan.spots.other": "{n} places",
  "mapPlan.edited": "Modifié en dernier par {who}, {when}",
  "mapPlan.editedNobody": "Modifié en dernier {when}",
  "mapPlan.kind": "Type",
  "mapPlan.kind.day": "Quotidien",
  "mapPlan.kind.kvk": "KvK",
  "mapPlan.name": "Nom",
  "mapPlan.new.head": "Nouveau plan",
  "mapPlan.new.create": "Créer le plan",
  "mapPlan.new.creating": "Création…",
  "mapPlan.new.failed": "Impossible de créer le plan. Réessayez.",
  "mapPlan.start": "Démarrer",
  "mapPlan.start.empty": "Démarrer vide",
  "mapPlan.start.places": "Démarrer depuis les derniers lieux connus",
  "mapPlan.start.placesHint":
    "Chaque membre reçoit une place à son dernier lieu connu le plus récent du suivi, réservée pour lui. Ces lieux peuvent dater de quelques heures ou de quelques jours. Un seul serveur est copié, jamais un mélange : sur un plan de KvK, le serveur indiqué pour la prochaine KvK ; sinon, ou quand aucun n’est indiqué, le serveur où se trouvent la plupart des lieux les plus récents des membres. Quiconque n’a pas de lieu, se trouve sur un autre serveur ou sur un lieu que le jeu refuse est listé pour que vous le placiez à la main.",
  "mapPlan.start.line":
    "Démarré depuis les derniers lieux connus des membres, vus entre {from} et {to}. Les relevés suivants ne modifient jamais ce plan.",
  "mapPlan.start.none":
    "Démarré depuis les derniers lieux connus des membres : personne n’en avait dans les {days} derniers jours.",
  "mapPlan.start.noneOn":
    "Démarré depuis les derniers lieux connus des membres sur le serveur {server} : personne n’en avait là dans les {days} derniers jours.",
  "mapPlan.start.server.set":
    "Seul le serveur {server} a été copié : le serveur indiqué pour la prochaine KvK.",
  "mapPlan.start.server.most":
    "Seul le serveur {server} a été copié : le serveur où se trouvaient la plupart des lieux les plus récents des membres.",
  "mapPlan.start.server.chosen":
    "Seul le serveur {server} a été copié, selon le choix de l’officier : les lieux les plus récents des membres étaient répartis à égalité entre serveurs.",
  "mapPlan.start.server.unnamed":
    "Aucun lieu le plus récent d’un membre n’indiquait de serveur, donc aucun n’a été vérifié.",
  "mapPlan.server.tie":
    "Les lieux les plus récents des membres sont répartis à égalité entre serveurs, donc le planificateur ne devine pas. Choisissez le serveur à copier :",
  "mapPlan.server.option": "Serveur {server} · membres : {n}",
  "mapPlan.server.unnamed":
    "Aucun lieu le plus récent d’un membre dans les {days} derniers jours n’indique de serveur, donc il n’y en a aucun à copier. Démarrez quand même pour lister tout le monde à placer à la main, ou choisissez Démarrer vide.",
  "mapPlan.server.startAnyway": "Démarrer et lister tout le monde",
  "mapPlan.left": "Non placés : {names} ({why})",
  "mapPlan.left.none": "aucun lieu connu ces {days} derniers jours",
  "mapPlan.left.away": "sur un autre serveur",
  "mapPlan.left.spot": "sur les mêmes cases qu’une place plus récente",
  "mapPlan.left.castle": "sur le château",
  "mapPlan.left.city": "sur une ville",
  "mapPlan.left.off": "hors de la carte",
  "mapPlan.left.hint": "Placez-les avec Ajouter membre.",
  "mapPlan.others": "Autres alliances",
  "mapPlan.others.asOf":
    "Autres alliances : le centre des derniers lieux connus de leurs membres, dernière mise à jour du suivi {date}, {time} ST ; certaines peuvent être plus anciennes. Elles ne bloquent jamais une place.",
  "mapPlan.png.part": "Partie {n} sur {total}",
  "mapPlan.png.castle": "Château {place} · à environ {n} cases",
  "mapPlan.png.far": "Loin de la formation, hors de la carte",
  "mapPlan.png.byName": "Trouvez votre nom",
  "mapPlan.png.index": "Trouvez votre nom : partie {n}",
  "mapPlan.png.axes":
    "X, Y = la case du milieu de la place. Le jeu montre la carte tournée ; fiez-vous à X et Y.",
  "mapPlan.png.indexMany": "Trouvez votre nom : parties {from}–{to}",
  "mapPlan.png.many":
    "Ce plan a donné {n} images. Discord en prend 10 par message : publiez-les en plusieurs messages.",
  "mapPlan.png.locator": "Où sont les parties",
  "mapPlan.png.otherAlphabets": "Autres alphabets",
  "mapPlan.add": "Ajouter des places",
  "mapPlan.addHint":
    "Pour déplacer un sanctuaire, touchez-le, puis faites-le glisser vers sa nouvelle place, ou touchez deux fois sa nouvelle place. Touchez un anneau numéroté pour zoomer. Avec Ajouter des places activé, un toucher sur la carte pose une place libre. Deux doigts déplacent et zooment la carte ; un doigt fait défiler la page.",
  "mapPlan.rules":
    "Les places suivent les règles du jeu : pas sur une autre place, le château ou une ville (les cases hachurées), et pas hors de la carte. Le Mud est autorisé.",
  "mapPlan.why.spot": "Sur une autre place",
  "mapPlan.why.castle": "Sur le château",
  "mapPlan.why.city": "Sur une ville",
  "mapPlan.why.off": "Hors de la carte",
  "mapPlan.notAllowed.spot": "Interdit ici : sur une autre place.",
  "mapPlan.notAllowed.castle": "Interdit ici : sur le château.",
  "mapPlan.notAllowed.city": "Interdit ici : sur une ville.",
  "mapPlan.notAllowed.off": "Interdit ici : hors de la carte.",
  "mapPlan.moveHere": "Touchez encore pour la déplacer ici",
  "mapPlan.dropHere": "Relâchez pour la déplacer ici",
  "mapPlan.addMember": "Ajouter membre",
  "mapPlan.addMember.hint":
    "Membres sans place. Choisissez-en un pour le placer au centre de ce que la carte montre maintenant, puis faites-le glisser où il doit aller.",
  "mapPlan.addMember.find": "Chercher membre",
  "mapPlan.dragHint":
    "Faites-le glisser sur la carte pour le déplacer, ou touchez deux fois sa nouvelle place.",
  "mapPlan.addMember.none": "Tous les membres sont sur la carte.",
  "mapPlan.noRoom": "Aucune place libre près d’ici.",
  "mapPlan.fix.one":
    "{n} place ne respecte pas les règles de placement du jeu (en rouge). Déplacez-la, puis enregistrez.",
  "mapPlan.fix.other":
    "{n} places ne respectent pas les règles de placement du jeu (en rouge). Déplacez-les, puis enregistrez.",
  "mapPlan.full": "Ce plan contient le maximum de places ({n}).",
  "mapPlan.spot.head": "Place en X {x}, Y {y}",
  "mapPlan.spot.x": "X",
  "mapPlan.spot.y": "Y",
  "mapPlan.spot.left": "Déplacer à gauche",
  "mapPlan.spot.right": "Déplacer à droite",
  "mapPlan.spot.up": "Déplacer vers le haut",
  "mapPlan.spot.down": "Déplacer vers le bas",
  "mapPlan.spot.member": "Réservée pour",
  "mapPlan.spot.free": "Place libre",
  "mapPlan.spot.next": "Ajouter une place à côté",
  "mapPlan.spot.remove": "Retirer la place",
  "mapPlan.spots.head": "Places",
  "mapPlan.spots.none":
    "Aucune place pour l’instant. Activez Ajouter des places, puis touchez la carte.",
  "mapPlan.spots.item": "X {x}, Y {y}",
  "mapPlan.spots.free": "Libre",
  "mapPlan.renumber": "Renuméroter",
  "mapPlan.renumber.gaps":
    "Les places gardent leur numéro quand on les déplace ou les retire. Numéros non utilisés : {list}. Renuméroter comble les trous dans le même ordre, donc les numéros déjà donnés dans les ordres changent.",
  "mapPlan.save": "Enregistrer le plan",
  "mapPlan.saving": "Enregistrement…",
  "mapPlan.saved": "Enregistré.",
  "mapPlan.unsaved": "Modifications non enregistrées.",
  "mapPlan.stale":
    "Un autre officier a enregistré ce plan avant vous. Rechargez pour voir sa version ; vos modifications ici seront perdues.",
  "mapPlan.invalid":
    "Une place est réservée pour quelqu’un qui n’est plus dans l’alliance. Rechargez et vérifiez les places.",
  "mapPlan.failed": "Impossible d’enregistrer. Réessayez.",
  "mapPlan.outdated":
    "Cette page n’est plus à jour : l’application a été mise à jour après son ouverture, elle ne peut donc pas enregistrer. Rechargez la page et refaites vos modifications.",
  "mapPlan.renumber.more": "{list} et {n} de plus",
  "mapPlan.export": "Exporter en PNG",
  "mapPlan.exportHint":
    "Des images du plan à publier dans le jeu, faites pour se lire sur un téléphone : le numéro de chaque place, pour qui elle est réservée, et son X et son Y, sur la carte et dans une liste par numéro. Un grand plan est enregistré en plusieurs images, une partie de la formation chacune, puis les noms dans l’ordre : publiez-les ensemble. Les places loin de la formation sont listées, pas dessinées. Un plan démarré depuis les derniers lieux connus montre où ces membres se trouvaient alors, à côté de leur nom.",
  "mapPlan.delete": "Supprimer le plan",
  "mapPlan.delete.ask": "Supprimer ce plan ?",
  "mapPlan.delete.confirm": "Supprimer",
  "mapPlan.delete.deleting": "Suppression…",
  "mapPlan.delete.keep": "Le garder",
  "mapPlan.delete.failed": "Impossible de supprimer le plan. Réessayez.",
  "mapPlan.deleted": "Plan supprimé.",
  "mapPlan.undo": "Annuler",
  "mapPlan.undoFailed": "Impossible de récupérer le plan.",
};
