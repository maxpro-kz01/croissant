import { useEffect, useMemo, useRef, useState } from 'react';
import { money, pick } from '../i18n';
import { defaultLine, DRINK_CATEGORIES } from '../quickAdd';
import { useApp } from '../store';
import type { Category, MenuItem } from '../types';

/** Миниатюра напитка (256px) лежит рядом с оригиналом, в папке t/. Если её нет — берём оригинал. */
const thumb = (url: string) => url.replace('/menu/drinks/', '/menu/drinks/t/');

const STEP = 80; // расстояние между соседями по горизонтали, px
const AUTOPLAY_MS = 2600;
const FRICTION_MS = 320; // чем меньше, тем быстрее гаснет разгон после отпускания
const MAX_V = 0.03; // потолок скорости: напитков в миллисекунду
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Плавные значения по расстоянию от центра a (0 — центр, 1 — сосед, 2 — через одного). */
const scaleAt = (a: number) => (a <= 1 ? 1.32 - 0.42 * a : a <= 2 ? 0.9 - 0.2 * (a - 1) : Math.max(0.5, 0.7 - 0.2 * (a - 2)));
const fadeAt = (a: number) => (a <= 1 ? 1 - 0.15 * a : a <= 2 ? 0.85 - 0.35 * (a - 1) : Math.max(0, 0.5 * (3 - a)));

/**
 * Тонкая карусель барного меню на главной. Палец ведёт ленту вплотную: медленно тянешь — едет медленно,
 * резко бросаешь — летит и плавно гаснет, коснулся — сразу стоит. Отпустил — встаёт ровно на напиток.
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
  const n = drinks.length;

  const [pos, setPos] = useState(0); // дробная позиция ленты, в напитках
  const p = useRef(0);
  const vel = useRef(0); // напитков/мс
  const target = useRef<number | null>(null);
  const raf = useRef(0);
  const drag = useRef<{ x: number; p0: number; moved: boolean; pts: { x: number; t: number }[] } | null>(null);
  const idleSince = useRef(Date.now());
  const reduced = useMemo(() => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, []);

  const stopLoop = () => {
    cancelAnimationFrame(raf.current);
    raf.current = 0;
  };
  const startLoop = () => {
    if (raf.current) return;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(now - last, 50);
      last = now;
      if (drag.current) {
        raf.current = 0;
        return;
      }
      if (target.current === null && Math.abs(vel.current) > 0.0004) {
        // разгон после броска
        p.current += vel.current * dt;
        vel.current *= Math.exp(-dt / FRICTION_MS);
      } else {
        // довод до ближайшего напитка
        if (target.current === null) {
          target.current = Math.round(p.current);
          vel.current = 0;
        }
        const diff = target.current - p.current;
        p.current += diff * (1 - Math.exp(-dt / 90));
        if (Math.abs(diff) < 0.002) {
          p.current = target.current;
          target.current = null;
          idleSince.current = Date.now();
          setPos(p.current);
          raf.current = 0;
          return;
        }
      }
      setPos(p.current);
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  };

  useEffect(() => stopLoop, []);

  // Сама листает на один напиток, пока гость не трогает
  useEffect(() => {
    if (n < 2 || reduced) return;
    const t = setInterval(() => {
      if (drag.current || raf.current || Date.now() - idleSince.current < 6000) return;
      target.current = Math.round(p.current) + 1;
      startLoop();
    }, AUTOPLAY_MS);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n, reduced]);

  if (n < 5) return null;

  const onDown = (e: React.PointerEvent) => {
    stopLoop();
    vel.current = 0;
    target.current = null;
    drag.current = { x: e.clientX, p0: p.current, moved: false, pts: [{ x: e.clientX, t: performance.now() }] };
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (Math.abs(dx) > 6) d.moved = true;
    if (!d.moved) return;
    p.current = d.p0 - dx / STEP;
    setPos(p.current);
    d.pts.push({ x: e.clientX, t: performance.now() });
    if (d.pts.length > 6) d.pts.shift();
  };
  const onUp = () => {
    const d = drag.current;
    if (!d) return;
    if (d.moved) {
      // скорость по последним ~100 мс движения; если палец уже стоял — это не бросок
      const now = performance.now();
      const a = d.pts[0];
      const b = d.pts[d.pts.length - 1];
      const held = now - b.t > 90;
      const v = held || b.t === a.t ? 0 : (-(b.x - a.x) / STEP) / (b.t - a.t);
      vel.current = clamp(v, -MAX_V, MAX_V);
    }
    idleSince.current = Date.now();
    window.setTimeout(() => (drag.current = null), 0); // чтобы click после свайпа не сработал
    startLoop();
  };

  // Смещение напитка относительно центра по кругу
  const offset = (i: number) => {
    let o = i - pos;
    o -= Math.round(o / n) * n;
    return o;
  };

  const add = (d: MenuItem) => {
    const line = defaultLine(d);
    if (!line) return onOpen(d);
    addLine(line);
  };

  return (
    <section className="drinks" aria-label={lang === 'kk' ? 'Бар мәзірі' : 'Барное меню'}>
      <div className="drinks__stage" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onPointerLeave={onUp}>
        {drinks.map((d, i) => {
          const o = offset(i);
          const a = Math.abs(o);
          if (a > 3) return null;
          const c = clamp(1 - a, 0, 1); // 1 в центре, плавно к 0 у соседа
          const center = a < 0.5;
          const inCart = cart.some((l) => l.item_id === d.id);
          return (
            <div
              key={d.id}
              className={`drinks__item ${center ? 'is-center' : ''}`}
              style={{ transform: `translateX(${o * STEP}px)`, opacity: fadeAt(a), zIndex: 10 - Math.round(a), pointerEvents: a > 2.4 ? 'none' : 'auto' }}
              onClick={() => {
                if (drag.current?.moved) return;
                if (center) onOpen(d);
                else {
                  idleSince.current = Date.now();
                  target.current = Math.round(p.current) + Math.round(o);
                  vel.current = 0;
                  startLoop();
                }
              }}
            >
              <span className="drinks__pic" style={{ transform: `scale(${scaleAt(a)})` }}>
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
              {a < 1.6 && (
                <span className="drinks__label" style={{ marginTop: 8 + 9 * c, width: 68 + 24 * c, opacity: a <= 1 ? 1 : Math.max(0, (1.6 - a) / 0.6) }}>
                  <span className="drinks__name" style={{ fontSize: 10.5 + 1.5 * c, fontWeight: center ? 700 : 500, color: center ? 'var(--ink)' : undefined }}>
                    {pick(lang, d, 'name')}
                  </span>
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
