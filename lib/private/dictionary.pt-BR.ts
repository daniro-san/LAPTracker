// The workspace dictionary in Brazilian Portuguese (D71), split from dictionary.ts for its size; the keys
// follow `en`.
import type { WorkspaceDictionary } from "./dictionary";
import { activityPt } from "./dictionary.activity";
import { boardPt } from "./dictionary.board";
import { calendarPt } from "./dictionary.calendar.pt-BR";
import { dataPt } from "./dictionary.data";
import { featuresPt } from "./dictionary.features";
import { feedbackPt } from "./dictionary.feedback";
import { followUpPt } from "./dictionary.followup";
import { followUpHelpPt } from "./dictionary.followup-help";
import { garrisonPt } from "./dictionary.garrison";
import { importPt } from "./dictionary.import";
import { insightsPt } from "./dictionary.insights";
import { kvkPlanPt } from "./dictionary.kvk-plan";
import { lifecyclePt } from "./dictionary.lifecycle";
import { mapPlanPt } from "./dictionary.map-plan";
import { membersPt } from "./dictionary.members.pt-BR";
import { noticesPt } from "./dictionary.notices";
import { recruitPt } from "./dictionary.recruit";
import { rollPt } from "./dictionary.rollcall.pt-BR";
import { seatPt } from "./dictionary.seat";
import { settingsPt } from "./dictionary.settings";
import { sharePt } from "./dictionary.share";
import { shotsPt } from "./dictionary.shots.pt-BR";
import { squadsPt } from "./dictionary.squads";
import { theftsPt } from "./dictionary.thefts";
import { translatePt } from "./dictionary.translate";
import { warRoomPt } from "./dictionary.war-room";

