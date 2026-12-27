import { NextRequest, NextResponse } from 'next/server';

/**
 * Basic Origin check for state-changing cookie-authenticated requests (CSRF defense).
 * Skips webhooks (verified by cryptographic Stripe signature instead).
 */
export function verifySameOrigin(req: NextRequest): NextResponse | null {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return null;

  const origin = req.headers.get('origin');
  if (!origin) return null; // Non-browser clients (curl/tests)

  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  const configuredAppUrl = process.env.APP_URL?.trim();

  try {
    const originUrl = new URL(origin);
    if (host && originUrl.host === host) return null;
    if (configuredAppUrl && originUrl.origin === new URL(configuredAppUrl).origin) {
      return null;
    }
  } catch {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  }

  return NextResponse.json({ error: 'Cross-origin request blocked.' }, { status: 403 });
}

export function safeErrorMessage(err: unknown, fallback = 'Something went wrong.'): string {
  if (!err || typeof err !== 'object') return fallback;
  const msg = (err as { message?: string }).message;
  if (!msg) return fallback;
  // Never leak stack traces, secret keys, or raw Postgres internals to clients.
  if (/(sk_test|sk_live|whsec_|service_role|jwt|password|secret|relation|syntax error)/i.test(msg)) {
    return fallback;
  }
  return msg.slice(0, 220);
}

export function isValidUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
}
