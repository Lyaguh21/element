import type { Metadata } from "next";
import type { ReactNode } from "react";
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
        <noscript>
          <style>
            {
              '.reveal { opacity: 1 !important; transform: none !important; } .demo-slide[aria-hidden="true"] { display: none; }'
            }
          </style>
        </noscript>
        {children}
      </body>
    </html>
  );
}
