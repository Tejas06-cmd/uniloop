import { NextResponse } from 'next/server';
import { hasStripeConfig, hasSupabaseConfig, isDemoAuthEnabled } from '@/lib/env';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: 'uniloop',
    timestamp: new Date().toISOString(),
    config: {
      supabase: hasSupabaseConfig(),
      stripe: hasStripeConfig(),
      demoAuthEnabled: isDemoAuthEnabled(),
    },
  });
}
