import { NextRequest, NextResponse } from 'next/server';
import { DEMO_COOKIE_NAME, getAuthenticatedUser } from '@/lib/auth';
import { hasSupabaseConfig, isDemoAuthEnabled } from '@/lib/env';
import { verifySameOrigin } from '@/lib/security';
import { createServerSupabase } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getAuthenticatedUser();
  return NextResponse.json({
    user,
    demoAuthEnabled: isDemoAuthEnabled(),
    supabaseConfigured: hasSupabaseConfig(),
  });
}

export async function DELETE(req: NextRequest) {
  const originErr = verifySameOrigin(req);
  if (originErr) return originErr;

  if (hasSupabaseConfig()) {
    const supabase = createServerSupabase();
    if (supabase) {
      await supabase.auth.signOut();
    }
  }

  const isHttps =
    req.headers.get('x-forwarded-proto') === 'https' || req.nextUrl.protocol === 'https:';

  const res = NextResponse.json({ ok: true });
  res.cookies.set(DEMO_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    path: '/',
    maxAge: 0,
  });
  return res;
}
