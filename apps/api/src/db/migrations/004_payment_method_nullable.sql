-- Способ оплаты заказа со стола неизвестен, пока стол не рассчитали: храним NULL, а не выдуманное «наличные».
ALTER TABLE orders ALTER COLUMN payment_method DROP NOT NULL;
UPDATE orders SET payment_method = NULL WHERE type = 'dine_in' AND payment_status <> 'paid';
