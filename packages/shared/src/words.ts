import { dec, type DecimalInput } from './money';

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function below100(n: number): string {
  if (n < 20) return ONES[n] ?? '';
  const t = TENS[Math.floor(n / 10)] ?? '';
  const o = n % 10;
  return o ? `${t}-${ONES[o] ?? ''}` : t;
}
function below1000(n: number): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  return [h ? `${ONES[h] ?? ''} Hundred` : '', r ? below100(r) : ''].filter(Boolean).join(' ');
}

/**
 * Whole number in words using the South-Asian system (thousand, lakh, crore, arab, kharab).
 * 12,34,56,789 → "Twelve Crore Thirty-Four Lakh Fifty-Six Thousand Seven Hundred Eighty-Nine".
 */
export function integerInWordsSouthAsian(n: bigint): string {
  if (n === 0n) return 'Zero';
  const parts: string[] = [];
  const units: [bigint, string][] = [
    [100_000_000_000n, 'Kharab'],
    [1_000_000_000n, 'Arab'],
    [10_000_000n, 'Crore'],
    [100_000n, 'Lakh'],
    [1_000n, 'Thousand'],
  ];
  let rest = n;
  for (const [size, name] of units) {
    if (rest >= size) {
      const q = rest / size;
      rest %= size;
      // above kharab: recurse ("One Hundred Twenty Kharab")
      parts.push(`${q >= 1000n ? integerInWordsSouthAsian(q) : below1000(Number(q))} ${name}`);
    }
  }
  if (rest > 0n) parts.push(below1000(Number(rest)));
  return parts.join(' ');
}

/** Whole number in words using the international system (thousand, million, billion). */
export function integerInWordsInternational(n: bigint): string {
  if (n === 0n) return 'Zero';
  const names = ['', 'Thousand', 'Million', 'Billion', 'Trillion', 'Quadrillion'];
  const groups: string[] = [];
  let rest = n;
  let i = 0;
  while (rest > 0n) {
    const g = Number(rest % 1000n);
    if (g) groups.unshift(`${below1000(g)}${names[i] ? ` ${names[i] ?? ''}` : ''}`);
    rest /= 1000n;
    i++;
  }
  return groups.join(' ');
}

const CURRENCY: Record<
  string,
  { major: string; minor: string; system: 'south-asian' | 'international' }
> = {
  PKR: { major: 'Rupees', minor: 'Paisa', system: 'south-asian' },
  INR: { major: 'Rupees', minor: 'Paise', system: 'south-asian' },
  USD: { major: 'Dollars', minor: 'Cents', system: 'international' },
  AED: { major: 'Dirhams', minor: 'Fils', system: 'international' },
  EUR: { major: 'Euros', minor: 'Cents', system: 'international' },
  GBP: { major: 'Pounds', minor: 'Pence', system: 'international' },
};

/**
 * Amount in words for printed invoices, rounded half-up to 2 dp.
 * PKR: "Rupees One Lakh Sixty-Five Thousand Two Hundred and Fifty Paisa Only".
 */
export function amountInWords(amount: DecimalInput, currencyCode = 'PKR'): string {
  const c = CURRENCY[currencyCode] ?? {
    major: currencyCode,
    minor: 'Cents',
    system: 'international' as const,
  };
  const v = dec(amount).toDecimalPlaces(2);
  const neg = v.isNegative();
  const abs = v.abs();
  const whole = BigInt(abs.floor().toFixed(0));
  const minor = abs.minus(abs.floor()).times(100).toNumber();
  const words =
    c.system === 'south-asian'
      ? integerInWordsSouthAsian(whole)
      : integerInWordsInternational(whole);
  const fraction = minor > 0 ? ` and ${below100(Math.round(minor))} ${c.minor}` : '';
  return `${neg ? 'Minus ' : ''}${c.major} ${words}${fraction} Only`;
}
