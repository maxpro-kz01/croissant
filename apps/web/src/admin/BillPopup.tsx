import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { money } from '../i18n';
import type { AdminOrder } from '../types';
import { errMsg, fmtDateTime, useStream } from './useStream';

function beep() {
  try {
    const ctx = new AudioContext();
    [0, 0.25].forEach((at) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.25, ctx.currentTime + at);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + at + 0.2);
      osc.start(ctx.currentTime + at);
      osc.stop(ctx.currentTime + at + 0.2);
    });
  } catch {
    /* звук недоступен */
  }
}

/**
 * Новый заказ со стола («Покажите официанту») сам открывается поверх любой страницы админки
 * отдельным окном в виде счёта на белом фоне. Несколько заказов подряд показываются по очереди.
 */
export function BillPopup() {
  const [queue, setQueue] = useState<AdminOrder[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const lastSeen = useRef<number | null>(null);

  // Заказы, пришедшие до открытия админки, окном не показываем: они уже на доске.
  useEffect(() => {
    api
      .get<{ maxId: number }>('/api/admin/pulse')
      .then((p) => {
        if (lastSeen.current == null) lastSeen.current = p.maxId;
      })
      .catch(() => {});
  }, []);

  useStream(
    useCallback(async (name: string, payload: unknown) => {
      if (name !== 'order.created') return;
      const maxId = (payload as { id?: number } | null)?.id ?? 0;
      const since = lastSeen.current;
      lastSeen.current = Math.max(since ?? 0, maxId);
      if (since == null) return;
      try {
        const list = await api.get<AdminOrder[]>('/api/admin/orders?status=active');
        const fresh = list.filter((o) => o.type === 'dine_in' && o.id > since).sort((a, b) => a.id - b.id);
        if (fresh.length === 0) return;
        beep();
        setQueue((q) => [...q, ...fresh.filter((o) => !q.some((x) => x.id === o.id))]);
      } catch {
        /* следующий опрос попробует снова */
      }
    }, []),
  );

  const order = queue[0];
  if (!order) return null;

  const next = () => {
    setError('');
    setQueue((q) => q.slice(1));
  };
  const accept = async () => {
    setBusy(true);
    setError('');
    try {
      await api.patch(`/api/admin/orders/${order.id}/status`, { status: 'preparing' });
      next();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="billpop" role="dialog" aria-modal="true" aria-label={`Счёт №${order.number}`}>
      <div className="bill bill--admin">
        <div className="bill__head">
          <div className="bill__brand">Croissant</div>
          <div className="bill__title">Счёт №{order.number}</div>
          <div className="bill__sub">
            {order.table_number != null && <b>Стол {order.table_number}</b>}
            <span> · {fmtDateTime(order.created_at)}</span>
          </div>
        </div>
        <ul className="bill__lines">
          {order.items.map((i) => (
            <li key={i.id}>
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
        {order.comment && <p className="bill__note">💬 {order.comment}</p>}
        <div className="bill__total">
          <span>Итого</span>
          <span>{money(order.total)}</span>
        </div>
        {error && <p className="err">{error}</p>}
        <div className="bill__actions">
          <button className="btn btn--berry" disabled={busy} onClick={accept}>
            Принять
          </button>
          <button className="btn btn--ghost" onClick={() => window.print()}>
            Печать
          </button>
          <button className="btn btn--ghost" onClick={next}>
            Закрыть
          </button>
        </div>
        {queue.length > 1 && <p className="bill__hint">Ещё новых заказов со столов: {queue.length - 1}</p>}
      </div>
    </div>
  );
}
