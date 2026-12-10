import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { money } from '../i18n';
import type { AdminOrder } from '../types';
import { errMsg, fmtTime, useLoad, useStream } from './useStream';

interface HallTable {
  id: number;
  number: number;
  label: string;
  busy: boolean;
  total: number;
  orders: AdminOrder[];
}
interface Hall {
  service: { enabled: boolean; percent: number };
  tables: HallTable[];
}

const ST_RU = { new: 'новый', preparing: 'готовится', ready: 'готов', done: 'выдан', cancelled: 'отмена' } as const;
const PAY_OPTIONS = [
  { id: 'kaspi', label: 'Kaspi' },
  { id: 'halyk', label: 'Halyk (Народный)' },
  { id: 'cash', label: 'Наличные' },
] as const;
type PayId = (typeof PAY_OPTIONS)[number]['id'];

/** Зал: какие столы заняты, что на них заказали, и расчёт стола. Только для сотрудников. */
export function HallPage() {
  const { data, reload, error } = useLoad<Hall>('/api/admin/hall');
  const live = useStream(useCallback(() => void reload(), [reload]));
  const [openId, setOpenId] = useState<number | null>(null);
  const [paid, setPaid] = useState<{ table: number; total: number; method: string } | null>(null);
  useEffect(() => {
    const id = setInterval(() => void reload(), 30_000);
    return () => clearInterval(id);
  }, [reload]);

  // Защита: если сервер вернул старый формат (просто список столов), всё равно показываем столы.
  const tables: HallTable[] = Array.isArray(data) ? (data as HallTable[]) : (data?.tables ?? []);
  const service = (!Array.isArray(data) && data?.service) || { enabled: false, percent: 10 };
  const busy = tables.filter((t) => t.busy).length;
  const current = tables.find((t) => t.id === openId && t.busy) ?? null;

  return (
    <>
      <div className="toolbar">
        <h1 style={{ margin: 0 }}>Зал</h1>
        <span className="live" data-on={live} />
        <span className="hint">
          Заняты столы: {busy} из {tables.length}. Нажмите на занятый стол, чтобы рассчитать гостей.
        </span>
      </div>
      {error && <p className="err">{error}</p>}
      {paid && (
        <p className="ok-note">
          Стол {paid.table} закрыт: {money(paid.total)}, {paid.method}. Оплата записана в смену.
        </p>
      )}
      {data && tables.length === 0 && !error && <p className="hint">Столов пока нет. Добавьте их в разделе «Столы и QR».</p>}
      <div className="hall">
        {tables.map((t) => (
          <button
            type="button"
            key={t.id}
            className={`tbl ${t.busy ? 'tbl--busy' : ''}`}
            disabled={!t.busy}
            onClick={() => {
              setPaid(null);
              setOpenId(t.id);
            }}
          >
            <div className="tbl__n">{t.number}</div>
            {t.label && <span className="hint">{t.label}</span>}
            {t.busy ? (
              <>
                <b>{money(t.total)}</b>
                <ul>
                  {t.orders.map((o) => (
                    <li key={o.id}>
                      <div className="tbl__ord">
                        №{o.number} · {ST_RU[o.status]} · {fmtTime(o.created_at)}
                      </div>
                      <ul className="tbl__items">
                        {o.items.map((i) => (
                          <li key={i.id}>
                            <span>
                              {i.qty}× {i.name}
                              {(i.modifiers.length > 0 || i.comment) && (
                                <small> ({[...i.modifiers.map((m) => m.name), i.comment].filter(Boolean).join(', ')})</small>
                              )}
                            </span>
                            <span>{money(i.unit_price * i.qty)}</span>
                          </li>
                        ))}
                      </ul>
                      {o.comment && <div className="tbl__note">💬 {o.comment}</div>}
                    </li>
                  ))}
                </ul>
                <span className="tbl__pay">Рассчитать →</span>
              </>
            ) : (
              <span className="hint">Свободен</span>
            )}
          </button>
        ))}
      </div>

      {current && (
        <TableBill
          key={current.id}
          table={current}
          service={service}
          onClose={() => setOpenId(null)}
          onPaid={(total, method) => {
            setOpenId(null);
            setPaid({ table: current.number, total, method });
            void reload();
          }}
        />
      )}
    </>
  );
}

