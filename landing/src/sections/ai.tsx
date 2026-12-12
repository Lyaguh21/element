import {
  IconArrowUpRight,
  IconCheck,
  IconFileText,
  IconSparkles,
} from "@tabler/icons-react";
import { PrimaryButton } from "../components/button";
import { Reveal } from "../ui";

export function Ai() {
  return (
    <section
      id="ai"
      className="section-space screen-section flex flex-col justify-center bg-[#edf1e8]"
      aria-labelledby="ai-title"
    >
      <div className="shell split ai-layout">
        <Reveal className="space-y-7">
          <h2
            id="ai-title"
            className="text-[clamp(50px,7vw,100px)] leading-[.98] font-medium tracking-[-.065em]"
          >
            Элемент AI
          </h2>
          <p className="max-w-[37ch] text-lg leading-[1.55] text-muted sm:text-xl">
            Создавайте материалы, адаптируйте задания под учеников и проверяйте
            развёрнутые ответы с ИИ.
          </p>
          <PrimaryButton href="#pro">
            Открыть возможности Pro{" "}
            <IconArrowUpRight size={16} aria-hidden="true" />
          </PrimaryButton>
        </Reveal>
        <Reveal delay={0.09}>
          <div className="ai-review rounded-panel border border-border bg-white">
            <div className="flex items-center gap-3 border-b border-border p-5 sm:px-7">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-ink text-lime">
                <IconSparkles size={22} stroke={1.7} aria-hidden="true" />
              </span>
              <h3 className="text-lg font-medium">Проверка задания</h3>
            </div>
            <div className="space-y-3 p-4 sm:p-6">
              <div className="space-y-3 rounded-control bg-[#f3f5ef] p-4 sm:p-5">
                <p className="flex items-center gap-2 text-sm font-medium text-muted">
                  <IconFileText size={17} aria-hidden="true" /> Ответ ученика
                </p>
                <blockquote className="max-w-[43ch] text-base leading-relaxed">
                  «В молекуле N₂ связь ковалентная неполярная, потому что атомы
                  имеют одинаковую электроотрицательность».
                </blockquote>
              </div>
              <div className="space-y-4 rounded-control border border-[#dce7b9] bg-[#f5f9e9] p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm font-medium">Предложение ИИ</p>
                  <p className="inline-flex items-center gap-1.5 rounded-full bg-lime px-3 py-1.5 text-sm font-medium">
                    <IconCheck size={16} aria-hidden="true" /> 2 из 2 баллов
                  </p>
                </div>
                <p className="max-w-[43ch] text-sm leading-relaxed text-muted sm:text-base">
                  Тип связи определён верно. Объяснение соответствует критериям
                  оценивания.
                </p>
              </div>
            </div>
            <p className="border-t border-border px-5 py-4 text-xs leading-relaxed text-muted sm:px-7 sm:text-sm">
              Итоговая оценка остаётся за преподавателем.
            </p>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
