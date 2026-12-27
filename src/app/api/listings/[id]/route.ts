import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth';
import { deleteListingRecord, getListingById, updateListingRecord } from '@/lib/db-store';
import { checkRateLimit } from '@/lib/rate-limit';
import { isValidUuid, safeErrorMessage, verifySameOrigin } from '@/lib/security';
import { updateListingSchema } from '@/lib/validators';
import type { Campus, Category, Condition } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  context: { params: { id: string } }
) {
  const id = context.params.id;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: 'Invalid listing ID.' }, { status: 400 });
  }

  try {
    const user = await getAuthenticatedUser();
    const listing = await getListingById(id, user?.id || null);
    if (!listing) {
      return NextResponse.json({ error: 'Listing not found.' }, { status: 404 });
    }
    return NextResponse.json({ listing });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Could not load listing.') },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: { id: string } }
) {
  const originErr = verifySameOrigin(req);
  if (originErr) return originErr;

  const rateErr = checkRateLimit(req, 'update-listing', 30, 60_000);
  if (rateErr) return rateErr;

  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Please sign in to edit a listing.' }, { status: 401 });
  }

  const id = context.params.id;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: 'Invalid listing ID.' }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const parsed = updateListingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid update fields.' },
      { status: 400 }
    );
  }

  try {
    const result = await updateListingRecord(id, user.id, {
      ...parsed.data,
      category: parsed.data.category as Category | undefined,
      condition: parsed.data.condition as Condition | undefined,
      campus: parsed.data.campus as Campus | undefined,
    });
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({ listing: result.listing });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Could not update listing.') },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: { id: string } }
) {
  const originErr = verifySameOrigin(req);
  if (originErr) return originErr;

  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Please sign in to remove a listing.' }, { status: 401 });
  }

  const id = context.params.id;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: 'Invalid listing ID.' }, { status: 400 });
  }

  try {
    const result = await deleteListingRecord(id, user.id);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Could not remove listing.') },
      { status: 500 }
    );
  }
}
