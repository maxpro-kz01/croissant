import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { Mark } from '../components/Logo';
import { PromoVideo } from '../components/PromoVideo';
import { Link, useNavigate } from 'react-router-dom';

import { useMenu, useT } from '../hooks';
import { money, pick } from '../i18n';
import { cartCount, cartSubtotal, useApp } from '../store';
import type { Category, MenuItem, OrderType } from '../types';
import { CartSheet } from './CartSheet';
import { LikeButton } from '../components/LikeButton';
import { useFeedback } from '../feedback';
import { ItemSheet } from './ItemSheet';
import { PromoSlider } from '../components/PromoSlider';
import { DrinkCarousel } from '../components/DrinkCarousel';

export function MenuPage() {
  const t = useT();
  const { data, error, reload } = useMenu();
  const { lang, setLang, mode, setMode, tableCode, tableNumber, setTable, cart } = useApp();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState<number | null>(null);
  const [item, setItem] = useState<MenuItem | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const sections = useRef<Record<number, HTMLElement | null>>({});
  const navigate = useNavigate();
  useEffect(() => useFeedback.getState().sync(), []);

  // Двойной тап по логотипу открывает вход в админку (дальше нужен пароль).
  const lastLogoTap = useRef(0);
  const onLogoTap = () => {
    const now = Date.now();
    if (now - lastLogoTap.current < 450) {
      lastLogoTap.current = 0;
      navigate('/admin');
    } else {
      lastLogoTap.current = now;
    }
  };

  const settings = data?.settings ?? null;
  const modes = useMemo<OrderType[]>(() => {
    if (tableCode) return ['dine_in'];
    const m: OrderType[] = [];
    if (!settings || settings.delivery.enabled) m.push('delivery');
    if (!settings || settings.pickup_enabled) m.push('pickup');
    m.push('dine_in'); // «К столу»: заказ внутри заведения
    return m;
  }, [tableCode, settings]);

  useEffect(() => {
    if (modes.length && !modes.includes(mode)) setMode(modes[0]);
  }, [modes, mode, setMode]);

  const q = query.trim().toLowerCase();
  const categories = useMemo<Category[]>(() => {
    if (!data) return [];
    if (!q) return data.categories;
    return data.categories
      .map((c) => ({
        ...c,
        items: c.items.filter((i) => [i.name_ru, i.name_kk, i.desc_ru, i.desc_kk].some((s) => s?.toLowerCase().includes(q))),
      }))
      .filter((c) => c.items.length > 0);
  }, [data, q]);

  // Подсветка текущей категории при прокрутке
  useEffect(() => {
    const obs = new IntersectionObserver(
      (entries) => {
        const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (vis) setActive(Number((vis.target as HTMLElement).dataset.cat));
      },
      { rootMargin: '-120px 0px -65% 0px' },
    );
    Object.values(sections.current).forEach((el) => el && obs.observe(el));
    return () => obs.disconnect();
  }, [categories]);

  const popular = useMemo(() => (data ? data.categories.flatMap((c) => c.items).filter((i) => i.popular && i.available) : []), [data]);
  const count = cartCount(cart);

  return (
    <div className="page" style={{ paddingBottom: count ? 100 : 40 }}>
      <header className="hero">
        <div className="wrap">
          <div className="topbar">
            <img
              className="hero__logo"
              src="/logo-brand.png"
              alt="Croissant — cakes and coffee"
              width={104}
              height={50}
              onClick={onLogoTap}
              draggable={false}
            />
            <div className="lang" role="group" aria-label="Language">
              {(['ru', 'kk'] as const).map((l) => (
                <button key={l} aria-pressed={lang === l} onClick={() => setLang(l)}>
                  {t(`lang.${l}`)}
                </button>
              ))}
            </div>
          </div>
          <PromoVideo />
          <h1 className="sr">Croissant</h1>

          {tableCode ? (
            <div className="table-chip">
              {t('table.n', { n: tableNumber ?? '' })}
              <button onClick={() => setTable(null, null)}>{t('table.not_here')}</button>
            </div>
          ) : (
            modes.length > 1 && (
              <>
                <div className="modes" role="group" aria-label={t('checkout.when')}>
                  {modes.map((m) => (
                    <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>
                      {t(`mode.${m}`)}
                    </button>
                  ))}
                </div>
              </>
            )
          )}

          {data && !data.is_open && (
            <p className="notice">{t('closed', { open: data.settings.hours.open, close: data.settings.hours.close })}</p>
          )}
        </div>
      </header>

      <main className="wrap">
        {error && !data && (
          <p className="notice notice--err">
            {t('err.network')}{' '}
            <button className="btn btn--sm" onClick={reload}>
              ↻
            </button>
          </p>
        )}

        {!q && data && <PromoSlider items={data.categories.flatMap((c) => c.items)} onOpen={setItem} />}
        {!q && data && <DrinkCarousel categories={data.categories} onOpen={setItem} />}
      </main>

      {data && (
        <div className="menu-top" style={{ marginTop: 14 }}>
          <div className="wrap">
            <div className="search">
              <label className="sr" htmlFor="q">
                {t('menu.search')}
              </label>
              <input id="q" type="search" placeholder={t('menu.search')} value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
            <nav className="chips" aria-label="Categories">
              {data.categories.map((c) => (
                <button
                  key={c.id}
                  className="chip"
                  aria-current={active === c.id}
                  onClick={() => sections.current[c.id]?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                >
                  {pick(lang, c, 'name')}
                </button>
              ))}
            </nav>
          </div>
        </div>
      )}

      <main className="wrap">
        {!q && popular.length > 0 && (
          <section className="section" style={{ scrollMarginTop: 120 }}>
            <h2>{t('menu.popular')}</h2>
            <div className="items">
              {popular.slice(0, 3).map((i) => (
                <ItemCard key={`p${i.id}`} item={i} onOpen={setItem} />
              ))}
            </div>
          </section>
        )}

        {categories.map((c) => (
          <section className="section" key={c.id} data-cat={c.id} ref={(el) => void (sections.current[c.id] = el)}>
            <h2>{pick(lang, c, 'name')}</h2>
            <div className="items">
              {c.items.map((i) => (
                <ItemCard key={i.id} item={i} onOpen={setItem} />
              ))}
            </div>
          </section>
        ))}

        {data && categories.length === 0 && <p className="empty">{t('menu.nothing')}</p>}

        {data?.settings.brand.instagram && (
          <p className="hint" style={{ textAlign: 'center', marginTop: 40 }}>
            <a href={`https://instagram.com/${data.settings.brand.instagram}`} target="_blank" rel="noreferrer">
              @{data.settings.brand.instagram}
            </a>
            {data.settings.brand.address && ` · ${data.settings.brand.address}`}
            {' · '}
            <Link to="/admin">·</Link>
          </p>
        )}
      </main>

      {count > 0 && (
        <button key={count} className="cartbar bump" onClick={() => setCartOpen(true)}>
          <span>
            <span className="cartbar__count">{count}</span>
            {t('cart.open')}
          </span>
          <span className="cartbar__go">{money(cartSubtotal(cart))}</span>
        </button>
      )}

      <ItemSheet item={item} categories={data?.categories ?? []} onClose={() => setItem(null)} onOpen={setItem} />
      <CartSheet open={cartOpen} onClose={() => setCartOpen(false)} settings={settings} categories={data?.categories ?? []} onOpenItem={setItem} />
    </div>
  );
}

function ItemCard({ item, onOpen }: { item: MenuItem; onOpen: (i: MenuItem) => void }) {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const addLine = useApp((s) => s.addLine);
  const changeQty = useApp((s) => s.changeQty);
  const cart = useApp((s) => s.cart);
  // Сколько этого блюда уже в корзине (все варианты вместе) — показываем прямо на карточке.
  const lines = cart.filter((l) => l.item_id === item.id);
  const inCart = lines.reduce((n, l) => n + l.qty, 0);

  // «+» кладёт блюдо в корзину сразу, с вариантами по умолчанию. Шторку открываем,
  // только если без выбора гостя не обойтись (обязательная группа с несколькими вариантами).
  const quickAdd = (e: MouseEvent) => {
    e.stopPropagation();
    if (item.groups.some((g) => g.required && (g.multi || g.modifiers.length === 0))) {
      onOpen(item);
      return;
    }
    const picked = item.groups.filter((g) => g.required && !g.multi).map((g) => g.modifiers[0]);
    addLine({
      item_id: item.id,
      name_ru: item.name_ru,
      name_kk: item.name_kk || item.name_ru,
      unit_price: item.price + picked.reduce((s, m) => s + m.price_delta, 0),
      qty: 1,
      modifier_ids: picked.map((m) => m.id),
      modifier_names_ru: picked.map((m) => m.name_ru),
      modifier_names_kk: picked.map((m) => m.name_kk || m.name_ru),
      comment: '',
    });
  };
  const removeOne = (e: MouseEvent) => {
    e.stopPropagation();
    const last = lines[lines.length - 1];
    if (last) changeQty(last.key, -1);
  };

  return (
    <div
      className={`item ${item.available ? '' : 'item--off'}`}
      role="button"
      tabIndex={item.available ? 0 : -1}
      aria-disabled={!item.available}
      onClick={() => item.available && onOpen(item)}
      onKeyDown={(e) => item.available && (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onOpen(item))}
    >
      <div className="item__pic">
        {item.image_url ? <img src={item.image_url} alt="" loading="lazy" /> : <Mark />}
        {item.popular && item.available && <span className="item__star">★</span>}
        <LikeButton itemId={item.id} base={item.like_count ?? 0} className="like--card" />
      </div>
      <div className="item__text">
        <div className="item__name">{pick(lang, item, 'name')}</div>
        {pick(lang, item, 'desc') && <p className="item__desc">{pick(lang, item, 'desc')}</p>}
        <div className="item__meta">
          <span className="price">{money(item.price)}</span>
          {!item.available && <span className="tag tag--berry">{t('item.unavailable')}</span>}
          {item.available && inCart === 0 && (
            <button type="button" className="item__plus" aria-label={t('item.add')} onClick={quickAdd}>
              +
            </button>
          )}
          {item.available && inCart > 0 && (
            <div className="item__qty" role="group" aria-label={pick(lang, item, 'name')} onClick={(e) => e.stopPropagation()}>
              <button type="button" aria-label="−" onClick={removeOne}>
                −
              </button>
              <output aria-live="polite">{inCart}</output>
              <button type="button" aria-label="+" onClick={quickAdd}>
                +
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
