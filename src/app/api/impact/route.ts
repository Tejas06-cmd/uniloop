import { NextResponse } from 'next/server';
import { getCampusImpact } from '@/lib/db-store';
import { safeErrorMessage } from '@/lib/security';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const impact = await getCampusImpact();
    return NextResponse.json(impact);
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Could not load Campus Impact metrics.') },
      { status: 500 }
    );
  }
}