/** Счёт стола: всё, что заказали, процент за обслуживание и закрытие стола с выбором оплаты. */
function TableBill({
  table,
  service,
  onClose,
  onPaid,
}: {
  table: HallTable;
  service: Hall['service'];
  onClose: () => void;
  onPaid: (total: number, method: string) => void;
}) {
  // Строка «Обслуживание» есть в счёте, только если процент включён в настройках.
  const [withService, setWithService] = useState(service.enabled);
  const [percent, setPercent] = useState(String(service.percent));
  const [paying, setPaying] = useState(false);
  const [method, setMethod] = useState<PayId | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const pct = Math.min(50, Math.max(0, Number(percent.replace(',', '.')) || 0));
  const subtotal = table.orders.reduce((s, o) => s + o.subtotal, 0);
  // Как на сервере: процент считается по каждому заказу и округляется до тенге.
  const fee = service.enabled && withService ? table.orders.reduce((s, o) => s + Math.round((o.subtotal * pct) / 100), 0) : 0;
  const total = subtotal + fee;
  const lines = table.orders.flatMap((o) => o.items.map((i) => ({ ...i, key: `${o.id}-${i.id}` })));
  const notReady = table.orders.filter((o) => o.status !== 'done').length;

  const pay = async () => {
    if (!method) return;
    setBusy(true);
    setError('');
    try {
      const r = await api.post<{ total: number }>(`/api/admin/hall/${table.id}/close`, { payment_method: method, service: service.enabled && withService, percent: pct });
      onPaid(r.total, PAY_OPTIONS.find((p) => p.id === method)!.label);
    } catch (e) {
      setError(errMsg(e));
      setBusy(false);
    }
  };

  return (
    <div className="billpop" role="dialog" aria-modal="true" aria-label={`Счёт стола ${table.number}`}>
      <div className="bill bill--admin">
        <div className="bill__head">
          <div className="bill__brand">Croissant</div>
          <div className="bill__title">Стол {table.number}</div>
          <div className="bill__sub">
            {table.label && <span>{table.label} · </span>}
            заказов: {table.orders.length}
          </div>
        </div>
        <ul className="bill__lines">
          {lines.map((i) => (
            <li key={i.key}>
              <div className="bill__row">
                <span>
                  {i.qty} × {i.name}
                </span>
                <span>{money(i.unit_price * i.qty)}</span>
              </div>
              {(i.modifiers.length > 0 || i.comment) && (
                <small>{[...i.modifiers.map((m) => m.name), i.comment].filter(Boolean).join(', ')}</small>
              )}
            </li>
          ))}
        </ul>
        <div className="bill__sum">
          <div className="bill__row">
            <span>Блюда и напитки</span>
            <span>{money(subtotal)}</span>
          </div>
          {service.enabled && (
          <div className="bill__row bill__service">
            <label className="bill__check">
              <input type="checkbox" checked={withService} onChange={(e) => setWithService(e.target.checked)} />
              Обслуживание
            </label>
            <span className="bill__pct">
              <input
                inputMode="decimal"
                value={percent}
                disabled={!withService}
                onChange={(e) => setPercent(e.target.value.replace(/[^\d.,]/g, '').slice(0, 4))}
                aria-label="Процент обслуживания"
              />
              %
            </span>
            <span>{money(fee)}</span>
          </div>
          )}
        </div>
        <div className="bill__total">
          <span>Итого к оплате</span>
          <span>{money(total)}</span>
        </div>
        {notReady > 0 && (
          <p className="bill__hint">
            Ещё не выдано заказов: {notReady}. Их можно рассчитать вместе со всеми, они тоже закроются.
          </p>
        )}
        {error && <p className="err">{error}</p>}

        {!paying ? (
          <div className="bill__actions bill__actions--2">
            <button className="btn btn--berry" onClick={() => setPaying(true)}>
              Закрыть стол
            </button>
            <button className="btn btn--ghost" onClick={onClose}>
              Назад
            </button>
          </div>
        ) : (
          <div className="paybox">
            <p className="paybox__q">Чем оплатил гость? {money(total)}</p>
            <div className="paybox__opts" role="radiogroup">
              {PAY_OPTIONS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={method === p.id}
                  className={`paybox__opt ${method === p.id ? 'is-on' : ''}`}
                  onClick={() => setMethod(p.id)}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="bill__actions bill__actions--2">
              <button className="btn btn--berry" disabled={!method || busy} onClick={pay}>
                {busy ? 'Записываем…' : 'ОК, оплачено'}
              </button>
              <button
                className="btn btn--ghost"
                disabled={busy}
                onClick={() => {
                  setPaying(false);
                  setMethod(null);
                }}
              >
                Отмена
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
