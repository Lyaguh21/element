"use client";

import { useEffect, useState } from "react";
import styles from "./cookie-notice.module.css";

const storageKey = "element:cookie-notice";
const consentCookie = "element_cookie_notice=accepted";

function isElementSite() {
  return ["element-edu.ru", "www.element-edu.ru", "crm.element-edu.ru"].includes(window.location.hostname);
}

function rememberAcceptance() {
  if (isElementSite() && window.location.protocol === "https:") {
    document.cookie = `${consentCookie}; Domain=element-edu.ru; Path=/; Max-Age=31536000; SameSite=Lax; Secure`;
  }
  try {
    window.localStorage.setItem(storageKey, "accepted");
  } catch {
    // The notice can still be dismissed when browser storage is unavailable.
  }
}

export function CookieNotice({ policyHref, cabinet = false }: {
  policyHref: string;
  cabinet?: boolean;
}) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    function syncAcceptance() {
      if (isElementSite() && document.cookie.split(/;\s*/).includes(consentCookie)) {
        setVisible(false);
        return;
      }
      try {
        if (window.localStorage.getItem(storageKey) === "accepted") {
          rememberAcceptance();
          setVisible(false);
          return;
        }
      } catch {
        // Show the notice when local storage is unavailable.
      }
      setVisible(true);
    }

    syncAcceptance();
    window.addEventListener("storage", syncAcceptance);
    window.addEventListener("pageshow", syncAcceptance);
    return () => {
      window.removeEventListener("storage", syncAcceptance);
      window.removeEventListener("pageshow", syncAcceptance);
    };
  }, []);

  if (!visible) return null;

  return (
    <section
      className={styles.notice}
      data-cookie-notice
      data-cabinet={cabinet || undefined}
      aria-labelledby="cookie-notice-heading"
    >
      <h2 id="cookie-notice-heading">Мы используем файлы cookie</h2>
      <p>
        Продолжая пользоваться сайтом, вы соглашаетесь с этим.{" "}
        <a href={policyHref}>Политика файлов cookie</a>
      </p>
      <button type="button" onClick={() => {
        rememberAcceptance();
        setVisible(false);
      }}>
        Согласен
      </button>
    </section>
  );
}
