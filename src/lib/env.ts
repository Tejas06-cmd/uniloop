import 'server-only';

export function hasSupabaseConfig(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() &&
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  );
}

export function hasStripeConfig(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY?.trim());
}

export function hasStripeWebhookSecret(): boolean {
  return Boolean(process.env.STRIPE_WEBHOOK_SECRET?.trim());
}

export function getAppUrl(fallbackOrigin?: string): string {
  const envUrl = process.env.APP_URL?.trim();
  if (envUrl) return envUrl.replace(/\/+$/, '');
  if (fallbackOrigin) return fallbackOrigin.replace(/\/+$/, '');
  const port = process.env.PORT || '3000';
  return `http://localhost:${port}`;
}

export function getDefaultCurrency(): string {
  const raw = (process.env.DEFAULT_CURRENCY || 'INR').trim().toUpperCase();
  return /^[A-Z]{3}$/.test(raw) ? raw : 'INR';
}

export function getReservationMinutes(): number {
  const raw = Number(process.env.CHECKOUT_RESERVATION_MINUTES || '30');
  if (!Number.isFinite(raw) || raw < 5 || raw > 120) return 30;
  return Math.round(raw);
}

/**
 * Demo authentication is strictly enabled ONLY when:
 * - In development/test (NODE_ENV !== 'production'), OR
 * - In production when ALLOW_DEMO_AUTH === 'true' AND DEMO_SESSION_SECRET is explicitly set.
 */
export function isDemoAuthEnabled(): boolean {
  if (process.env.ALLOW_DEMO_AUTH === 'false') return false;
  if (process.env.NODE_ENV === 'production') {
    return (
      process.env.ALLOW_DEMO_AUTH === 'true' &&
      Boolean(process.env.DEMO_SESSION_SECRET && process.env.DEMO_SESSION_SECRET.length >= 16)
    );
  }
  return true;
}

/**
 * Use local file-backed demo repository only when Supabase env vars are missing
 * AND we are not in an unconfigured public production deployment.
 */
export function useLocalDemoDatabase(): boolean {
  if (hasSupabaseConfig()) return false;
  return isDemoAuthEnabled();
}
