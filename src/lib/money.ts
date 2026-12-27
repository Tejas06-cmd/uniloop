export function formatMinorMoney(amountMinor: number, currency = 'INR'): string {
  const code = (currency || 'INR').toUpperCase();
  const major = amountMinor / 100;
  try {
    return new Intl.NumberFormat(code === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency: code,
      maximumFractionDigits: major % 1 === 0 ? 0 : 2,
    }).format(major);
  } catch {
    return `${code} ${major.toFixed(2)}`;
  }
}

export function majorToMinor(major: number): number {
  return Math.round(major * 100);
}

export function computeSavingsMinor(
  priceMinor: number,
  originalPriceMinor?: number | null
): number {
  if (!originalPriceMinor || originalPriceMinor <= priceMinor) return 0;
  return originalPriceMinor - priceMinor;
}

export function computeDiscountPct(
  priceMinor: number,
  originalPriceMinor?: number | null
): number {
  const savings = computeSavingsMinor(priceMinor, originalPriceMinor);
  if (!savings || !originalPriceMinor) return 0;
  return Math.round((savings / originalPriceMinor) * 100);
}

export function isFreshDrop(createdAtIso: string): boolean {
  const ts = Date.parse(createdAtIso);
  if (Number.isNaN(ts)) return false;
  return Date.now() - ts < 7 * 86_400_000;
}
