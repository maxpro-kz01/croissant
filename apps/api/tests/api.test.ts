import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { syncDrinks } from '../src/db/seed.js';
import { signWebhook } from '../src/services/payments.js';
import { isOpenNow } from '../src/services/settings.js';
import { startTestApp, type TestCtx } from './helpers.js';

let c: TestCtx;
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

beforeAll(async () => {
  c = await startTestApp();
}, 120_000);
afterAll(async () => {
  await c?.stop();
});

async function item(name: string) {
  const r = (await c.db.query('SELECT * FROM menu_items WHERE name_ru = $1', [name])).rows[0];
  return r as { id: number; price: number };
}
async function tableCode(n = 3) {
  return (await c.db.query('SELECT code FROM tables WHERE number = $1', [n])).rows[0].code as string;
}

describe('menu', () => {
  it('отдаёт меню с категориями, модификаторами и настройками', async () => {
    const r = await c.http.get('/api/menu').expect(200);
    expect(r.body.categories.length).toBeGreaterThanOrEqual(4);
    const cappuccino = r.body.categories.flatMap((x: any) => x.items).find((i: any) => i.name_ru === 'Капучино');
    expect(cappuccino.groups.map((g: any) => g.name_ru)).toEqual(['Размер', 'Молоко', 'Сироп']);
    expect(r.body.settings.delivery.fee).toBe(700);
    expect(r.body.is_open).toBe(true);
  });
});

describe('напитки', () => {
  it('syncDrinks добавляет все 83 напитка один раз, у чая и лимонадов есть выбор объёма', async () => {
    await syncDrinks(c.db);
    await syncDrinks(c.db);
    const n = (await c.db.query(`SELECT count(*)::int AS n FROM menu_items WHERE image_url LIKE '/menu/drinks/%'`)).rows[0].n;
    expect(n).toBe(83);
    const r = await c.http.get('/api/menu').expect(200);
    const items = r.body.categories.flatMap((x: any) => x.items);
    const tea = items.find((i: any) => i.name_ru === 'Масала');
    expect(tea.price).toBe(1190);
    expect(tea.groups[0].modifiers.map((m: any) => m.price_delta)).toEqual([0, 1200]);
    expect(items.find((i: any) => i.name_ru === 'Тоник').groups[0].modifiers).toHaveLength(3);
    const mojito = items.find((i: any) => i.name_ru === 'Клубничный мохито');
    expect(mojito.price).toBe(1390);
    expect(mojito.groups[0].modifiers.map((m: any) => m.price_delta)).toEqual([0, 1200]);
    expect(items.find((i: any) => i.name_ru === 'Juicy ball тропик').weight).toBe('0,4 л');
    // позиции из печатного меню: фреши, горячий кофе с объёмом, чёрный чай
    expect(items.find((i: any) => i.name_ru === 'Фреш апельсин').price).toBe(2390);
    const cocoa = items.find((i: any) => i.name_ru === 'Какао');
    expect(cocoa.price).toBe(1290);
    expect(cocoa.weight).toBe('300 мл');
    expect(items.find((i: any) => i.name_ru === 'Чёрный чай').groups[0].modifiers.map((m: any) => m.price_delta)).toEqual([0, 500]);
    const glint = items.find((i: any) => i.name_ru === 'Глинтвейн');
    expect(glint.price).toBe(1190);
    expect(glint.groups[0].modifiers.map((m: any) => m.price_delta)).toEqual([0, 1200]);
  });

  it('поправка цены Глинтвейна меняет только старую цену и не трогает правки из админки', async () => {
    const id = (await c.db.query(`SELECT id FROM menu_items WHERE name_ru='Глинтвейн'`)).rows[0].id;
    await c.db.query(`UPDATE menu_items SET price=1300 WHERE id=$1`, [id]); // цена изменена вручную
    await syncDrinks(c.db);
    expect((await c.db.query(`SELECT price FROM menu_items WHERE id=$1`, [id])).rows[0].price).toBe(1300);
  });
});

