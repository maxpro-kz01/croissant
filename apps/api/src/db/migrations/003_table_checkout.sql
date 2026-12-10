-- Расчёт стола в зале: процент за обслуживание, время оплаты и оплата через Halyk (Народный банк).
ALTER TABLE orders ADD COLUMN IF NOT EXISTS service_fee INT NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ;
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_payment_method_check;
ALTER TABLE orders ADD CONSTRAINT orders_payment_method_check
  CHECK (payment_method IN ('cash','card_terminal','kaspi','online','halyk'));
