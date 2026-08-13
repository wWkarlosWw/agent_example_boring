const CURRENCY = process.env.NEXT_PUBLIC_CURRENCY || 'BOB';
const LOCALE = process.env.NEXT_PUBLIC_LOCALE || 'es-BO';

/** Formatea un monto en la moneda configurada (default BOB). */
export function formatMoney(amount: number): string {
  return new Intl.NumberFormat(LOCALE, {
    style: 'currency',
    currency: CURRENCY,
    minimumFractionDigits: 2,
  }).format(amount ?? 0);
}
