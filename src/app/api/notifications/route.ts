import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth';
import { listNotificationsForUser, markNotificationsRead } from '@/lib/db-store';
import { safeErrorMessage, verifySameOrigin } from '@/lib/security';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ notifications: [] });
  }
  try {
    const notifications = await listNotificationsForUser(user.id);
    return NextResponse.json({ notifications });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Could not load notifications.') },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const originErr = verifySameOrigin(req);
  if (originErr) return originErr;

  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Please sign in first.' }, { status: 401 });
  }
  try {
    await markNotificationsRead(user.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Could not update notifications.') },
      { status: 500 }
    );
  }
}
