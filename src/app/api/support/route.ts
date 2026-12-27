import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth';
import { submitSupportMessage } from '@/lib/db-store';
import { checkRateLimit } from '@/lib/rate-limit';
import { safeErrorMessage, verifySameOrigin } from '@/lib/security';
import { supportSchema } from '@/lib/validators';

export async function POST(req: NextRequest) {
  const originErr = verifySameOrigin(req);
  if (originErr) return originErr;

  const rateErr = checkRateLimit(req, 'support', 10, 60_000);
  if (rateErr) return rateErr;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const parsed = supportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Write a short message first.' },
      { status: 400 }
    );
  }

  try {
    const user = await getAuthenticatedUser();
    await submitSupportMessage(user?.id || null, parsed.data.topic, parsed.data.message);
    return NextResponse.json(
      { ok: true, message: 'Message received! Our campus team will follow up.' },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Could not save your message.') },
      { status: 500 }
    );
  }
}
