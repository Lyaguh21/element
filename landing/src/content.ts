import {
  IconAbacus,
  IconAtom,
  IconBallBasketball,
  IconBook,
  IconBooks,
  IconBuildingBank,
  IconCalculator,
  IconChartBar,
  IconClipboardCheck,
  IconCode,
  IconCompass,
  IconDna2,
  IconFlask2,
  IconGeometry,
  IconLanguage,
  IconMap,
  IconMathFunction,
  IconMicroscope,
  IconMusic,
  IconPalette,
  IconPencil,
  IconPlant2,
  IconRuler2,
  IconTelescope,
  IconUsers,
  IconVideo,
  IconWallet,
  IconWorld,
} from "@tabler/icons-react";

const crmOrigin =
  process.env.NEXT_PUBLIC_CRM_ORIGIN ?? "https://crm.element-edu.ru";
export const loginUrl = crmOrigin + "/login";
export const joinUrl = "https://t.me/Pashydym";
export const demoUrl = "#demo";

export const navigation = [
  ["Возможности", "#features"],
  ["Искусственный интеллект", "#ai"],
  ["Тарифы", "#pricing"],
  ["Демо-версия", demoUrl],
] as const;

export const subjects = [
  [IconGeometry, 72, 13, 15, -16],
  [IconLanguage, 48, 35, 10, 12],
  [IconTelescope, 66, 59, 15, -12],
  [IconMathFunction, 60, 78, 9, 14],
  [IconFlask2, 94, 91, 23, 16],
  [IconAtom, 116, 7, 43, -15],
  [IconWorld, 76, 95, 55, 13],
  [IconMicroscope, 54, 7, 73, 14],
  [IconBook, 93, 21, 83, 15],
  [IconMusic, 48, 40, 91, -11],
  [IconDna2, 69, 61, 87, 20],
  [IconCode, 102, 79, 77, -9],
  [IconPalette, 63, 93, 88, 12],
  [IconPencil, 42, 5, 6, 21],
  [IconCalculator, 54, 24, 21, -11],
  [IconChartBar, 35, 46, 7, -9],
  [IconCompass, 52, 69, 23, 18],
  [IconPlant2, 45, 93, 8, -14],
  [IconRuler2, 49, 18, 30, -23],
  [IconMap, 57, 84, 36, 12],
  [IconBuildingBank, 51, 14, 58, 7],
  [IconBallBasketball, 56, 87, 67, -10],
  [IconAbacus, 53, 29, 94, 12],
  [IconBooks, 60, 53, 81, -12],
] as const;

export const features = [
  [
    IconUsers,
    "Ученики",
    "Ведите список учеников и групп, планируйте занятия и смотрите историю уроков.",
  ],
  [
    IconBooks,
    "База знаний",
    "Создайте свою базу знаний по своим учебным материалам",
  ],
  [
    IconClipboardCheck,
    "Задания",
    "Создавайте домашние задания в формате тестов, следите за прохождением и получайте статистику",
  ],
  [
    IconWallet,
    "Финансы",
    "Следите за оплатой и отслеживайте за какие занятия еще не заплатили",
  ],
  [
    IconVideo,
    "Занятия",
    "Планируйте индивидуальные и групповые занятия и добавляйте ссылку на встречу.",
  ],
] as const;

export const comparisons = [
  [
    "Согласовываете время уроков в переписке",
    "Занятия учеников и групп видны в одном расписании.",
  ],
  [
    "Ищете конспекты в папках и чатах",
    "Конспекты и учебные материалы собраны в базе знаний.",
  ],
  [
    "Создаете тесты вручную",
    "Создаете задания из своих материалов, ИИ-генерация по нужной теме.",
  ],
  [
    "Часами проверяете домашние задания",
    "Автопроверка тестов с заданными ответами",
  ],
  [
    "Сверяете оплату с таблицей",
    "В одном списке видно, какие занятия уже оплачены.",
  ],
  [
    "Родитель не видит динамику обучения",
    "В личном кабинете родители все прозрачно, от успеваемости, до статистики и оплаты занятий",
  ],
  [
    "Вспоминаете, что ученик уже прошёл",
    "История уроков и результаты заданий подсказывают, что повторить.",
  ],
] as const;

export const plans = [
  {
    name: "Plus",
    price: "599 ₽",
    description: "Для эффективной организации обучения.",
    items: [
      "Управление учениками и группами",
      "Курсы и учебные материалы",
      "Собственный банк заданий",
      "Конструктор тестов, домашних заданий и пробников",
      "Автоматическая проверка тестов",
      "Аналитика и отслеживание прогресса",
      "Расписание и календарь занятий",
      "Уведомления напрямую в Telegram",
      "ЭлементAI с месячным бюджетом",
      "Свой ключ OpenRouter для работы вне бюджета подписки",
    ],
  },
  {
    name: "Pro",
    price: "1499 ₽",
    description: "Для преподавателей, которые хотят большего.",
    items: [
      "Все из плана Plus",
      "Все функции ЭлементAI",
      "Увеличенный месячный бюджет ЭлементAI",
      "Свой ключ OpenRouter для работы вне бюджета подписки",
    ],
  },
] as const;
