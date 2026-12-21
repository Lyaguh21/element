import type { Metadata } from "next";
import Link from "next/link";
import { loginUrl } from "../../content";

export const metadata: Metadata = {
  title: "Данные, подписка и правообладатель — Элемент",
};

const operator = {
  name: process.env.ELEMENT_OPERATOR_NAME?.trim(),
  inn: process.env.ELEMENT_OPERATOR_INN?.trim(),
  registration: process.env.ELEMENT_OPERATOR_REGISTRATION?.trim(),
  address: process.env.ELEMENT_OPERATOR_ADDRESS?.trim(),
  email: process.env.ELEMENT_PRIVACY_EMAIL?.trim(),
};
const ready = Object.values(operator).every(Boolean);
const sections = [
  ["privacy", "Персональные данные"],
  ["cookies", "Cookie и хранение в браузере"],
  ["subscription", "Подписка и возврат"],
  ["operator", "Правообладатель и контакты"],
] as const;

export default function LegalPage() {
  return (
    <main id="main-content" className="shell py-10 sm:py-16">
      <div className="mx-auto max-w-3xl">
        <Link href="/" className="underline">
          На главную
        </Link>
        <h1 className="mt-6 text-3xl font-semibold">Правовая информация</h1>
        {!ready && (
          <p className="mt-4 rounded-xl bg-white p-4">
            Элемент готовится к запуску. Продажа подписок пока недоступна.
            Окончательные документы и реквизиты будут опубликованы до открытия
            продаж.
          </p>
        )}
        <nav
          aria-label="Разделы правовой информации"
          className="my-6 flex flex-wrap gap-x-5 gap-y-2"
        >
          {sections.map(([id, label]) => (
            <a key={id} href={"#" + id} className="underline">
              {label}
            </a>
          ))}
        </nav>
        <div className="space-y-8 leading-relaxed">
          <section
            id="privacy"
            aria-labelledby="privacy-title"
            className="space-y-3"
          >
            <h2 id="privacy-title" className="text-2xl font-semibold">
              Персональные данные
            </h2>
            <p>
              В кабинете хранятся данные учётной записи и сведения, необходимые
              для работы с расписанием, заданиями, учебными материалами и учётом
              оплаты. Репетитор может добавлять контактные данные ученика и
              родителя. Для связи с поддержкой передаются текст обращения и
              идентификатор учётной записи.
            </p>
            <p>
              Перед добавлением данных ребёнка репетитор должен проверить
              основание их обработки и, когда требуется, получить оформленное
              отдельно согласие законного представителя. Для обычных учебных
              задач не нужны паспортные данные, адрес проживания и документы о
              здоровье.
            </p>
            <p>
              При подключении Telegram бот обрабатывает данные привязки и
              доставляет выбранные уведомления. Его можно отключить в настройках
              кабинета. При использовании ЭлементAI содержимое запроса и
              выбранные материалы могут передаваться OpenRouter и поставщику
              модели. Используйте материалы без персональных данных.
            </p>
            <p>
              Запросить доступ к данным, их исправление или удаление и отозвать
              согласие, если обработка на нём основана, можно{" "}
              <a
                className="underline"
                href={loginUrl.replace(/\/login$/, "/support?topic=privacy")}
              >
                через кабинет
              </a>
              . Для ответа может понадобиться подтверждение личности или
              полномочий представителя.
            </p>
          </section>
          <section
            id="cookies"
            aria-labelledby="cookies-title"
            className="space-y-3"
          >
            <h2 id="cookies-title" className="text-2xl font-semibold">
              Cookie и хранение в браузере
            </h2>
            <p>
              Кабинет использует служебный cookie сессии для входа. В браузере
              также могут храниться состояние уведомлений, последний открытый
              урок и состояние импорта. После выхода cookie сессии удаляется.
              Локальные данные можно удалить через настройки браузера.
            </p>
            <p>
              В текущей версии на лендинге отсутствуют рекламные и аналитические
              трекеры.
            </p>
          </section>
          <section
            id="subscription"
            aria-labelledby="subscription-title"
            className="space-y-3"
          >
            <h2 id="subscription-title" className="text-2xl font-semibold">
              Подписка и возврат
            </h2>
            <p>
              Подписка предназначена для доступа к функциям Элемента на
              оплаченный период. Планируется оплата за месяц без автоматического
              продления. Переводы за занятия производятся по реквизитам
              репетитора. Кабинет помогает учитывать такие переводы.
            </p>
            <p>
              До появления оплаты в кабинете цены на лендинге отражают
              планируемые тарифы. Оферта и порядок подачи заявления на возврат
              будут опубликованы до открытия продаж. Если к договору применяется
              законодательство о защите прав потребителей, действуют права
              потребителя, в том числе право на отказ по статье 32 закона о
              защите прав потребителей.
            </p>
          </section>
          <section
            id="operator"
            aria-labelledby="operator-title"
            className="space-y-3"
          >
            <h2 id="operator-title" className="text-2xl font-semibold">
              Правообладатель и контакты
            </h2>
            {ready ? (
              <dl className="space-y-2">
                <div>
                  <dt className="font-semibold">Оператор</dt>
                  <dd>{operator.name}</dd>
                </div>
                <div>
                  <dt className="font-semibold">ИНН</dt>
                  <dd>{operator.inn}</dd>
                </div>
                <div>
                  <dt className="font-semibold">ОГРН или ОГРНИП</dt>
                  <dd>{operator.registration}</dd>
                </div>
                <div>
                  <dt className="font-semibold">Адрес</dt>
                  <dd>{operator.address}</dd>
                </div>
                <div>
                  <dt className="font-semibold">Обращения</dt>
                  <dd>
                    <a className="underline" href={"mailto:" + operator.email}>
                      {operator.email}
                    </a>
                  </dd>
                </div>
              </dl>
            ) : (
              <p>
                Сведения об операторе, продавце и контакт для обращений без
                учётной записи будут опубликованы до публичного запуска.
              </p>
            )}
          </section>
          <section aria-labelledby="licenses-title" className="space-y-3">
            <h2 id="licenses-title" className="text-2xl font-semibold">
              Лицензии компонентов
            </h2>
            <p>
              Шрифт Rubik используется по SIL Open Font License 1.1.{" "}
              <a
                href={
                  (process.env.NEXT_PUBLIC_BASE_PATH ?? "") +
                  "/assets/rubik-OFL.txt"
                }
                className="underline"
              >
                Текст лицензии Rubik
              </a>
              . Иконки Tabler Icons используются по лицензии MIT.{" "}
              <a
                href={
                  (process.env.NEXT_PUBLIC_BASE_PATH ?? "") +
                  "/assets/tabler-MIT.txt"
                }
                className="underline"
              >
                Текст лицензии Tabler Icons
              </a>
              .
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
