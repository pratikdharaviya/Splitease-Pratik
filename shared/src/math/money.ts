import type { CurrencyCode } from '../types/domain.js';

const CURRENCY_LOCALE: Record<CurrencyCode, string> = {
  INR: 'en-IN',
  USD: 'en-US',
  EUR: 'de-DE',
  GBP: 'en-GB',
};

const AMOUNT_PATTERN = /^\d+(?:\.\d{1,2})?$/;

/**
 * Parses a positive/non-negative decimal money string or number into integer minor units
 * (paise/cents) without floating-point rounding drift.
 * Returns null when the input is invalid or has more than 2 decimal places.
 */
export function parseMoneyToPaise(input: string | number): number | null {
  const raw = typeof input === 'number' ? input.toFixed(2) : input.trim();
  if (!AMOUNT_PATTERN.test(raw)) {
    return null;
  }

  const [wholePart = '0', fracPart = ''] = raw.split('.');
  const whole = Number(wholePart);
  const fraction = Number(fracPart.padEnd(2, '0'));

  if (!Number.isSafeInteger(whole) || !Number.isSafeInteger(fraction)) {
    return null;
  }

  const paise = whole * 100 + fraction;
  return Number.isSafeInteger(paise) ? paise : null;
}

export function paiseToDecimalString(paise: number): string {
  const abs = Math.abs(Math.round(paise));
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  return `${paise < 0 ? '-' : ''}${whole}.${frac}`;
}

export function formatMoney(paise: number, currency: CurrencyCode = 'INR'): string {
  const locale = CURRENCY_LOCALE[currency] ?? 'en-IN';
  const amount = Math.round(paise) / 100;

  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Object.is(amount, -0) ? 0 : amount);
}

export function formatSignedMoney(paise: number, currency: CurrencyCode = 'INR'): string {
  const rounded = Math.round(paise);
  if (rounded === 0) {
    return formatMoney(0, currency);
  }
  const sign = rounded > 0 ? '+' : '-';
  return `${sign}${formatMoney(Math.abs(rounded), currency)}`;
}
