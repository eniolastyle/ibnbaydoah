export function parseBookPrice(value: unknown): number | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? value : null;
  }
  if (typeof value === 'string') {
    const normalized = value
      .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .replace(/,/g, '')
      .replace(/[^0-9.]/g, '')
      .trim();
    if (!normalized) return null;
    const num = Number(normalized);
    return Number.isFinite(num) && num > 0 ? num : null;
  }
  return null;
}

export function normalizeCurrency(value: unknown): string {
  if (typeof value !== 'string') return 'NGN';
  const cleaned = value.trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 6);
  return cleaned || 'NGN';
}

const CURRENCY_SYMBOLS: Record<string, string> = {
  NGN: '₦',
  USD: '$',
  GBP: '£',
  EUR: '€',
};

export function formatBookPrice(
  price: number | null | undefined,
  currency?: string
): string {
  if (price === undefined || price === null || !Number.isFinite(price) || price <= 0) {
    return '';
  }
  const code = normalizeCurrency(currency);
  const formattedNumber = Number.isInteger(price)
    ? price.toLocaleString('en-US')
    : price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const symbol = CURRENCY_SYMBOLS[code];
  return symbol ? `${symbol}${formattedNumber}` : `${formattedNumber} ${code}`;
}

export function isPlaceholderBookUrl(url: string): boolean {
  const trimmed = (url || '').trim();
  if (!trimmed) return false;
  if (trimmed === '#') return true;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    return host === 'example.com' || host.endsWith('.example.com');
  } catch {
    return /(^|\/|\.)example\.com(\/|$|:|\?|#)/i.test(trimmed);
  }
}

export function buildBookOrderWhatsAppUrl(
  whatsappNumber: string | undefined,
  bookTitle: string
): string | null {
  const digits = (whatsappNumber || '').replace(/[^0-9]/g, '');
  if (!digits) return null;
  const message = `السلام عليكم، أريد طلب كتاب: ${bookTitle}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function cleanBookDownloadUrl(value: string | undefined | null): string {
  const trimmed = (value || '').trim();
  if (!trimmed || isPlaceholderBookUrl(trimmed)) return '';
  return trimmed;
}
