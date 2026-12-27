import { NextRequest, NextResponse } from 'next/server';
import { getAppUrl, hasSupabaseConfig } from '@/lib/env';
import { checkRateLimit } from '@/lib/rate-limit';
import { safeErrorMessage, verifySameOrigin } from '@/lib/security';
import { createServerSupabase } from '@/lib/supabase/server';
import { signInSchema } from '@/lib/validators';

export async function POST(req: NextRequest) {
  const originErr = verifySameOrigin(req);
  if (originErr) return originErr;

  const rateErr = checkRateLimit(req, 'auth-signin', 15, 60_000);
  if (rateErr) return rateErr;

  if (!hasSupabaseConfig()) {
    return NextResponse.json(
      {
        error:
          'Email sign-in requires Supabase Auth keys in .env.local. Use a local demo account while testing without Supabase.',
      },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const parsed = signInSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid sign-in details.' },
      { status: 400 }
    );
  }

  const supabase = createServerSupabase();
  if (!supabase) {
    return NextResponse.json({ error: 'Authentication service unavailable.' }, { status: 503 });
  }

  try {
    if (parsed.data.mode === 'magic') {
      const { error } = await supabase.auth.signInWithOtp({
        email: parsed.data.email,
        options: {
          emailRedirectTo: `${getAppUrl(req.nextUrl.origin)}/`,
        },
      });
      if (error) {
        return NextResponse.json({ error: safeErrorMessage(error, 'Could not send magic link.') }, { status: 400 });
      }
      return NextResponse.json({ message: 'Check your email for the UniLoop sign-in link.' });
    }

    if (!parsed.data.password) {
      return NextResponse.json({ error: 'Password is required.' }, { status: 400 });
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    });
    if (error || !data.user) {
      return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
    }

    return NextResponse.json({
      user: {
        id: data.user.id,
        email: data.user.email || parsed.data.email,
        name:
          (typeof data.user.user_metadata?.name === 'string' && data.user.user_metadata.name) ||
          parsed.data.email.split('@')[0],
        campus: data.user.user_metadata?.campus || 'North Campus',
        avatar_url: data.user.user_metadata?.avatar_url || null,
        mode: 'supabase',
      },
    });
  } catch (err) {
    return NextResponse.json({ error: safeErrorMessage(err, 'Sign-in failed.') }, { status: 500 });
  }
}
