// /admin/changes: what each release changed, newest first, and the owner's to-do (every owner step, only there). Static data,
// English only (D48). Before running Prepare release, add the release's entry on top (CONTRIBUTING.md).
// Plain words for the owner: what changed for officers, members, the public or the owner, and why. No file
// names, secrets, webhook URLs or member data; no player names. `#123` in a text links to GitHub.
// Issue 782: an entry's optional `officer` notes are the desk's What's new, in every desk language, written
// for officers (never about /admin or infrastructure). An entry without them stays on /admin/changes only.
import type { DeskLanguage } from "./desk-languages";
import type { Feature } from "./workspace-features";

/**
 * Officer copy in the desk languages (lib/desk-languages.ts): English always; a language without its own
 * text reads English on What's new (issue 1045: Russian joined after most notes were written).
 */
export type DeskWords = { en: string } & Partial<Record<DeskLanguage, string>>;

/** One change as officers see it on What's new. */
export interface OfficerNote {
  title: DeskWords;
  text: DeskWords;
  /** Shown only to a workspace with each of these features on; none: to every workspace. */
  needs?: Feature[];
}

export interface PatchNote {
  version: string;
  /** The day the release was published, YYYY-MM-DD (UTC). */
  date: string;
  title: string;
  changes: string[];
  prs?: number[];
  /** What's new on the desk (issue 782); none: this release is told on /admin/changes only. */
  officer?: OfficerNote[];
}

export interface OwnerTodo {
  text: string;
  issue?: number;
  done?: boolean;
}

export const REPO_URL = "https://github.com/daniro-san/LAPTracker";

/** Steps only the owner can do, open ones first in the order they matter. */
export const ownerTodo: OwnerTodo[] = [
  {
    text: "PostHog → your personal API keys: give the source-map key (laptracker-sourcemaps) only the error_tracking:write scope, for project 741657 only. If its scopes can't be edited, create a new key with that scope and put it in Vercel → Production as POSTHOG_PERSONAL_API_KEY (Sensitive). The last two builds before v5.73.0 could not upload source maps because the key doesn't have that scope, so errors can't show their original lines. The key that reads the usage numbers is a different one: don't change it.",
    issue: 979,
    done: true,
  },
  {
    text: "Before the Origin of Chaos fixes (#970) are released, check on /admin that the Grace window is 45 minutes.",
    issue: 951,
    done: true,
  },
  {
    text: "KvK matchup: the opponent's server is saved for the 28 Nov KvK. After the Start (12:00 ST), check each tag's outcome on /admin → KvK opponent, then turn the kvk-matchup flag on in PostHog (it exists and is still off).",
    issue: 306,
    done: true,
  },
  {
    text: "Raid Shield summary: posted in the Raid Shield channel on Fri 27 Nov at 23:31 ST (checked 2026-11-28).",
    issue: 527,
    done: true,
  },
  {
    text: "Alliances recruiting on /alliances: look at it on a phone with real data, then turn the alliances-recruiting flag on in PostHog (it exists and is off).",
    issue: 792,
    done: true,
  },
  {
    text: "OGs /join after v5.71.0: add the bot again from Alliance settings → Discord (it now asks for Manage Roles), place the LAPTracker role above the member role in Discord, choose the member role, tap Check, then turn on the /join switch.",
    issue: 868,
  },
  {
    text: 'Race to #1 on /alliances: have a native speaker read the Russian, Ukrainian and Thai "passes" line (it uses a future verb), look at it on a phone with real data, then create and turn on the race-pace flag in PostHog.',
    issue: 285,
  },
  {
    text: "Choose how alliances will pay for the paid plan (the comparison is in the private plan Claude prepared). Nothing is charged until you decide.",
    issue: 788,
  },
  {
    text: "After the next raid, compare the two shield shares on the desk with Raid prep's own counts for that week.",
    issue: 527,
  },
  {
    text: 'After the next KvK, check Follow-up\'s "After KvK, offer help" list and the recovery days on Insights against what officers know; both were tested on invented data only.',
    issue: 527,
  },
  {
    text: "Decide #634: show the Raid Shield reading on the member card? Recommendation: only from Friday's night check until KvK starts, in server time.",
    issue: 634,
    done: true,
  },
  {
    text: "Guide: after v5.47.0, retake the new-alliance guide's Alliance settings screenshots (the page now opens with an index and saves Features with a button), with names and channels blurred.",
    issue: 527,
    done: true,
  },
  {
    text: "Before the next release reaches production: check in Vercel that EDIT_PIN and CRON_SECRET are not the public placeholders from the repo's env template (000000 and the local cron placeholder). Then ask Claude for the guard that refuses them in production.",
    issue: 592,
    done: true,
  },
  {
    text: "On your Mac: take every production secret out of your local env file (use local Postgres or the Neon preview role), and restart open Claude sessions so they load the new env guard. Rotating the old secrets is optional.",
    issue: 592,
    done: true,
  },
  {
    text: "Decide #617: the 12 real game screenshots (and 6 OCR texts) with player names in the test fixtures. Recommendation: replace them with rendered screens with invented names; the real ones stay in git history.",
    issue: 617,
    done: true,
  },
  {
    text: 'Decide #621: a read-only "Who can open the desk" card in Alliance settings (roles and counts, or names too; who sees it).',
    issue: 621,
  },
  {
    text: "Decide whether a member's roll call marks and thanks belong in the History tab of their card (#516). A per-member record of marks could read as a list of misses (D75).",
    issue: 516,
  },
  {
    text: 'GitHub → Settings → Actions: allow only selected actions (GitHub\'s own, pnpm/action-setup, dependabot/fetch-metadata), require actions pinned to a full commit SHA, and set the default workflow token to read-only. Keep "Allow GitHub Actions to create and approve pull requests" ON: Prepare release opens the release PR with it (D29). The CI/CD panel recommends it; every workflow already pins SHAs and sets its own permissions. The default token is already read-only; the three commands are in the chat of 2026-11-22.',
    issue: 592,
    done: true,
  },
  {
    text: "Decide whether dev becomes the default branch. It is main today, a recorded choice, so changing it needs a new decision. Issues would close on their own, Dependabot security PRs would target dev and schedules would run from dev, but the after-deploy smoke check (D46) would need moving too. The order matters: first make the main ruleset target main by name, then switch the default branch, then ask Claude for the follow-up PR.",
    issue: 592,
  },
  {
    text: "Decide whether to drop the GitHub-side tick schedule. It fired in about 4% of its slots; cron-job.org is the real scheduler, and D30 keeps GitHub's as a second path, so dropping it needs an amendment. The monthly keep-alive must stay while any GitHub schedule is kept (uptime, the daily browser checks), or GitHub turns them off after 60 days.",
    issue: 592,
  },
  {
    text: 'PostHog "Discard client IP data" is on (checked 2026-11-22).',
    issue: 592,
    done: true,
  },
  {
    text: 'Decided #663: a "none" day counts as 0 in every average, and the line names the none days ("Average 400 · 6 days, of which 2 none"). Built in batch 4.',
    issue: 663,
    done: true,
  },
  {
    text: "Confirm the test rule: a change to a desk flow, or to the numbers a public page shows, updates its end-to-end test in the same PR (orchestrator recommendation).",
    issue: 592,
    done: true,
  },
  {
    text: "Private repo (needs its own decision): the CI/CD panel measured about 16,000 Actions minutes a month at the 2026-11-20/21 pace (69 PRs in 2 days, about 2 runs each, 13 releases a day). This release saves roughly 5,000–6,000 of that (faster checks, no double run per release), which still leaves several times GitHub Pro's 3,000, so a private repo would need a self-hosted runner or paid minutes.",
    issue: 592,
  },
  {
    text: "Browser notifications: test on a real iPhone (add the desk to the Home Screen, open it from the icon, then Alliance settings → Notifications) and on Android Chrome.",
    issue: 558,
  },
  {
    text: "Set the Raid Shield channel (Alliance settings → Discord) before Friday 23:30 ST, then tap Send a test message; without the channel no summary is posted.",
    done: true,
  },
  {
    text: 'For the OGs alliance, Discord: on its desk, Alliance settings → Discord, tap Check, save both webhooks and send a test message. When /admin shows both channels as "set", delete WORKSPACE_DISCORD_WEBHOOKS in Vercel.',
    issue: 527,
    done: true,
  },
  {
    text: "For the OGs alliance, Raid prep: check once that the Raid Shield check is allowed on /admin and turned on in Alliance settings → Features. Optional: turn on the Raid Shield summary (it needs the Raid Shield channel) and check Saturday's time (10:00 by default).",
    issue: 527,
    done: true,
  },
  {
    text: "Guide: sign in once at /w with the new Discord permissions, then review the guide screenshots of /w and Alliance settings → Features.",
    issue: 527,
    done: true,
  },
  {
    text: "Send the invite link and the guide PDF to the new alliance when you like.",
    issue: 527,
  },
  {
    text: "PostHog → Error tracking → Alerts: connect the admin Discord channel as a destination (paste its webhook there yourself), then ask Claude to send the error alert to it.",
    issue: 527,
    done: true,
  },

  {
    text: "cron-job.org: on the /api/tick job, turn on Notify on failure by email.",
    issue: 527,
    done: true,
  },
  {
    text: "GitHub: check that your notification settings email you about failed scheduled Actions runs. The uptime check relies on it.",
    issue: 527,
    done: true,
  },
  {
    text: "Neon → Billing: set a spending limit or alert of about US$ 10 a month, if the option exists.",
    issue: 527,
    done: true,
  },
  {
    text: "Neon → Branches: delete leftover preview branches. Keep main and any branch you use.",
    issue: 527,
    done: true,
  },
  {
    text: "Neon compute, checked 2026-11-28: about 37 CU-hours a month at the last week's pace, well below the Free plan's 100. Decide whether to move to the Free plan (and Neon vs Supabase).",
    issue: 527,
  },
  {
    text: 'Vercel previews: they are blocked (Ignored Build Step is "production only"). Decide whether to keep it that way or turn previews back on.',
    issue: 527,
  },
  {
    text: "VAPID keys for browser notifications: generated and set in Vercel (Production), private key Sensitive; production redeployed.",
    issue: 558,
    done: true,
  },
  {
    text: "Squad lineup confirmed: API slots 1–2 are the front row (top), 3–5 the back row.",
    done: true,
  },
  {
    text: 'KvK "Took a heavy hit" rule kept for now (lost more than 25% and still under 80% of might before the KvK); officers will give feedback.',
    done: true,
  },
  {
    text: "Neon pooler: confirmed. The production DATABASE_URL comes from the Neon integration, which fills it with the pooled address.",
    issue: 527,
    done: true,
  },
  {
    text: "PostHog query key: POSTHOG_QUERY_API_KEY created and added in Vercel.",
    issue: 484,
    done: true,
  },
  {
    text: "PostHog query key: the Endpoint: Read scope is added, and /admin Activity shows numbers.",
    issue: 484,
    done: true,
  },
  {
    text: '/admin Activity: action counts (notices, roll call marks, thanks, screenshots) are now shown exactly; people counts keep "under 5".',
    issue: 484,
    done: true,
  },
  {
    text: "Neon compute capped at 0.5 CU with scale to zero on, and the site's functions moved to iad1, next to the database.",
    issue: 527,
    done: true,
  },
];

