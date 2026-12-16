import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CROISSANT_DRINKS } from '../src/db/drinks-data.js';
import { CROISSANT_FOOD, FOOD_MENU_BACKUP, FOOD_MENU_MARKER } from '../src/db/food-data.js';
import { replaceFoodMenu, seedCroissant, syncDrinks } from '../src/db/seed.js';
import { startTestApp, type TestCtx } from './helpers.js';

let c: TestCtx;
const publicDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../web/public');
const foodItems = CROISSANT_FOOD.flatMap((cat) => cat.items);
const drinkCategories = CROISSANT_DRINKS.map((d) => d.ru);

beforeAll(async () => {
  c = await startTestApp(); // внутри уже есть демо-меню — оно и есть «старая еда»
  await syncDrinks(c.db);
}, 120_000);
afterAll(async () => {
  await c?.stop();
});

const count = async (sql: string, params: unknown[] = []) => (await c.db.query(sql, params)).rows[0].n as number;

describe('данные нового меню', () => {
  it('69 блюд в 14 категориях, названия без повторов внутри меню', () => {
    expect(CROISSANT_FOOD).toHaveLength(14);
    expect(foodItems).toHaveLength(69);
    expect(new Set(foodItems.map((i) => i.name)).size).toBe(69);
  });

  it('у каждого блюда с фото файл реально лежит в apps/web/public', () => {
    const withPhoto = foodItems.filter((i) => i.image);
    expect(withPhoto).toHaveLength(39);
    for (const i of withPhoto) expect(fs.existsSync(path.join(publicDir, i.image as string)), i.image).toBe(true);
  });
});

describe('replaceFoodMenu', () => {
  it('заменяет всю еду на новое меню и не трогает напитки', async () => {
    const drinksBefore = await count(`SELECT count(*)::int AS n FROM menu_items WHERE image_url LIKE '/menu/drinks/%'`);
    expect(drinksBefore).toBe(83);
    expect(await replaceFoodMenu(c.db)).toBe(true);

    const cats = (await c.db.query('SELECT name_ru FROM categories ORDER BY sort,id')).rows.map((r) => r.name_ru as string);
    const foodCats = cats.filter((n) => !drinkCategories.includes(n));
    expect(foodCats).toEqual(CROISSANT_FOOD.map((x) => x.ru));
    expect(cats.filter((n) => drinkCategories.includes(n))).toHaveLength(drinkCategories.length);

    expect(await count(`SELECT count(*)::int AS n FROM menu_items WHERE image_url LIKE '/menu/drinks/%'`)).toBe(83);
    expect(await count(`SELECT count(*)::int AS n FROM menu_items WHERE category_id IN (SELECT id FROM categories WHERE name_ru <> ALL($1))`, [drinkCategories])).toBe(69);
  });

  it('цены, порции, фото и «хиты» совпадают с food-data (то есть с печатным меню)', async () => {
    for (const d of foodItems) {
      const row = (await c.db.query('SELECT price, weight, image_url, popular FROM menu_items WHERE name_ru=$1', [d.name])).rows;
      expect(row, d.name).toHaveLength(1);
      expect(row[0]).toEqual({ price: d.price, weight: d.weight ?? '', image_url: d.image ?? '', popular: d.popular === true });
    }
    const spot = (n: string) => foodItems.find((i) => i.name === n)?.price;
    expect(spot('Стейк Рибай с тыквенным пюре')).toBe(7590);
    expect(spot('Сырный бургер с фри')).toBe(2990);
    expect(spot('Рис')).toBe(790);
  });

  it('еда идёт перед напитками, а сайт отдаёт новое меню', async () => {
    const r = await c.http.get('/api/menu').expect(200);
    const names = r.body.categories.map((x: any) => x.name_ru as string);
    expect(names[0]).toBe('Круассаны');
    expect(names.indexOf('Хлеб')).toBeLessThan(names.indexOf(drinkCategories[0]));
    const items = r.body.categories.flatMap((x: any) => x.items);
    expect(items.some((i: any) => i.name_ru === 'Английский завтрак' && i.image_url === '/menu/food/english.jpg')).toBe(true);
  });

  it('копия старого меню сохранена в settings, история заказов не ломается', async () => {
    const backup = (await c.db.query('SELECT value FROM settings WHERE key=$1', [FOOD_MENU_BACKUP])).rows[0].value;
    expect(backup.categories.length).toBeGreaterThan(0);
    expect(backup.items.length).toBeGreaterThan(0);
    const fk = (await c.db.query(`SELECT confdeltype FROM pg_constraint WHERE conrelid='order_items'::regclass AND confrelid='menu_items'::regclass AND contype='f'`)).rows;
    expect(fk.map((r) => r.confdeltype)).toEqual(['n']); // ON DELETE SET NULL
  });

  it('повторный запуск ничего не меняет: правки из админки не затираются', async () => {
    const id = (await c.db.query(`SELECT id FROM menu_items WHERE name_ru='Шакшука'`)).rows[0].id;
    await c.db.query(`UPDATE menu_items SET price=2500 WHERE id=$1`, [id]);
    await c.db.query(`DELETE FROM menu_items WHERE name_ru='Наггетсы'`);
    expect(await replaceFoodMenu(c.db)).toBe(false);
    expect((await c.db.query(`SELECT price FROM menu_items WHERE id=$1`, [id])).rows[0].price).toBe(2500);
    expect(await count(`SELECT count(*)::int AS n FROM menu_items WHERE name_ru='Наггетсы'`)).toBe(0);
    expect(await count(`SELECT count(*)::int AS n FROM settings WHERE key=$1`, [FOOD_MENU_MARKER])).toBe(1);
  });
});

describe('seedCroissant на пустой базе', () => {
  it('сразу кладёт новое меню и помечает замену выполненной', async () => {
    await c.db.query('DELETE FROM menu_items');
    await c.db.query('DELETE FROM categories');
    await c.db.query('DELETE FROM tables');
    await c.db.query(`DELETE FROM settings WHERE key LIKE 'food_menu%'`);
    expect(await seedCroissant(c.db)).toBe(true);
    expect(await count('SELECT count(*)::int AS n FROM menu_items')).toBe(69);
    expect(await count('SELECT count(*)::int AS n FROM categories')).toBe(14);
    expect(await replaceFoodMenu(c.db)).toBe(false);
  });
});
