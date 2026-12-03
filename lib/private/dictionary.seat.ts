// The read-only seat's words (D180, issue 1004): the line a read-only seat sees under every desk page's head,
// and Alliance settings' "Who can open the desk" (issue 621's list, with the read-only mark).
export const seatEn = {
  "seat.banner.head": "Read-only access.",
  "seat.banner.body":
    "You see the desk and the map as the officers do. Changes, copies and exports are off for you.",
  "seat.settings": "Officers change these settings. A read-only seat sees who can open the desk.",
  "access.head": "Who can open the desk",
  "access.lead":
    "Everyone signed in to the desk now, and everyone the site’s owner let in. An officer with the leadership role is listed once they sign in. Read-only people see the desk and the map, positions included, and change nothing. To remove someone, ask the site’s owner.",
  "access.officer": "Officer",
  "access.readOnly": "Read-only",
  "access.until": "until {date}",
  "settings.state.access": "{n} with access",
} as const;

type SeatKey = keyof typeof seatEn;

export const seatPt: Record<SeatKey, string> = {
  "seat.banner.head": "Acesso só de leitura.",
  "seat.banner.body":
    "Você vê a mesa e o mapa como os oficiais, mas não pode alterar, copiar nem exportar nada.",
  "seat.settings":
    "Os oficiais alteram estas configurações. Com acesso só de leitura, você vê quem pode abrir a mesa.",
  "access.head": "Quem pode abrir a mesa",
  "access.lead":
    "Todos que estão com a mesa aberta agora, e todos que o dono do site deixou entrar. Um oficial com o cargo de liderança aparece quando entrar. Quem tem acesso só de leitura vê a mesa e o mapa, com as posições, e não altera nada. Para tirar alguém, peça ao dono do site.",
  "access.officer": "Oficial",
  "access.readOnly": "Só leitura",
  "access.until": "até {date}",
  "settings.state.access": "{n} com acesso",
};

export const seatFr: Record<SeatKey, string> = {
  "seat.banner.head": "Accès en lecture seule.",
  "seat.banner.body":
    "Vous voyez le bureau et la carte comme les officiers, mais vous ne pouvez rien modifier, copier ni exporter.",
  "seat.settings":
    "Les officiers modifient ces réglages. En lecture seule, vous voyez qui peut ouvrir le bureau.",
  "access.head": "Qui peut ouvrir le bureau",
  "access.lead":
    "Toute personne connectée au bureau en ce moment, et toute personne que le propriétaire du site a laissée entrer. Un officier avec le rôle de direction apparaît dès qu’il se connecte. Les personnes en lecture seule voient le bureau et la carte, positions comprises, et ne modifient rien. Pour retirer quelqu’un, demandez au propriétaire du site.",
  "access.officer": "Officier",
  "access.readOnly": "Lecture seule",
  "access.until": "jusqu’au {date}",
  "settings.state.access": "{n} avec accès",
};

export const seatRu: Record<SeatKey, string> = {
  "seat.banner.head": "Доступ только для чтения.",
  "seat.banner.body":
    "Вы видите штаб и карту так же, как офицеры. Изменение, копирование и выгрузка вам недоступны.",
  "seat.settings":
    "Эти настройки меняют офицеры. С доступом только для чтения вы видите, кто может открыть штаб.",
  "access.head": "Кто может открыть штаб",
  "access.lead":
    "Все, кто сейчас вошёл в штаб, и все, кого впустил владелец сайта. Офицер с ролью руководства появится в списке, когда войдёт. Люди с доступом только для чтения видят штаб и карту, включая позиции, и ничего не меняют. Чтобы убрать кого-то, напишите владельцу сайта.",
  "access.officer": "Офицер",
  "access.readOnly": "Только чтение",
  "access.until": "до {date}",
  "settings.state.access": "С доступом: {n}",
};
