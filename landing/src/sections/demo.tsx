import { PrimaryButton } from "../components/button";
import { DemoGallery } from "../components/demo-gallery";
import { loginUrl } from "../content";
import { Reveal } from "../ui";

export function Demo() {
  return (
    <section
      id="demo"
      className="screen-section flex flex-col justify-center overflow-hidden bg-section py-14 md:py-[88px]"
      aria-labelledby="demo-title"
    >
      <Reveal className="shell">
        <h2 id="demo-title" className="product-title">
          Самостоятельно протестируйте
          <br className="hidden sm:inline" /> сервис в демо-версии
        </h2>
      </Reveal>
      <Reveal className="mt-10 sm:mt-14">
        <DemoGallery />
      </Reveal>
      <Reveal className="mt-5 flex justify-center">
        <PrimaryButton href={loginUrl}>Войти в кабинет</PrimaryButton>
      </Reveal>
    </section>
  );
}