describe('фото из админки', () => {
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]);

  it('загружает только админ и только картинки, отдаёт с долгим кэшем', async () => {
    await c.http.post('/api/admin/images').set('Content-Type', 'image/png').send(png).expect(401);
    await c.http.post('/api/admin/images').set(auth(c.adminToken)).set('Content-Type', 'image/png').send(Buffer.from('<script>alert(1)</script>')).expect(400);
    const up = await c.http.post('/api/admin/images').set(auth(c.adminToken)).set('Content-Type', 'image/png').send(png).expect(201);
    expect(up.body.url).toMatch(/^\/api\/images\/[0-9a-f-]{36}$/);
    const got = await c.http.get(up.body.url).expect(200);
    expect(got.headers['content-type']).toBe('image/png');
    expect(got.headers['cache-control']).toContain('immutable');
    await c.http.get('/api/images/00000000-0000-0000-0000-000000000000').expect(404);
    await c.http.get('/api/images/not-an-id').expect(404);
  });

  it('слишком большой файл отклоняется понятной ошибкой 413', async () => {
    const big = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(4 * 1024 * 1024)]);
    const r = await c.http.post('/api/admin/images').set(auth(c.adminToken)).set('Content-Type', 'image/png').send(big).expect(413);
    expect(r.body.code).toBe('too_large');
  });

  it('загруженное фото можно поставить блюду и оно видно в меню', async () => {
    const up = await c.http.post('/api/admin/images').set(auth(c.adminToken)).set('Content-Type', 'image/png').send(png).expect(201);
    const cap = await item('Круассан классический');
    const full = (await c.http.get('/api/admin/menu').set(auth(c.adminToken)).expect(200)).body.categories
      .flatMap((x: any) => x.items)
      .find((i: any) => i.id === cap.id);
    await c.http.put(`/api/admin/items/${cap.id}`).set(auth(c.adminToken)).send({ ...full, image_url: up.body.url }).expect(200);
    const menu = await c.http.get('/api/menu').expect(200);
    const seen = menu.body.categories.flatMap((x: any) => x.items).find((i: any) => i.id === cap.id);
    expect(seen.image_url).toBe(up.body.url);
  });
});

