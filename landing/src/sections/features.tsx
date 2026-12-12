import { useEffect, useRef, useState } from "react";
import { features } from "../content";
import { Reveal } from "../ui";

export function Features() {
  const cardsRef = useRef<HTMLDivElement>(null);
  const [filledCards, setFilledCards] = useState(0);

  useEffect(() => {
    const list = cardsRef.current;
    if (!list) return;
    const cards = list.querySelectorAll(".feature-card");
    let frame: number | null = null;

    const updateProgress = () => {
      frame = null;
      const fillLine = window.innerHeight * 0.55;
      let count = 0;
      for (const card of cards) {
        const { top, height } = card.getBoundingClientRect();
        if (top + height / 2 > fillLine) break;
        count += 1;
      }
      setFilledCards(count);
    };

    function scheduleUpdate() {
      if (frame === null) frame = requestAnimationFrame(updateProgress);
    }

    scheduleUpdate();
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate);
    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
    };
  }, []);

  return (
    <section
      id="features"
      className="section-space screen-section bg-ink text-white"
      aria-labelledby="features-title"
    >
      <div className="shell split features-layout">
        <div className="feature-intro">
          <Reveal>
            <h2 id="features-title" className="section-title">
              Автоматизируйте учебную рутину
            </h2>
            <p className="mt-5 max-w-[460px] text-base leading-[1.55] text-dark-muted sm:text-xl">
              Элемент объединяет расписание, учёт оплат, учебные материалы, базу
              знаний, домашние задания и видеозвонки в одном месте.
            </p>
          </Reveal>
        </div>
        <div ref={cardsRef} className="grid gap-4 sm:gap-5">
          {features.map(([FeatureIcon, title, description], index) => (
            <Reveal key={title} delay={0.16 + index * 0.035}>
              <article
                className="feature-card"
                data-accent={index < filledCards || undefined}
              >
                <FeatureIcon
                  className="feature-icon"
                  stroke={1.25}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <h3 className="text-[clamp(23px,3vw,31px)] leading-tight font-medium">
                    {title}
                  </h3>
                  <p className="feature-description mt-3 max-w-[36ch] text-base leading-[1.55] sm:text-lg">
                    {description}
                  </p>
                </div>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
