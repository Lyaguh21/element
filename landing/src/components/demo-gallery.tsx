import { IconArrowLeft, IconArrowRight } from "@tabler/icons-react";
import { useReducedMotion } from "motion/react";
import { useLayoutEffect, useRef, useState } from "react";
import { asset } from "../assets";

const previews = [
  { file: "Главная.png", label: "Главная страница кабинета" },
  { file: "Расписание.png", label: "Расписание занятий" },
  { file: "Материалы.png", label: "Учебные материалы" },
  { file: "Звонок.png", label: "Видеозвонок" },
  { file: "Аналитика.png", label: "Аналитика" },
] as const;

const previewCount = previews.length;
const galleryGroups = 3;
const slides = Array.from({ length: galleryGroups }, () => previews).flat();

function centeredOffset(track: HTMLDivElement, index: number) {
  const slide = track.children.item(index);
  return slide instanceof HTMLElement
    ? slide.offsetLeft + (slide.offsetWidth - track.clientWidth) / 2
    : 0;
}

function closestSlide(track: HTMLDivElement) {
  const start = centeredOffset(track, 0);
  const step = centeredOffset(track, 1) - start;
  return step > 0
    ? Math.round((track.scrollLeft - start) / step)
    : previewCount;
}

export function DemoGallery() {
  const [active, setActive] = useState(0);
  const carousel = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  useLayoutEffect(() => {
    const track = carousel.current;
    if (!track) return;

    const scrollToMiddle = (index: number) => {
      track.scrollTo({
        left: centeredOffset(track, index + previewCount),
        behavior: "instant",
      });
    };
    scrollToMiddle(0);

    const recenter = () => {
      const position = closestSlide(track);
      const index = position % previewCount;
      // Matching copies keep the selected frame and both neighbors identical across the reset.
      if (position !== index + previewCount) scrollToMiddle(index);
    };

    if ("onscrollend" in HTMLElement.prototype) {
      track.addEventListener("scrollend", recenter);
      return () => track.removeEventListener("scrollend", recenter);
    }

    let timer: number | undefined;
    const scheduleRecenter = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(recenter, 160);
    };
    track.addEventListener("scroll", scheduleRecenter, { passive: true });
    return () => {
      window.clearTimeout(timer);
      track.removeEventListener("scroll", scheduleRecenter);
    };
  }, []);

  function scrollToSlide(track: HTMLDivElement, position: number) {
    track.scrollTo({
      left: centeredOffset(track, position),
      behavior: reduced ? "instant" : "smooth",
    });
  }

  function stepPreview(direction: -1 | 1) {
    const track = carousel.current;
    if (!track) return;
    let position = closestSlide(track);
    if (position + direction < 0 || position + direction >= slides.length) {
      position = (position % previewCount) + previewCount;
      track.scrollTo({
        left: centeredOffset(track, position),
        behavior: "instant",
      });
    }
    scrollToSlide(track, position + direction);
  }

  function showPreview(index: number) {
    const track = carousel.current;
    if (!track) return;
    const nearestGroup = Math.round(
      (closestSlide(track) - index) / previewCount,
    );
    const group = Math.max(0, Math.min(galleryGroups - 1, nearestGroup));
    scrollToSlide(track, group * previewCount + index);
  }

  return (
    <>
      <div
        ref={carousel}
        className="demo-track"
        role="group"
        aria-label="Галерея скриншотов демо-версии"
        tabIndex={0}
        onScroll={(event) =>
          setActive(closestSlide(event.currentTarget) % previewCount)
        }
        onKeyDown={(event) => {
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          event.preventDefault();
          stepPreview(event.key === "ArrowRight" ? 1 : -1);
        }}
      >
        {slides.map(({ file, label }, position) => {
          const copy = position < previewCount || position >= previewCount * 2;
          return (
            <div
              className="demo-slide"
              key={`${file}-${position}`}
              aria-hidden={copy || undefined}
              data-active={position % previewCount === active || undefined}
            >
              <img
                className="demo-image"
                src={asset(file)}
                alt={copy ? "" : label}
                draggable={false}
              />
            </div>
          );
        })}
      </div>
      <div
        role="group"
        aria-label="Экраны демо-версии"
        className="mx-auto mt-2 flex w-fit items-center gap-2"
      >
        <button
          type="button"
          className="demo-arrow"
          aria-label="Предыдущий скриншот"
          onClick={() => stepPreview(-1)}
        >
          <IconArrowLeft size={18} aria-hidden="true" />
        </button>
        {previews.map(({ label }, index) => (
          <button
            key={label}
            type="button"
            className="demo-dot"
            aria-label={label}
            aria-pressed={active === index}
            onClick={() => showPreview(index)}
          />
        ))}
        <button
          type="button"
          className="demo-arrow"
          aria-label="Следующий скриншот"
          onClick={() => stepPreview(1)}
        >
          <IconArrowRight size={18} aria-hidden="true" />
        </button>
      </div>
    </>
  );
}