describe('orders', () => {
  it('заказ в зале: цена считается на сервере, есть текст и ссылка WhatsApp', async () => {
    const cap = await item('Капучино');
    const mods = (await c.db.query(`SELECT m.id, m.name_ru FROM modifiers m JOIN modifier_groups g ON g.id=m.group_id WHERE g.item_id=$1`, [cap.id])).rows;
    const m350 = mods.find((m) => m.name_ru === '350 мл').id; // +300
    const oat = mods.find((m) => m.name_ru === 'Овсяное').id; // +350
    const cro = await item('Круассан классический');
    const res = await c.http
      .post('/api/orders')
      .send({
        type: 'dine_in',
        table_code: await tableCode(3),
        customer_name: 'Алия',
        payment_method: 'cash',
        items: [
          { item_id: cap.id, qty: 2, modifier_ids: [m350, oat] },
          { item_id: cro.id, qty: 1 },
        ],
      })
      .expect(201);
    expect(res.body.total).toBe((cap.price + 300 + 350) * 2 + cro.price);
    expect(res.body.whatsapp.text).toContain('Стол 3');
    expect(res.body.whatsapp.text).toContain('Капучино');
    expect(res.body.whatsapp.url).toMatch(/^https:\/\/wa\.me\/77776222053\?text=/);
    const st = await c.http.get(`/api/orders/${res.body.public_id}`).expect(200);
    expect(st.body.status).toBe('new');
    expect(st.body.table_number).toBe(3);
  });

  it('игнорирует цену от клиента', async () => {
    const cro = await item('Круассан классический');
    const res = await c.http
      .post('/api/orders')
      .send({ type: 'dine_in', table_code: await tableCode(1), payment_method: 'cash', items: [{ item_id: cro.id, qty: 1, price: 1 }] })
      .expect(201);
    expect(res.body.total).toBe(cro.price);
  });

  it('зал: без кода стола или с неизвестным кодом — ошибка', async () => {
    const cro = await item('Круассан классический');
    const base = { type: 'dine_in', payment_method: 'cash', items: [{ item_id: cro.id, qty: 1 }] };
    await c.http.post('/api/orders').send(base).expect(400);
    await c.http.post('/api/orders').send({ ...base, table_code: 'nope' }).expect(400);
  });

  it('зал без QR: заказ по номеру стола, несуществующий стол — ошибка', async () => {
    const cro = await item('Круассан классический');
    const base = { type: 'dine_in', payment_method: 'cash', items: [{ item_id: cro.id, qty: 1 }] };
    const ok = await c.http.post('/api/orders').send({ ...base, table_number: 2 }).expect(201);
    expect(ok.body.whatsapp.text).toContain('Стол 2');
    await c.http.post('/api/orders').send({ ...base, table_number: 999 }).expect(400);
  });

  it('доставка: нужен адрес и телефон, минимальная сумма, стоимость доставки', async () => {
    const cro = await item('Круассан классический');
    const tiramisu = await item('Тирамису');
    const addr = { street: 'Айтеке би', house: '12', apt: '5', landmark: 'у аптеки' };
    const ok = { type: 'delivery', phone: '+7 701 123 45 67', address: addr, payment_method: 'kaspi' };

    // мало: 1100 < минимум 2000
    const low = await c.http.post('/api/orders').send({ ...ok, items: [{ item_id: cro.id, qty: 1 }] }).expect(400);
    expect(low.body.code).toBe('min_order');
    // без адреса
    await c.http.post('/api/orders').send({ ...ok, address: undefined, items: [{ item_id: tiramisu.id, qty: 1 }] }).expect(400);
    // без телефона
    await c.http.post('/api/orders').send({ ...ok, phone: '', items: [{ item_id: tiramisu.id, qty: 1 }] }).expect(400);
    // нормальный заказ: 2400 → доставка 700
    const r = await c.http.post('/api/orders').send({ ...ok, items: [{ item_id: tiramisu.id, qty: 1 }] }).expect(201);
    expect(r.body.delivery_fee).toBe(700);
    expect(r.body.total).toBe(tiramisu.price + 700);
    expect(r.body.whatsapp.text).toContain('Айтеке би');
    // бесплатная доставка от 8000
    const big = await c.http.post('/api/orders').send({ ...ok, items: [{ item_id: tiramisu.id, qty: 4 }] }).expect(201);
    expect(big.body.delivery_fee).toBe(0);
  });

  it('обязательный модификатор и чужой модификатор отклоняются', async () => {
    const cap = await item('Капучино');
    const lat = await item('Американо');
    const base = { type: 'pickup', phone: '87011234567', payment_method: 'cash' };
    const noSize = await c.http.post('/api/orders').send({ ...base, items: [{ item_id: cap.id, qty: 1 }] }).expect(400);
    expect(noSize.body.code).toBe('modifier_required');
    const foreign = (await c.db.query(`SELECT m.id FROM modifiers m JOIN modifier_groups g ON g.id=m.group_id WHERE g.item_id=$1 LIMIT 1`, [lat.id])).rows[0].id;
    const sizeId = (await c.db.query(`SELECT m.id FROM modifiers m JOIN modifier_groups g ON g.id=m.group_id WHERE g.item_id=$1 AND g.name_ru='Размер' LIMIT 1`, [cap.id])).rows[0].id;
    await c.http.post('/api/orders').send({ ...base, items: [{ item_id: cap.id, qty: 1, modifier_ids: [sizeId, foreign] }] }).expect(400);
    await c.http.post('/api/orders').send({ ...base, items: [{ item_id: cap.id, qty: 1, modifier_ids: [sizeId] }] }).expect(201);
  });

  it('позиция «нет в наличии» не заказывается', async () => {
    const eclair = await item('Эклер ванильный');
    await c.http.patch(`/api/admin/items/${eclair.id}/availability`).set(auth(c.adminToken)).send({ available: false }).expect(200);
    const r = await c.http
      .post('/api/orders')
      .send({ type: 'pickup', phone: '87011234567', payment_method: 'cash', items: [{ item_id: eclair.id, qty: 1 }] })
      .expect(409);
    expect(r.body.code).toBe('item_unavailable');
    await c.http.patch(`/api/admin/items/${eclair.id}/availability`).set(auth(c.adminToken)).send({ available: true }).expect(200);
  });

  it('isOpenNow: обычный и ночной график', () => {
    const at = (iso: string) => new Date(iso); // Asia/Qyzylorda = UTC+5
    const day = { enabled: true, open: '08:00', close: '23:00', tz: 'Asia/Qyzylorda' };
    expect(isOpenNow(day, at('2026-10-21T05:00:00Z'))).toBe(true); // 10:00
    expect(isOpenNow(day, at('2026-10-21T02:00:00Z'))).toBe(false); // 07:00
    const night = { ...day, open: '18:00', close: '02:00' };
    expect(isOpenNow(night, at('2026-10-21T20:00:00Z'))).toBe(true); // 01:00
    expect(isOpenNow(night, at('2026-10-21T10:00:00Z'))).toBe(false); // 15:00
  });

  it('вне часов работы заказ блокируется', async () => {
    // окно работы, которое заведомо не включает «сейчас»: берём час, отстоящий на 12 часов
    const hh = (new Date().getUTCHours() + 5 + 12) % 24;
    const open = `${String(hh).padStart(2, '0')}:00`;
    const close = `${String(hh).padStart(2, '0')}:30`;
    await c.db.query(`UPDATE settings SET value = $1::jsonb WHERE key='hours'`, [JSON.stringify({ enabled: true, open, close, tz: 'Asia/Qyzylorda' })]);
    const cro = await item('Круассан классический');
    const r = await c.http.post('/api/orders').send({ type: 'pickup', phone: '87011234567', payment_method: 'cash', items: [{ item_id: cro.id, qty: 1 }] }).expect(409);
    expect(r.body.code).toBe('closed');
    await c.db.query(`UPDATE settings SET value = '{"enabled":false}'::jsonb WHERE key='hours'`);
  });
});

