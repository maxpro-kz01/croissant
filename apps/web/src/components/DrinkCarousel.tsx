import { useEffect, useMemo, useRef, useState } from 'react';
import { money, pick } from '../i18n';
import { defaultLine, DRINK_CATEGORIES } from '../quickAdd';
import { useApp } from '../store';
import type { Category, MenuItem } from '../types';

/** Миниатюра напитка (256px) лежит рядом с оригиналом, в папке t/. Если её нет — берём оригинал. */
const thumb = (url: string) => url.replace('/menu/drinks/', '/menu/drinks/t/');

const STEP = 80; // расстояние между соседями по горизонтали, px
const AUTOPLAY_MS = 2600;

const SCALE: Record<number, number> = { 0: 1.32, 1: 0.9, 2: 0.7 };
const FADE: Record<number, number> = { 0: 1, 1: 0.85, 2: 0.5 };

/**
 * Тонкая карусель барного меню на главной: фото-кружки в ряд, внизу название и цена,
 * средний крупнее и выделен. Крутится сама, листается свайпом, тап по среднему открывает напиток.
 * Целиком отдельный блок: убирается одной строкой в MenuPage.
 */
export function DrinkCarousel({ categories, onOpen }: { categories: Category[]; onOpen: (d: MenuItem) => void }) {
  const lang = useApp((s) => s.lang);
  const addLine = useApp((s) => s.addLine);
  const cart = useApp((s) => s.cart);

  const drinks = useMemo(
    () => categories.filter((c) => DRINK_CATEGORIES.has(c.name_ru)).flatMap((c) => c.items.filter((i) => i.available && i.image_url)),
    [categories],
  );

  const [idx, setIdx] = useState(0);
  const [hold, setHold] = useState(false);
  const rest = useRef(0); // до какого момента автопрокрутка стоит после касания гостя
  const start = useRef<{ x: number; moved: boolean; t: number; last: number } | null>(null);
  const timer = useRef(0);
  const [fast, setFast] = useState(false);
  useEffect(() => () => window.clearInterval(timer.current), []);
  const reduced = useMemo(() => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, []);

  const n = drinks.length;
  useEffect(() => {
    if (n < 2 || reduced) return;
    const t = setInterval(() => {
      if (!hold && Date.now() > rest.current) setIdx((i) => (i + 1) % n);
    }, AUTOPLAY_MS);
    return () => clearInterval(t);
  }, [n, hold, reduced]);

  if (n < 5) return null;

  const go = (d: number) => {
    rest.current = Date.now() + 6000;
    setIdx((i) => (i + d + n) % n);
  };

  // Смещение напитка относительно центра по кругу: от -n/2 до +n/2
  const offset = (i: number) => {
    let o = i - idx;
    if (o > n / 2) o -= n;
    if (o < -n / 2) o += n;
    return o;
  };

  const add = (d: MenuItem) => {
    const line = defaultLine(d);
    if (!line) return onOpen(d);
    addLine(line);
  };

  // Сильный свайп листает сразу много напитков подряд и быстро: чем длиннее и резче мазок, тем дальше.
  const run = (dir: number, steps: number) => {
    window.clearInterval(timer.current);
    setFast(true);
    let left = steps;
    timer.current = window.setInterval(() => {
      go(dir);
      if (--left <= 0) {
        window.clearInterval(timer.current);
        window.setTimeout(() => setFast(false), 250);
      }
    }, 85);
  };

  const onDown = (e: React.PointerEvent) => {
    start.current = { x: e.clientX, moved: false, t: Date.now(), last: e.clientX };
    setHold(true);
  };
  const onMove = (e: React.PointerEvent) => {
    const s = start.current;
    if (!s) return;
    s.last = e.clientX;
    if (Math.abs(e.clientX - s.x) > 10) s.moved = true;
  };
  const onUp = () => {
    setHold(false);
    const s = start.current;
    if (s?.moved) {
      const dx = s.last - s.x;
      const v = Math.abs(dx) / Math.max(Date.now() - s.t, 30); // px/мс
      if (Math.abs(dx) > 24) run(dx < 0 ? 1 : -1, Math.min(30, Math.max(1, Math.round(Math.abs(dx) / 50 + v * 8))));
    }
    window.setTimeout(() => (start.current = null), 0);
  };

  return (
    <section className={`drinks ${fast ? 'drinks--fast' : ''}`} aria-label={lang === 'kk' ? 'Бар мәзірі' : 'Барное меню'}>
      <div className="drinks__stage" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onPointerLeave={onUp}>
        {drinks.map((d, i) => {
          const o = offset(i);
          const a = Math.abs(o);
          if (a > 3) return null;
          const center = o === 0;
          const inCart = cart.some((l) => l.item_id === d.id);
          return (
            <div
              key={d.id}
              className={`drinks__item ${center ? 'is-center' : ''}`}
              style={{ transform: `translateX(${o * STEP}px)`, opacity: a > 2 ? 0 : FADE[a], zIndex: 10 - a, pointerEvents: a > 2 ? 'none' : 'auto' }}
              onClick={() => {
                if (start.current?.moved) return;
                if (center) onOpen(d);
                else go(o);
              }}
            >
              <span className="drinks__pic" style={{ transform: `scale(${SCALE[a] ?? 0.6})` }}>
                <img
                  src={thumb(d.image_url)}
                  alt=""
                  loading="lazy"
                  draggable={false}
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = d.image_url;
                  }}
                />
              </span>
              {a <= 1 && (
                <span className="drinks__label">
                  <span className="drinks__name">{pick(lang, d, 'name')}</span>
                  <span className="drinks__price">
                    {money(d.price)}
                    {center && (
                      <button
                        type="button"
                        className={`drinks__plus ${inCart ? 'is-ok' : ''}`}
                        aria-label="+"
                        onClick={(e) => {
                          e.stopPropagation();
                          add(d);
                        }}
                      >
                        {inCart ? '✓' : '+'}
                      </button>
                    )}
                  </span>
                </span>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
