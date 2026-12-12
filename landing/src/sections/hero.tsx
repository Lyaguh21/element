import { IconArrowUpRight } from "@tabler/icons-react";
import { PrimaryButton, SecondaryButton } from "../components/button";
import { demoUrl, joinUrl, subjects } from "../content";
import { Reveal } from "../ui";

export function Hero() {
  return (
    <section
      id="top"
      aria-labelledby="hero-title"
      className="hero-screen relative grid place-items-center overflow-hidden bg-white px-5 py-20"
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        {subjects.map(([SubjectIcon, size, x, y, angle]) => (
          <span
            key={`${x}-${y}`}
            className="subject-icon absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${x}%`, top: `${y}%`, rotate: `${angle}deg` }}
          >
            <SubjectIcon size={size} stroke={1.25} />
          </span>
        ))}
      </div>
      <div className="relative flex w-full max-w-[858px] flex-col items-center text-center">
        <Reveal onLoad>
          <h1
            id="hero-title"
            className="text-[clamp(36px,5vw,66px)] leading-[1.15] font-medium tracking-[-.03em]"
          >
            Весь учебный процесс
            <br className="hidden sm:inline" /> в одном сервисе
          </h1>
        </Reveal>
        <Reveal
          onLoad
          delay={0.13}
          className="mt-6 max-w-[700px] text-lg leading-[1.5] text-muted sm:text-xl"
        >
          <p>
            Храните материалы, подготавливайте домашнее задание, проводите
            занятие в одном месте
          </p>
        </Reveal>
        <Reveal
          onLoad
          delay={0.24}
          className="mt-8 flex flex-wrap justify-center gap-3 sm:gap-4"
        >
          <PrimaryButton href={joinUrl}>Присоединиться</PrimaryButton>
          <SecondaryButton href={demoUrl}>
            Демо-версия <IconArrowUpRight size={16} aria-hidden="true" />
          </SecondaryButton>
        </Reveal>
      </div>
    </section>
  );
}
