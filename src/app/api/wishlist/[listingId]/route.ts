import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth';
import { removeWishlistItem } from '@/lib/db-store';
import { isValidUuid, safeErrorMessage, verifySameOrigin } from '@/lib/security';

export async function DELETE(
  req: NextRequest,
  context: { params: { listingId: string } }
) {
  const originErr = verifySameOrigin(req);
  if (originErr) return originErr;

  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Please sign in to update saved items.' }, { status: 401 });
  }

  const listingId = context.params.listingId;
  if (!isValidUuid(listingId)) {
    return NextResponse.json({ error: 'Invalid listing ID.' }, { status: 400 });
  }

  try {
    await removeWishlistItem(user.id, listingId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Could not remove saved listing.') },
      { status: 500 }
    );
  }
}
