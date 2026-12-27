import { NextRequest, NextResponse } from 'next/server';
import { createDemoCookieValue, DEMO_COOKIE_NAME } from '@/lib/auth';
import { DEMO_USERS } from '@/lib/constants';
import { hasSupabaseConfig, isDemoAuthEnabled } from '@/lib/env';
import { localDemoStore } from '@/lib/local-demo';
import { checkRateLimit } from '@/lib/rate-limit';
import { verifySameOrigin } from '@/lib/security';
import { demoSignInSchema } from '@/lib/validators';

export async function POST(req: NextRequest) {
  const originErr = verifySameOrigin(req);
  if (originErr) return originErr;

  const rateErr = checkRateLimit(req, 'auth-demo', 20, 60_000);
  if (rateErr) return rateErr;

  if (!isDemoAuthEnabled()) {
    return NextResponse.json(
      { error: 'Demo authentication is disabled on this deployment.' },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const parsed = demoSignInSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Choose either buyer or seller demo account.' }, { status: 400 });
  }

  const demo = DEMO_USERS[parsed.data.account];
  if (!hasSupabaseConfig()) {
    localDemoStore.ensureProfile({
      id: demo.id,
      name: demo.name,
      campus: demo.campus,
      avatar_url: null,
      created_at: new Date().toISOString(),
    });
  }

  const cookieVal = createDemoCookieValue(parsed.data.account);
  const res = NextResponse.json({
    user: {
      id: demo.id,
      email: demo.email,
      name: demo.name,
      campus: demo.campus,
      avatar_url: null,
      mode: 'demo',
    },
  });

  const isHttps =
    req.headers.get('x-forwarded-proto') === 'https' || req.nextUrl.protocol === 'https:';

  res.cookies.set(DEMO_COOKIE_NAME, cookieVal, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    path: '/',
    maxAge: 24 * 60 * 60,
  });

  return res;
}
