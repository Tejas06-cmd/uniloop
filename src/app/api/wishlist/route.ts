import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth';
import { addWishlistItem, listWishlistForUser } from '@/lib/db-store';
import { checkRateLimit } from '@/lib/rate-limit';
import { isValidUuid, safeErrorMessage, verifySameOrigin } from '@/lib/security';
import { wishlistSchema } from '@/lib/validators';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Please sign in to view saved finds.' }, { status: 401 });
  }

  try {
    const listings = await listWishlistForUser(user.id);
    return NextResponse.json({ listings });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Could not load wishlist.') },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const originErr = verifySameOrigin(req);
  if (originErr) return originErr;

  const rateErr = checkRateLimit(req, 'wishlist-add', 40, 60_000);
  if (rateErr) return rateErr;

  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Please sign in to save items.' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const parsed = wishlistSchema.safeParse(body);
  if (!parsed.success || !isValidUuid(parsed.data.listingId)) {
    return NextResponse.json({ error: 'Valid listingId is required.' }, { status: 400 });
  }

  try {
    const result = await addWishlistItem(user.id, parsed.data.listingId);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({ ok: true, duplicate: result.duplicate }, { status: result.duplicate ? 200 : 201 });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Could not save listing.') },
      { status: 500 }
    );
  }
}
