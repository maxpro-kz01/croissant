import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ApiError, api } from '../api';
import { Pairings } from '../components/Pairings';
import { Sheet } from '../components/Sheet';
import { Stepper } from '../components/Stepper';
import { useT } from '../hooks';
import { money } from '../i18n';
import { cartSubtotal, useApp } from '../store';
import { DRINK_CATEGORIES, pairDrinks } from '../quickAdd';
import type { Category, MenuItem, PlacedOrder, PublicSettings } from '../types';

const WAITER_ERR: Record<string, string> = {
  network: 'err.network',
  closed: 'err.closed',
  item_unavailable: 'err.item_unavailable',
  table_unknown: 'err.table_unknown',
  table_required: 'err.table_required',
};

export function deliveryFee(subtotal: number, s: PublicSettings['delivery']) {
  return s.free_from > 0 && subtotal >= s.free_from ? 0 : s.fee;
}

export function CartSheet({ open, onClose, settings, categories, onOpenItem }: { open: boolean; onClose: () => void; settings: PublicSettings | null; categories: Category[]; onOpenItem: (i: MenuItem) => void }) {
  const t = useT();
  const navigate = useNavigate();
  const { cart, lang, mode, tableCode, tableNumber, setTableNumber, changeQty, clearCart } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // «Покажите официанту»: заказ сразу уходит в админку, гостю открывается счёт.
  const sendToWaiter = async () => {
    if (!tableCode && !tableNumber) {
      setError(t('err.table_required'));
      return;
    }
    setError('');
    setBusy(true);
    try {
      const order = await api.post<PlacedOrder>('/api/orders', {
        type: 'dine_in',
        table_code: tableCode ?? undefined,
        table_number: !tableCode ? tableNumber ?? undefined : undefined,
        payment_method: 'cash',
        lang,
        items: cart.map((l) => ({ item_id: l.item_id, qty: l.qty, modifier_ids: l.modifier_ids, comment: l.comment })),
      });
      clearCart();
      onClose();
      navigate(`/order/${order.public_id}`, { replace: true });
    } catch (err) {
      const code = err instanceof ApiError ? err.code ?? '' : '';
      setError(t(WAITER_ERR[code] ?? 'err.generic'));
    } finally {
      setBusy(false);
    }
  };
  // Есть блюда: предлагаем напитки из бара. Набор остаётся на месте, добавленные помечаются галочкой.
  const drinkIds = useMemo(
    () => new Set(categories.filter((c) => DRINK_CATEGORIES.has(c.name_ru)).flatMap((c) => c.items.map((i) => i.id))),
    [categories],
  );
  const suggest = useMemo(() => {
    // Подбор по последнему БЛЮДУ (не напитку), чтобы набор не менялся после добавления напитка.
    const food = cart.filter((l) => !drinkIds.has(l.item_id));
    if (food.length === 0) return [];
    const last = categories.flatMap((c) => c.items).find((i) => i.id === food[food.length - 1].item_id);
    return last ? pairDrinks(last, categories) : [];
  }, [cart, categories, drinkIds]);
  const subtotal = cartSubtotal(cart);
  const fee = mode === 'delivery' && settings ? deliveryFee(subtotal, settings.delivery) : 0;
  const minOrder = mode === 'delivery' && settings ? settings.delivery.min_order : 0;
  const tooLow = mode === 'delivery' && subtotal < minOrder;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('cart.title')}
      footer={
        cart.length > 0 && (
          <>
            {tooLow && <p className="notice notice--err" style={{ margin: '0 0 10px' }}>{t('checkout.min_order', { sum: money(minOrder) })}</p>}
            {mode === 'dine_in' ? (
              <>
                {!tableCode && (
                  <label className="field waiter-table">
                    <span>{t('table.pick')}</span>
                    <input
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={3}
                      value={tableNumber ?? ''}
                      onChange={(e) => setTableNumber(e.target.value.replace(/\D/g, '') ? Number(e.target.value.replace(/\D/g, '')) : null)}
                    />
                  </label>
                )}
                {error && <p className="notice notice--err" role="alert" style={{ margin: '0 0 10px' }}>{error}</p>}
                <button type="button" className="btn btn--berry btn--block waiter-btn" disabled={busy} onClick={sendToWaiter}>
                  <strong>{busy ? t('cart.waiter_sending') : t('cart.show_waiter')}</strong>
                  <span>
                    {tableNumber ? `${t('table.n', { n: tableNumber })} · ` : ''}
                    {money(subtotal)}
                  </span>
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn btn--berry btn--block"
                disabled={tooLow}
                onClick={() => {
                  onClose();
                  navigate('/checkout', { replace: true });
                }}
              >
                {t('checkout.title')} · {money(subtotal + fee)}
              </button>
            )}
          </>
        )
      }
    >
      {cart.length === 0 ? (
        <p className="empty">{t('cart.empty')}</p>
      ) : (
        <>
          {cart.map((l) => {
            const mods = (lang === 'kk' ? l.modifier_names_kk : l.modifier_names_ru).join(', ');
            return (
              <div className="line" key={l.key}>
                <div>
                  <div className="line__name">{lang === 'kk' ? l.name_kk : l.name_ru}</div>
                </div>
                <div className="line__sum">{money(l.unit_price * l.qty)}</div>
                <div className="line__mods">{[mods, l.comment].filter(Boolean).join(' · ')}</div>
                <Stepper value={l.qty} onChange={(n) => changeQty(l.key, n - l.qty)} label={l.name_ru} />
              </div>
            );
          })}
          <Pairings
            title={t('cart.add_drink')}
            drinks={suggest}
            onOpen={(d) => {
              onClose();
              onOpenItem(d);
            }}
          />
          <div className="totals">
            <div>
              <span>{t('sum.items')}</span>
              <span>{money(subtotal)}</span>
            </div>
            {mode === 'delivery' && (
              <div>
                <span>{t('sum.delivery')}</span>
                <span>{fee === 0 ? t('sum.free') : money(fee)}</span>
              </div>
            )}
            <div className="grand">
              <span>{t('sum.total')}</span>
              <span>{money(subtotal + fee)}</span>
            </div>
            {mode === 'delivery' && settings && settings.delivery.free_from > 0 && fee > 0 && (
              <p className="hint">{t('checkout.free_from', { sum: money(settings.delivery.free_from) })}</p>
            )}
          </div>
          <button type="button" className="btn btn--ghost btn--sm" style={{ marginTop: 14 }} onClick={clearCart}>
            {t('cart.clear')}
          </button>
        </>
      )}
    </Sheet>
  );
}
