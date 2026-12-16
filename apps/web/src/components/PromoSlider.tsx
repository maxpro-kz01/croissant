import { useEffect, useRef, useState } from 'react';
import type { MenuItem } from '../types';

/** Три акционных боула: меняются каждые 3 секунды, нажатие открывает это же блюдо из меню. */
const SLIDES = [
  { src: '/banners/slide-bowl-chicken.jpg', name: 'Боул с курицей, булгур', alt: 'Боул с курицей на булгуре, 2590 ₸' },
  { src: '/banners/slide-bowl-kazy.jpg', name: 'Боул с казы, булгур', alt: 'Боул с казы на булгуре, 2990 ₸' },
  { src: '/banners/slide-bowl-salmon.jpg', name: 'Боул с лососем, рис', alt: 'Боул с лососем на рисе, 2990 ₸' },
];
const DELAY_MS = 3000;

export function PromoSlider({ items, onOpen }: { items: MenuItem[]; onOpen: (i: MenuItem) => void }) {
  const [i, setI] = useState(0);
  const [hold, setHold] = useState(false);
  const startX = useRef<number | null>(null);
  const moved = useRef(false);

  useEffect(() => {
    if (hold) return;
    const id = setTimeout(() => setI((v) => (v + 1) % SLIDES.length), DELAY_MS);
    return () => clearTimeout(id);
  }, [i, hold]);

  const go = (n: number) => setI((n + SLIDES.length) % SLIDES.length);

  const open = (name: string) => {
    if (moved.current) return;
    const item = items.find((x) => x.name_ru === name);
    if (item && item.available) onOpen(item);
  };

  return (
    <div
      className="promo-slider"
      onMouseEnter={() => setHold(true)}
      onMouseLeave={() => setHold(false)}
      onTouchStart={(e) => {
        startX.current = e.touches[0].clientX;
        moved.current = false;
        setHold(true);
      }}
      onTouchEnd={(e) => {
        const dx = e.changedTouches[0].clientX - (startX.current ?? 0);
        if (Math.abs(dx) > 40) {
          moved.current = true;
          go(i + (dx < 0 ? 1 : -1));
          setTimeout(() => (moved.current = false), 350);
        }
        startX.current = null;
        setHold(false);
      }}
    >
      <div className="promo-slider__track" style={{ transform: `translateX(-${i * 100}%)` }}>
        {SLIDES.map((s, n) => (
          <button key={s.src} type="button" className="promo-slider__slide" onClick={() => open(s.name)} aria-label={s.alt}>
            <img src={s.src} alt={s.alt} width={1100} height={333} loading={n === 0 ? 'eager' : 'lazy'} draggable={false} />
          </button>
        ))}
      </div>
      <div className="promo-slider__dots">
        {SLIDES.map((_, n) => (
          <button key={n} type="button" aria-label={`Слайд ${n + 1}`} aria-current={n === i} onClick={() => go(n)} />
        ))}
      </div>
    </div>
  );
}
