// Insights → the desk map's Now view (issue 1088; D163 amendment 2026-11-30g) in English, Brazilian
// Portuguese and French; dictionary.insights.ts spreads them. A place is a member's "last known place": the
// newest the tracker returned, by its own time. The words never call it live or say a member stayed: a
// repeated place is "the same place as the last read". Times end in ST. French puts a space before : ; ? !.
export const mapNowEn = {
  "insights.now.head": "Map now: last known places",
  "insights.now.note":
    "Last known places: for each member, the newest place in their tracker history that we keep, by the time the tracker saw it. A place may be hours or days old and may be on another server. It is not a live position.",
  "insights.now.noteShort": "Last known places, may be hours or days old",
  "insights.now.inMap": "Last known; may be hours or days old or on another server",
  "insights.now.plot":
    "Map of members’ last known places. Arrow keys move it, + and − zoom, 0 fits. Everything in view is also in the list under it.",
  "insights.now.times": "Each time is when the tracker saw that place.",
  "insights.now.range": "Places from {from} to {to}.",
  "insights.now.noPlaces": "No member has a place with a tracker time in the last {days} days.",
  "insights.now.seen": "seen {time}",
  "insights.now.same": "same place as the last read",
  "insights.now.findNone": "No such member in the newest daily update.",
  "insights.now.why.noPlace": "no place with a tracker time in the last {days} days",
  "insights.now.undated": "alliance roster place X {x}, Y {y}, with no time",
  "insights.now.list.noPlace": "No place with a tracker time in the last {days} days ({n})",
  "insights.now.sheet.seen": "Place seen",
  "insights.now.trail.label": "Trail",
  "insights.now.trail.days": "{n} days",
  "insights.now.timeline.head": "Places on the trail",
  "insights.now.places.note":
    "Each is a place the tracker returned, with when it saw it, oldest first. A place seen in several reads in a row is listed once. It does not mean the member stayed there.",
  "insights.now.legend.trail":
    "Line and dots: the chosen member’s places over the trail’s days, from the square (oldest). Each place has its time and distance from the mud; older ones are see-through.",
  "insights.now.kvk": "A KvK’s readings: open the KvK map in the debrief",
};

type NowWords = Record<keyof typeof mapNowEn, string>;

export const mapNowPt: NowWords = {
  "insights.now.head": "Mapa agora: últimos lugares conhecidos",
  "insights.now.note":
    "Últimos lugares conhecidos: para cada membro, o lugar mais recente do seu histórico no rastreador que guardamos, pela hora em que o rastreador o viu. Um lugar pode ter horas ou dias e pode ser de outro servidor. Não é uma posição ao vivo.",
  "insights.now.noteShort": "Últimos lugares conhecidos, podem ter horas ou dias",
  "insights.now.inMap": "Último lugar conhecido; pode ter horas ou dias, ou ser de outro servidor",
  "insights.now.plot":
    "Mapa dos últimos lugares conhecidos dos membros. As setas o movem, + e − aproximam e afastam, 0 mostra tudo. Tudo o que está à vista também está na lista abaixo.",
  "insights.now.times": "Cada hora é quando o rastreador viu aquele lugar.",
  "insights.now.range": "Lugares de {from} a {to}.",
  "insights.now.noPlaces":
    "Nenhum membro tem lugar com hora do rastreador nos últimos {days} dias.",
  "insights.now.seen": "visto {time}",
  "insights.now.same": "mesmo lugar da última leitura",
  "insights.now.findNone": "Nenhum membro com esse nome na atualização diária mais recente.",
  "insights.now.why.noPlace": "nenhum lugar com hora do rastreador nos últimos {days} dias",
  "insights.now.undated": "lugar da lista de membros da aliança X {x}, Y {y}, sem hora",
  "insights.now.list.noPlace": "Nenhum lugar com hora do rastreador nos últimos {days} dias ({n})",
  "insights.now.sheet.seen": "Lugar visto",
  "insights.now.trail.label": "Trilha",
  "insights.now.trail.days": "{n} dias",
  "insights.now.timeline.head": "Lugares na trilha",
  "insights.now.places.note":
    "Cada um é um lugar que o rastreador devolveu, com a hora em que o viu, do mais antigo para o mais recente. Um lugar visto em várias leituras seguidas aparece uma vez só. Não quer dizer que o membro ficou ali.",
  "insights.now.legend.trail":
    "Linha e pontos: os lugares do membro escolhido nos dias da trilha, a partir do quadrado (o mais antigo). Cada lugar tem sua hora e sua distância de Fighting in the mud; os mais antigos ficam transparentes.",
  "insights.now.kvk": "Leituras de uma KvK: abra o mapa da KvK no KvK debrief",
};

export const mapNowFr: NowWords = {
  "insights.now.head": "Carte maintenant : derniers lieux connus",
  "insights.now.note":
    "Derniers lieux connus : pour chaque membre, le lieu le plus récent de son historique du tracker que nous gardons, selon l’heure où le tracker l’a vu. Un lieu peut dater de plusieurs heures ou de plusieurs jours et être sur un autre serveur. Ce n’est pas une position en temps réel.",
  "insights.now.noteShort": "Derniers lieux connus, pouvant dater d’heures ou de jours",
  "insights.now.inMap":
    "Dernier lieu connu ; peut dater d’heures ou de jours, ou être sur un autre serveur",
  "insights.now.plot":
    "Carte des derniers lieux connus des membres. Les flèches la déplacent, + et − zooment, 0 montre tout. Tout ce qui est visible est aussi dans la liste en dessous.",
  "insights.now.times": "Chaque heure est celle où le tracker a vu ce lieu.",
  "insights.now.range": "Lieux de {from} à {to}.",
  "insights.now.noPlaces":
    "Aucun membre n’a de lieu avec une heure du tracker ces {days} derniers jours.",
  "insights.now.seen": "vu {time}",
  "insights.now.same": "même lieu que le dernier relevé",
  "insights.now.findNone":
    "Aucun membre de ce nom dans la mise à jour quotidienne la plus récente.",
  "insights.now.why.noPlace": "aucun lieu avec une heure du tracker ces {days} derniers jours",
  "insights.now.undated": "lieu de la liste de l’alliance X {x}, Y {y}, sans heure",
  "insights.now.list.noPlace":
    "Aucun lieu avec une heure du tracker ces {days} derniers jours ({n})",
  "insights.now.sheet.seen": "Lieu vu",
  "insights.now.trail.label": "Trajet",
  "insights.now.trail.days": "{n} jours",
  "insights.now.timeline.head": "Lieux du trajet",
  "insights.now.places.note":
    "Chacun est un lieu renvoyé par le tracker, avec l’heure où il l’a vu, du plus ancien au plus récent. Un lieu vu dans plusieurs relevés d’affilée n’est listé qu’une fois. Cela ne veut pas dire que le membre y est resté.",
  "insights.now.legend.trail":
    "Trait et points : les lieux du membre choisi sur les jours du trajet, depuis le carré (le plus ancien). Chaque lieu a son heure et sa distance de Fighting in the mud ; les plus anciens sont transparents.",
  "insights.now.kvk": "Relevés d’une KvK : ouvrez la carte de la KvK dans le débrief.",
};