export const patchNotes: PatchNote[] = [
  {
    version: "v5.99.0",
    date: "2026-12-04",
    title: "KvK matchup one tap from the top, a calmer Members page, and lighter desk pages",
    changes: [
      'Event pages: the KvK results row near the top now starts with KvK matchup and Mud fights, so "who did we fight?" is one tap away on a phone. Each link shows only when its section is on the page.',
      "Members (desk): the header lines fold into one line above the search, which still shows the week and how fresh the list is, so the list starts higher on a phone. On wide screens the open member's panel keeps its title when you scroll to the end of the page.",
      "Invites: on a Discord server with no roles yet, step 4 opens straight on Create the roles, with the names filled in and the leadership role ticked.",
      "Lighter pages: desk pages check access once per page instead of twice, and a member's own page sends half as much to the phone, without any officer-only words.",
    ],
    prs: [1198, 1200, 1202, 1205, 1206],
    officer: [
      {
        title: {
          en: "A calmer Members page",
          "pt-BR": "Uma página de Members mais calma",
          fr: "Une page Membres plus calme",
          ru: "Страница участников спокойнее",
        },
        text: {
          en: "The lines above the member list fold into one, so the list starts higher on your phone. Tap the week line to see the source, Follow-up and the legend.",
          "pt-BR":
            "As linhas acima da lista de membros ficam recolhidas numa só, então a lista começa mais alto no celular. Toque na linha da semana para ver a fonte, o Follow-up e a legenda.",
          fr: "Les lignes au-dessus de la liste des membres se replient en une seule, donc la liste commence plus haut sur votre téléphone. Touchez la ligne de la semaine pour voir la source, le suivi et la légende.",
          ru: "Строки над списком участников свёрнуты в одну, поэтому на телефоне список начинается выше. Нажмите строку недели, чтобы увидеть источник, сопровождение и легенду.",
        },
      },
    ],
  },
  {
    version: "v5.98.0",
    date: "2026-12-03",
    title: "A read-only desk seat, the Opponent card when it matters, and a lighter server",
    changes: [
      "Desk: an allowlist entry can now be a read-only seat. That person sees the desk and the map, and the server refuses every change, copy and export they try. Every desk page says so at the top. Alliance settings shows who can open the desk. On /admin each entry has Remove and Block, and Block refuses the account even with a leadership role.",
      "Home: the Opponent card now shows from the day before a KvK until its End, for that KvK. Before, it looked up today's opponent on every other day and said none was saved.",
      "Server cost: alliance badges are made once at each deploy instead of by a function after every release, player photos stay drawn across releases, and the background tick and the analytics proxy load less code. This should cut the server's CPU use by about a quarter.",
    ],
    prs: [1192, 1193, 1194],
    officer: [
      {
        title: {
          en: "Read-only access to the desk",
          "pt-BR": "Acesso só de leitura ao desk",
          fr: "Accès en lecture seule au bureau",
          ru: "Доступ к штабу только для чтения",
        },
        text: {
          en: "The site's owner can now give someone read-only access: they see the desk, but can't change, copy or export anything. Alliance settings lists who can open the desk.",
          "pt-BR":
            "O dono do site agora pode dar a alguém acesso só de leitura: a pessoa vê o desk, mas não pode mudar, copiar nem exportar nada. As configurações da aliança mostram quem pode abrir o desk.",
          fr: "Le propriétaire du site peut maintenant donner à quelqu'un un accès en lecture seule : la personne voit le bureau, mais ne peut rien modifier, copier ni exporter. Les réglages de l'alliance montrent qui peut ouvrir le bureau.",
          ru: "Владелец сайта теперь может дать доступ только для чтения: человек видит штаб, но не может ничего менять, копировать или выгружать. В настройках альянса видно, кто может открыть штаб.",
        },
      },
    ],
  },
  {
    version: "v5.97.0",
    date: "2026-12-02",
    title: "The busiest time's share is back, a lead to the KvK debrief, and a safer member role",
    changes: [
      "Event pages and the fight clock: the busiest time's share of kills is back, counted on the same members as the total, so the shares never add up to more than 100%. It is left out while kills are paused, when the total is unknown, and on events with several windows.",
      "Desk Home and Insights: for 7 days after a KvK, a card shows that KvK's kills gained together and leads to the KvK debrief in one tap. Today's KvK entry links to the debrief too.",
      "Members' Discord role (/join): the role may now carry only an ordinary member's permissions. A role with anything more (for example Pin Messages, Mention Everyone, Manage Messages or Timeout Members) is not offered or given, and the page names what to turn off. Roles made by the invite's role step always pass.",
      "Desk pages read the alliance's branding and language once per page instead of up to ten times.",
    ],
    prs: [1184, 1185, 1187, 1189],
    officer: [
      {
        title: {
          en: "Straight to the KvK debrief",
          "pt-BR": "Direto ao debrief da KvK",
          fr: "Directement au bilan de la KvK",
          ru: "Сразу к разбору KvK",
        },
        text: {
          en: "For a week after a KvK, Home and Insights show its kills gained together and open the KvK debrief in one tap.",
          "pt-BR":
            "Por uma semana depois de uma KvK, a Home e os Insights mostram as kills ganhas juntas e abrem o debrief da KvK com um toque.",
          fr: "Pendant une semaine après une KvK, l'accueil et les Insights montrent les kills gagnés ensemble et ouvrent le bilan de la KvK d'un seul toucher.",
          ru: "Неделю после KvK главная и аналитика показывают общие набранные убийства и открывают разбор KvK одним касанием.",
        },
        needs: ["insights"],
      },
      {
        title: {
          en: "A safer member role",
          "pt-BR": "Um papel de membro mais seguro",
          fr: "Un rôle de membre plus sûr",
          ru: "Безопаснее роль участника",
        },
        text: {
          en: "The Discord role given to approved members may now carry only ordinary member permissions. If yours has more, approving will say which ones to turn off in Discord.",
          "pt-BR":
            "O papel do Discord dado aos membros aprovados agora só pode ter permissões comuns de membro. Se o seu tiver mais, a aprovação vai dizer quais desligar no Discord.",
          fr: "Le rôle Discord donné aux membres approuvés ne peut plus porter que des permissions de membre ordinaires. Si le vôtre en a plus, l'approbation indiquera lesquelles désactiver dans Discord.",
          ru: "Роль Discord для одобренных участников теперь может иметь только обычные права участника. Если у вашей роли их больше, при одобрении будет указано, какие отключить в Discord.",
        },
      },
    ],
  },
  {
    version: "v5.96.0",
    date: "2026-12-02",
    title:
      "The KvK matchup beside the ledger, a shorter Insights pulse, and planner numbers that never come back",
    changes: [
      'Ledger: from 1280 px the KvK matchup sits in the side column beside the ledger, and Kills by time takes the ledger\'s width, so the page is about 15% shorter. Totals, "−1 left" and the times in Across events no longer break across lines, and every public page shares one frame, the banner and cookie bar included.',
      "Insights (desk): the pulse shows one weeks table for all three figures instead of one per figure, a pressed map toggle shows a ✓, and the map's how-to sits in a fold under the map.",
      "Map planner: a removed spot's number is never given to a new spot until you Renumber, so an order like \"spot 24\" can't point to someone else. The unused numbers line lists at most 10, and a tab left open across an update says to reload instead of failing quietly.",
    ],
    prs: [1177, 1179, 1180],
    officer: [
      {
        title: {
          en: "A shorter Insights pulse",
          "pt-BR": "Um pulse mais curto nos Insights",
          fr: "Un pouls plus court dans les Insights",
          ru: "Короче пульс в аналитике",
        },
        text: {
          en: "Insights shows one weeks table for all three figures, map toggles show a ✓ when on, and the map's how-to is folded under the map. In the planner, a removed spot's number is never reused until you Renumber.",
          "pt-BR":
            "Os Insights mostram uma tabela de semanas para as três métricas, os botões do mapa mostram um ✓ quando ligados e as instruções do mapa ficam recolhidas abaixo dele. No planner, o número de um spot removido não é reaproveitado até você usar Renumerar lugares.",
          fr: "Les Insights montrent un seul tableau des semaines pour les trois chiffres, les boutons de la carte affichent un ✓ quand ils sont actifs, et le mode d'emploi de la carte est replié sous la carte. Dans le planificateur, le numéro d'une place retirée n'est jamais réutilisé avant Renuméroter.",
          ru: "В аналитике одна таблица недель для всех трёх показателей, включённые кнопки карты отмечены ✓, а подсказка к карте свёрнута под ней. В планировщике номер удалённого места не используется снова, пока вы не нажмёте «Перенумеровать точки».",
        },
        needs: ["insights"],
      },
    ],
  },
  {
    version: "v5.95.0",
    date: "2026-12-02",
    title:
      "Wider pages on big screens, a Your page card for members, and other alliances' marks clear of yours",
    changes: [
      "Public pages: the ledger and the alliance pages widen to 1200 px on big screens, with a side column (the ledger's from 1280 px, so its table never wraps). Tapping anywhere on a row now opens its page, in the alliance list, members, joins and leaves, Kills by time, member history and the ledger's figures.",
      "Members' board: a Your page card leads each member to their own page, asks a member with no player yet to pick one, and lets a member whose pick is waiting pick again. It only ever links to the member's own page.",
      "Desk maps and the planner: other alliances' marks keep clear of your members' marks, never moving far from where that alliance really is; when there is no room, the mark stays at its true place with an outline. Alliances whose label lost its count are listed with their headcount under the map.",
      "Admin: an index of the page's sections, done to-dos folded, and every date written the same way with ST.",
    ],
    prs: [1170, 1173, 1174, 1175],
    officer: [
      {
        title: {
          en: "Members find their own page",
          "pt-BR": "Os membros acham a própria página",
          fr: "Les membres trouvent leur propre page",
          ru: "Участники находят свою страницу",
        },
        text: {
          en: "The members' board now opens with a Your page card: one button to the member's own page, or to pick their player if they haven't yet.",
          "pt-BR":
            "O members' board agora abre com um card Your page: um botão para a própria página do membro, ou para escolher o jogador se ainda não escolheu.",
          fr: "Le tableau des membres s'ouvre maintenant sur une carte Votre page : un bouton vers la page du membre, ou pour choisir son joueur s'il ne l'a pas encore fait.",
          ru: "Доска участников теперь начинается с карточки «Ваша страница»: одна кнопка на личную страницу или выбор своего игрока, если он ещё не выбран.",
        },
        needs: ["board"],
      },
      {
        title: {
          en: "Clearer maps",
          "pt-BR": "Mapas mais claros",
          fr: "Des cartes plus lisibles",
          ru: "Карты стали понятнее",
        },
        text: {
          en: "Other alliances' marks on the desk maps and the planner now keep clear of your members, and never move far from where that alliance really is.",
          "pt-BR":
            "As marcas das outras alianças nos mapas do desk e no planner agora ficam afastadas dos seus membros, e nunca vão para longe de onde a aliança realmente está.",
          fr: "Les marques des autres alliances sur les cartes du bureau et le planificateur s'écartent maintenant de vos membres, sans jamais s'éloigner de l'endroit où se trouve vraiment l'alliance.",
          ru: "Метки других альянсов на картах и в планировщике теперь не перекрывают ваших участников и никогда не уходят далеко от реального места альянса.",
        },
        needs: ["insights"],
      },
    ],
  },
  {
    version: "v5.94.0",
    date: "2026-12-02",
    title:
      "Clearer KvK ranges, an event alliance page that leads with what changed, and a shorter Discord card",
    changes: [
      'Event pages: the KvK range that starts at the Start is now called "Whole KvK (from Start)", not "Pre-KvK". An empty member Kills list in Biggest changes says why: not known, nobody gained kills, or too many tie for the top. Jump to my alliance no longer lands under the sticky column names.',
      "An event's alliance page now leads with Biggest changes and Members, then Across events. Empty sections are hidden, Leadership is folded at the foot, and the alliance's statement stays on the alliance page.",
      "Alliance settings (desk): the Discord card shows one closed row per channel with its state, so on a phone it is less than half as long. Setting up, testing, replacing and removing work as before.",
    ],
    prs: [1165, 1167, 1168],
    officer: [
      {
        title: {
          en: "A shorter Discord card",
          "pt-BR": "Um card do Discord mais curto",
          fr: "Une carte Discord plus courte",
          ru: "Карточка Discord короче",
        },
        text: {
          en: "In Alliance settings, each Discord channel is now one row that shows whether it is set. Tap Set up or Manage to open it.",
          "pt-BR":
            "Nas configurações da aliança, cada canal do Discord agora é uma linha que mostra se está configurado. Toque em Configurar ou Gerenciar para abrir.",
          fr: "Dans les réglages de l'alliance, chaque salon Discord est maintenant une ligne qui indique s'il est configuré. Touchez Configurer ou Gérer pour l'ouvrir.",
          ru: "В настройках альянса каждый канал Discord теперь одна строка, где видно, настроен ли он. Нажмите «Настроить» или «Управлять», чтобы открыть.",
        },
      },
    ],
  },
  {
    version: "v5.93.0",
    date: "2026-12-02",
    title:
      "A sortable alliance member list, per-member kills from the ledger, and a lighter member page",
    changes: [
      "Alliance pages: the member list shows the first 20 with Show all, and sorts by rank, might, quest points, Help coins, tech donated or name; a member whose figure is not known always goes last. A This KvK line in the head shows the alliance's kills gained in the current KvK, where it was fought when the owner set it, and the tracker times. The Joins & leaves tab shows the net change.",
      "Event ledger: each alliance's kills gained has a Per-member kills link once the event has an End. On a KvK, Biggest changes opens on Kills, and on phones its tabs show their words under the icons. Section headings no longer land under the page header.",
      'Compare: "← Back to the ledger" replaces Stop comparing, and on phones each card is a real table. /players lists the latest event\'s biggest member changes before you search. Day by day is one compact row per day on wider screens.',
      "Quest points, Help coins and Tech donated are now translated in German, Russian, Korean, Thai, Polish and Portuguese.",
      "Members' own page: the same head as the player page, with photo, Might, Kills and quest points; progress with 7, 30 and 90 day ranges; thanks and progress before the forms, which now open from one line each.",
    ],
    prs: [1154, 1156, 1160, 1162, 1163],
    officer: [
      {
        title: {
          en: "Your members' own page, lighter",
          "pt-BR": "A página do membro, mais leve",
          fr: "La page de vos membres, plus légère",
          ru: "Личная страница участника стала легче",
        },
        text: {
          en: "Members now see a head like the public player page, their progress over 7, 30 or 90 days, and their thanks before any form. The forms open from one line each.",
          "pt-BR":
            "Os membros agora veem um topo como o da página pública do jogador, o progresso em 7, 30 ou 90 dias e os agradecimentos antes de qualquer formulário. Os formulários abrem a partir de uma linha cada.",
          fr: "Les membres voient maintenant un en-tête comme celui de la page publique du joueur, leur progression sur 7, 30 ou 90 jours, et leurs remerciements avant tout formulaire. Les formulaires s'ouvrent depuis une ligne chacun.",
          ru: "Участники теперь видят шапку, как на публичной странице игрока, свой прогресс за 7, 30 или 90 дней и благодарности перед любыми формами. Формы открываются из одной строки.",
        },
        needs: ["board"],
      },
    ],
  },
  {
    version: "v5.92.0",
    date: "2026-12-02",
    title:
      "Today first in the Calendar and roll call, a lighter Members page, and Raid prep in one line",
    changes: [
      'Calendar and roll call: this week opens at today. Earlier days fold into "Earlier this week (n)", and the roll call\'s fold says how many still have members to mark.',
      "Members: Top this week is one closed line you can open, the open member's panel fills the window with its buttons at the bottom, and rows are easier to tap.",
      "Raid prep: one sentence with the counts, and one Remind button that copies the Discord message; the rest is under More. With the tracker check on, a line says how many Remind leaves out because the tracker saw them shielded, so the numbers add up. The date says Today or Ended, and the bottom bar no longer covers the grid.",
    ],
    prs: [1149, 1151, 1152],
    officer: [
      {
        title: {
          en: "Today first, and Raid prep in one line",
          "pt-BR": "Hoje primeiro, e o Raid prep numa linha",
          fr: "Aujourd'hui d'abord, et la préparation du raid en une ligne",
          ru: "Сначала сегодня, и подготовка к рейду в одну строку",
        },
        text: {
          en: "The Calendar and roll call open at today, with earlier days folded. Raid prep shows one line of counts and one Remind button; it also says how many Remind leaves out because the tracker saw them shielded.",
          "pt-BR":
            "O Calendário e a chamada abrem em hoje, com os dias anteriores recolhidos. O Raid prep mostra uma linha com as contagens e um botão Remind; ele também diz quantos o Remind deixa de fora porque o tracker os viu com escudo.",
          fr: "Le calendrier et l'appel s'ouvrent sur aujourd'hui, les jours précédents repliés. La préparation du raid montre une ligne de comptes et un bouton Rappeler ; elle dit aussi combien Rappeler laisse de côté parce que le tracker les a vus avec un bouclier.",
          ru: "Календарь и перекличка открываются на сегодняшнем дне, прошедшие дни свёрнуты. Подготовка к рейду показывает одну строку с числами и одну кнопку напоминания; там же сказано, скольких напоминание пропускает, потому что трекер видел их со щитом.",
        },
      },
    ],
  },
  {
    version: "v5.91.0",
    date: "2026-12-02",
    title: "A shorter KvK debrief on phones, and public pages that barely touch the database",
    changes: [
      'KvK debrief (desk): long lists show their first rows, then "Show all (n)" in the same order: the first 8 in Thanks (still in name order), the 2 newest Last KvKs and the first 8 mud readings. On a phone the page is about a third as long.',
      "Public pages: a warm load of the ledger or an event page now runs no database queries, down from about 115. Most came from the browser preparing the links on the page; the event's alliance page, Event vs event, Standing and the late-Start lines now read through the shared public cache, cleared on each new reading.",
    ],
    prs: [1144, 1146],
    officer: [
      {
        title: {
          en: "A shorter debrief on your phone",
          "pt-BR": "Um debrief mais curto no celular",
          fr: "Un bilan plus court sur téléphone",
          ru: "Короче разбор на телефоне",
        },
        text: {
          en: 'Long lists in the KvK debrief now show their first rows and a "Show all" button, in the same order. Nothing is removed.',
          "pt-BR":
            'As listas longas do debrief da KvK agora mostram as primeiras linhas e um botão "Mostrar tudo", na mesma ordem. Nada foi removido.',
          fr: "Les longues listes du bilan de la KvK montrent maintenant leurs premières lignes et un bouton « Tout afficher », dans le même ordre. Rien n'est retiré.",
          ru: "Длинные списки в разборе KvK теперь показывают первые строки и кнопку «Показать все», в том же порядке. Ничего не удалено.",
        },
        needs: ["insights"],
      },
    ],
  },
  {
    version: "v5.90.0",
    date: "2026-12-01",
    title:
      "Event results one tap from the top, filters that don't reload, and the planner on away weeks",
    changes: [
      'Event pages: a row near the top ("KvK results", or "KvK so far" while it runs) jumps straight to Kills by time, Biggest changes, War turnout, Kill share and Server pulse. The alliance page has the same row, and the player page links to Through the event.',
      "Ranges, name search, paging, Compare, Merge and Member flow now update the page in place instead of reloading it. The address still changes, so shared links and Back keep working.",
      'Map planner: on an away week, "Start from last known places" copies one server and says which and why: the server the owner set for the KvK, or else the server where most members are. On a tie it asks instead of guessing.',
    ],
    prs: [1140, 1142],
    officer: [
      {
        title: {
          en: "The planner on away weeks",
          "pt-BR": "O planner nas semanas fora",
          fr: "Le planificateur les semaines à l'extérieur",
          ru: "Планировщик в выездные недели",
        },
        text: {
          en: "Starting a plan from last known places now copies one server: the one set for the KvK, or where most members are. It names the server, and on a tie it lets you choose.",
          "pt-BR":
            "Começar um plano pelas últimas posições conhecidas agora copia um servidor só: o definido para a KvK, ou onde está a maioria dos membros. Ele mostra qual é, e num empate deixa você escolher.",
          fr: "Démarrer un plan depuis les dernières places connues copie maintenant un seul serveur : celui défini pour la KvK, ou celui où se trouvent la plupart des membres. Il le nomme et, en cas d'égalité, vous laisse choisir.",
          ru: "План с последних известных мест теперь копирует один сервер: заданный для KvK или тот, где большинство участников. Он называет сервер, а при равенстве даёт выбрать.",
        },
      },
    ],
  },
  {
    version: "v5.89.0",
    date: "2026-12-01",
    title: "Members can ask for a caravan role, a steadier planner, and two read fixes",
    changes: [
      'Caravans: members can ask on their own page to be Coachman, VIP or either, and withdraw the ask. Officers see who asked, oldest first, and an asker shows "Asked for this role" in the seat picker. Asking never promises a seat, seating someone clears their ask, and members who don\'t ask are never ranked lower.',
      "Map planner: each spot keeps its number when pieces move (Renumber closes gaps), the map pans when a dragged piece reaches its edge, a second finger cancels a drag, and the exported picture draws the engraved buildings, numbers, names and the castle.",
      "Daily read: a Retry that is refused after midnight no longer saves the new day's tracked alliances.",
      "Raid prep: a raid read that was saved is no longer replaced by an error when marking the key fails.",
    ],
    prs: [1133, 1134, 1136, 1137],
    officer: [
      {
        title: {
          en: "Members can ask for a caravan role",
          "pt-BR": "Membros podem pedir uma função na caravana",
          fr: "Les membres peuvent demander un rôle de caravane",
          ru: "Участники могут попросить роль в караване",
        },
        text: {
          en: "Members can ask on their own page to be Coachman or VIP. You see who asked on the Caravans page, oldest first, and you still choose. Seating someone clears their ask.",
          "pt-BR":
            "Os membros podem pedir na própria página para ser Coachman ou VIP. Vocês veem quem pediu na página Caravans, do pedido mais antigo ao mais novo, e continuam escolhendo. Colocar alguém num assento apaga o pedido.",
          fr: "Les membres peuvent demander sur leur page à être Coachman ou VIP. Vous voyez qui a demandé sur la page Caravanes, la plus ancienne demande d'abord, et vous choisissez toujours. Donner un siège efface la demande.",
          ru: "Участники могут на своей странице попросить роль Coachman или VIP. Вы видите, кто попросил, на странице караванов, начиная с самой старой просьбы, и по-прежнему выбираете сами. Место в караване снимает просьбу.",
        },
        needs: ["caravans"],
      },
      {
        title: {
          en: "Spot numbers that stay put",
          "pt-BR": "Números de spot que não mudam",
          fr: "Des numéros de place qui ne bougent plus",
          ru: "Номера мест больше не меняются",
        },
        text: {
          en: 'In the map planner, each spot keeps its number when you move pieces, so "go to spot 16" stays right. The exported picture now draws the buildings with their numbers and names.',
          "pt-BR":
            'No planner do mapa, cada spot mantém o número quando você move as peças, então "vai pro spot 16" continua certo. A imagem exportada agora desenha os prédios com número e nome.',
          fr: "Dans le planificateur, chaque place garde son numéro quand vous déplacez des pièces, donc « va à la place 16 » reste juste. L'image exportée dessine maintenant les bâtiments avec leurs numéros et noms.",
          ru: "В планировщике карты каждое место сохраняет номер при перемещении фигур, так что «иди на место 16» остаётся верным. Экспортируемая картинка теперь рисует здания с номерами и именами.",
        },
      },
    ],
  },
  {
    version: "v5.88.0",
    date: "2026-12-01",
    title:
      "Each KvK's side and server, a warning when a Start came late, and where each city stood in the KvK",
    changes: [
      'Event pages: each KvK shows the side and the server it was fought on, for example "KvK · Attack on server 324" or "KvK · Defence at home". The owner sets this on /admin and it is never guessed; when it is not set, public pages show only "KvK".',
      "When an alliance's Start data is from after the event began, the event pages, the KvK debrief and the matchup say so, with the minutes, and that kills from before then are not counted. Origin of the Curse window 2 (12:30) is covered too, as are event vs event, Kills by time, the Discord message and the event pictures.",
      "KvK debrief (desk): under each member, where their city stood at each fight reading: by the castle wall, near one of the four turrets, in the mud, or outside it. It says where a city stood, never what anyone attacked.",
      "Fight clock and compare: hour labels no longer run together on phones for long events. The Start and End are always labelled.",
      "The busiest time never shows a share of the kills on the new kills rule, so it cannot read 100% when it isn't.",
    ],
    prs: [1122, 1125, 1126, 1127, 1128, 1129],
    officer: [
      {
        title: {
          en: "Where each city stood in the KvK",
          "pt-BR": "Onde ficava a cidade de cada membro na KvK",
          fr: "Où se trouvait chaque ville pendant la KvK",
          ru: "Где стоял каждый город во время KvK",
        },
        text: {
          en: "In the KvK debrief, each member now shows where their city stood at each fight reading: by the castle wall, near a turret, in the mud or outside it. Each KvK also shows its side and server; the owner sets them.",
          "pt-BR":
            "No debrief da KvK, cada membro agora mostra onde a cidade estava em cada leitura de luta: no muro do castelo, perto de uma torre, no mud ou fora dele. Cada KvK também mostra o lado e o servidor; quem define é o dono.",
          fr: "Dans le bilan de la KvK, chaque membre montre maintenant où se trouvait sa ville à chaque lecture de combat : au mur du château, près d'une tourelle, dans la boue ou en dehors. Chaque KvK montre aussi son camp et son serveur ; le propriétaire les définit.",
          ru: "В разборе KvK у каждого участника теперь видно, где стоял его город в каждом боевом чтении: у стены замка, рядом с башней, в грязи или вне её. У каждой KvK также указаны сторона и сервер; их задаёт владелец.",
        },
        needs: ["insights"],
      },
    ],
  },
  {
    version: "v5.87.0",
    date: "2026-12-01",
    title:
      "One tracker time beside every figure, who was in the mud, who recently left, and a planner for phones",
    changes: [
      "Every figure now shows its tracker time the same way, from one shared line. It is always the time of the reading itself, never when we read it, and nothing shows when that time is not known. The public KvK matchup showed our own read time for the opponent; it now shows the tracker times of each side's Start readings.",
      "KvK debrief (desk): each reading in Fighting in the mud opens to show who was in the mud, who gained kills outside it, and who gained kills with no place known, in name order. A name selects that member on the KvK map.",
      "Recruit (desk): a list of players who left an alliance we read in the last 14 days and are not seen in any alliance we read since. They may be in one we don't read. Our own leavers are marked. The list shows a count and the 20 newest first.",
      "Map planner: on a phone, tap a piece and drag it on the map, green where it can go and red with the reason where it can't. A plan started from last known places draws members like the desk map, with their names, and Add member places members who have no spot yet.",
    ],
    prs: [1115, 1116, 1117, 1119],
    officer: [
      {
        title: {
          en: "Drag pieces on the planner",
          "pt-BR": "Arraste as peças no planner",
          fr: "Faites glisser les pièces du planificateur",
          ru: "Перетаскивайте фигуры в планировщике",
        },
        text: {
          en: "On a phone, tap a piece and drag it on the map. Members started from their last known places are drawn with their names, and Add member places anyone who has no spot yet.",
          "pt-BR":
            "No celular, toque numa peça e arraste no mapa. Os membros iniciados das últimas posições conhecidas aparecem com o nome, e Adicionar membro coloca quem ainda não tem lugar.",
          fr: "Sur téléphone, touchez une pièce et faites-la glisser sur la carte. Les membres partis de leurs dernières places connues sont dessinés avec leur nom, et Ajouter un membre place ceux qui n'ont pas encore de place.",
          ru: "На телефоне коснитесь фигуры и перетащите её по карте. Участники, начатые с последних известных мест, показаны с именами, а «Добавить участника» ставит тех, у кого ещё нет места.",
        },
      },
      {
        title: {
          en: "Who was in the mud",
          "pt-BR": "Quem estava no mud",
          fr: "Qui était dans la boue",
          ru: "Кто был в грязи",
        },
        text: {
          en: "In the KvK debrief, open a reading in Fighting in the mud to see who was there, in name order. Tap a name to find them on the map.",
          "pt-BR":
            "No debrief da KvK, abra uma leitura em Fighting in the mud para ver quem estava lá, em ordem de nome. Toque num nome para achar a pessoa no mapa.",
          fr: "Dans le bilan de la KvK, ouvrez une lecture de Fighting in the mud pour voir qui y était, par ordre de nom. Touchez un nom pour le trouver sur la carte.",
          ru: "В разборе KvK откройте чтение в «Бои в грязи», чтобы увидеть, кто там был, по имени. Коснитесь имени, чтобы найти игрока на карте.",
        },
        needs: ["insights"],
      },
      {
        title: {
          en: "Recently left their alliance",
          "pt-BR": "Saíram da aliança recentemente",
          fr: "Ont récemment quitté leur alliance",
          ru: "Недавно покинули альянс",
        },
        text: {
          en: "Recruit now lists players who left an alliance we read in the last 14 days and are not seen in one since. They may be in an alliance we don't read.",
          "pt-BR":
            "O Recruit agora lista jogadores que saíram de uma aliança que lemos nos últimos 14 dias e não apareceram em nenhuma desde então. Podem estar numa aliança que não lemos.",
          fr: "Recrutement liste maintenant les joueurs qui ont quitté une alliance que nous lisons ces 14 derniers jours et qu'on n'a revus dans aucune depuis. Ils sont peut-être dans une alliance que nous ne lisons pas.",
          ru: "Раздел найма теперь показывает игроков, которые за последние 14 дней покинули альянс, который мы читаем, и с тех пор не замечены ни в одном. Возможно, они в альянсе, который мы не читаем.",
        },
        needs: ["recruit_check"],
      },
    ],
  },
  {
    version: "v5.86.0",
    date: "2026-12-01",
    title: "Where the week's kills came from, and a recruit's recent events",
    changes: [
      "Player and alliance pages: the last KvK week's kills gained are split into four parts (the rest of the week, reset night, the KvK itself and after the KvK), each with its tracker times, so a big week reads as what it was.",
      "Recruit check (desk): besides when a player was last seen, it shows what they did in recent events we read: kills gained and might change, by the same kills rule as everywhere else.",
    ],
    prs: [1109, 1110],
    officer: [
      {
        title: {
          en: "A recruit's recent events",
          "pt-BR": "Os eventos recentes de um recruta",
          fr: "Les événements récents d'une recrue",
          ru: "Недавние события новобранца",
        },
        text: {
          en: "The recruit check now shows what a player did in recent events we read (kills gained and might change), not only when they were last seen.",
          "pt-BR":
            "A checagem de recruta agora mostra o que o jogador fez nos eventos recentes que lemos (kills ganhas e mudança de Might), não só quando foi visto pela última vez.",
          fr: "La vérification de recrue montre maintenant ce qu'un joueur a fait lors des événements récents que nous lisons (kills gagnés et variation de Might), pas seulement quand il a été vu pour la dernière fois.",
          ru: "Проверка новобранца теперь показывает, что игрок сделал в недавних событиях, которые мы читаем (набранные убийства и изменение мощи), а не только когда его видели в последний раз.",
        },
        needs: ["recruit_check"],
      },
    ],
  },
  {
    version: "v5.85.0",
    date: "2026-12-01",
    title: "Last KvKs side by side, your own last KvK, and might lost next to kills gained",
    changes: [
      "KvK debrief: a Last KvKs strip compares this KvK with the ones before it (side, kills gained together, members who gained kills, might change). The thanks, the shareable card and When the kills came now use the same kills rule as the strip, so the page never shows two totals.",
      "Members' own page: your last KvK's kills gained and might change, with a thank-you when you gained kills.",
      "Public pages: might lost now shows next to kills gained, so being hit reads differently from fighting. On a KvK, each alliance also shows the kills gained from 12:00, when the KvK opened, and how many members gained kills.",
    ],
    prs: [1105, 1106],
    officer: [
      {
        title: {
          en: "Compare KvKs at a glance",
          "pt-BR": "Compare KvKs de relance",
          fr: "Comparer les KvK d'un coup d'œil",
          ru: "Сравнение KvK одним взглядом",
        },
        text: {
          en: "The KvK debrief opens with your last KvKs side by side: side, kills gained together, members who gained kills and might change. Members also see their own last KvK on their page.",
          "pt-BR":
            "O debrief da KvK abre com as suas últimas KvKs lado a lado: lado, kills ganhas juntas, membros que ganharam kills e mudança de Might. Os membros também veem a própria última KvK na página deles.",
          fr: "Le bilan de la KvK s'ouvre sur vos dernières KvK côte à côte : camp, kills gagnés ensemble, membres ayant gagné des kills et variation de Might. Les membres voient aussi leur dernière KvK sur leur page.",
          ru: "Разбор KvK открывается вашими последними KvK рядом: сторона, общие набранные убийства, участники с убийствами и изменение мощи. Участники также видят свою последнюю KvK на своей странице.",
        },
      },
    ],
  },
  {
    version: "v5.84.0",
    date: "2026-12-01",
    title: "Kills gained now count only members in both rosters",
    changes: [
      "Kills gained in an event now count only members who were in the alliance at both readings, on every page, picture and Discord message, and in the KvK matchup. A recruit's lifetime kills no longer look like kills gained in the event, and someone who left takes nothing away. Some past figures change. #929",
      "A kills figure that can't be known, such as a missing value, a fall or a member listed twice, now shows as unknown, never as 0. Someone who changed alliance keeps a marked personal gain but counts in no alliance total. Places can be a range, such as 1–2, when an unknown gain could change them.",
      "Total kills is still each alliance's stored total. The * beside a kills gain now explains how Total kills changed: what the members in both readings gained, what joiners brought, what leavers took, and members whose gain is unknown.",
      "Events with two windows show kills for each window, never added across the time between them. When the alliances' data is from different times, places and totals are hidden and the page says why.",
      "Before the switch, a check in production compared the new figures with an independent calculation on every public End: no difference. The kills-gained-paused flag can hide every kills gain at once if a figure ever looks wrong.",
    ],
    prs: [],
    officer: [
      {
        title: {
          en: "Kills gained count members in both rosters",
          "pt-BR": "Kills ganhos contam quem estava nas duas listas",
          fr: "Les Kills gagnés comptent les membres des deux listes",
          ru: "Набранные kills считают только тех, кто был в обоих списках",
        },
        text: {
          en: "Kills gained in an event, on the desk and on the public pages, now count only members who were in the alliance at the Start and at the End. A recruit's lifetime kills no longer count as kills gained, and an unknown figure shows as unknown, never 0. Some past figures change. Tap * beside a kills gain to see how Total kills changed: members, joiners, leavers.",
          "pt-BR":
            "Os kills ganhos num evento, no painel e nas páginas públicas, agora contam só quem estava na aliança no Início e no Fim. Os kills de toda a vida de um recruta não contam mais como ganhos, e um número desconhecido aparece como desconhecido, nunca 0. Alguns números antigos mudam. Toque no * ao lado de um ganho para ver como o total de kills mudou: membros, quem entrou, quem saiu.",
          fr: "Les Kills gagnés pendant un événement, sur le bureau et sur les pages publiques, ne comptent plus que les membres présents dans l'alliance au Début et à la Fin. Les Kills de toute une carrière d'une recrue ne comptent plus comme gagnés, et un chiffre inconnu s'affiche comme inconnu, jamais 0. Certains anciens chiffres changent. Touchez le * à côté d'un gain pour voir comment le total de Kills a changé : membres, arrivées, départs.",
          ru: "Набранные за событие kills, в штабе и на публичных страницах, теперь считают только участников, которые были в альянсе и на Старте, и на Финише. Kills новобранца за всю игру больше не считаются набранными, а неизвестное значение показано как неизвестное, а не 0. Некоторые прошлые цифры изменятся. Нажмите * рядом с приростом, чтобы увидеть, как изменился общий счёт kills: участники, пришедшие, ушедшие.",
        },
      },
    ],
  },
  {
    version: "v5.83.0",
    date: "2026-12-01",
    title: "The desk's current map, member trails over days, and the KvK map in the debrief",
    changes: [
      "Desk map: Insights now shows the current map, with each member at their newest last known place. Tap a member to see where they have been over the last 3, 7 or 14 days, older places drawn see-through, each with how far it was from the mud. Find now zooms right in on the member.",
      "KvK debrief: the KvK map moved into the debrief, at that KvK's own readings. Tap a name in the debrief's lists to see that member on the map, reading by reading.",
      "The event the tracker called Origin of Chaos now uses the game's name, Origin of the Curse.",
    ],
    prs: [1095, 1096],
    officer: [
      {
        title: {
          en: "The map now, and the KvK map in the debrief",
          "pt-BR": "O mapa atual, e o mapa da KvK no debrief",
          fr: "La carte actuelle, et la carte de la KvK dans le bilan",
          ru: "Текущая карта и карта KvK в разборе",
        },
        text: {
          en: "Insights shows where everyone is now. Tap a member to see their places over the last days. The KvK map is now in the KvK debrief: tap a name there to follow that member through the readings.",
          "pt-BR":
            "Insights mostra onde cada um está agora. Toque num membro para ver por onde ele passou nos últimos dias. O mapa da KvK agora fica no debrief da KvK: toque num nome lá para acompanhar o membro em cada leitura.",
          fr: "Insights montre où chacun se trouve maintenant. Touchez un membre pour voir ses positions des derniers jours. La carte de la KvK est maintenant dans le bilan de la KvK : touchez un nom pour suivre ce membre à chaque relevé.",
          ru: "Insights показывает, где сейчас каждый. Нажмите на участника, чтобы увидеть его места за последние дни. Карта KvK теперь в разборе KvK: нажмите на имя, чтобы проследить участника по каждому замеру.",
        },
      },
    ],
  },
  {
    version: "v5.82.0",
    date: "2026-12-01",
    title: "Engraved turrets, and a map planner that follows the game's placement rules",
    changes: [
      "Desk KvK map: the castle's four turrets are now drawn by the same engraver as the castle, so they belong to the same world.",
      "Map planner (switching on now): spots follow the game's rules. No spot on another spot, on the castle and its turrets, on any of the server's 86 cities, or off the map; side by side and in the mud are fine. Pick a spot, then a tile, like a tactics game: green where it can go, red with the reason where it can't. Cities are drawn engraved, and an old plan with a blocked spot can't be saved or exported until it's moved.",
    ],
    prs: [1089, 1090],
  },
  {
    version: "v5.81.0",
    date: "2026-12-01",
    title: "The KvK map in its approved war-table design, and the mud as the game measures it",
    changes: [
      "Desk KvK map (switching on now): the engraved war-table design approved after many tries. The framed sheet with rulers and scale, engraved buildings with kills plates, the castle and its four turrets at their real size, the mud zone drawn, numbered groups you tap to zoom into, other alliances marked without covering ours, and Fit that keeps most members in view instead of shrinking everyone for one far member.",
      "The mud is now the game's Royal City square, 450 to 550 on both axes, as measured in the game. Mud counts can rise a little for places just inside its edge.",
    ],
    prs: [1083],
  },
  {
    version: "v5.80.0",
    date: "2026-12-01",
    title: "Invites: every Discord server shows up again",
    changes: [
      "Invites: the setup step that lists your Discord servers skipped every server, because Discord's answer gives one permission field as a number. Both shapes are read now, so owners and managers see their servers.",
    ],
    prs: [],
  },
  {
    version: "v5.79.0",
    date: "2026-11-30",
    title: "Invites: a sturdier Discord step, and clear diagnostics when it fails",
    changes: [
      "Invites and sign-in: one unusual server in a person's Discord list no longer stops the whole sign-in, a busy or rate-limited answer from Discord is retried once, and the message says to tap Sign in with Discord again. When a Discord step fails, the logs and PostHog now say which step and how Discord answered, never a token or a name.",
    ],
    prs: [],
  },
  {
    version: "v5.78.0",
    date: "2026-11-30",
    title: "KvK reinforcement teams, a bigger map, and analytics that show what is used",
    changes: [
      "KvK plan: suggested reinforcement teams. Officers pick the rally leads, and the plan suggests two to four people of similar squad power who are usually online at 12:00 ST for each lead. Officers accept, swap or clear them. The message lists each team by name, and each member sees only their own team.",
      "Desk maps (still off behind their switches): an Expand button gives the map the whole screen, with true fullscreen where the browser allows.",
      "Analytics: the desk's newer pages and actions now report their use, including the KvK plan, the KvK map, the debrief, caravans and the alliance link, plus the language in use. Nothing personal is sent: no names, places or private figures. Location lookup from the visitor's address is off.",
    ],
    prs: [1073, 1074, 1075],
    officer: [
      {
        title: {
          en: "Reinforcement teams for the KvK",
          "pt-BR": "Times de reforço para a KvK",
          fr: "Équipes de renfort pour la KvK",
          ru: "Команды подкрепления на KvK",
        },
        text: {
          en: "In the KvK plan, pick your rally leads and tap Suggest teams: each lead gets two to four people of similar squad power who are usually online at 12:00 ST. Accept, swap or clear them. The message lists the teams by name, and each member sees their own team.",
          "pt-BR":
            "No plano da KvK, escolha os líderes de rally e toque em Sugerir times: cada líder recebe de duas a quatro pessoas com squad de força parecida que costumam estar online às 12:00 ST. Aceite, troque ou limpe. A mensagem lista os times pelo nome, e cada membro vê o próprio time.",
          fr: "Dans le plan de KvK, choisissez vos chefs de rally et touchez Suggérer des équipes : chaque chef reçoit deux à quatre personnes d'escouade de force proche, souvent en ligne à 12:00 ST. Acceptez, échangez ou videz. Le message liste les équipes par nom, et chaque membre voit sa propre équipe.",
          ru: "В плане KvK выберите лидеров ралли и нажмите «Предложить команды»: каждый лидер получает от двух до четырёх игроков с похожей силой отряда, которые обычно в сети в 12:00 ST. Примите, замените или очистите. В сообщении команды перечислены по именам, и каждый участник видит свою команду.",
        },
      },
    ],
  },
  {
    version: "v5.77.0",
    date: "2026-11-30",
    title:
      "Invites that work on phones, an alliance link for members without Discord, and caravan standby",
    changes: [
      "Invites: a new alliance's invite now finishes on a phone even when it was opened inside Discord and Discord sends the sign-in back to the phone's own browser. A normal sign-in that comes back in a different browser now explains what happened instead of showing an error.",
      "Alliance link: officers can make a read-only link for members without Discord. It shows only the week's member events and the member notices, never the map, positions or personal figures, and officers can replace or turn it off at any time. The officers' guide explains how to set up a Discord server in five minutes.",
      "Caravans: up to two standby members per caravan, ready to step in for the Coachman or VIP, suggested from who is usually online at that hour. Seat suggestions now weigh the week's quests, donations, Alliance Help and, in the week after a KvK, the might a member lost there, so the Coachman's resources help those rebuilding. Standby never counts as a caravan role.",
      "Desk KvK map (still off behind its switch): follow a member across the readings, with a trail, how far they were from the mud, and older places drawn see-through.",
      "Public pages: an event opened from Events keeps the Events tab and shows a breadcrumb back to the list.",
      "Privacy: the repo's test data now uses invented player names only.",
    ],
    prs: [1057, 1060, 1061, 1062, 1063, 1066, 1067],
    officer: [
      {
        title: {
          en: "Caravan standby",
          "pt-BR": "Reservas da caravana",
          fr: "Remplaçants de caravane",
          ru: "Запасные для каравана",
        },
        text: {
          en: "Each caravan can now have two standby members, ready to step in if the Coachman or VIP can't make it. Suggestions put first those usually online at the caravan's hour. Seat suggestions also weigh quests, donations, Alliance Help and, after a KvK, the might a member lost there.",
          "pt-BR":
            "Cada caravana agora pode ter dois reservas, prontos para entrar se o Coachman ou o VIP não puder. As sugestões colocam primeiro quem costuma estar online no horário da caravana. As sugestões dos assentos também pesam quests, doações, Alliance Help e, depois de uma KvK, o poder que o membro perdeu nela.",
          fr: "Chaque caravane peut maintenant avoir deux remplaçants, prêts à prendre la place du Coachman ou du VIP. Les suggestions placent d'abord ceux qui sont souvent en ligne à l'heure de la caravane. Les suggestions des postes tiennent aussi compte des quêtes, des dons, de l'Alliance Help et, après une KvK, du Might perdu.",
          ru: "У каждого каравана теперь может быть двое запасных, готовых заменить Coachman или VIP. В подсказках сначала идут те, кто обычно в сети в час каравана. Подсказки для мест также учитывают задания, пожертвования, Alliance Help и, после KvK, потерянную там мощь.",
        },
      },
      {
        title: {
          en: "A link for members without Discord",
          "pt-BR": "Um link para membros sem Discord",
          fr: "Un lien pour les membres sans Discord",
          ru: "Ссылка для участников без Discord",
        },
        text: {
          en: "On Alliance settings you can make a read-only link with the week's member events and notices, to paste in the game's alliance chat. It never shows the map, positions or personal figures. Replace it or turn it off at any time.",
          "pt-BR":
            "Em Configurações da aliança você pode criar um link só de leitura com os eventos e avisos da semana para os membros, para colar no chat da aliança no jogo. Ele nunca mostra o mapa, posições ou números pessoais. Troque ou desligue quando quiser.",
          fr: "Dans les réglages de l'alliance, vous pouvez créer un lien en lecture seule avec les événements et annonces de la semaine pour les membres, à coller dans le chat d'alliance du jeu. Il ne montre jamais la carte, les positions ni les chiffres personnels. Remplacez-le ou désactivez-le quand vous voulez.",
          ru: "В настройках альянса можно создать ссылку только для чтения с событиями и объявлениями недели для участников, чтобы вставить её в чат альянса в игре. Она никогда не показывает карту, позиции или личные цифры. Её можно заменить или отключить в любой момент.",
        },
      },
    ],
  },
  {
    version: "v5.76.0",
    date: "2026-11-30",
    title:
      "The KvK plan's Opponent card, one name per figure, the desk in Russian, and the kills check on every End",
    changes: [
      "KvK plan: an Opponent card at the top, and on Home on KvK day, with the opponent's server, its strongest alliances from the ranks board read when the opponent was saved, our might, and earlier battle results against that server. The person picker shows each person's top squad and whether 12:00 ST is in their usual hours.",
      "Desk words: 'usual hours' now names only the hours a member is seen in game. The time-zone guess is 'daytime where they live'. The squad figure on the roll call is 'Main squad might' and on the KvK plan 'Top squad (tracker)'.",
      "The desk and the members' board are now also in Russian. Adding another language now takes one list entry and its words.",
      "The KvK map's castle is always at (500, 500), so the optional castle point is gone. The new true-scale map and the map planner are built and stay off until they are tested on phones.",
      "The new kills rule now covers every page behind its switch, which is still off. Its production check passed on the first End with no difference, and now checks every public End.",
    ],
    prs: [1038, 1039, 1041, 1042, 1043, 1046, 1047, 1048, 1049, 1051, 1052, 1055],
    officer: [
      {
        title: {
          en: "Know your KvK opponent",
          "pt-BR": "Conheça o oponente da KvK",
          fr: "Connaître l'adversaire de la KvK",
          ru: "Знайте соперника по KvK",
        },
        text: {
          en: "The KvK plan opens with the opponent's server, its strongest alliances and when that was read, our might, and earlier results against that server. When you add people to a role, each name shows their top squad and whether 12:00 ST is in their usual hours.",
          "pt-BR":
            "O plano da KvK abre com o servidor do oponente, as alianças mais fortes dele e quando isso foi lido, o nosso poder e os resultados anteriores contra esse servidor. Ao adicionar pessoas a uma função, cada nome mostra o squad mais forte e se as 12:00 ST caem no horário de costume dela.",
          fr: "Le plan de KvK s'ouvre sur le serveur adverse, ses alliances les plus fortes et l'heure de ce relevé, notre puissance et les résultats précédents contre ce serveur. Quand vous ajoutez des personnes à un rôle, chaque nom montre sa meilleure escouade et si 12:00 ST tombe dans ses heures habituelles.",
          ru: "План KvK начинается с сервера соперника, его сильнейших альянсов и времени этих данных, нашей мощи и прошлых результатов против этого сервера. Когда вы добавляете людей в роль, у каждого имени видно его сильнейший отряд и попадает ли 12:00 ST в его обычные часы.",
        },
      },
      {
        title: {
          en: "The desk in Russian",
          "pt-BR": "O painel em russo",
          fr: "Le bureau en russe",
          ru: "Штаб офицеров на русском",
        },
        text: {
          en: "Officers and members can now read the desk and the members' board in Russian. Pick it in the language menu.",
          "pt-BR":
            "Oficiais e membros agora podem ler o painel e o board dos membros em russo. Escolha no menu de idioma.",
          fr: "Les officiers et les membres peuvent maintenant lire le bureau et le tableau des membres en russe. Choisissez-le dans le menu des langues.",
          ru: "Офицеры и участники теперь могут читать Штаб офицеров и доску участников на русском. Выберите язык в меню.",
        },
      },
    ],
  },
  {
    version: "v5.75.0",
    date: "2026-11-30",
    title:
      "Player data dated by when it was true, where we fought, a member's places, and the kills check",
    changes: [
      "Player reads are dated by when their data was true, not when we read them. The tracker's player profile is often about a day old, while its map is about two hours old. Raid prep, shields, the member card, recruit checks, language, usual hours and squads now each use their own clock.",
      "KvK debrief: officers can set on /admin whether we attacked or defended and on which server. The debrief shows it. The KvK kills shortcut now follows the official clock, 12:00 to 16:00 ST, and ends at the End when it comes earlier.",
      "Desk KvK map: tap a member to see their last known places across the KvK, with the server and the time of each one. A failed reading says so instead of looking like the member was away.",
      "The new kills rule (members in both rosters only) now covers more pages behind its switch, which is still off. A one-off check in production compares it with an independent calculation on stored events before the switch is turned on.",
    ],
    prs: [1021, 1022, 1025, 1027, 1028],
  },
  {
    version: "v5.74.0",
    date: "2026-11-30",
    title: "Trusted KvK figures, the desk's KvK map, Fighting in the mud and public navigation",
    changes: [
      "Event runs are safer: a run that lost its claim can't write, a forced re-run that waited too long for the lock is refused with nothing changed, late readings can't mix an event's windows, and a silent KvK opponent can't keep a Start or End from closing.",
      "Busiest time: its share of kills counts the same people in the bars and the total, so a member who left with kills no longer makes it wrong. The 28 Nov KvK shows 29% for 14:30–15:00 UTC.",
      "Player pages: the link preview shows the page's newest reading, the alliance in the head matches its figures, and the growth chart's summary and change line use the same readings and say when they stop before an event reading.",
      "KvK debrief: an older KvK with no daily update before the next one shows no recovery figure instead of the next KvK's loss. Alliance link previews show their own page's figures.",
      "KvK debrief on the desk: each thanked member also shows the might they lost, and a new card shows when the kills came (before 12:00, the KvK, after 16:00, or no clear time) and how much the 5 biggest gains made of the total. Nothing is estimated: gains that readings can't place stay under no clear time.",
      "Desk: the KvK map at every reading, live while the KvK runs, with our members' last known places on each server and the mud zone drawn during the fight. Fighting in the mud: each member's share of the fight readings with their city near the castle or a turret, never sorted or scored. Counts of members fighting outside the mud switch on with the new kills rule.",
      "Public pages: a fixed navigation (Ledger, Events, Alliances, Players, Fight clock), an /events list, the server's Kills by time on the home page, and event pages that show the latest readings while an event runs.",
      "Phones: Posts and Your line fold into one row per post, and long thanks lists fold behind their count. /admin: the KvK opponent form says which tags are saved and warns when none are.",
      "Kills gained under the new rule (members in both rosters only) are calculated but not shown yet; they switch on after a production check.",
    ],
    prs: [
      899, 929, 945, 959, 963, 967, 969, 970, 973, 975, 981, 987, 990, 991, 992, 993, 994, 995, 996,
      997, 998, 1001, 1002, 1006, 1011, 1012, 1015, 1016, 1017,
    ],
    officer: [
      {
        title: {
          en: "The KvK map at every reading",
          "pt-BR": "O mapa da KvK em cada leitura",
          fr: "La carte de la KvK à chaque relevé",
        },
        text: {
          en: "Insights → KvK shows our members' last known places at the Start, each 15-minute reading and the End, live while the KvK runs.",
          "pt-BR":
            "Insights → KvK mostra os últimos lugares conhecidos dos nossos membros no Start, em cada leitura de 15 minutos e no End, ao vivo durante a KvK.",
          fr: "Insights → KvK montre les derniers lieux connus de nos membres au Start, à chaque relevé de 15 minutes et à l’End, en direct pendant la KvK.",
        },
      },
      {
        title: {
          en: "Fighting in the mud",
          "pt-BR": "Fighting in the mud",
          fr: "Fighting in the mud",
        },
        text: {
          en: "The KvK debrief shows, for each member, in how many fight readings their city was near the castle or a turret. It is never sorted or scored, and readings with no data never count against anyone.",
          "pt-BR":
            "O debrief da KvK mostra, para cada membro, em quantas leituras de luta a cidade estava perto do castelo ou de uma torreta. Nunca é ordenado nem vira nota, e leituras sem dados nunca contam contra ninguém.",
          fr: "Le débrief de la KvK montre, pour chaque membre, à combien de relevés de combat sa ville était près du château ou d’une tourelle. Ce n’est jamais trié ni noté, et les relevés sans données ne comptent jamais contre personne.",
        },
      },
      {
        title: {
          en: "Shorter Posts and Thanks on phones",
          "pt-BR": "Posts e Agradecimentos mais curtos no celular",
          fr: "Publications et Remerciements plus courts sur téléphone",
        },
        text: {
          en: "Each post is one row you tap to edit, and long thanks lists fold behind their count.",
          "pt-BR":
            "Cada post é uma linha que você toca para editar, e listas longas de agradecimento ficam recolhidas atrás da contagem.",
          fr: "Chaque publication est une ligne à toucher pour la modifier, et les longues listes de remerciements se replient derrière leur nombre.",
        },
      },
    ],
  },
  {
    version: "v5.73.1",
    date: "2026-11-29",
    title: "Events with two windows count only their windows",
    changes: [
      "Origin of Chaos and other events with two windows: live standings, the fight clock, turnout, Compare, Kills by time, member histories and the player's timeline now add up each window on its own. Kills and might from the hours between the windows never count.",
      'For those events, kill share isn\'t shown, because members can change alliances between windows, and changes that would include the time between windows are hidden with a note. Members with no figure are listed as "Not counted". Events with one window are unchanged.',
      "A failed database query now reports what failed with fixed values only, and player searches are no longer cached.",
    ],
    prs: [957, 984],
  },
  {
    version: "v5.73.0",
    date: "2026-11-29",
    title: "A smaller header on the desk and the board, and steadier event and player data",
    changes: [
      "Desk and members' board: a smaller header that looks the same on both. Tap the account button for language, theme and Sign out. On the desk, it also has Your settings and Alliance settings. The board's account sheet never has the desk's links.",
      "Player page: on the might and kills charts, readings are in the order of their data. On a KvK day, the evening's daily update now comes after the End, so the newest figures show last.",
      "Events: an event's list of alliances is set once and never changes. Reading the Start again can't remove or add an alliance.",
      "Except in rare cases, such as when a run has already closed, the full answer of each accepted tracker read is now stored. This includes fields we don't use yet, so they can be studied later. It adds no tracker calls, and pages and exports show the same information as before.",
    ],
    prs: [934, 938, 942, 947, 948, 952, 955, 965, 966],
    officer: [
      {
        title: {
          en: "A smaller header and one account sheet",
          "pt-BR": "Cabeçalho menor e uma tela da conta",
          fr: "Un en-tête plus petit et un panneau de compte",
        },
        text: {
          en: "Tap the account button at the top for language, theme, Your settings, Alliance settings and Sign out.",
          "pt-BR":
            "Toque no botão da conta, no topo, para ver o idioma, o tema, Suas configurações, Configurações da aliança e Sair.",
          fr: "Touchez le bouton du compte, en haut, pour trouver la langue, le thème, Vos réglages, les Réglages de l’alliance et la déconnexion.",
        },
      },
    ],
  },
  {
    version: "v5.72.0",
    date: "2026-11-28",
    title: "Kills for any part of an event, and a player's event minute by minute",
    changes: [
      "Event pages: pick From and To to see members' kills between any two readings, for the whole server or one alliance. KvK shortcuts cover 12:00 to the End, 10:45 to 14:00 and everything from the Start. The link keeps the times you picked.",
      "Player page: Through the event shows might and kills at the Start, at every 15-minute reading and at the End, and names the biggest change.",
      "Fight clock: each event opens with one sentence on its busiest 30 minutes, columns show kills, and opening a time keeps the chart on screen. The event page and the fight clock now show the same share for the busiest 30 minutes.",
      "Kills help text, the KvK debrief and the KvK recap post now say that kills count attacking, defending and reinforcing, so a member who is hit can gain kills while offline.",
      "An alliance's page and its page in the latest event now link to each other, every row on /alliances opens the alliance page, and an event with no name shows its date.",
      "Desk on phones: every Members view is visible without scrolling sideways, the Members tab shows how many /join requests are waiting, and a wrong desk link opens a page that leads back to Home.",
      "The one-off test read of the tracker's API (at most 12 calls) moved from Sunday to Saturday 28, between 18:45 and 21:45 ST. It stores only the shape of each answer, never its values.",
    ],
    prs: [917, 918, 921, 923, 925, 926, 927, 932, 933],
  },
  {
    version: "v5.71.1",
    date: "2026-11-28",
    title: "A one-off test read of the game language",
    changes: [
      "One test read on Sunday 29 (14:52, 15:22, 15:52 and 16:22 UTC), 4 calls, of the owner's own player only: it shows how soon a change of game language appears in the tracker's data, for a future player profile that works without an alliance desk. It never touches events, Raid prep or any alliance's reads, and it is removed after Sunday.",
    ],
    prs: [895],
  },
  {
    version: "v5.71.0",
    date: "2026-11-28",
    title: "Origin of Chaos with its two windows, a player's day by day, and readable thanks",
    changes: [
      "Alliance settings → Posts: a third optional post, Welcome new members. Every day, after the end-of-day read (between 23:30 and 00:00 ST), it greets by name the members who joined since yesterday, in the members' channel. It runs only when both days' reads worked, never mentions anyone who left, pings nobody, and posts nothing on a day with no one new. Off until officers turn it on; allowed by default.",
      "Alliance settings → Posts: a fourth optional post, Weekly members summary, in the leaders' channel only. Every Monday between 00:00 and 01:15 ST it gives last week's counts: how many joined, how many left, the member count on two dated days, and how many of the 7 daily updates it is based on. Counts only: no names, no coins, quests or donations. Off until officers turn it on; allowed by default.",
      "Alliance settings → Posts: a fifth optional post, the KvK recap, in the members' channel after each KvK's End. It thanks everyone first, gives the kills gained together and the top 3 gainers by name, and thanks defenders and support. No bottom list and no one named for gaining nothing. Off until officers turn it on; allowed by default.",
      "Events can now have up to 4 windows, each read on its own, and an event's change is the sum of its windows. Origin of Chaos runs every fourth Saturday (next on 5 December) with two windows, 00:00–00:45 and 12:15–13:15 ST. Other reads pause only inside each window, not in the 12 hours between them.",
      "Player pages: a Day by day section lists every reading of the player, newest first, 14 at a time. Each line shows might and kills with their change, and notes when the player moved alliance or changed name. A gap of more than 36 hours is marked and never filled in.",
      "Thanks: the desk card lists one line per reason with the names after it. The shared message is now a fixed template, with writing help only for people an officer wrote a few words about. Members whose approved link is on the card see their own thank-you first on the board.",
      "Desk: a follow-up note can be deleted and an open review request withdrawn, with Undo for a short while. Both vanish from lists, counts and Home, and go to their own file in the export.",
      "The daily read now keeps its list of alliances, so /admin/runs shows an alliance it never reached and the automatic retry reads it. A roster the read itself stored is never read again (D72).",
      "Desktop shows one feedback entry: the floating badge from 1280 px, the button at the end of the page below that. The daily quest cap is 250, the game's limit.",
      'Calendar: every KvK entry has a KvK plan. Officers name roles (four are suggested), add members by name, write a note, and "Make the message" turns it into a notice with the day and time in ST, ready for languages, copying and Discord. Roles are never a ranking.',
      "Insights → KvK: an officers-only map of members' last known places, in three bands of kills gained. A place is the last one the tracker returned and can be hours old. It does not show where a member was at that time, where a kill happened or whether they fought. It never leaves the desk.",
      "Errors now carry the release they happened in, and sign-in, sharing thanks and the screenshot import record where they stop, with reason codes only.",
      "Former members: officers can record why someone left (left, joined another alliance, removed by officers, inactive or unknown, with an optional note), and the view counts who left by month and reason, never by name.",
      'Desk Home: a "New" line points officers to What\'s new, a page of the changes for the features their alliance has on, in their language.',
      "A member's own page on the board opens with a thank-you for the kills they gained in the last KvK, summed over its windows. The line is absent when there was no KvK in 30 days or no gain.",
      '/alliances: an "Alliances recruiting" list of alliances with spots free, from the last 2 days\' reads, with what each asks to join. Hidden until the alliances-recruiting flag is on.',
      "Origin of Chaos weeks are never called KvK: the KvK recap is not sent that Saturday, the member page's recovery and thank-you lines and the Insights and Follow-up KvK lines count from the newest KvK, and the /admin KvK opponent form lists KvKs only.",
      "Notices: beside Translate, a line counts the members' game languages (for example English 18 · Português 9, from 31 of 40 members). It is a suggestion only and never picks a language.",
      "Members: a member's card on the desk shows their game language and the day it was read.",
      "Officers' map: tapping a dot names the member. Positions, presence and names are now desk data for the own alliance (D163); public pages never show whether a player is online.",
      'How-to: an "Other community tools" section lists sites for hero, building and research data, calculators and gift codes. They are not affiliated with LAPTracker and the list is not a ranking.',
      'Members: the card shows "Last seen in game" and "In the alliance since", and "Worth a hello" lists members not seen in game for 3 days or more, with the date. A new member stays New, and members on a break or away are never listed.',
      "Officers' map: a drawn map with a house and a name per member, our own castle as a reference point, and a light ring for a shield seen in a stored scan. Fit, +, − and Find, other tracked alliances as \"TAG · n\" at the centre of their members' last known places (3 members or more), and a sheet with might, kills gained, shield and last seen.",
      'Raid Shield: the Friday night post now gives counts only ("shield seen on 32 of 97 maps so far; maps refresh after the reset"). Names of members still not seen come after the morning check, in To check by hand.',
      "Board: a member can set the days they are away on their own page. Roll call, Raid prep, the KvK plan and Follow-up respect them, and officers see them on the card as the member's own report.",
      "New public alliance page: leader, might, members and server rank, the alliance's statement, might and members over 7, 30 or 90 days, and each member's rank, quest points, Help coins, tech donated and might. Never online, last seen, join date or positions.",
      "Link previews: a player, event or alliance link pasted in Discord shows a card with its numbers.",
      "Follow-up: a member who joined in the last 7 days appears under Worth a hello with the join date, and stays New. Officers can name a buddy on the member card.",
      'Alliance page: a "Joins & leaves" tab counts who joined and left over 7 and 30 days, and names each person with the alliance they came from or went to ("not in a tracked alliance" when we cannot tell).',
      "Notices and Discord translate: an alliance glossary of words never translated (tags, nicknames, game words), kept exactly as written in every translation.",
      "Player page: the same head and growth card as the alliance page, with the alliance linked, might and kills over 7, 30 or 90 days, and the comparison with a typical alliance member.",
      'Raid Shield: a weekly read on Saturday at 02:30 ST, right after the reset, adds an "After-reset check" line in Raid prep and helps clear "To check by hand". Officers still confirm.',
      'KvK plan: members can say "I\'m in" for a role from their own page, and officers confirm or decline. An optional KvK reminder posts 60 and 15 minutes before the start, only for plans members can see.',
      "Recruit check (Members → Recruit check, off until turned on): officers look up a player by name or ID and see public facts: alliance moves, renames, might and kills over 30 days, and events seen. No score. A player nobody has stored costs one read on the alliance's own tracker key, at most 20 a day.",
      "Tracker key: a saved key that is the site's own key is now treated as the site's key, so its reads keep the event reserve and pause during events, and Alliance settings says so.",
      "Raid Shield: officers choose when the automated reads run (night 23:30 or 23:45 ST, the after-reset read on or off and its time, the morning read between 10:00 and 11:00 ST). Times never meet an event window, and the card shows what each choice costs.",
      "Raid prep: officers set this week's raid opponent (a server and a tag). The opponent and our alliance are read at Saturday 00:00 and Sunday 00:00 ST, and a card shows kills gained, might and members for both sides, with past raids by opponent.",
      "Event samples: one 6-second try per alliance, so a tracker call that hangs no longer costs the rest of the sample.",
      "Alliance settings → Tracker key: a card shows today's calls on the key by feature, the calls still planned, and the quota left, with a line when the plan does not fit.",
      "Member card: a usual-hours line, the server-time hours a member is most often seen in the game, from repeated presence readings. Only officers see it.",
      "Insights: a KvK debrief on one screen (our result, the opponent or this week's raid opponent, and the thanks), saved as a picture to share.",
      "Officers' KvK map: an Origin of Chaos week no longer replaces the KvK map; it shows the newest KvK.",
      "Discord: /join lets a player ask to join with their game name or ID. Officers approve it under Members → Requests, which links the player, gives the chosen member role and can post a welcome. Off until turned on. Roles with admin powers or the leaders' roles can never be chosen.",
      "Member card: Alliance Duel points by week for the last 8 weeks, a week with no picture shown as no data, and the member's and the alliance's weekly averages over finished weeks.",
      'Members thanks: "Most improved in Alliance Duel" (10% more points last week than the week before), "Helped the alliance every day this week" (1,000 Alliance Help coins on every day read) and "Quests every day this week" replace the one-day Most active list, also in Home and the share. Names only, alphabetical.',
      "Elixir Scramble roll call: Registered, Registered for 09:00 only, Sub and Excused marks, a score for Joined, the team's result per week, and the last 4 Elixir on the member card. A follow-up line only comes from officers' own Did not join marks.",
      "/alliances: Race to #1, each top alliance's place today and in 4 weeks at this pace, with its slowest and fastest week. Hidden until the race-pace flag is on.",
      "Alliance settings → Branding: officers choose the desk's tab title, its icon (the alliance badge, the Discord server icon or the desk mark) and an accent colour for the header. Posts take the name and icon only once Branding is saved.",
      "Alliance settings → Language: officers set the desk's default language. Each person's own EN · PT · FR choice still wins.",
      'Member card: a member only in Follow-up\'s "After KvK, offer help" group now shows it on their card too, and the line about last week reads "Recorded last week:".',
    ],
    prs: [
      766, 768, 769, 784, 796, 786, 776, 787, 777, 774, 797, 800, 798, 802, 803, 805, 807, 808, 812,
      815, 816, 819, 835, 836, 837, 838, 839, 840, 841, 842, 845, 846, 847, 849, 850, 852, 856, 863,
      865, 870, 871, 875, 876, 879, 880, 881, 882, 883, 884, 885, 886, 887, 888, 889, 890, 891,
    ],
    officer: [
      {
        title: {
          en: "KvK plans on the Calendar",
          "pt-BR": "Planos da KvK na Agenda",
          fr: "Plans de KvK dans l’agenda",
        },
        text: {
          en: "Every KvK on the Calendar has a plan: give people a role, add a note, and Make the message turns it into a notice with the time in ST.",
          "pt-BR":
            "Toda KvK na Agenda tem um plano: dê uma função a cada pessoa, escreva um recado, e Gerar a mensagem transforma tudo em um aviso com o horário em ST.",
          fr: "Chaque KvK de l’agenda a un plan : donnez un rôle à chacun, ajoutez une note, et Préparer le message en fait une annonce avec l’heure en ST.",
        },
        needs: ["notices"],
      },
      {
        title: {
          en: "Insights: the KvK map",
          "pt-BR": "Análises: o mapa da KvK",
          fr: "Analyses : la carte de la KvK",
        },
        text: {
          en: "Insights → KvK shows members’ last known places, in three bands of kills gained. A place can be hours old: it does not show where a member was at that time, where a kill happened or whether they fought. Only officers see it.",
          "pt-BR":
            "Análises → KvK mostra os últimos lugares conhecidos dos membros, em três faixas de kills ganhas. Um lugar pode ter horas: não mostra onde o membro estava naquela hora, onde um abate aconteceu nem se ele lutou. Só os oficiais veem.",
          fr: "Analyses → KvK montre les derniers lieux connus des membres, en trois tranches de kills gagnés. Un lieu peut dater de plusieurs heures : il ne montre ni où était le membre à ce moment, ni où une élimination a eu lieu, ni s’il a combattu. Seuls les officiers la voient.",
        },
        needs: ["insights"],
      },
      {
        title: {
          en: "Welcome new members post",
          "pt-BR": "Post de boas-vindas aos novos membros",
          fr: "Message d’accueil des nouveaux membres",
        },
        text: {
          en: "Alliance settings → Posts: once a day, an optional post greets by name the members who joined since yesterday, in the members’ channel. It pings nobody. Off until you turn it on.",
          "pt-BR":
            "Configurações da aliança → Posts: uma vez por dia, um post opcional dá boas-vindas pelo nome a quem entrou desde ontem, no canal dos membros. Não menciona ninguém. Desligado até você ligar.",
          fr: "Réglages de l’alliance → Messages : une fois par jour, un message facultatif accueille par leur nom les membres arrivés depuis hier, dans le salon des membres. Il ne mentionne personne. Éteint jusqu’à ce que vous l’allumiez.",
        },
        needs: ["post_welcome"],
      },
      {
        title: {
          en: "Weekly members summary",
          "pt-BR": "Resumo semanal dos membros",
          fr: "Bilan hebdomadaire des membres",
        },
        text: {
          en: "Every Monday, an optional post in the leaders’ channel gives last week’s counts: how many joined, how many left, and the member count. Counts only, no names. Off until you turn it on.",
          "pt-BR":
            "Toda segunda, um post opcional no canal dos líderes traz os números da semana passada: quantos entraram, quantos saíram e o total de membros. Só números, sem nomes. Desligado até você ligar.",
          fr: "Chaque lundi, un message facultatif dans le salon des chefs donne les chiffres de la semaine passée : arrivées, départs et nombre de membres. Des chiffres seulement, aucun nom. Éteint jusqu’à ce que vous l’allumiez.",
        },
        needs: ["post_summary"],
      },
      {
        title: {
          en: "KvK recap post",
          "pt-BR": "Post de resumo da KvK",
          fr: "Message de bilan de la KvK",
        },
        text: {
          en: "After each KvK, an optional post thanks everyone, gives the kills gained together and the top 3 gainers, and thanks defenders and support. Nobody is named for gaining nothing. Off until you turn it on.",
          "pt-BR":
            "Depois de cada KvK, um post opcional agradece a todos, mostra as kills ganhas juntos e os 3 maiores ganhos, e agradece a defesa e o apoio. Ninguém é citado por não ganhar nada. Desligado até você ligar.",
          fr: "Après chaque KvK, un message facultatif remercie tout le monde, donne les kills gagnés ensemble et les 3 plus gros gains, et remercie défense et soutien. Personne n’est nommé pour n’avoir rien gagné. Éteint jusqu’à ce que vous l’allumiez.",
        },
        needs: ["post_kvk"],
      },
      {
        title: {
          en: "Thanks, one line per reason",
          "pt-BR": "Agradecimentos, uma linha por motivo",
          fr: "Remerciements, une ligne par raison",
        },
        text: {
          en: "The thanks card on Members lists one line per reason with the names after it, and the shared message follows a fixed template.",
          "pt-BR":
            "O cartão de agradecimentos em Membros mostra uma linha por motivo com os nomes depois, e a mensagem compartilhada segue um modelo fixo.",
          fr: "La carte des remerciements dans Membres donne une ligne par raison suivie des noms, et le message partagé suit un modèle fixe.",
        },
      },
      {
        title: {
          en: "Delete a follow-up note",
          "pt-BR": "Apagar uma anotação de acompanhamento",
          fr: "Supprimer une note de suivi",
        },
        text: {
          en: "A follow-up note can be deleted, with Undo for a short while.",
          "pt-BR":
            "Uma anotação de acompanhamento pode ser apagada, com Desfazer por alguns instantes.",
          fr: "Une note de suivi peut être supprimée, avec Annuler pendant un court moment.",
        },
        needs: ["follow_up"],
      },
      {
        title: {
          en: "Withdraw a review request",
          "pt-BR": "Retirar um pedido de revisão",
          fr: "Retirer une demande de relecture",
        },
        text: {
          en: "An open review request on a notice can be withdrawn, with Undo for a short while.",
          "pt-BR":
            "Um pedido de revisão aberto em um aviso pode ser retirado, com Desfazer por alguns instantes.",
          fr: "Une demande de relecture ouverte sur une annonce peut être retirée, avec Annuler pendant un court moment.",
        },
        needs: ["notices"],
      },
      {
        title: {
          en: "A player’s day by day",
          "pt-BR": "O dia a dia de um jogador",
          fr: "Le jour par jour d’un joueur",
        },
        text: {
          en: "Player pages list every reading, newest first: might and kills with their change, and when the player moved alliance or changed name.",
          "pt-BR":
            "As páginas de jogador mostram cada leitura, da mais nova para a mais antiga: poder e kills com a mudança, e quando o jogador mudou de aliança ou de nome.",
          fr: "Les pages de joueur listent chaque relevé, du plus récent au plus ancien : puissance et kills avec leur évolution, et quand le joueur a changé d’alliance ou de nom.",
        },
      },
    ],
  },
  {
    version: "v5.70.0",
    date: "2026-11-23",
    title: "A Friday shield reminder for members",
    changes: [
      "Alliance settings → Posts: a second optional post, the Shield-up reminder. Every Friday from 20:30 ST (3 hours before the night check) it asks members, in their channel, to make sure their shield is on before the 00:00 ST reset, take squads off the wall and bring troops home. It names and counts no one and pings nobody. Off until officers turn it on; allowed by default.",
    ],
    prs: [763],
    officer: [
      {
        title: {
          en: "Shield-up reminder post",
          "pt-BR": "Post do lembrete do escudo",
          fr: "Message de rappel du bouclier",
        },
        text: {
          en: "Alliance settings → Posts: every Friday from 20:30 ST, an optional post asks members to put their shield on before the 00:00 ST reset. It names and pings nobody. Off until you turn it on.",
          "pt-BR":
            "Configurações da aliança → Posts: toda sexta a partir das 20:30 ST, um post opcional pede aos membros que ativem o escudo antes do reset das 00:00 ST. Não cita nem menciona ninguém. Desligado até você ligar.",
          fr: "Réglages de l’alliance → Messages : chaque vendredi dès 20:30 ST, un message facultatif demande aux membres de mettre leur bouclier avant le reset de 00:00 ST. Il ne nomme ni ne mentionne personne. Éteint jusqu’à ce que vous l’allumiez.",
        },
        needs: ["post_shield_up"],
      },
    ],
  },
  {
    version: "v5.69.1",
    date: "2026-11-23",
    title: "Optional posts, and a test read on raid night",
    changes: [
      'Alliance settings → Posts: a catalog of posts we write for the alliance, each off until officers turn it on. The first is "This week in the alliance": every Monday, the week\'s calendar entries marked for members, with ST times, to the channel officers pick (no player names, notes or links; nobody pinged). You allow it per alliance on /admin (allowed by default).',
      "One test read at 02:30 ST on Saturday 28 (raid night), about 100 calls, once: it shows how many members the game's map saw after the reset, to decide whether a third Raid Shield read each week is worth it. It never touches Raid prep, the summary or notifications, and it keeps the morning check's calls.",
    ],
    prs: [761, 758],
    officer: [
      {
        title: {
          en: "Posts the tracker writes for you",
          "pt-BR": "Posts que o tracker escreve por você",
          fr: "Des messages que le tracker écrit pour vous",
        },
        text: {
          en: "Alliance settings → Posts: the first optional post, “This week in the alliance”, sends the week’s Calendar entries for members every Monday, with ST times, to the channel you pick. Off until you turn it on.",
          "pt-BR":
            "Configurações da aliança → Posts: o primeiro post opcional, “Esta semana na aliança”, envia toda segunda os itens da Agenda da semana para os membros, com horários em ST, no canal que você escolher. Desligado até você ligar.",
          fr: "Réglages de l’alliance → Messages : le premier message facultatif, « Cette semaine dans l’alliance », envoie chaque lundi les entrées de l’agenda de la semaine pour les membres, avec les heures en ST, dans le salon choisi. Éteint jusqu’à ce que vous l’allumiez.",
        },
        needs: ["post_week"],
      },
    ],
  },
  {
    version: "v5.69.0",
    date: "2026-11-23",
    title: "One more level: a day",
    changes: [
      'Insights: a membership flow day opens where its newcomers came from and where its leavers went (counts only); a pulse day shows "n of N members" for each measure, and a tap opens the names of who did it (for officers, no ranking); a KvK recovery day shows might at Start, at End and that day for the members it counts.',
      'Flow weeks with nothing to compare show "—", never 0, and each start date says which start it is.',
    ],
    prs: [755],
    officer: [
      {
        title: {
          en: "Insights: open a day",
          "pt-BR": "Análises: abrir um dia",
          fr: "Analyses : ouvrir un jour",
        },
        text: {
          en: "A day on Insights opens one level more: where newcomers came from and where leavers went, “n of N members” for each measure, and a tap shows who did it.",
          "pt-BR":
            "Um dia em Análises abre mais um nível: de onde vieram os novos e para onde foram os que saíram, “n de N membros” em cada medida, e um toque mostra quem fez.",
          fr: "Un jour dans Analyses s’ouvre d’un niveau de plus : d’où viennent les arrivants et où vont les partants, « n sur N membres » pour chaque mesure, et un appui montre qui l’a fait.",
        },
        needs: ["insights"],
      },
    ],
  },
  {
    version: "v5.68.0",
    date: "2026-11-23",
    title: "Tap a chart to open the next one",
    changes: [
      'Server pulse and fight clock: a chosen interval opens its kills by alliance ("10:45–11:00 by alliance ›"), with the alliances left out named and a loss counted as 0 and named.',
      'Insights: an earlier week\'s pulse opens its seven days, and a membership flow week opens its days (joined and left counts, "—" where no daily update came). A path with Back sits above each level, and the address reopens it.',
    ],
    prs: [751],
    officer: [
      {
        title: {
          en: "Insights: tap a week to open its days",
          "pt-BR": "Análises: toque numa semana para ver os dias",
          fr: "Analyses : touchez une semaine pour voir ses jours",
        },
        text: {
          en: "An earlier week’s pulse opens its seven days, and a membership flow week opens its joined and left counts by day. Back takes you up one level.",
          "pt-BR":
            "O pulso de uma semana anterior abre os sete dias, e uma semana do fluxo de membros abre as entradas e saídas por dia. Voltar sobe um nível.",
          fr: "Le pouls d’une semaine passée ouvre ses sept jours, et une semaine du flux des membres ouvre ses arrivées et départs par jour. Retour remonte d’un niveau.",
        },
        needs: ["insights"],
      },
    ],
  },
  {
    version: "v5.67.1",
    date: "2026-11-23",
    title: "Monday's thanks cover last week",
    changes: [
      "Members tab thanks: on a Monday the activity and donors lists now show last week, as the weekly thanks should; both lists always cover the same week, even when a day's read is missing.",
    ],
    prs: [748],
    officer: [
      {
        title: {
          en: "Monday’s thanks cover last week",
          "pt-BR": "Os agradecimentos de segunda cobrem a semana passada",
          fr: "Les remerciements du lundi couvrent la semaine passée",
        },
        text: {
          en: "On a Monday, the activity and donors lists in Members show last week, as the weekly thanks should.",
          "pt-BR":
            "Na segunda, as listas de atividade e de doadores em Membros mostram a semana passada, como devem os agradecimentos semanais.",
          fr: "Le lundi, les listes d’activité et de donateurs dans Membres montrent la semaine passée, comme il se doit pour les remerciements de la semaine.",
        },
      },
    ],
  },
  {
    version: "v5.67.0",
    date: "2026-11-23",
    title: "Tap a chart to read it, and see who",
    changes: [
      "Charts answer a tap where you are: a line under the chart names the chosen column, its time and its numbers, with ‹ › to step (server pulse, fight clock, compare, a player's line, Me, the member card's last 7 days).",
      'Insights: a count of members opens its names in place (up to 12), in a sheet on a phone or a side pane on a computer (up to 60), and "Open these n in Members ›" opens the Members list on exactly that set, as one removable chip, in name order.',
      "A War turnout or Kill share row says why you landed on the alliance's member list (sorted by kills gained), with an × back to the usual order.",
      "The feedback sheet keeps a focused field clear of its Send bar on a phone.",
    ],
    prs: [745, 744],
    officer: [
      {
        title: {
          en: "Tap a chart to read it",
          "pt-BR": "Toque num gráfico para ler",
          fr: "Touchez un graphique pour le lire",
        },
        text: {
          en: "Tap a column: a line under the chart gives its time and numbers, with ‹ › to step.",
          "pt-BR":
            "Toque numa coluna: uma linha abaixo do gráfico mostra o horário e os números, com ‹ › para avançar.",
          fr: "Touchez une colonne : une ligne sous le graphique donne son heure et ses chiffres, avec ‹ › pour avancer.",
        },
      },
      {
        title: {
          en: "Insights: see who",
          "pt-BR": "Análises: veja quem",
          fr: "Analyses : voyez qui",
        },
        text: {
          en: "A count of members on Insights opens their names, and “Open these n in Members ›” shows exactly that group in Members.",
          "pt-BR":
            "Uma contagem de membros em Análises abre os nomes, e “Abrir estes n em Membros ›” mostra exatamente esse grupo em Membros.",
          fr: "Un nombre de membres dans Analyses ouvre leurs noms, et « Ouvrir ces n dans Membres › » montre exactement ce groupe dans Membres.",
        },
        needs: ["insights"],
      },
    ],
  },
  {
    version: "v5.66.0",
    date: "2026-11-23",
    title: "Honest charts and right daily quest points",
    changes: [
      "Daily quest points were wrong everywhere: the game sends a running total for the week (it resets on Monday), and we showed it as one day's points. Each day's points are now worked out from two reads, so Last 7 days, Me, Insights, the alliance's week line, the Members list and the thanks, caravan, garrison and Elixir picks show real daily figures. Quest bars are drawn against 240 a day for now; confirm 230 or 240.",
      "Charts tell the truth at a glance: zero draws as zero (no small stub), a player's line joins daily reads only (an event's Start and End are dots in its band), KvK recovery has a 100% line, membership flow and time zones are drawn against all members, the rank sparklines are gone (a moved rank says \"was #6 on Nov 9\"), Kill share vs might share is one bar of the gap, and the KvK matchup is a table on a phone.",
      "Feedback can carry one picture (up to 400 KB). Only you see it on /admin/feedback; it is deleted with the feedback after 180 days.",
    ],
    prs: [740, 738, 734],
    officer: [
      {
        title: {
          en: "Right daily quest points",
          "pt-BR": "Pontos de missão diária corretos",
          fr: "Points de quête quotidienne justes",
        },
        text: {
          en: "Daily quest points were wrong: the game sends a running total for the week. Every page now shows each day’s real points.",
          "pt-BR":
            "Os pontos de missão diária estavam errados: o jogo envia um total acumulado da semana. Agora todas as páginas mostram os pontos reais de cada dia.",
          fr: "Les points de quête quotidienne étaient faux : le jeu envoie un total cumulé de la semaine. Chaque page montre maintenant les vrais points de chaque jour.",
        },
      },
      {
        title: {
          en: "A picture with your feedback",
          "pt-BR": "Uma imagem com o seu feedback",
          fr: "Une image avec votre avis",
        },
        text: {
          en: "Feedback can carry one picture, up to 400 KB. Only the site’s maintainer sees it, and it is deleted with the feedback after 180 days.",
          "pt-BR":
            "O feedback pode levar uma imagem, até 400 KB. Só o responsável pelo site a vê, e ela é apagada com o feedback depois de 180 dias.",
          fr: "Un avis peut porter une image, jusqu’à 400 Ko. Seul le responsable du site la voit, et elle est supprimée avec l’avis après 180 jours.",
        },
      },
    ],
  },
  {
    version: "v5.65.0",
    date: "2026-11-23",
    title: "Raid prep: check by hand only who the maps can't vouch for",
    changes: [
      'Raid prep: "To check by hand: n" lists the members with no shield on a map within 3 h of the reset, with no map that near, or with no reading; each says why, and "Show the n ›" puts them in the grid. Each reading now shows its map\'s day and age against the reset ("map Fri 22:33 ST · 1 h 27 min before reset").',
      'The tracker no longer writes ✓ or ✗ into Raid prep; officers mark, the readings help. "Mark ✓ the n seen with a shield" and "the rest" leave out the members to check by hand, and "Nobody left to mark" waits until an officer has marked.',
      'Feedback: on a computer (1280 px and wider) a small "Feedback" badge sits at the bottom left of the desk, the board and Me.',
      "A one-off test read at 02:30 ST tonight (Mon 23) to see when the game's map is refreshed after the reset; about 100 calls, once.",
    ],
    prs: [731, 730, 732],
  },
  {
    version: "v5.64.0",
    date: "2026-11-22",
    title: "Your own line on our posts, and feedback from officers and members",
    changes: [
      'Alliance settings → "Your line on our posts": officers can add one line of their own (up to 120 characters, never translated) on top of the Raid Shield summary, the weekly thanks and the garrison post. It pings no one and makes no links. Home says who changed it, not what it says. You can turn this off per alliance on /admin.',
      "Send feedback: every desk page, the members' board and Me end with a button to send an idea, a problem or something good. Nothing says who sent it; the text has members' private values removed and is kept 180 days. You read it on /admin/feedback and mark each item read, an issue or dropped.",
    ],
    prs: [721, 723],
  },
  {
    version: "v5.63.0",
    date: "2026-11-22",
    title: "Opponent tags suggested, and the desk at every width",
    changes: [
      "KvK opponent (/admin): saving the opponent's server now reads that server's ranks board once and suggests its 15 largest alliances as ticked tags; untick or add, then save. It spends no tracker calls and stores only tags, names and might.",
      "Officers' Desk on tablets (768–1279 px): every page is in the side rail now, Former members, Insights, Caravans, Notices and Thefts included. The header fits two lines on a phone, Home no longer scrolls inside itself, and long names in Insights wrap between words.",
      "Alliance settings → Discord says where a post's name and picture come from (the webhook's own, set in Discord), and the members' board thank-you card shows the alliance's badge.",
      'Notifications: when the browser\'s push service refuses (Brave turns it off by default) or does not answer, the card now says so and how to fix it, instead of "Not saved".',
      "Brave on iPhone: the site now asks Night Mode not to recolour it; check once with Night Mode on that the light theme stays cream.",
      "Behind the scenes: errors now ping the admin Discord channel only through PostHog, and production refuses to start with the template's placeholder PIN or cron secret.",
    ],
    prs: [717, 722, 714, 716, 719, 715, 718],
  },
  {
    version: "v5.62.0",
    date: "2026-11-22",
    title: "Clearer kills changes and right plurals",
    changes: [
      'Public pages: on an event\'s member list, a member whose kills were not read at the Start or the End now says so beside the "—" ("Start unknown", "End unknown"). While the list is sorted by "± Kills" it adds "counted as 0", which is why that member ranks first or low.',
      'Desk in French and Portuguese: counts of 0 now take the singular, as those languages do ("0 vol enregistré" after a screenshot import).',
      "Behind the scenes: one place for filling in sentences and choosing singular or plural, so a missing value shows as {x} instead of an empty word in Discord or a notification; stricter end-to-end tests (exact counts, a calendar add, delete and Undo flow).",
    ],
    prs: [708, 707, 704, 706, 709],
  },
  {
    version: "v5.61.0",
    date: "2026-11-22",
    title: "Home's counts open their people too",
    changes: [
      'Home: "added 3 new members" in Recent activity opens those names in name order. "4 already noted by officers" is now its own link to Follow-up\'s "Noted this week".',
      'Status bar: the Raid Shield line counts the same members as Raid prep, with members away on the raid\'s Saturday left out and said as "· 3 away", and a "Raid prep ›" button opens that week\'s Raid prep.',
      "Public pages: a browser that asks only for a language the site does not have (Arabic, Persian or Hebrew, for example) gets the English page with English digits and dates, no longer that language's digits or calendar.",
      "Behind the scenes: a wider privacy test (the data export, Alliance settings and the public data answers are checked for every private roster field), the Home badge counted in one place, a shorter architecture guide, and fewer brittle tests.",
    ],
    prs: [697, 700, 699, 701, 698, 695, 696],
  },
  {
    version: "v5.60.0",
    date: "2026-11-22",
    title: "Tap a count to see exactly those people",
    changes: [
      "Insights: a count of members (an effort group, who is left out on a break or with no might, each week's joined and left, tenure from a month with us, a time zone row) opens exactly those members under it, in name order, each opening their card; Back brings the list back. Newcomers, squads and came from / went to stay counts, as decided.",
      'Raid prep: "Show the n ›" beside "To remind" and beside "Mark ✓ the n seen with a shield" puts exactly those members in the grid. On Roll call, a card\'s "Not set", ✗ and ✓ counts open the marking page on that chip; ✗ is never the default.',
      'Public pages: an event ledger row\'s "+3 joined · −2 left" and the split\'s "Came in with / Went with" open the alliance\'s member list filtered to exactly those players, and War turnout and Kill share rows open it sorted by kills gained.',
    ],
    prs: [688, 691, 690],
  },
  {
    version: "v5.59.0",
    date: "2026-11-22",
    title: "Members can tell their officers their own details",
    changes: [
      'A member whose "This is me" link an officer approved can now tell their officers three things from their own page (Me → "Tell your officers"): their Alliance Duel tech %, their time zone (one tap uses the phone\'s) and the languages they read.',
      'Officers see it on that member\'s card under "Sent by the member", beside what the card holds, and answer with "Put on the card" or "Seen, keep the card". Nothing on the card changes until an officer puts it there; Home\'s "To review" lists who sent something.',
      "A member sees only their own sends and whether an officer has seen them, never the card's value or anything about anyone else. Up to 20 sends a day.",
    ],
    prs: [684],
  },
  {
    version: "v5.58.0",
    date: "2026-11-22",
    title: "The KvK opponent, time zones on Insights, and the shield on the member card",
    changes: [
      "KvK matchup (hidden until you turn the kvk-matchup flag on): on /admin you save the opponent's server, up to 15 of its alliance tags, and later the result. At the Start and the End the tracker reads each of those alliances once (at most 30 calls per KvK, and the quota it keeps back applies only when an opponent is saved). The event page then compares both servers' top alliances at the Start and from the Start to the End, and the End picture gets a short block.",
      'Insights ends with a "Time zones" card: the largest group of members and what the 00:00 ST reset is for them, how many have a time zone recorded, and, behind a tap, each group west to east with "Now · Reset · KvK" on its own clock and the hours most members are within their usual day. Counts only.',
      "The member card shows the member's Raid Shield state only from Friday's night check (23:30 ST) until KvK starts: an officer's mark first, otherwise the tracker's checks; a member away on the raid day shows as away.",
    ],
    prs: [679, 680, 681],
  },
  {
    version: "v5.57.0",
    date: "2026-11-22",
    title: "One average rule, and two fixes on the public alliance pages",
    changes: [
      'The member card, Me and Insights now average a member\'s days the same way: a "none" day counts as 0, and the line names those days ("Average 400 · 6 days, of which 2 none"). A week of only "none" days reads "None on all 7 days", never "Average 0". A day with no daily update is never counted.',
      'An alliance\'s "Across events" table no longer shows a change in members against an event whose roster was stale; it shows a dash, as it already did for might and kills.',
      'A name the tracker read wrong once is no longer shown as an alliance\'s former name: YAHO was read once as "PKM / POKEMON" on Nov 7 and as YAHO before and after. Real renames still show.',
      "For whoever builds the site: lint, format and type checks keep a local cache, and the end-of-turn check runs only the tests a change touches, plus every guard test.",
    ],
    prs: [672, 674, 676, 677],
  },
  {
    version: "v5.56.0",
    date: "2026-11-22",
    title: "One word for the daily update, and Follow-up's groups on the first screen",
    changes: [
      'The desk, Me, Insights, the status bar, Alliance settings and the officers\' notification call the end-of-day read the "daily update" (PT "atualização diária", FR "mise à jour quotidienne"), new-member lines included. Shield readings, squad reads and a KvK\'s Start and End reads keep their words.',
      'Follow-up\'s "How this list works" is closed on every visit, so the groups, "After KvK, offer help" included, start on the first phone screen in English. "Tap a name to write down what they said." stays in sight, and your line "These are notes for you. Nothing is sent and nobody is removed from the alliance." is one tap away.',
      '/admin/changes: every step only you can do now sits in the one to-do list at the top; releases no longer carry their own "Needs you" box.',
    ],
    prs: [669, 670],
  },
  {
    version: "v5.55.0",
    date: "2026-11-22",
    title: "Dates and times written one way",
    changes: [
      'On the desk, the board and Me, dates and times are now written one way in English, Portuguese and French: "Fri, Nov 20, 18:54 ST" (PT "sex., 20 de nov. às 18:54 ST", FR "ven. 20 nov. à 18:54 ST"). Every server time ends in "ST"; the full words "server time (ST)" appear only in the legends.',
      'Time zones show as an offset at the moment shown, "UTC−3", so summer time is right, on the board and on /admin (which showed "Etc/GMT+2").',
      'The board\'s week is "Next 7 days", so "This week" always means Monday to Sunday; on Me, the squads line shows your own time first.',
      "Portuguese and French lines that end with a date no longer print a double dot.",
    ],
    prs: [662],
  },
  {
    version: "v5.54.0",
    date: "2026-11-22",
    title: "Two Follow-up fixes",
    changes: [
      "Undo no longer clears another officer's Needs help mark: when an officer saved \"They need help\" on a member a colleague had already marked, and then tapped Undo, the colleague's mark disappeared. It now stays, credited to them.",
      'The Home tab\'s number counts "This is me" claims waiting for an officer on every desk page, as Home already did; it read 0 on the other pages.',
      "For whoever builds the site: Follow-up's group rules and Home's waiting count each come from one place, the Needs help read is lighter, and the batch 3 checks have the tests they lacked.",
    ],
    prs: [664, 661, 659],
  },
  {
    version: "v5.53.0",
    date: "2026-11-22",
    title: "Offer help after a KvK, from Follow-up",
    changes: [
      'Follow-up has a new group, "After KvK, offer help": members who lost over a quarter of their might in the latest KvK and are still below 80% of it, for the week after it (from the night read to Friday). Writing down what they said takes them out. The hint and the ready message offer help ("How did KvK go for you?"); no number is shown beside a name.',
      "Home's and Members' Follow-up numbers count this group, and Insights' KvK help list links to it.",
      "For whoever builds the site: the daily browser checks now also pass on the iPhone's browser engine (WebKit), which never signed in on GitHub's Linux machines before.",
    ],
    prs: [655, 648],
  },
  {
    version: "v5.52.0",
    date: "2026-11-22",
    title: "Home says what needs you first, and Follow-up rows are simpler",
    changes: [
      'Home opens with a Follow-up card near the top: how many members to look at this week and how many officers already noted, as one link. A line under it jumps to "To review" when something waits there.',
      '"Send screenshots" has its own card, a finished calendar entry takes one line ("KvK · Ended"), and Recent activity folds officers finishing the same roll call into one line you can open.',
      'Follow-up: each row has one button, "Talked to them"; tap the name to write a note (the summary says so), and "Card ›" opens the member\'s card. A line every row of a group shares is said once under the title, and the page uses the wide layout on a computer.',
      "Members' first group is now \"Check in or Needs help\" and points to Follow-up for the week's list.",
    ],
    prs: [652, 651],
  },
  {
    version: "v5.51.0",
    date: "2026-11-22",
    title: "Members marked Needs help stay on Follow-up until someone clears it",
    changes: [
      'Follow-up opens with "Needs help": every member an officer marked Needs help, each week, until an officer taps "No longer needs help" in their panel. Each row says since when, who added the mark and their note; an away note pauses it. Before, a member marked Needs help whose activity looked normal again was on no list.',
      'A row shows last week\'s note as context, and the member card says the same under "Needs help".',
      'On release day Home\'s "Follow-up: n to look at" can rise: every Needs help mark that still stands joins the list. Clear the ones that are done.',
    ],
    prs: [646],
  },
  {
    version: "v5.50.0",
    date: "2026-11-22",
    title: "Follow-up says who was already noted, and claims are easier to check",
    changes: [
      'Follow-up opens with the week\'s two numbers, how many to look at and how many others were already noted this week, and a new "Noted this week" card lists who an officer talked to since Monday, with the note. "Check in" is now "Worth a hello".',
      "Home and Members show Follow-up's two numbers by Follow-up's own rule, linked to it, so the three pages no longer disagree.",
      'A "This is me" claim on Home\'s "To review" links the player to their member card and says the day it was asked, so an officer can check who it is first. "Reject" is now "Not them".',
      '/admin\'s "Needs you" shows a nightly clean-up that failed (old member data, deleted workspaces or old app errors) until it next runs fine.',
      "Library updates, among them Next.js 16.4.6.",
    ],
    prs: [640, 643, 642, 618],
  },
  {
    version: "v5.49.0",
    date: "2026-11-22",
    title: "/admin opens with what needs you",
    changes: [
      '/admin opens with "Needs you": only what waits on you, each with a count and a link: a late scheduler, a daily read to retry, access requests, app errors from the last 24 h, workspaces to set up or with a key to fix, deletions asked, a low API reading that morning, and your to-dos. When nothing waits, it says so.',
      "The Alliances table flags a workspace with no member role or no read yet, and Activity shows each workspace's setup steps even without PostHog.",
      "The menu counts app errors from the last 24 hours, /admin/errors shows each error's workspace and can be filtered by it, and a page-error count links straight to its errors.",
      "The API reading above the 1,000 plan no longer says OK, and the last tick says Late by the same rule as the scheduler watch.",
    ],
    prs: [637],
  },
  {
    version: "v5.48.0",
    date: "2026-11-22",
    title: "Talk to a member from their card, and quieter, cheaper reads",
    changes: [
      "Member card: officers can tap \"Talked to them\" and open the ready message to send (in the member's language, for game mail or Discord) without leaving the card. The card says whether this week's follow-up was noted.",
      "The officers' Raid Shield phone notification now leaves away members out of its count, so it gives the same number as the leaders' Discord summary.",
      "The daily read and the squads read do less database work: an index for the 90-day clean-up, no re-queueing of the whole roster after every answer, and one query less on every desk page.",
      "For whoever builds the site: more end-to-end checks (sign-out, Follow-up, member facts, a feature switch), and tests for the Follow-up and feature-switch rules.",
    ],
    prs: [629, 630, 631, 632, 633],
  },
  {
    version: "v5.47.0",
    date: "2026-11-22",
    title: "KvK says Ended on time, Me says what to do, and a clearer Alliance settings",
    changes: [
      'KvK reads "Ended" from its End read (16:15 ST) on the board, Home, Calendar and Me, instead of "Started" all evening.',
      'Me: a Raid prep "No shield" or "On the wall" mark shows the next step from the raid\'s eve (turn the shield on, or take the squads off the wall, before the reset, then before KvK starts at 12:00 ST); once KvK starts only the mark stays. A "no" on other roll calls gets no step: it is the member\'s own answer.',
      "Alliance settings opens with an index of every card and its state, Features save with a Save button (with \"Not saved yet\" until then), the Discord card says one thing when the site's bot is off, and the Raid Shield channel's privacy line is easy to read.",
      "The leaders' Raid Shield summary no longer names away members under \"Not seen yet\"; it shows how many are away instead, like the desk's Copy names.",
      "Error reports from the server can show readable stack traces in PostHog (once the source-map key is set, see the to-do list), and errors the desk used to swallow are now reported, with private fields removed first.",
      "/admin → Runs no longer lists an alliance someone looked up as a stale alliance of the daily read.",
      "For whoever builds the site: agents are blocked from reading local secret files by accident, recording fixtures (which spends quota) is the owner's, and the tests were cleaned of fakes and now pass in any order.",
    ],
    prs: [612, 615, 619, 620, 622, 623, 624],
  },
  {
    version: "v5.46.0",
    date: "2026-11-22",
    title: "Raid prep says which raid it is for, an honest KvK card, and safer, faster checks",
    changes: [
      "Raid prep: the header names the raid it serves (\"KvK Sat, Nov 21 · raid at the reset\"), not the day the roll call was added. The card opens with the answer, how many shields the tracker saw at the last check, and the marks below it add up and change with every tap. Each member's line says the shield time is the map's time.",
      'Raid prep\'s phone bar now counts "6 to mark" in the card\'s own words, the Roll call list names a Raid prep roll call by its KvK Saturday, and "your time" says "the day before" or "the next day" instead of "−1 d" / "+1 d" (on the members\' board it sits on its own line under the time).',
      "Insights → KvK cost and recovery: on KvK day, after the End read, the card says the KvK is recorded and that its numbers show after the 23:30 ST daily read, instead of claiming no KvK was read. When the page's reads start after the last KvK, it says so.",
      'Easier to read: stronger contrast in light mode, visible labels on fields, "Started"/"Ended" words instead of faded items, and larger values on Me, the member card and the board.',
      "Error reports: before any error text leaves the site, one filter removes the private roster fields and member text. Server errors now go to PostHog Error Tracking; /admin → App errors keeps 30 days as a fallback.",
      "Every change to the site's code is now checked in a real browser before it can merge: 28 checks of what the public pages, the desk and the Me page show, including that one alliance never sees another's data. Each release also runs the desk checks in the iPhone browser engine.",
      "Checks run about 3 minutes faster per change, a release no longer runs them twice, and Dependabot waits 7 days before proposing a new version (14 for major ones).",
      "For whoever builds the site: issue and PR templates with testable criteria, a rule to keep the analytics plan current with every change, and rules on what and how to test, so every test checks real behaviour.",
    ],
    prs: [596, 597, 598, 599, 600, 601, 602, 603, 604, 605, 608, 609, 610, 613],
  },
  {
    version: "v5.45.0",
    date: "2026-11-21",
    title: "Raid prep is faster on war day",
    changes: [
      'Fixed: "To mark" counted the optional squads-off-the-wall part, so it showed 98 to mark when only 6 were left. It now counts the shield only.',
      'Raid prep cards are about half as tall; the wall marks show only when "Show squads off the wall" is on or someone already has one. Four columns on a wide screen.',
      '"Copy names" and "Copy one message" give officers the members still to remind, ready to paste into Discord. The page also shows whether the Discord summary was posted, is off, or is not set up.',
      "One set of words everywhere: Raid Shield check, Night check, Morning check, with the same times on every page.",
      "Roll call wording fixes, and an Elixir team member who is away that day is now shown as away.",
      "From the full review of the Officers' Desk (#585), batch 1 of 9.",
    ],
    prs: [590],
  },
  {
    version: "v5.44.0",
    date: "2026-11-21",
    title: "Event kills and might no longer count members who joined mid-event",
    changes: [
      "The tracker sometimes answered a read of one alliance with another alliance's members. Those readings are now refused, so they can no longer put fake spikes in the server pulse or the fight clock. Event 263's four bad readings were removed.",
      "When an alliance gains members during an event, their lifetime kills used to count as event kills (YAHO showed +6.1M; +5.3M came in with 3 members who joined).",
      "The ledger and the alliance page keep the total, with a tappable * when members changed: it opens Total, Came in with the members who joined, Went with those who left, and Without them.",
      "Standings at the last reading, the server pulse, the fight clock, who carried and kill share now count only the members who were there, so alliances compare fairly. Past events show the corrected figures too.",
      "The squads on the member card each sit in their own frame.",
    ],
    prs: [586, 587],
  },
  {
    version: "v5.43.0",
    date: "2026-11-21",
    title: "Insights: Raid Shield history",
    changes: [
      "Insights has a Raid Shield history (when the Raid Shield check is on): for the last 8 Fridays, the share of members seen with a shield at the night check and at the morning check.",
      'Alliance totals only, no names. A week or check with no reading shows "no reading", never 0%; a check still running shows "under way".',
      "The section explains that these are the tracker's map scans, so the night share is usually low: most shields turned on for the raid show only in the morning.",
    ],
    prs: [582],
  },
  {
    version: "v5.42.0",
    date: "2026-11-21",
    title: "Insights: KvK cost and recovery, and squads seen",
    changes: [
      "Insights has a KvK section: how much might the alliance lost in the last KvK and how much is back, day by day, plus up to 3 older KvKs.",
      '"Took a heavy hit — maybe offer help": members who lost more than 25% and are still under 80% of their might before the KvK, names only, never a ranking. Members on a break are left out.',
      "A Squads seen section (when the squads read is on): how many members have 1, 2 or 3+ squads seen, how fresh the sightings are, and the strongest squad's might in four groups. Counts only, no lineups.",
      "Both sections use stored data only, with no extra calls to the tracker.",
    ],
    prs: [579],
  },
  {
    version: "v5.41.0",
    date: "2026-11-21",
    title: "Desk pages read less of the database as data grows",
    changes: [
      "An audit of every read of a table that grows forever, measured on one invented year of data (10 alliances).",
      "The Officers' Desk Home and Members pages now spend about half the database time per view (42.8 → 21.0 ms), and that time no longer grows as members' history grows.",
      "/admin reads each roll call's first mark from a new index instead of reading every mark.",
      "Every number on every page stays the same; an old-versus-new check compared them on the same data.",
    ],
    prs: [576],
  },
  {
    version: "v5.40.0",
    date: "2026-11-21",
    title: "Member cards close and stay closed on a phone",
    changes: [
      'On a phone, closing a member card sometimes flickered, showed "Loading…" and opened the card again. It now closes at once, with no trip to the server, whichever way you close it (X, tapping outside, Escape or the back gesture).',
      "Cause: the page address kept the member after the card closed, and the browser's back step reopened it.",
      "Shared links to a member still open that member's card. The same fix covers Former members and Follow-up.",
    ],
    prs: [573],
  },
  {
    version: "v5.39.0",
    date: "2026-11-21",
    title: "Browser notifications for officers",
    changes: [
      'Officers can get notifications on their phone or computer: Alliance settings → Notifications → "Enable on this device". Each device and each use has its own switch.',
      'Four uses: the Raid Shield count after each shield reading (again only if it changes), a "This is me" claim waiting for approval, Calendar roll call reminders, and a failed night read (off by default).',
      "Notifications show counts and a link only, never a member's name, because they appear on lock screens.",
      "On iPhone and iPad they work only after adding the desk to the Home Screen and opening it from that icon; the card explains how.",
      "Nothing changes until the VAPID keys are set in Vercel: the card stays hidden until then.",
    ],
    prs: [570],
  },
  {
    version: "v5.38.0",
    date: "2026-11-21",
    title: "Raid prep marks itself from the tracker's night and morning checks",
    changes: [
      'Raid prep no longer claims a shield length. The tracker reports the same shield type for an 8 h and a 24 h shield, so a row now says only "shield seen" and when the map was scanned. The "May end before KvK" tag is gone.',
      "After Friday night's shield reading (before the server reset), the tracker marks ✓ for every member it saw with a shield.",
      'After Saturday morning\'s reading, it marks ✓ for members still seen with a shield and ✗ "No shield seen" for the rest. Nothing is erased: each row keeps a small history, for example "Night · 22:33 ST: shield seen" and "Morning · 07:15 ST: no shield seen".',
      'Marks the tracker wrote say "from the tracker". A notice at the top asks an officer to check them; "Checked" hides it. Members with a morning ✗ are listed first, and their ready message asks for the shield.',
      "An officer's own ✓ or ✗ always wins: the tracker never writes over it. Away members are skipped, and nothing is posted to Discord from this step.",
      "If the week's Raid prep roll call doesn't exist yet, the first reading creates it.",
    ],
    prs: [567],
  },
  {
    version: "v5.37.0",
    date: "2026-11-21",
    title: "The Raid Shield summary gets its own channel, and squads show 2 in front and 3 behind",
    changes: [
      'Alliance settings → Discord has a third card, "Raid Shield channel". The Raid Shield summary posts only there. If no Raid Shield channel is set up, no summary is posted; it never goes to the leaders\' channel.',
      "A summary posted before this change is not edited again. The next shield window posts a fresh one in the Raid Shield channel.",
      "Member card squads: the 2 front heroes (the tanks) sit on top and the 3 back heroes below, the same on a phone and on a computer. The old staggered shape is gone.",
    ],
    prs: [563, 564],
  },
  {
    version: "v5.36.0",
    date: "2026-11-21",
    title: "The alliance's week in one line, patch notes, and real setup dates",
    changes: [
      "Officers' Desk: Home and Members show the alliance's week in one line: how many members reached the 1,000 Alliance Help coins, the median of daily quest points, and the week's donations. Alliance totals only, no names (#466).",
      'Days with no read are named ("no read on Tue") and never count as 0.',
      "/admin has this Patch notes page, with your to-do list on top. Every release adds its entry here.",
      '/admin Activity: the setup steps (created, key saved, webhook set, first roll call marked, first notice published) now come from the site\'s own records, so OGs shows its real dates instead of "not yet".',
      '/admin Activity: notices, roll call marks, thanks and screenshots are shown as exact numbers. Officers active and board visitors keep "under 5" for privacy.',
    ],
    prs: [557, 559, 560],
  },
  {
    version: "v5.35.0",
    date: "2026-11-21",
    title: "The Raid Shield summary posts to forum channels",
    changes: [
      "The leaders' Raid Shield summary was not posted on KvK Saturday, 2026-11-21. The leaders' channel is a Discord forum, and Discord refuses a forum post that has no title.",
      'The first post now has the title "Raid Shield check". Later updates edit that same post.',
      "The shield readings were saved correctly the whole time, and the Raid prep page showed them. Only the Discord message was missing.",
    ],
    prs: [555],
  },
  {
    version: "v5.34.0",
    date: "2026-11-21",
    title: "Members' daily figures kept out of session replay",
    changes: [
      "PostHog session replay recorded the height of the day bars on the officers' member card. From those heights someone could work out each member's daily coins and donations (#549).",
      "Every place on the Officers' Desk that shows a member's daily quest points, coins or donations, or sorts members by them, is now blank in replay: the member card's last 7 days, the Members list, the thanks top 3, caravan suggestions and the roll call picker.",
      "Replay records those parts as empty boxes of the same size. Nothing changes for people using the site.",
    ],
    prs: [553],
  },
  {
    version: "v5.33.0",
    date: "2026-11-21",
    title: "Public page fixes from the persona review",
    changes: [
      "Fixes the 6 bugs found by the persona review of the public pages (#473).",
      'Ledger columns line up, so a change no longer runs into the next column. Long names end in "…" instead of breaking in the middle of a word.',
      "When a Start and an End fall on different days, both show their day.",
      "Text on the leader's row is darker and easier to read. A player with no photo shows the drawn placeholder instead of a broken image.",
      "Players search shows might, level and a result count, and puts exact name matches first.",
      'Compare shows the plain difference and "1.1× the first". Standing over time shows ▲ and ▼ and says "stayed" when the rank held.',
      '"São Paulo" keeps its accent, and the header stays deep plum in dark mode.',
    ],
    prs: [551],
  },
  {
    version: "v5.32.0",
    date: "2026-11-21",
    title: "A member's own week on their Me page",
    changes: [
      "A member's own Me page on the members' board has a \"This week\" card: their own daily quest points, Alliance Help coins and donations, Monday to Sunday.",
      "It opens with a thanks line. Under each row is the member's own last week. There is no rank, no alliance average and no above or below wording.",
      'A day with no reading shows "No reading" and never counts against anyone.',
      'Only the member sees it, and only after an officer approved their "This is me" link. Map position, online times and the photo stay hidden, also from the member.',
      "You approved this on 2026-11-21, and the project's privacy rule for member data was changed to allow it.",
    ],
    prs: [548],
  },
  {
    version: "v5.31.0",
    date: "2026-11-21",
    title: "Usage numbers from PostHog on /admin and the desk",
    changes: [
      "/admin has an Activity section: for each alliance, totals for the last 7 days of officers active, board visitors, notices written, roll call marks, thanks shared and screenshots read.",
      "It also shows each alliance's setup steps with their dates: created, key saved, webhook set, first roll call marked, first notice published.",
      'Desk Home shows officers "Board reach": at least how many members opened the members\' board in the last 7 days.',
      "Only totals are shown, never names. A total under 5 is not shown.",
      "The numbers are read from PostHog, so the database gets no new tables.",
    ],
    prs: [546],
  },
  {
    version: "v5.30.0",
    date: "2026-11-21",
    title: "An Alliances table on /admin",
    changes: [
      "/admin has an Alliances table at the top of the workspace sections, one row per alliance.",
      "Each row shows tracker calls today and over 7 days against the key's 1,000 a day, the key's state, writing help and translations against their daily limits, Discord posts and failed posts, page errors in the last 24 hours, when an officer was last on the desk, and features changed from the defaults.",
      "Rows that need a look come first, with the reason on a chip. Tap a row to open that alliance's card further down.",
      "Counts and times only, read from our own tables. On a phone the rows are cards.",
    ],
    prs: [544],
  },
  {
    version: "v5.29.0",
    date: "2026-11-21",
    title: "Onboarding analytics for new alliances",
    changes: [
      "New PostHog events follow a new alliance's setup: the workspace created, the tracker key saved, and feature switches changed on /admin.",
      'The PostHog "Workspaces" dashboard shows requests and invites as weekly counts, and the setup steps per alliance: created, webhook set, first roll call marked, first notice published.',
      "The dashboard has an alert when one alliance's errors spike.",
      "The events carry no names, ids, keys or text.",
      "On /admin, a daily limit's Save and Reset buttons are disabled while a save runs, so a double tap does not save twice.",
    ],
    prs: [542],
  },
  {
    version: "v5.28.0",
    date: "2026-11-21",
    title: "Home and event pages cached",
    changes: [
      "The home page and the event pages reuse their database reads until the next update, like the other public pages since v5.27.0.",
      "In a burst of 96 page views there were 0 errors. Before, there were 14 to 19.",
      "When the database is down, member history still shows the last saved data.",
      "This was the last of the fixes for the Neon quota incident (#521), which is now closed. The fixes: the scheduler's 15-minute check looks at the clock before the database, /admin polls only when a run can start, a heartbeat every 3 hours, the watcher in GitHub Actions, Neon compute capped at 0.5 CU, and the functions in iad1, next to the database.",
    ],
    prs: [540],
  },
  {
    version: "v5.27.0",
    date: "2026-11-21",
    title: "Public pages cached, and a page for when the database is down",
    changes: [
      "Public pages (alliances, players, player search, member history) reuse their database reads until the next update. Repeat views make 0 database queries.",
      "In a burst of 48 views right after an update, page errors fell from 21–24 to 0.",
      'When the database does not answer, the page says "Data temporarily unavailable" in the viewer\'s language, with Try again, instead of an error.',
      "A page waits at most 10 seconds for the database.",
    ],
    prs: [537],
  },
  {
    version: "v5.26.0",
    date: "2026-11-21",
    title: "The member's Me page, and one database connection per page",
    changes: [
      'On the members\' board, a member taps "This is me" on their roster row. An officer approves it on Home\'s "To review" line before it counts.',
      "Every link waits for an officer, because Discord nicknames can change. The officer sees whether the Discord name matches the game name.",
      'One approved link per player, and a false claim cannot lock the real player out. An officer\'s own "This is me" is approved at once.',
      "Each page now opens one database connection pool instead of several. /admin went from 6 pools to 1 and from 74 to 50 database transactions per view.",
      'The "too many clients" database errors under load stopped: 0 in bursts of 39 pages, against up to 9 before.',
    ],
    prs: [534, 535],
  },
  {
    version: "v5.25.0",
    date: "2026-11-21",
    title: "An idle /admin tab stops asking the server",
    changes: [
      "An idle /admin tab no longer asks for updates every 20 seconds. It asks only in the 5 minutes after a scheduled check that can start a run.",
      "Links on /admin no longer load pages before you tap them.",
      "On an idle /admin tab, database transactions fell from 228 a minute to about 2.",
      "A new database index makes the member sightings lookup faster: 5 ms instead of 805 ms.",
      "Part of the fixes for the Neon quota incident (#521).",
    ],
    prs: [532],
  },
  {
    version: "v5.24.0",
    date: "2026-11-21",
    title: "Insights, the Follow-up panel, the roll call grid and fewer database wake-ups",
    changes: [
      "Officers get an Insights page: the week's pulse against the 4 weeks before, effort at every might level, quiet contributors to thank, and who joined and left.",
      'Follow-up names the facts still missing for each new member, opens a panel with a ready message in the member\'s language, and adds "A tip to share" for members below the 1,000 coin cap on most days.',
      'The roll call is a grid of tiles. Members already marked fold under "Marked (n)".',
      "A roster read that lists more members than the alliance's capacity leaves out the extra members with no rank (#481).",
      "The scheduler's 15-minute check looks at the clock before it touches the database, so Neon stays asleep when nothing is due (#521).",
      "A heartbeat runs every 3 hours, and GitHub checks the site and the scheduler right after it. A stopped scheduler is now noticed within about 3 hours.",
      "The site's functions run in iad1 (Virginia), next to the database, instead of São Paulo.",
    ],
    prs: [520, 522, 523, 524, 525, 528, 529, 530],
  },
  {
    version: "v5.23.0",
    date: "2026-11-20",
    title: "Member card tabs, the read status bar and Raid prep",
    changes: [
      "The officers' member card is a short header over four tabs: Overview, Info, Squads and History. Overview shows the last 7 days of quest points, coins and donations.",
      "Squads shows the game's 5-slot lineup for each squad. Troop counts are never shown.",
      "Every desk page shows officers a thin status bar when a tracker read needs attention: the key needs pasting again, a roster read failed or is late, or the squads read is running or stopped.",
      'Raid prep for the night before KvK: the Raid Shield check reads every member on Friday night and again on Saturday. Officers mark "Shield" and "Squads off the wall", and each member gets a ready private message.',
      "An optional summary goes to the leaders' channel only.",
    ],
    prs: [514, 515, 517],
  },
  {
    version: "v5.22.0",
    date: "2026-11-20",
    title: "Sign in, every alliance on the server, and two-layer switches",
    changes: [
      "A \"Sign in\" link on the public site opens /w. One Discord sign-in finds every Officers' Desk or members' board the person belongs to.",
      "The tracker key form says where to get a key, and the link to the key page is fixed.",
      '/alliances lists every alliance on the ranks board. The top 20 by might are read every day, and "Get today\'s details" reads any other alliance once a day, at most 30 a day for the site.',
      "Squads are read as a daily queue on every 15-minute scheduled check, with retries, instead of in one time window. /admin and Alliance settings show today's progress.",
      'Feature switches have two layers: you allow a feature on /admin, and the alliance\'s officers turn it on. /admin has "Defaults for new alliances".',
      'A feature that is turned off is not shown at all. There is no "turned off" message.',
      "A notice's read page shows one language at a time in tabs, each with its character count and state.",
    ],
    prs: [502, 503, 504, 505, 506, 508, 510, 511],
  },
  {
    version: "v5.21.0",
    date: "2026-11-20",
    title: "Alliances set up their own Discord and Desk",
    changes: [
      "Officers add the bot, turn on commands and save their webhooks themselves in Alliance settings → Discord. You no longer send install links or edit Vercel for each alliance.",
      "Each webhook is checked against the alliance's own Discord server, stored encrypted and never shown back.",
      "A new alliance gets its Officers' Desk from a one-time invite link, or by requesting one at /w/request.",
      "/admin → New alliances lists the requests with a roster check, and makes invite links that work for 7 days.",
      "The invite takes 4 steps: sign in with Discord, pick the server, add the bot, then pick or create the roles.",
    ],
    prs: [497, 499],
  },
];
