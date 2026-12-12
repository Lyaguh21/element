import { IconArrowRight, IconCheck } from "@tabler/icons-react";
import { comparisons } from "../content";
import { Reveal } from "../ui";

export function Comparison() {
  return (
    <section
      className="screen-section flex flex-col justify-center py-14 md:py-20"
      aria-labelledby="comparison-title"
    >
      <Reveal className="shell text-center">
        <h2 id="comparison-title" className="section-title font-bold">
          Как меняется рабочий день
        </h2>
        <p className="mx-auto mt-2.5 max-w-[44ch] text-base leading-[1.5] text-muted sm:text-xl">
          От расписания и материалов до домашних заданий и учёта оплат.
        </p>
      </Reveal>
      <div className="shell mt-8 max-w-[1184px]">
        <div aria-hidden="true" className="comparison-grid comparison-headings">
          <span className="text-muted">Было</span>
          <span />
          <span>С Элементом</span>
        </div>
        <ul className="grid min-w-0 gap-4 sm:gap-2.5">
          {comparisons.map(([before, after]) => (
            <li key={before}>
              <Reveal className="comparison-grid comparison-pair">
                <div className="comparison-cell comparison-before">
                  <div>
                    <span className="comparison-label">Было</span>
                    <p>{before}</p>
                  </div>
                </div>
                <div className="comparison-arrow">
                  <IconArrowRight
                    size={18}
                    stroke={1.8}
                    className="text-muted"
                    aria-hidden="true"
                  />
                </div>
                <div className="comparison-cell comparison-after">
                  <span className="comparison-check">
                    <IconCheck size={16} stroke={1.8} aria-hidden="true" />
                  </span>
                  <div>
                    <span className="comparison-label">С Элементом</span>
                    <p>{after}</p>
                  </div>
                </div>
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