describe('admin: заказы и зал', () => {
  it('требует вход; сотрудник видит заказы, меняет статус; зал показывает занятый стол', async () => {
    await c.http.get('/api/admin/orders').expect(401);
    const list = await c.http.get('/api/admin/orders?status=active').set(auth(c.staffToken)).expect(200);
    expect(list.body.length).toBeGreaterThan(0);
    const dine = list.body.find((o: any) => o.type === 'dine_in');
    await c.http.patch(`/api/admin/orders/${dine.id}/status`).set(auth(c.staffToken)).send({ status: 'preparing' }).expect(200);
    await c.http.patch(`/api/admin/orders/${dine.id}/status`).set(auth(c.staffToken)).send({ status: 'bogus' }).expect(400);
    const hall = await c.http.get('/api/admin/hall').set(auth(c.staffToken)).expect(200);
    const t = hall.body.tables.find((x: any) => x.number === dine.table_number);
    expect(t.busy).toBe(true);
    expect(hall.body.tables.some((x: any) => !x.busy)).toBe(true);
    expect(hall.body.service).toEqual({ enabled: true, percent: 10 });
  });

  it('сотрудник не может редактировать меню и смотреть отчёты', async () => {
    await c.http.get('/api/admin/menu').set(auth(c.staffToken)).expect(403);
    await c.http.get('/api/admin/reports').set(auth(c.staffToken)).expect(403);
    await c.http.get('/api/admin/settings').set(auth(c.staffToken)).expect(403);
  });
});

describe('авторизация', () => {
  it('неверный пароль → 401, верный → токен', async () => {
    await c.http.post('/api/auth/login').send({ username: 'admin', password: 'wrong' }).expect(401);
    await c.http.post('/api/auth/login').send({ username: 'ghost', password: 'wrong' }).expect(401);
    const ok = await c.http.post('/api/auth/login').send({ username: 'admin', password: 'password123' }).expect(200);
    expect(ok.body.user.role).toBe('admin');
    await c.http.get('/api/auth/me').set(auth(ok.body.token)).expect(200);
    await c.http.get('/api/auth/me').set(auth('garbage')).expect(401);
  });
});

