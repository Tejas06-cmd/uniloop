import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth';
import { getOrderForUser } from '@/lib/db-store';
import { isValidUuid, safeErrorMessage } from '@/lib/security';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  context: { params: { id: string } }
) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Please sign in to view this order.' }, { status: 401 });
  }

  const orderId = context.params.id;
  if (!isValidUuid(orderId)) {
    return NextResponse.json({ error: 'Invalid order ID.' }, { status: 400 });
  }

  try {
    const result = await getOrderForUser(orderId, user.id);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({ order: result.order });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Could not load order.') },
      { status: 500 }
    );
  }
}
