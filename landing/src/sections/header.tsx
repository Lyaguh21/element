import { PrimaryButton } from "../components/button";
import { loginUrl, navigation } from "../content";
import { asset } from "../assets";

export function Header() {
  return (
    <header className="site-header">
      <div className="header-inner">
        <a
          href="#top"
          className="header-brand flex items-center gap-2.5 text-[26px] font-medium text-brand"
        >
          <img src={asset("logo.svg")} alt="" width={40} height={40} /> Элемент
        </a>
        <nav
          aria-label="Основная навигация"
          className="header-nav flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-center text-[13px] font-medium text-brand"
        >
          {navigation.map(([label, href]) => (
            <a key={href} href={href} className="text-link">
              {label}
            </a>
          ))}
        </nav>
        <PrimaryButton className="header-login" href={loginUrl}>
          Войти
        </PrimaryButton>
      </div>
    </header>
  );
}
