import Link from "next/link";
import { loginUrl, navigation } from "../content";

const legal = [
  ["Персональные данные", "#privacy"],
  ["Cookie и хранение в браузере", "#cookies"],
  ["Подписка и возврат", "#subscription"],
  ["Правообладатель и контакты", "#operator"],
] as const;

export function Footer({
  onInfo,
}: {
  onInfo: (title: string, text: string) => void;
}) {
  return (
    <footer className="bg-ink pt-16 pb-9 text-white">
      <div className="shell">
        <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-[minmax(0,430px)_240px_240px] lg:gap-x-16">
          <div className="sm:col-span-2 lg:col-span-1">
            <a href="#top" className="text-[38px] font-medium">
              Элемент
            </a>
            <p className="mt-5 text-[21px] text-footer-muted">
              Единое пространство
              <br />
              для тех, кто учит.
            </p>
          </div>
          <div className="grid content-start gap-4 text-[15px]">
            <h2 className="text-[11px] font-medium text-[#d9fa60]">
              ПЛАТФОРМА
            </h2>
            {navigation.slice(0, 3).map(([label, href]) => (
              <a key={href} href={href} className="text-link w-fit">
                {label}
              </a>
            ))}
            <button
              type="button"
              className="footer-link"
              onClick={() =>
                onInfo(
                  "Частые вопросы",
                  "Скриншоты кабинета доступны на лендинге. Возможности Plus и Pro перечислены в разделе тарифов.",
                )
              }
            >
              Частые вопросы
            </button>
          </div>
          <div className="grid content-start gap-4 text-[15px]">
            <h2 className="text-[11px] font-medium text-[#d9fa60]">НА СВЯЗИ</h2>
            <Link href="/legal#operator" className="footer-link">
              Контакты
            </Link>
            <a
              href={loginUrl.replace(/\/login$/, "/support")}
              className="footer-link"
            >
              Техническая поддержка
            </a>
            <a href={loginUrl} className="footer-link">
              Войти в кабинет
            </a>
          </div>
        </div>
        <div className="mt-10 grid gap-4 border-t border-[#34473a] pt-10 text-[11px] text-footer-muted sm:grid-cols-2 lg:grid-cols-4">
          {legal.map(([title, hash]) => (
            <Link key={hash} href={"/legal" + hash} className="footer-link">
              {title}
            </Link>
          ))}
        </div>
      </div>
    </footer>
  );
}