export const pt: WorkspaceDictionary = {
  ...calendarPt,
  ...membersPt,
  ...rollPt,
  "app.name": "Mesa dos oficiais",
  "tab.aria": "Seções",
  "tab.home": "Início",
  "tab.members": "Membros",
  "desk.more": "Mais",
  "tab.mark": "Chamada",
  "tab.days": "Agenda",
  "tab.soon": "Em breve",
  "lang.aria": "Idioma",
  "signin.title": "Entrar",
  "signin.lead":
    "Entre com a conta do Discord que você usa no servidor da aliança. Os membros veem o plano da semana, os avisos e o Comece aqui; os oficiais também têm a Mesa dos oficiais.",
  "signin.button": "Entrar com o Discord",
  "signin.note":
    "O Discord só compartilha seu nome e seus cargos nesse servidor. Nada é publicado.",
  "signin.e.denied": "O Discord não confirmou a entrada. Tente de novo.",
  "signin.e.discord": "O Discord não respondeu. Tente de novo em um minuto.",
  "signin.e.not_configured":
    "A entrada ainda não está configurada. O dono do site precisa concluir isso primeiro.",
  "signin.e.browser":
    "Sua entrada voltou por outro navegador, então não foi concluída. Toque em Entrar com o Discord para começar de novo aqui.",
  "noaccess.title": "Sem acesso",
  "noaccess.not_member":
    "Esta conta do Discord não está no servidor da aliança. Entre no servidor ou use a conta que você usa lá.",
  "noaccess.no_role":
    "Esta conta do Discord ainda não tem o cargo de membro da aliança. Quando um oficial der o cargo a você, entre de novo.",
  "noaccess.board_closed":
    "O mural dos membros ainda não está aberto. Os oficiais vão avisar no Discord quando abrir.",
  "noaccess.allowlist_expired":
    "Seu acesso era por tempo limitado, e esse tempo acabou. Peça ao dono do site que o prolongue.",
  "noaccess.blocked":
    "Esta conta do Discord não tem mais acesso às páginas da aliança aqui: o mural dos membros e a Mesa dos oficiais. Fale com um R5 se for engano.",
  "noaccess.retry": "Entrar de novo",
  "noaccess.public": "Ir para o Registro de eventos público",
  "shell.signedIn": "Você entrou como {name}",
  "shell.signOut": "Sair",
  "shell.signOutAsk": "Sair? O texto que você não salvou nesta página será perdido.",
  "shell.stay": "Continuar conectado",
  "signedOut.text": "Você foi desconectado. Seu texto continua aqui.",
  "signedOut.link": "Entre de novo (abre uma nova aba) e depois tente de novo aqui.",
  "home.title": "Início",
  "home.next.head": "Hoje e amanhã",
  "home.today": "Hoje",
  "home.tomorrow": "Amanhã",
  "home.next.none": "Nada na Agenda hoje nem amanhã.",
  "home.calendar": "Abrir Agenda",
  "home.members.head": "Membros nesta semana",
  "home.notYet":
    "Nada ainda. Os agradecimentos e quem ver como está aparecem depois da primeira atualização diária.",
  "home.open": "Abrir Membros",
  "home.whatsNew": "Novidade: {title}",
  "whatsnew.title": "Novidades",
  "whatsnew.lead":
    "O que mudou na Mesa nos últimos dias, do mais novo ao mais antigo. Só o que a sua aliança tem.",
  "whatsnew.none": "Nada de novo por enquanto.",
  "whatsnew.back": "Início",
  "shell.help": "Como funciona",
  "signin.howto": "Como colocar no seu celular",
  "members.none":
    "Ainda sem dados. Os membros aparecem depois da primeira atualização diária, pouco antes de o servidor virar o dia.",
  "thanks.head": "Destaques da semana",
  "thanks.intro": "Agradeça a eles no jogo.",
  "thanks.donors": "Quem mais doou",
  "members.search.ph": "Nome (sem precisar de emoji)",
  "members.search.aria": "Buscar membros",
  "members.filter.aria": "Filtro",
  "members.filter.r4": "R4 e R5",
  "members.count": "{n} de {total} membros",
  "members.empty": "Ninguém corresponde a esses filtros.",
  "members.copy": "Copiar para planilha",
  "members.copied": "Copiado",
  "members.copyFailed": "Não foi possível copiar. Tente de novo.",
  "members.new": "Novo",
  "members.firstSeen": "visto pela primeira vez em {date}",
  "members.meta.level": "Sanctuary {n}",
  "members.meta.might": "Might {v}",
  "members.don.none": "sem dados",
  "members.don.nothing": "nada",
  "members.nodata": "Sem dados: {list}",
  "nodata.might": "might",
  "nodata.sanctuary": "Sanctuary",
  "members.noQuests": "Sem missões diárias em {day}",
  "members.noDonations": "Sem doações em {day}",
  "members.noQuestsOrDonations": "Sem missões nem doações em {day}",
  "status.fine": "Tudo bem",
  "status.checkin": "Ver como está",
  "reason.kvk": "nenhum kill ganho na Kingdom War (KvK) em {date}",
  "sheet.name": "Nome",
  "sheet.rank": "Cargo",
  "sheet.might": "Might",
  "sheet.sanctuary": "Sanctuary",
  "sheet.total": "Total da semana",
  "sheet.activity": "Pontos de missões diárias",
  "sheet.honor": "Moedas de Ajuda da aliança hoje (máx. 1.000)",
  "sheet.joined": "Entrou em",
  "sheet.seen": "Visto desde",
  "sheet.status": "Situação",
  "sheet.map": "Posição no mapa",
  "sheet.mapValue": "X {x} · Y {y}",
  "day.mon": "seg",
  "day.tue": "ter",
  "day.wed": "qua",
  "day.thu": "qui",
  "day.fri": "sex",
  "day.sat": "sáb",
  "day.sun": "dom",
  "intro.step": "{n} de {total}",
  "intro.skip": "Pular",
  "intro.next": "Próximo",
  "intro.back": "Voltar",
  "intro.done": "Começar",
  "intro.1.title": "Boas-vindas à Mesa dos oficiais",
  "intro.2.title": "De onde vêm os números",
  "intro.2.body": "Uma etiqueta pequena ao lado de um número diz de onde ele vem:",
  "src.game": "do jogo",
  "src.photo": "de um print",
  "src.officer": "digitado por um oficial",
  "howto.title": "Como abrir a Mesa dos oficiais",
  "howto.lead": "Para os R4 e R5 da aliança. Fixe esta página no seu Discord.",
  "howto.after":
    "A partir daí, abra pelo ícone, como qualquer app. Você fica conectado por um dia. Depois, o Discord confere seu cargo de novo.",
  "howto.tools": "Outras ferramentas da comunidade",
  "howto.tools.body":
    "Vários sites da comunidade cobrem dados do jogo que o tracker escolheu não construir: bancos de dados de heróis, construções e pesquisas, calculadoras, montadores de equipe e códigos de presente. Eles não são afiliados ao LAPTracker, e esta lista não é um ranking nem uma recomendação. Adicionado em 2026-11-28.",
  "howto.open": "Abrir a Mesa dos oficiais",
  "time.server": "{time} ST",
  "asOf.at": "Dados de {time}",
  "asOf.span": "Dados do rastreador: de {from} a {to}",
  "lateStart.line":
    "A KvK começou às {start}; os dados do Início são de {time}, {minutes} min depois. Kills de antes disso não são contados.",
  "tab.review": "Acompanhar",
  "members.lead": "Atualizado uma vez por dia, pouco antes de o servidor virar o dia.",
  "members.week": "Semana: {from} – {to}",
  "members.more": "O que as etiquetas querem dizer",
  "members.checkinHelp": "“Ver como está”: pergunte como a pessoa está. Você decide o que fazer.",
  "members.nodataHelp": "Ainda sem dados. Dados que faltam nunca contam contra ninguém.",
  "nodata.mark": "Sem dados",
  // A long list's fold (#975): every row's count, then its open state.
  "fold.showAll": "Mostrar tudo ({n})",
  "fold.showLess": "Mostrar menos",
  "members.checkinCount.one": "{n} pessoa para ver como está ou ajudar",
  "members.checkinCount.other": "{n} pessoas para ver como estão ou ajudar",
  "members.checkinNone": "Todo mundo parece bem esta semana.",
  "reason.might.one": "might igual há {n} dia",
  "reason.might.other": "might igual há {n} dias",
  "reason.seen": "sem aparecer no jogo desde {date}",
  "reason.idle.one": "sem doações nem atividade novas há {n} dia",
  "reason.idle.other": "sem doações nem atividade novas há {n} dias",
  "nodata.donations.one": "doações em {n} dia",
  "nodata.donations.other": "doações em {n} dias",
  "howto.address": "1. Abra este endereço",
  "howto.where": "Abra no Safari ou no Chrome, não dentro do Discord.",
  "howto.copy": "Copiar o endereço",
  "howto.copied": "Copiado",
  "howto.copyFailed": "Não foi possível copiar. Tente de novo.",
  "howto.signin": "2. Entre com o Discord",
  "howto.home": "3. Coloque na tela inicial",
  "howto.iphone": "No iPhone",
  "howto.android": "No Android",
  "intro.1.body":
    "Quem está na aliança, com o might, as doações e a atividade de cada membro, vindos do jogo. Use no lugar das planilhas.",
  "intro.1.settings": "Toque em Conta (a pessoa no topo) para ver suas configurações.",
  "intro.only": "Só R4 · R5",
  "intro.2.more":
    "Um círculo pontilhado quer dizer que ainda não há dados. Dados que faltam nunca contam contra ninguém.",
  "intro.desk.title": "Agenda, prints e Discord",
  "intro.desk.calendar":
    "Agenda: o que vai acontecer, no horário do servidor (ST) e no seu horário. Avisos e Roubos são abas dentro dela.",
  "intro.desk.shots":
    "Início: Enviar prints de um ranking ou de um relatório do jogo. Confira cada um e salve.",
  "intro.desk.discord":
    "No Discord, numa mensagem com prints: Apps → Send to LAPTracker. Eles esperam no Início.",
  "intro.3.title": "Toda semana",
  "intro.3.body": "Abra Membros e comece pelo topo: agradeça a quem mais fez nesta semana.",
  "intro.3.more":
    "Depois veja quem está marcado com “Ver como está”. O motivo aparece abaixo do nome. Muitas vezes basta uma mensagem curta no jogo.",
  "intro.3.note": "A mesa nunca manda mensagem para ninguém. Você decide com quem falar.",
  "intro.3.last":
    "Para mudar o idioma, abra Conta no topo. O botão ? mostra estes cartões de novo.",
  "intro.replay": "Ver as dicas",
  "intro.close": "Fechar",
  "sheet.close": "Fechar",
  "sheet.cancel": "Cancelar",
  "sheet.ask": "Descartar suas alterações?",
  "sheet.keep": "Continuar editando",
  "sheet.discard": "Descartar",
  "howto.signin.body":
    "Toque em “Entrar com o Discord”. O Discord pergunta se o LAPTracker (esta mesa) pode ver seu nome e seus cargos no servidor da aliança: toque em Autorizar.",
  "howto.help": "Não consegue entrar? Peça ajuda a um R5 no Discord.",
  "howto.iphone.body":
    "No Safari, toque no ícone de compartilhar (um quadrado com uma seta para cima). Na lista, toque no item com um + dentro de um quadrado e confirme.",
  "howto.android.body":
    "No Chrome, toque em ⋮ no canto de cima. No menu, toque no item que coloca a página na tela inicial (um celular com uma seta) e confirme.",
  "howto.share":
    "Compartilhar prints: no Android, coloque a mesa na tela inicial a partir de uma página da mesa (este endereço, não o site público), para o ícone se chamar “Mesa dos oficiais”. Depois abra um print na galeria, toque em Compartilhar e escolha “Mesa dos oficiais”. A mesa abre nos rascunhos para revisar. Um compartilhamento leva uns 4 MB no total, 2 ou 3 prints; para mais, use Enviar prints na mesa. Se a mesa não aparece na lista de Compartilhar, remova o ícone e coloque de novo a partir daqui. No iPhone não dá para compartilhar com a mesa: use Enviar prints na mesa ou o comando “Send to LAPTracker” no Discord.",
  "status.break": "Em pausa",
  "status.breakUntil": "Em pausa até {date}",
  "status.help": "Precisa de ajuda",
  "members.early":
    "Lista de {when} · doações e atividade vêm com a primeira atualização diária, depois das {time} ST.",
  "members.import": "Importar as planilhas antigas",
  "src.message": "de uma mensagem",
  "src.sheet": "da planilha",
  "facts.head": "Dados do membro",
  "facts.squadMight": "Might do esquadrão principal",
  "facts.adTech": "AD Tech",
  "facts.troopTier": "Tropas",
  "facts.timeZone": "Fuso horário",
  "facts.languages": "Idiomas",
  "facts.status": "Status",
  "facts.away": "Ausência",
  "facts.notes": "Notas",
  "facts.until": "até {date}",
  "facts.awayRange": "{from} – {to}",
  "facts.awayOrder": "O primeiro dia tem que ser antes do último ou no mesmo dia.",
  "facts.edit": "Editar dados",
  "facts.paste": "Colar o que a pessoa disse",
  "facts.title": "Dados: {name}",
  "facts.save": "Salvar",
  "facts.failed": "Não foi possível salvar. Tente de novo.",
  "facts.computed": "Automático (agora: {status})",
  "facts.awayText": "O que a pessoa disse",
  "facts.awayFrom": "Primeiro dia ausente",
  "facts.awayDay": "Último dia ausente",
  "facts.mightHint": "12,3 ou 12.300.000",
  "facts.adHint": "De 0 a 100",
  "facts.theirs": "Manter {theirs}",
  "facts.mine": "Usar {mine}",
  "paste.help":
    "Cole a conversa aqui e toque em Preencher os campos. Nada é salvo até você tocar em Salvar.",
  "paste.read": "Preencher os campos",
  "paste.nothing": "Nada encontrado. Digite os valores abaixo.",
  "paste.zones": "Outras opções",
  "tz.choose": "Escolher",
  "tz.search": "Cidade, país, PST, ST +3…",
  "tz.searchAria": "Buscar fuso horário",
  "tz.theirTime": "Hora da pessoa agora",
  "tz.st": "ST é o horário do servidor ({offset}).",
  "tz.more": "Mais {n}: continue digitando.",
  "tz.none": "Nenhum fuso horário encontrado.",
  "tz.now": "agora {time}",
  "facts.conflictBar":
    "Outro oficial mudou {field} enquanto você editava. Responda abaixo de {field} e depois salve.",
  "facts.conflictField": "Outro oficial salvou {theirs}. Você digitou {mine}.",
  "facts.mergedLine": "Combinado com a edição de outro oficial: {fields}.",
  "src.unsaved": "desta mensagem · não salvo",
  "paste.found.one": "Encontrado {n} valor. Confira e salve.",
  "paste.found.other": "Encontrados {n} valores. Confira e salve.",
  "account.title": "Conta",
  "profile.title": "Suas configurações",
  "profile.name": "Seu nome",
  "profile.nameHelp": "Aparece em Conta, no topo da mesa (até 32 caracteres).",
  "profile.save": "Salvar",
  "profile.saved": "Salvo.",
  "profile.invalid": "Escreva de 1 a 32 caracteres.",
  "profile.failed": "Não foi possível salvar. Tente de novo.",
  "profile.loadFailed": "Não foi possível carregar. Feche e tente de novo.",
  "profile.me": "Este sou eu",
  "profile.me.lead": "Opcional: diga à mesa qual jogador da aliança é você.",
  "profile.me.loading": "Procurando seu nome na aliança…",
  "profile.me.linked": "No jogo, você é {name}.",
  "profile.me.pending":
    "Aguardando outro oficial confirmar que você é {name}, o R5 da aliança. Eles veem isso no Início, em Para revisar. Sem outro oficial, fale com o dono do site.",
  "profile.me.gone": "Seu jogador não está mais na aliança.",
  "profile.me.unlink": "Não sou eu",
  "profile.me.undo": "Dá para desfazer quando quiser.",
  "profile.me.ask": "É você?",
  "profile.me.confirm": "Sou eu",
  "profile.me.none":
    "Ninguém na aliança tem um nome parecido com o seu. Procure pelo seu nome abaixo.",
  "profile.me.find": "Procurar na aliança",
  "profile.me.noResult": "Ninguém na aliança tem um nome assim.",
  "profile.theme": "Tema",
  "profile.theme.light": "Claro",
  "profile.theme.dark": "Escuro",
  "profile.theme.system": "Igual ao aparelho",
  ...noticesPt,
  ...importPt,
  ...lifecyclePt,
  ...theftsPt,
  ...shotsPt,
  ...translatePt,
  ...boardPt,
  ...followUpPt,
  ...followUpHelpPt,
  ...insightsPt,
  ...activityPt,
  ...sharePt,
  ...squadsPt,
  ...garrisonPt,
  ...kvkPlanPt,
  ...mapPlanPt,
  ...settingsPt,
  ...dataPt,
  ...featuresPt,
  ...feedbackPt,
  ...recruitPt,
  // D177: the alliance link and the how-to's Discord and link sections.
  "alink.head": "Link da aliança",
  "alink.lead":
    "Um link para membros sem Discord. Ele abre uma página só de leitura com os eventos desta semana e os avisos marcados para os membros, sem precisar entrar. Cole no chat da aliança no jogo.",
  "alink.never":
    "Nunca mostra o mapa, a posição de ninguém, dados pessoais nem a página própria de um membro.",
  "alink.on": "Um link funciona agora",
  "alink.off": "Nenhum link funciona agora",
  "alink.changed": "Última alteração: {when}",
  "alink.make": "Criar um link",
  "alink.replace": "Criar um novo link",
  "alink.turnOff": "Desativar",
  "alink.new": "Seu novo link",
  "alink.once": "Copie agora: ele só aparece desta vez. Para pegar um link de novo, crie um novo.",
  "alink.copy": "Copiar o link",
  "alink.ask.replace": "Criar um novo link?",
  "alink.ask.off": "Desativar o link da aliança?",
  "alink.ask.stops": "O link que os membros têm para de funcionar na hora.",
  "alink.keep": "Manter o link",
  "alink.failed": "Não foi possível alterar o link. Tente de novo.",
  "alink.rateLimited": "Muitas alterações. Tente de novo em 15 minutos.",
  "alink.page.lead": "Só leitura. Seus oficiais mantêm esta página.",
  "howto.discord": "Crie um servidor de Discord para a aliança em 5 minutos",
  "howto.discord.1":
    "1. No Discord, toque em + (Adicionar um servidor) e depois em Criar o meu. Dê o nome da aliança.",
  "howto.discord.2":
    "2. Em Configurações do servidor → Cargos, crie dois cargos: um para R4 e R5, outro para os membros.",
  "howto.discord.3":
    "3. Crie um canal de avisos em que só os oficiais possam escrever, e um canal de chat para todos.",
  "howto.discord.4":
    "4. Toque em Convidar pessoas, deixe o convite sem data para expirar e cole no chat da aliança no jogo.",
  "howto.discord.5":
    "5. Dê o cargo que a mesa usa para membros a cada pessoa que entrar. Com ele, ela entra no mural dos membros aqui.",
  "howto.link": "O link da aliança, para membros sem Discord",
  "howto.link.body":
    "Em Configurações da aliança → Link da aliança, toque em Criar um link, copie e cole no chat da aliança no jogo. Ele abre os eventos desta semana e os avisos marcados para os membros, só de leitura, sem precisar entrar.",
  "howto.link.never":
    "Nunca mostra o mapa, a posição de ninguém, dados pessoais nem a página própria de um membro. Isso fica atrás da entrada com o Discord.",
  "howto.link.when":
    "Use para membros que não conseguem usar o Discord. Se o link chegar a alguém de fora da aliança, ou se um membro sair mal, crie um novo link: o antigo para na hora.",
  "howto.link.open": "Abrir Configurações da aliança",
  ...seatPt,
  ...warRoomPt,
};
