import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth';
import { createListingRecord, listListings } from '@/lib/db-store';
import { checkRateLimit } from '@/lib/rate-limit';
import { safeErrorMessage, verifySameOrigin } from '@/lib/security';
import { createListingSchema } from '@/lib/validators';
import type { Campus, Category, Condition } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser();
    const sp = req.nextUrl.searchParams;
    const includeMine = sp.get('mine') === '1';

    if (includeMine && !user) {
      return NextResponse.json({ error: 'Sign in to view your listings.' }, { status: 401 });
    }

    const listings = await listListings({
      q: sp.get('q') || undefined,
      category: sp.get('category') || undefined,
      campus: sp.get('campus') || undefined,
      sort: sp.get('sort') || 'new',
      includeMine,
      viewerId: user?.id || null,
    });

    return NextResponse.json({ listings });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Could not load listings.') },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const originErr = verifySameOrigin(req);
  if (originErr) return originErr;

  const rateErr = checkRateLimit(req, 'create-listing', 20, 60_000);
  if (rateErr) return rateErr;

  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Please sign in to sell an item.' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const parsed = createListingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid listing details.' },
      { status: 400 }
    );
  }

  try {
    // Seller identity is ALWAYS taken from the authenticated session, never from request body.
    const listing = await createListingRecord(user.id, {
      title: parsed.data.title,
      description: parsed.data.description,
      price_minor: parsed.data.price_minor,
      original_price_minor: parsed.data.original_price_minor,
      currency: parsed.data.currency,
      category: parsed.data.category as Category,
      condition: parsed.data.condition as Condition,
      pickup_location: parsed.data.pickup_location,
      campus: parsed.data.campus as Campus,
      image_url: parsed.data.image_url,
    });

    return NextResponse.json({ listing }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Could not create listing.') },
      { status: 500 }
    );
  }
}
