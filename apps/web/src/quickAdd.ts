import type { CartLine, MenuItem } from './types';

/** Строка корзины для блюда с вариантами по умолчанию, либо null, если без выбора гостя не обойтись. */
export function defaultLine(item: MenuItem): Omit<CartLine, 'key'> | null {
  if (item.groups.some((g) => g.required && (g.multi || g.modifiers.length === 0))) return null;
  const picked = item.groups.filter((g) => g.required && !g.multi).map((g) => g.modifiers[0]);
  return {
    item_id: item.id,
    name_ru: item.name_ru,
    name_kk: item.name_kk || item.name_ru,
    unit_price: item.price + picked.reduce((s, m) => s + m.price_delta, 0),
    qty: 1,
    modifier_ids: picked.map((m) => m.id),
    modifier_names_ru: picked.map((m) => m.name_ru),
    modifier_names_kk: picked.map((m) => m.name_kk || m.name_ru),
    comment: '',
  };
}

/** Категории барного меню. */
export const DRINK_CATEGORIES = new Set([
  'Раф', 'Кофе', 'Холодный кофе', 'Чай', 'Смузи', 'Матча', 'Лимонады', 'Фруктовые напитки', 'Милкшейки', 'Juicy ball', 'Фреши',
]);

/** Подборка напитков к блюду: по одному из самых ходовых разделов, со сдвигом по id блюда, чтобы к разным блюдам предлагались разные. */
const PAIR_ORDER = ['Кофе', 'Чай', 'Лимонады', 'Холодный кофе', 'Раф', 'Фреши', 'Матча'];
export function pairDrinks(item: MenuItem, categories: { name_ru: string; items: MenuItem[] }[], n = 4): MenuItem[] {
  const out: MenuItem[] = [];
  for (const name of PAIR_ORDER) {
    const cat = categories.find((c) => c.name_ru === name);
    const pool = cat?.items.filter((i) => i.available) ?? [];
    if (pool.length) out.push(pool[(item.id * 7 + out.length) % pool.length]);
    if (out.length === n) break;
  }
  return out;
}
