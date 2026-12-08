import { IconArrowLeft, IconArrowRight } from '@tabler/icons-react';
import { useReducedMotion } from 'motion/react';
import { useRef, useState } from 'react';
import { asset } from '../ui';

const previews = [
  { file: 'demo-dashboard.png', label: 'Кабинет преподавателя' },
  { file: 'demo-lesson.png', label: 'Экран занятия' },
  { file: 'demo-schedule.jpg', label: 'Расписание занятий' },
  { file: 'demo-students.jpg', label: 'Ученики и группы' },
] as const;

const slides = [...previews, { ...previews[0], label: '' }];

function centeredOffset(track: HTMLDivElement, index: number) {
  const slide = track.children.item(index);
  return slide instanceof HTMLElement
    ? slide.offsetLeft + (slide.offsetWidth - track.clientWidth) / 2
    : 0;
}

export function DemoGallery() {
  const [position, setPosition] = useState(0);
  const carousel = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const active = position % previews.length;

  function showPreview(index: number) {
    const track = carousel.current;
    if (!track) return;
    const wrappingBack = index < 0;
    track.scrollTo({
      left: centeredOffset(track, wrappingBack ? previews.length - 1 : index),
      behavior: reduced || wrappingBack ? 'instant' : 'smooth',
    });
  }

  function updateActive(track: HTMLDivElement) {
    const slideWidth = centeredOffset(track, 1) - centeredOffset(track, 0);
    if (slideWidth <= 0) return;
    // The duplicate first slide lets the last slide lead into the first on a swipe.
    if (track.scrollWidth - track.clientWidth - track.scrollLeft <= 1) {
      track.scrollTo({ left: 0, behavior: 'instant' });
      setPosition(0);
      return;
    }
    setPosition(Math.round(track.scrollLeft / slideWidth));
  }

  return (
    <>
      <div
        ref={carousel}
        className="demo-track"
        role="group"
        aria-label="Галерея скриншотов демо-версии"
        tabIndex={0}
        onScroll={(event) => updateActive(event.currentTarget)}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
          event.preventDefault();
          showPreview(active + (event.key === 'ArrowRight' ? 1 : -1));
        }}
      >
        {slides.map(({ file, label }, index) => (
          <div className="demo-slide" key={label || file} data-active={position === index || undefined}>
            <img className="demo-image" src={asset(file)} alt={label} draggable={false} />
          </div>
        ))}
      </div>
      <div role="group" aria-label="Экраны демо-версии" className="mx-auto mt-2 flex w-fit items-center gap-2">
        <button type="button" className="demo-arrow" aria-label="Предыдущий скриншот" onClick={() => showPreview(active - 1)}>
          <IconArrowLeft size={18} aria-hidden="true" />
        </button>
        {previews.map(({ label }, index) => (
          <button key={label} type="button" className="demo-dot" aria-label={label}
            aria-pressed={active === index} onClick={() => showPreview(index)} />
        ))}
        <button type="button" className="demo-arrow" aria-label="Следующий скриншот" onClick={() => showPreview(active + 1)}>
          <IconArrowRight size={18} aria-hidden="true" />
        </button>
      </div>
    </>
  );
}