describe('столы и QR', () => {
  it('создаёт стол, выдаёт ссылку и PNG/SVG QR', async () => {
    const t = await c.http.post('/api/admin/tables').set(auth(c.adminToken)).send({ number: 42 }).expect(201);
    expect(t.body.link).toContain(`?t=${t.body.code}`);
    await c.http.post('/api/admin/tables').set(auth(c.adminToken)).send({ number: 42 }).expect(409);
    const png = await c.http.get(`/api/admin/tables/${t.body.id}/qr`).set(auth(c.adminToken)).expect(200);
    expect(png.headers['content-type']).toContain('image/png');
    expect(Buffer.from(png.body).subarray(1, 4).toString()).toBe('PNG');
    const svg = await c.http
      .get(`/api/admin/tables/${t.body.id}/qr?format=svg`)
      .set(auth(c.adminToken))
      .buffer(true)
      .parse((res, cb) => {
        let d = '';
        res.on('data', (chunk) => (d += chunk));
        res.on('end', () => cb(null, d));
      })
      .expect(200);
    expect(svg.headers['content-type']).toContain('image/svg+xml');
    expect(String(svg.body)).toContain('<svg');
    const pub = await c.http.get(`/api/tables/${t.body.code}`).expect(200);
    expect(pub.body.number).toBe(42);
    await c.http.get('/api/tables/unknown').expect(404);
  });
});

describe('оплата', () => {
  it('онлайн: ссылка на оплату, подтверждение mock и вебхук с подписью', async () => {
    const cro = await item('Круассан классический');
    const o = await c.http
      .post('/api/orders')
      .send({ type: 'pickup', phone: '87011234567', payment_method: 'online', items: [{ item_id: cro.id, qty: 2 }] })
      .expect(201);
    expect(o.body.payment_status).toBe('pending');
    expect(o.body.payment_url).toContain('/pay/mock/');
    const ext = (await c.db.query('SELECT external_id FROM payments ORDER BY id DESC LIMIT 1')).rows[0].external_id as string;

    // вебхук без подписи / с неверной подписью отклоняется
    const body = JSON.stringify({ external_id: ext, status: 'paid' });
    await c.http.post('/api/payments/webhook').set('Content-Type', 'text/plain').send(body).expect(401);
    await c.http.post('/api/payments/webhook').set('Content-Type', 'text/plain').set('x-signature', 'bad').send(body).expect(401);
    await c.http.post('/api/payments/webhook').set('Content-Type', 'text/plain').set('x-signature', signWebhook(body)).send(body).expect(200);
    expect((await c.http.get(`/api/orders/${o.body.public_id}`)).body.payment_status).toBe('paid');
  });

  it('демо-подтверждение работает только для mock', async () => {
    const cro = await item('Круассан классический');
    await c.http.post('/api/orders').send({ type: 'pickup', phone: '87011234567', payment_method: 'online', items: [{ item_id: cro.id, qty: 1 }] }).expect(201);
    const ext = (await c.db.query('SELECT external_id FROM payments ORDER BY id DESC LIMIT 1')).rows[0].external_id as string;
    await c.http.post(`/api/payments/mock/${ext}/confirm`).expect(200);
    await c.http.post('/api/payments/mock/real_123/confirm').expect(400);
  });

  it('отключённый способ оплаты отклоняется', async () => {
    await c.http.put('/api/admin/settings').set(auth(c.adminToken)).send({ payments: { cash: true, card_terminal: true, kaspi: true, online: false } }).expect(200);
    const cro = await item('Круассан классический');
    const r = await c.http.post('/api/orders').send({ type: 'pickup', phone: '87011234567', payment_method: 'online', items: [{ item_id: cro.id, qty: 1 }] }).expect(400);
    expect(r.body.code).toBe('payment_disabled');
    await c.http.put('/api/admin/settings').set(auth(c.adminToken)).send({ payments: { cash: true, card_terminal: true, kaspi: true, online: true } }).expect(200);
  });
});

