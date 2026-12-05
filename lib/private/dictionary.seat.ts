// The read-only seat's words (D181, issue 1004): the line a read-only seat sees under every desk page's head,
// and Alliance settings' "Who can open the desk" (issue 621's list, with the read-only mark, and the R5's
// Remove with its Undo).
export const seatEn = {
  "seat.banner.head": "Read-only access.",
  "seat.banner.body":
    "You see the desk and the map as the officers do. Changes, copies and exports are off for you.",
  "seat.settings": "Officers change these settings. A read-only seat sees who can open the desk.",
  "access.head": "Who can open the desk",
  "access.lead":
    "Everyone signed in to the desk now, and everyone the site’s owner let in. An officer with the leadership role is listed once they sign in, and keeps access while they hold that role on Discord. Read-only people see the desk and the map, positions included, and change nothing.",
  "access.leadR5":
    "As the R5, you can remove access the site’s owner gave. For anything else, ask the site’s owner.",
  "access.leadOthers": "To remove someone, ask your R5 or the site’s owner.",
  "access.leadUnconfirmed":
    "To get “Remove access”, tap “This isn’t me” in your profile, then link yourself again under “This is me”. Another officer confirms it on Home, under To review.",
  "access.officer": "Officer",
  "access.readOnly": "Read-only",
  "access.until": "until {date}",
  "access.remove": "Remove access",
  "access.removeName": "Remove access: {name}",
  "access.removeAsk": "Remove {name}’s access to the desk?",
  "access.removeBody":
    "They are signed out of the desk right away. If they hold the leadership role on Discord, they can still sign in. You can undo this right after.",
  "access.keep": "Keep access",
  "access.removing": "Removing…",
  "access.failed": "Could not remove the access. Try again.",
  "access.removed": "{name} no longer has access to the desk.",
  "access.undo": "Undo",
  "access.undoFailed": "Could not undo. Ask the site’s owner to give {name} access again.",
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
    "Todos que estão com a mesa aberta agora, e todos que o dono do site deixou entrar. Um oficial com o cargo de liderança aparece na lista quando entrar, e mantém o acesso enquanto tiver esse cargo no Discord. Quem tem acesso só de leitura vê a mesa e o mapa, com as posições, e não altera nada.",
  "access.leadR5":
    "Como R5, você pode remover o acesso que o dono do site deu. Para qualquer outra coisa, peça ao dono do site.",
  "access.leadOthers": "Para remover alguém, peça ao seu R5 ou ao dono do site.",
  "access.leadUnconfirmed":
    "Para obter “Remover acesso”, toque em “Não sou eu” no seu perfil e vincule-se de novo em “Este sou eu”. Outro oficial confirma no Início, em Para revisar.",
  "access.officer": "Oficial",
  "access.readOnly": "Só leitura",
  "access.until": "até {date}",
  "access.remove": "Remover acesso",
  "access.removeName": "Remover acesso: {name}",
  "access.removeAsk": "Remover o acesso de {name} à mesa?",
  "access.removeBody":
    "Essa pessoa vai sair da mesa na hora. Se tiver o cargo de liderança no Discord, ainda poderá entrar. Você poderá desfazer logo depois.",
  "access.keep": "Manter acesso",
  "access.removing": "Removendo…",
  "access.failed": "Não foi possível remover o acesso. Tente de novo.",
  "access.removed": "{name} não tem mais acesso à mesa.",
  "access.undo": "Desfazer",
  "access.undoFailed":
    "Não foi possível desfazer. Peça ao dono do site para dar acesso de novo a {name}.",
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
    "Toute personne connectée au bureau en ce moment, et toute personne que le propriétaire du site a laissée entrer. Un officier avec le rôle de direction est listé dès qu’il se connecte, et garde l’accès tant qu’il a ce rôle sur Discord. Les personnes en lecture seule voient le bureau et la carte, positions comprises, et ne modifient rien.",
  "access.leadR5":
    "En tant que R5, vous pouvez retirer l’accès donné par le propriétaire du site. Pour le reste, demandez au propriétaire du site.",
  "access.leadOthers": "Pour retirer quelqu’un, demandez à votre R5 ou au propriétaire du site.",
  "access.leadUnconfirmed":
    "Pour obtenir « Retirer l’accès », touchez « Ce n’est pas moi » dans votre profil, puis reliez-vous à nouveau sous « C’est moi ». Un autre officier le confirme sur l’Accueil, sous « À vérifier ».",
  "access.officer": "Officier",
  "access.readOnly": "Lecture seule",
  "access.until": "jusqu’au {date}",
  "access.remove": "Retirer l’accès",
  "access.removeName": "Retirer l’accès : {name}",
  "access.removeAsk": "Retirer l’accès de {name} au bureau ?",
  "access.removeBody":
    "Cette personne sera déconnectée du bureau tout de suite. Si elle a le rôle de direction sur Discord, elle pourra encore se connecter. Vous pourrez annuler juste après.",
  "access.keep": "Garder l’accès",
  "access.removing": "Retrait…",
  "access.failed": "Impossible de retirer l’accès. Réessayez.",
  "access.removed": "{name} n’a plus accès au bureau.",
  "access.undo": "Annuler",
  "access.undoFailed":
    "Impossible d’annuler. Demandez au propriétaire du site de redonner l’accès à {name}.",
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
    "Все, кто сейчас вошёл в штаб, и все, кого впустил владелец сайта. Офицер с ролью руководства появляется в списке после входа и сохраняет доступ, пока держит эту роль в Discord. Люди с доступом только для чтения видят штаб и карту, включая позиции, и ничего не меняют.",
  "access.leadR5":
    "Как R5, вы можете убрать доступ, выданный владельцем сайта. По всем остальным вопросам обратитесь к владельцу сайта.",
  "access.leadOthers": "Чтобы убрать кого-то, обратитесь к вашему R5 или к владельцу сайта.",
  "access.leadUnconfirmed":
    "Чтобы получить «Убрать доступ», нажмите «Это не я» в профиле, затем снова привяжите себя в разделе «Это я». Другой офицер подтвердит это на «Главной», в разделе «К проверке».",
  "access.officer": "Офицер",
  "access.readOnly": "Только чтение",
  "access.until": "до {date}",
  "access.remove": "Убрать доступ",
  "access.removeName": "Убрать доступ: {name}",
  "access.removeAsk": "Убрать доступ к штабу для {name}?",
  "access.removeBody":
    "Их сразу выведут из штаба. Если у них есть роль руководства в Discord, они всё равно смогут войти. Отменить можно сразу после этого.",
  "access.keep": "Оставить доступ",
  "access.removing": "Убираем…",
  "access.failed": "Не удалось убрать доступ. Попробуйте ещё раз.",
  "access.removed": "{name} больше не имеет доступа к штабу.",
  "access.undo": "Отменить",
  "access.undoFailed":
    "Не удалось отменить. Попросите владельца сайта снова открыть доступ для {name}.",
  "settings.state.access": "С доступом: {n}",
};
