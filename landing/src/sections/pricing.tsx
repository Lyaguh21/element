import { IconArrowUpRight, IconCheck } from "@tabler/icons-react";
import { PrimaryButton, SecondaryButton } from "../components/button";
import { plans } from "../content";
import { Reveal } from "../ui";

export function Pricing({ onSelect }: { onSelect: (name: string) => void }) {
  return (
    <section
      id="pricing"
      className="section-space screen-section flex flex-col justify-center bg-section text-brand"
      aria-labelledby="pricing-title"
    >
      <div className="shell">
        <Reveal>
          <h2 id="pricing-title" className="product-title">
            Ваш подход к обучению.
            <br />
            Ваш формат работы.
          </h2>
          <p className="mt-4 max-w-xl text-detail">
            Планируемая стоимость за месяц. Оформление подписки пока закрыто.
            Автопродление не предусмотрено.
          </p>
        </Reveal>
        <div className="mt-10 grid gap-6 md:grid-cols-2">
          {plans.map(({ name, price, description, items }, index) => {
            const pro = name === "Pro";
            const PlanButton = pro ? SecondaryButton : PrimaryButton;
            return (
              <Reveal key={name} delay={index * 0.08} className="flex">
                <article
                  id={name.toLowerCase()}
                  className={`flex w-full flex-col gap-6 rounded-panel p-6 sm:p-10 lg:min-h-[695px] ${pro ? "bg-ink text-white" : "bg-white"}`}
                >
                  <h3 className="text-[34px] font-medium">{name}</h3>
                  <p className="flex flex-wrap items-baseline gap-x-3">
                    <span className="text-[clamp(42px,5vw,56px)] leading-[1.1] font-medium tracking-[-.03em]">
                      {price}
                    </span>
                    <span
                      className={`text-[17px] ${pro ? "text-footer-muted" : "text-detail"}`}
                    >
                      / месяц
                    </span>
                  </p>
                  <p className={`text-[17px] ${pro ? "" : "text-detail"}`}>
                    {description}
                  </p>
                  <ul className="flex-1 space-y-[13px]">
                    {items.map((item) => (
                      <li key={item} className="flex items-start gap-3">
                        <IconCheck
                          size={18}
                          stroke={1.8}
                          className="mt-0.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                  <PlanButton
                    variant={pro ? "lime" : undefined}
                    onClick={() => onSelect(name)}
                    className="self-start"
                  >
                    Подробнее о {name}{" "}
                    <IconArrowUpRight size={16} aria-hidden="true" />
                  </PlanButton>
                </article>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