describe('смены, касса, отчёты', () => {
  it('смена: открыть → продажи → внесение/изъятие → закрыть с расхождением', async () => {
    await c.http.post('/api/admin/shifts/close').set(auth(c.staffToken)).send({ closing_cash: 0 }).expect(409);
    await c.http.post('/api/admin/shifts/open').set(auth(c.staffToken)).send({ opening_cash: 5000 }).expect(201);
    await c.http.post('/api/admin/shifts/open').set(auth(c.staffToken)).send({ opening_cash: 1 }).expect(409);

    const cro = await item('Круассан классический');
    const o = await c.http.post('/api/orders').send({ type: 'pickup', phone: '87011234567', payment_method: 'cash', items: [{ item_id: cro.id, qty: 2 }] }).expect(201);
    const id = (await c.db.query('SELECT id FROM orders WHERE public_id=$1', [o.body.public_id])).rows[0].id;
    await c.http.patch(`/api/admin/orders/${id}/payment`).set(auth(c.staffToken)).send({ payment_status: 'paid' }).expect(200);
    await c.http.post('/api/admin/shifts/cash').set(auth(c.staffToken)).send({ kind: 'out', amount: 1000, note: 'молоко' }).expect(201);
    const cur = await c.http.get('/api/admin/shifts/current').set(auth(c.staffToken)).expect(200);
    expect(cur.body.expected_cash).toBe(5000 + cro.price * 2 - 1000);
    const closed = await c.http.post('/api/admin/shifts/close').set(auth(c.staffToken)).send({ closing_cash: 5000 + cro.price * 2 - 1000 - 200 }).expect(200);
    expect(closed.body.difference).toBe(-200);
    expect((await c.http.get('/api/admin/shifts/current').set(auth(c.staffToken))).body).toBeNull();
  });

  it('заказ, пришедший при закрытой смене, попадает в следующую смену и виден в её списке', async () => {
    const cro = await item('Круассан классический');
    const o = await c.http.post('/api/orders').send({ type: 'pickup', phone: '87011234567', payment_method: 'cash', items: [{ item_id: cro.id, qty: 1 }] }).expect(201);
    const opened = await c.http.post('/api/admin/shifts/open').set(auth(c.staffToken)).send({ opening_cash: 0 }).expect(201);
    const nums = opened.body.orders.map((x: { number: number }) => x.number);
    expect(nums).toContain(o.body.number);
    expect(opened.body.unpaid_sum).toBeGreaterThanOrEqual(cro.price);
    await c.http.post('/api/admin/shifts/close').set(auth(c.staffToken)).send({ closing_cash: 0 }).expect(200);
  });

  it('стол: выданный заказ остаётся на столе, закрытие стола с процентом записывает оплату в смену', async () => {
    await c.http.post('/api/admin/shifts/open').set(auth(c.staffToken)).send({ opening_cash: 0 }).expect(201);
    const cro = await item('Круассан классический');
    const code = await tableCode(5);
    const tableId = (await c.db.query('SELECT id FROM tables WHERE number = 5')).rows[0].id;
    // на столе могли остаться заказы из прошлых тестов — сначала закрываем его
    await c.http.post(`/api/admin/hall/${tableId}/close`).set(auth(c.staffToken)).send({ payment_method: 'cash', service: false, percent: 0 });
    const o1 = await c.http.post('/api/orders').send({ type: 'dine_in', table_code: code, payment_method: 'cash', items: [{ item_id: cro.id, qty: 2 }] }).expect(201);
    const o2 = await c.http.post('/api/orders').send({ type: 'dine_in', table_code: code, payment_method: 'cash', items: [{ item_id: cro.id, qty: 1 }] }).expect(201);
    const id1 = (await c.db.query('SELECT id FROM orders WHERE public_id=$1', [o1.body.public_id])).rows[0].id;
    await c.http.patch(`/api/admin/orders/${id1}/status`).set(auth(c.staffToken)).send({ status: 'done' }).expect(200);

    // до расчёта способ оплаты не выдумываем
    expect((await c.db.query('SELECT payment_method FROM orders WHERE id=$1', [id1])).rows[0].payment_method).toBeNull();
    let hall = await c.http.get('/api/admin/hall').set(auth(c.staffToken)).expect(200);
    let t = hall.body.tables.find((x: any) => x.number === 5);
    expect(t.busy).toBe(true);
    expect(t.orders.length).toBe(2);
    expect(t.total).toBe(cro.price * 3);

    const r = await c.http.post(`/api/admin/hall/${tableId}/close`).set(auth(c.staffToken)).send({ payment_method: 'halyk', service: true, percent: 10 }).expect(200);
    const fee = Math.round((cro.price * 2 * 10) / 100) + Math.round((cro.price * 10) / 100);
    expect(r.body.service).toBe(fee);
    expect(r.body.total).toBe(cro.price * 3 + fee);

    expect((await c.db.query('SELECT payment_method FROM orders WHERE id=$1', [id1])).rows[0].payment_method).toBe('halyk');
    hall = await c.http.get('/api/admin/hall').set(auth(c.staffToken)).expect(200);
    t = hall.body.tables.find((x: any) => x.number === 5);
    expect(t.busy).toBe(false);
    await c.http.post(`/api/admin/hall/${tableId}/close`).set(auth(c.staffToken)).send({ payment_method: 'cash', service: false, percent: 0 }).expect(409);

    const cur = await c.http.get('/api/admin/shifts/current').set(auth(c.staffToken)).expect(200);
    const halyk = cur.body.sales.find((x: any) => x.payment_method === 'halyk');
    expect(halyk.sum).toBe(cro.price * 3 + fee);
    expect(o2.body.number).toBeGreaterThan(0);
    await c.http.post('/api/admin/shifts/close').set(auth(c.staffToken)).send({ closing_cash: 0 }).expect(200);
  });

  it('стол, открытый до закрытия смены, при расчёте попадает в новую смену; выручка — только оплаченное', async () => {
    const cro = await item('Круассан классический');
    const code = await tableCode(6);
    const tableId = (await c.db.query('SELECT id FROM tables WHERE number = 6')).rows[0].id;
    await c.http.post('/api/admin/shifts/open').set(auth(c.staffToken)).send({ opening_cash: 0 }).expect(201);
    await c.http.post('/api/orders').send({ type: 'dine_in', table_code: code, payment_method: 'cash', items: [{ item_id: cro.id, qty: 1 }] }).expect(201);
    let cur = await c.http.get('/api/admin/shifts/current').set(auth(c.staffToken)).expect(200);
    expect(cur.body.total_sales).toBe(0); // гость ещё не заплатил
    expect(cur.body.unpaid_sum).toBe(cro.price);
    expect(cur.body.open_tables).toBe(1);
    await c.http.post('/api/admin/shifts/close').set(auth(c.staffToken)).send({ closing_cash: 0 }).expect(200);

    const second = await c.http.post('/api/admin/shifts/open').set(auth(c.staffToken)).send({ opening_cash: 0 }).expect(201);
    await c.http.post(`/api/admin/hall/${tableId}/close`).set(auth(c.staffToken)).send({ payment_method: 'cash', service: false, percent: 0 }).expect(200);
    cur = await c.http.get('/api/admin/shifts/current').set(auth(c.staffToken)).expect(200);
    expect(cur.body.shift.id).toBe(second.body.shift.id);
    expect(cur.body.total_sales).toBe(cro.price);
    expect(cur.body.expected_cash).toBe(cro.price);
    await c.http.post('/api/admin/shifts/close').set(auth(c.staffToken)).send({ closing_cash: cro.price }).expect(200);
  });

  it('отчёт считает выручку без отменённых и отдаёт CSV', async () => {
    const before = await c.http.get('/api/admin/reports').set(auth(c.adminToken)).expect(200);
    expect(before.body.orders).toBeGreaterThan(0);
    expect(before.body.top_items.length).toBeGreaterThan(0);
    expect(before.body.by_type.length).toBeGreaterThan(0);

    const cro = await item('Круассан классический');
    const o = await c.http.post('/api/orders').send({ type: 'pickup', phone: '87011234567', payment_method: 'cash', items: [{ item_id: cro.id, qty: 3 }] }).expect(201);
    const id = (await c.db.query('SELECT id FROM orders WHERE public_id=$1', [o.body.public_id])).rows[0].id;
    const mid = await c.http.get('/api/admin/reports').set(auth(c.adminToken));
    expect(mid.body.revenue).toBe(before.body.revenue + cro.price * 3);
    await c.http.patch(`/api/admin/orders/${id}/status`).set(auth(c.adminToken)).send({ status: 'cancelled' }).expect(200);
    const after = await c.http.get('/api/admin/reports').set(auth(c.adminToken));
    expect(after.body.revenue).toBe(before.body.revenue);

    const csv = await c.http.get('/api/admin/reports/export.csv').set(auth(c.adminToken)).expect(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.text).toContain('payment_method');
  });
});

