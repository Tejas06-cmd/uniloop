import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth';
import { listOrdersForUser } from '@/lib/db-store';
import { safeErrorMessage } from '@/lib/security';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Please sign in to view your orders.' }, { status: 401 });
  }

  try {
    const orders = await listOrdersForUser(user.id);
    return NextResponse.json({ orders });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Could not load orders.') },
      { status: 500 }
    );
  }
}
