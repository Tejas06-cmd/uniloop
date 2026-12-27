import { NextRequest, NextResponse } from 'next/server';
import { getAppUrl, hasSupabaseConfig } from '@/lib/env';
import { checkRateLimit } from '@/lib/rate-limit';
import { safeErrorMessage, verifySameOrigin } from '@/lib/security';
import { createServerSupabase } from '@/lib/supabase/server';
import { signUpSchema } from '@/lib/validators';

export async function POST(req: NextRequest) {
  const originErr = verifySameOrigin(req);
  if (originErr) return originErr;

  const rateErr = checkRateLimit(req, 'auth-signup', 10, 60_000);
  if (rateErr) return rateErr;

  if (!hasSupabaseConfig()) {
    return NextResponse.json(
      { error: 'Account creation requires Supabase Auth keys in .env.local.' },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const parsed = signUpSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid sign-up details.' },
      { status: 400 }
    );
  }

  const supabase = createServerSupabase();
  if (!supabase) {
    return NextResponse.json({ error: 'Authentication service unavailable.' }, { status: 503 });
  }

  try {
    const { data, error } = await supabase.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: {
        emailRedirectTo: `${getAppUrl(req.nextUrl.origin)}/`,
        data: {
          name: parsed.data.name,
          campus: parsed.data.campus,
        },
      },
    });

    if (error) {
      return NextResponse.json({ error: safeErrorMessage(error, 'Could not create account.') }, { status: 400 });
    }

    if (!data.session || !data.user) {
      return NextResponse.json({
        message: 'Account created! Check your email to confirm before signing in.',
      });
    }

    return NextResponse.json({
      user: {
        id: data.user.id,
        email: data.user.email || parsed.data.email,
        name: parsed.data.name,
        campus: parsed.data.campus,
        avatar_url: null,
        mode: 'supabase',
      },
    });
  } catch (err) {
    return NextResponse.json({ error: safeErrorMessage(err, 'Sign-up failed.') }, { status: 500 });
  }
}