describe('админка меню и настройки', () => {
  it('создаёт позицию с модификаторами и обновляет настройки с валидацией', async () => {
    const cat = (await c.db.query('SELECT id FROM categories LIMIT 1')).rows[0].id;
    const created = await c.http
      .post('/api/admin/items')
      .set(auth(c.adminToken))
      .send({
        category_id: cat,
        name_ru: 'Тест-латте',
        price: 999,
        groups: [{ name_ru: 'Сироп', modifiers: [{ name_ru: 'Мята', price_delta: 100 }] }],
      })
      .expect(201);
    const menu = await c.http.get('/api/menu');
    const found = menu.body.categories.flatMap((x: any) => x.items).find((i: any) => i.id === created.body.id);
    expect(found.groups[0].modifiers[0].price_delta).toBe(100);
    await c.http.put('/api/admin/settings').set(auth(c.adminToken)).send({ whatsapp_phone: 'abc' }).expect(400);
    const s = await c.http.put('/api/admin/settings').set(auth(c.adminToken)).send({ whatsapp_phone: '77011234567', delivery: { enabled: true, fee: 500, free_from: 0, min_order: 0 } }).expect(200);
    expect(s.body.whatsapp_phone).toBe('77011234567');
    const o = await c.http.post('/api/orders').send({ type: 'pickup', phone: '87011234567', payment_method: 'cash', items: [{ item_id: created.body.id, qty: 1 }] }).expect(201);
    expect(o.body.whatsapp.url).toContain('wa.me/77011234567');
  });
});

