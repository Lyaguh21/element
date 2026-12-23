import type { Metadata } from "next";
import type { ReactNode } from "react";
import { CookieNotice } from "@element/cookie-notice";
import { asset } from "../assets";
import "../styles.css";

export const metadata: Metadata = {
  title: "Элемент — весь учебный процесс в одном сервисе",
  description:
    "Элемент — расписание, учебные материалы, домашние задания и оплаты в одном сервисе для преподавателей.",
  icons: { icon: asset("logo.svg") },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru">
      <body>
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3"
        >
          К основному содержимому
        </a>
        <noscript>
          <style>
            {
              '.reveal { opacity: 1 !important; transform: none !important; } .demo-slide[aria-hidden="true"] { display: none; }'
            }
          </style>
        </noscript>
        {children}
        <CookieNotice policyHref={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/legal#cookies`} />
      </body>
    </html>
  );
}
