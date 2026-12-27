import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth';
import { updateOrderPickup } from '@/lib/db-store';
import { checkRateLimit } from '@/lib/rate-limit';
import { isValidUuid, safeErrorMessage, verifySameOrigin } from '@/lib/security';
import { pickupUpdateSchema } from '@/lib/validators';

export async function PATCH(
  req: NextRequest,
  context: { params: { id: string } }
) {
  const originErr = verifySameOrigin(req);
  if (originErr) return originErr;

  const rateErr = checkRateLimit(req, 'pickup-update', 20, 60_000);
  if (rateErr) return rateErr;

  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Please sign in to update pickup.' }, { status: 401 });
  }

  const orderId = context.params.id;
  if (!isValidUuid(orderId)) {
    return NextResponse.json({ error: 'Invalid order ID.' }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const parsed = pickupUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid pickup update.' },
      { status: 400 }
    );
  }

  try {
    const result = await updateOrderPickup(orderId, user.id, parsed.data);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({ order: result.order });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Could not update pickup status.') },
      { status: 500 }
    );
  }
}