describe('лайки и комментарии', () => {
  const cid = 'device-test-0001';
  const firstItem = async () => {
    const m = await c.http.get('/api/menu').expect(200);
    return m.body.categories.flatMap((x: any) => x.items)[0];
  };

  it('лайк один на устройство, счётчик общий, снять лайк можно', async () => {
    const item = await firstItem();
    const a = await c.http.post(`/api/items/${item.id}/like`).send({ client_id: cid, liked: true }).expect(200);
    const b = await c.http.post(`/api/items/${item.id}/like`).send({ client_id: cid, liked: true }).expect(200);
    expect(b.body.likes).toBe(a.body.likes);
    await c.http.post(`/api/items/${item.id}/like`).send({ client_id: 'device-test-0002', liked: true }).expect(200);
    const mine = await c.http.get(`/api/likes/mine?client_id=${cid}`).expect(200);
    expect(mine.body.item_ids).toContain(item.id);
    const menu = await firstItem();
    expect(menu.like_count).toBe(2);
    const off = await c.http.post(`/api/items/${item.id}/like`).send({ client_id: cid, liked: false }).expect(200);
    expect(off.body.likes).toBe(1);
  });

  it('комментарии: добавление, список, лимит, удаление только админом', async () => {
    const item = await firstItem();
    await c.http.post(`/api/items/${item.id}/comments`).send({ client_id: cid, body: '   ' }).expect(400);
    const ok = await c.http.post(`/api/items/${item.id}/comments`).send({ client_id: cid, author: 'Айгерим', body: 'Очень вкусно' }).expect(201);
    const list = await c.http.get(`/api/items/${item.id}/comments`).expect(200);
    expect(list.body.comments[0]).toMatchObject({ author: 'Айгерим', body: 'Очень вкусно' });
    for (let i = 0; i < 4; i++) await c.http.post(`/api/items/${item.id}/comments`).send({ client_id: cid, body: `ещё ${i}` }).expect(201);
    await c.http.post(`/api/items/${item.id}/comments`).send({ client_id: cid, body: 'лишний' }).expect(429);
    await c.http.get('/api/admin/comments').expect(401);
    const adm = await c.http.get('/api/admin/comments').set('Authorization', `Bearer ${c.adminToken}`).expect(200);
    expect(adm.body.comments.length).toBe(5);
    await c.http.delete(`/api/admin/comments/${ok.body.id}`).expect(401);
    await c.http.delete(`/api/admin/comments/${ok.body.id}`).set('Authorization', `Bearer ${c.adminToken}`).expect(204);
  });
});
